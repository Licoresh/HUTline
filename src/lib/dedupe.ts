import type { Announcement, Category, LocationRecord, PublicReport, Report, ReportStatus } from '../types'
import { ANNOUNCEMENTS, isClosed, noticesFor, phaseOf } from '../data/sample'

/**
 * Duplicate detection for new reports. A report is a duplicate when it would tell the water service nothing new:
 *
 *  1. NOTICE. "No water" or "low pressure" while an interruption or planned-work notice is active for that barangay.
 *     The cause is already announced, so a report would not add anything.
 *  2. YOUR OWN open report of the same problem that covers the same place.
 *  3. A NEIGHBOUR's open report of the same problem that covers the same place.
 *
 * "Same place" depends on the problem:
 *  - no water / low pressure affect a whole area: same barangay (and the same purok when both name one)
 *  - a leak, bad water or anything else is at a spot: within 120 m / 150 m / 100 m
 * A different type of problem, or the same type at a different spot, is NOT a duplicate (a burst pipe is still reportable
 * during a "no water" notice; a second leak down the road is a second leak). Resolved reports never block a new one.
 */
export type Duplicate =
  | { kind: 'notice'; notice: Announcement }
  | { kind: 'mine'; report: Report; distanceM: number }
  | { kind: 'community'; report: PublicReport; distanceM: number }

export const AREA_WIDE: ReadonlySet<Category> = new Set<Category>(['no-water', 'low-pressure'])
const RADIUS_M: Record<Category, number> = { leak: 120, quality: 150, other: 100, 'no-water': 0, 'low-pressure': 0 }

export function metersBetween(a: { lng: number; lat: number }, b: { lng: number; lat: number }): number {
  const R = 6371008.8
  const rad = (d: number) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

/** An active notice that already explains a no-water or low-pressure problem in this barangay. */
export function coveringNotice(category: Category, barangayPsgc: string, now: number, list: Announcement[] = ANNOUNCEMENTS): Announcement | undefined {
  if (!AREA_WIDE.has(category)) return undefined
  return noticesFor(barangayPsgc, list)
    .filter((a) => (a.kind === 'interruption' || a.kind === 'planned') && phaseOf(a, now) === 'active')
    .sort((x, y) => y.updatedAt.localeCompare(x.updatedAt))[0]
}

type Other = { category: Category; status: string; location: Pick<LocationRecord, 'lng' | 'lat' | 'barangayPsgc'>; sitio?: string }
function samePlace(category: Category, mine: { location: LocationRecord; sitio?: string }, other: Other): number | null {
  if (other.category !== category || isClosed(other.status as ReportStatus)) return null
  const d = metersBetween(mine.location, other.location)
  if (AREA_WIDE.has(category)) {
    if (other.location.barangayPsgc !== mine.location.barangayPsgc) return null
    const a = mine.sitio?.trim().toLowerCase(), b = other.sitio?.trim().toLowerCase()
    if (a && b && a !== b) return null // different purok: a separate area
    return d
  }
  return d <= RADIUS_M[category] ? d : null
}

/** Without a pin yet: what already covers a problem in this barangay. Only the area-wide problems can be judged this early. */
export function areaDuplicate(
  category: Category, psgc: string,
  o: { mine: Report[]; community: PublicReport[]; now: number },
): Duplicate | null {
  if (!AREA_WIDE.has(category)) return null
  const notice = coveringNotice(category, psgc, o.now)
  if (notice) return { kind: 'notice', notice }
  const open = <T extends { category: Category; status: string; location: { barangayPsgc: string } }>(l: T[]) => l.find((r) => r.category === category && !isClosed(r.status as ReportStatus) && r.location.barangayPsgc === psgc)
  const mine = open(o.mine)
  if (mine) return { kind: 'mine', report: mine, distanceM: 0 }
  const community = open(o.community)
  if (community) return { kind: 'community', report: community, distanceM: 0 }
  return null
}

/** Open reports of one kind (or any) in a barangay. For "has anyone reported this?" */
export function openReportsIn(psgc: string, category: Category | undefined, o: { mine: Report[]; community: PublicReport[] }) {
  const ok = (r: { category: Category; status: string; location: { barangayPsgc: string } }) => r.location.barangayPsgc === psgc && !isClosed(r.status as ReportStatus) && (!category || r.category === category)
  return { mine: o.mine.filter(ok), community: o.community.filter(ok) }
}

export function findDuplicate(
  draft: { category: Category; location: LocationRecord; sitio?: string },
  o: { mine: Report[]; community: PublicReport[]; now: number; notices?: Announcement[] },
): Duplicate | null {
  const notice = coveringNotice(draft.category, draft.location.barangayPsgc, o.now, o.notices)
  if (notice) return { kind: 'notice', notice }
  const near = <T extends Other>(list: T[]) => list
    .map((r) => ({ r, d: samePlace(draft.category, draft, r) }))
    .filter((x): x is { r: T; d: number } => x.d !== null)
    .sort((a, b) => a.d - b.d)[0]
  const mine = near(o.mine)
  if (mine) return { kind: 'mine', report: mine.r, distanceM: Math.round(mine.d) }
  const community = near(o.community)
  if (community) return { kind: 'community', report: community.r, distanceM: Math.round(community.d) }
  return null
}
