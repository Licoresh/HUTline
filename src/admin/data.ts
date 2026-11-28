import { ANNOUNCEMENTS, BARANGAYS, COMMUNITY_REPORTS, SEED_REPORTS, brgyName, phaseOf } from '../data/sample'
import type { Announcement, Category, PublicReport, Report, ReportEvent, ReportStatus } from '../types'

/**
 * Data layer of the admin site. HUTline has no server yet: the resident app keeps its reports in this browser (localStorage key
 * hutline.v1) and its notices, schedules and community reports in src/data/sample.ts. The admin site reads the same sources and
 * writes its changes back to the same places, so a status change made here is what the resident sees on the next load.
 */
const RESIDENT_KEY = 'hutline.v1'
const ADMIN_KEY = 'hutline.admin.v1'
const SESSION_KEY = 'hutline.admin.session'

export interface AuditEntry { id: string; at: string; who: string; action: string; target: string }
interface AdminState {
  /** Notices published or edited from the admin site. A notice with the id of a built-in one replaces it. */
  notices: Announcement[]
  /** Status changes made to reports that are not in the resident's own storage (community reports). */
  overrides: Record<string, { status: ReportStatus; events: ReportEvent[] }>
  audit: AuditEntry[]
}
const EMPTY: AdminState = { notices: [], overrides: {}, audit: [] }

export function loadAdmin(): AdminState {
  try {
    const raw = localStorage.getItem(ADMIN_KEY)
    return raw ? { ...EMPTY, ...(JSON.parse(raw) as Partial<AdminState>) } : { ...EMPTY }
  } catch { return { ...EMPTY } }
}
function saveAdmin(s: AdminState) { localStorage.setItem(ADMIN_KEY, JSON.stringify(s)) }
function log(s: AdminState, who: string, action: string, target: string): AdminState {
  const entry: AuditEntry = { id: Math.random().toString(36).slice(2, 10), at: new Date().toISOString(), who, action, target }
  return { ...s, audit: [entry, ...s.audit].slice(0, 300) }
}

/* ---------- access (prototype) ---------- */
export interface Session { name: string; at: string }
/** HUTline has no account server, so access is a code from VITE_ADMIN_ACCESS_CODE. Replace with real authorization before launch. */
const ACCESS_CODE: string = (import.meta.env.VITE_ADMIN_ACCESS_CODE as string | undefined) ?? 'hutline-admin'
export function currentSession(): Session | null {
  try { const raw = sessionStorage.getItem(SESSION_KEY); return raw ? (JSON.parse(raw) as Session) : null } catch { return null }
}
export function signIn(name: string, code: string): Session | null {
  if (code.trim() !== ACCESS_CODE) return null
  const s: Session = { name: name.trim(), at: new Date().toISOString() }
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)) } catch { /* private mode: session lives only in memory */ }
  saveAdmin(log(loadAdmin(), s.name, 'Signed in', 'Admin site'))
  return s
}
export function signOut(who: string) {
  saveAdmin(log(loadAdmin(), who, 'Signed out', 'Admin site'))
  try { sessionStorage.removeItem(SESSION_KEY) } catch { /* ignore */ }
}

/* ---------- reports ---------- */
export interface AdminReport {
  ref: string
  origin: 'resident' | 'community'
  category: Category
  status: ReportStatus
  submittedAt: string
  psgc: string
  barangay: string
  sitio?: string
  /** Only reports kept in the resident's storage carry the resident's words, place details and video. */
  full?: Report
  events: ReportEvent[]
}

function residentReports(): Report[] {
  try {
    const raw = localStorage.getItem(RESIDENT_KEY)
    const parsed = raw ? (JSON.parse(raw) as { reports?: Report[] }) : null
    return parsed?.reports ?? SEED_REPORTS
  } catch { return SEED_REPORTS }
}

export function allReports(): AdminReport[] {
  const adm = loadAdmin()
  const own = residentReports().map<AdminReport>((r) => ({ ref: r.ref, origin: 'resident', category: r.category, status: r.status, submittedAt: r.submittedAt, psgc: r.location.barangayPsgc, barangay: r.location.barangayName, sitio: r.sitio, full: r, events: r.events }))
  const ownRefs = new Set(own.map((r) => r.ref))
  const pub = COMMUNITY_REPORTS.filter((r: PublicReport) => !ownRefs.has(r.ref)).map<AdminReport>((r) => {
    const o = adm.overrides[r.ref]
    return { ref: r.ref, origin: 'community', category: r.category, status: o?.status ?? r.status, submittedAt: r.submittedAt, psgc: r.location.barangayPsgc, barangay: r.location.barangayName, sitio: r.sitio, events: o?.events ?? [{ status: r.status, at: r.submittedAt, note: 'Report received.' }] }
  })
  return [...own, ...pub].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
}

export function setReportStatus(ref: string, status: ReportStatus, note: string, who: string): void {
  const event: ReportEvent = { status, at: new Date().toISOString(), note: note.trim() }
  let adm = loadAdmin()
  const raw = (() => { try { return localStorage.getItem(RESIDENT_KEY) } catch { return null } })()
  const parsed = raw ? (JSON.parse(raw) as { reports?: Report[] } & Record<string, unknown>) : {}
  const mine = (parsed.reports ?? SEED_REPORTS).some((r) => r.ref === ref)
  if (mine) {
    const reports = (parsed.reports ?? SEED_REPORTS).map((r) => (r.ref === ref ? { ...r, status, events: [...r.events, event] } : r))
    localStorage.setItem(RESIDENT_KEY, JSON.stringify({ ...parsed, reports }))
  } else {
    const base = COMMUNITY_REPORTS.find((r) => r.ref === ref)
    const prev = adm.overrides[ref]?.events ?? (base ? [{ status: base.status, at: base.submittedAt, note: 'Report received.' }] : [])
    adm = { ...adm, overrides: { ...adm.overrides, [ref]: { status, events: [...prev, event] } } }
  }
  saveAdmin(log(adm, who, `Set status to ${status}`, ref))
}

/* ---------- notices ---------- */
/** Ids of the notices that ship with HUTline; captured before admin notices are merged in. */
export const BUILT_IN_IDS = new Set(ANNOUNCEMENTS.map((a) => a.id))

/** Merges the notices saved by the admin site into the shared list. Runs once when the app starts, in both the resident app and here. */
export function applyAdminNotices(): void {
  for (const n of loadAdmin().notices) {
    const i = ANNOUNCEMENTS.findIndex((a) => a.id === n.id)
    if (i >= 0) ANNOUNCEMENTS[i] = n
    else ANNOUNCEMENTS.push(n)
  }
}

export const allNotices = (): Announcement[] => [...ANNOUNCEMENTS].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))

function putNotice(n: Announcement, who: string, action: string) {
  const adm = loadAdmin()
  const notices = [...adm.notices.filter((x) => x.id !== n.id), n]
  saveAdmin(log({ ...adm, notices }, who, action, n.id))
  const i = ANNOUNCEMENTS.findIndex((a) => a.id === n.id)
  if (i >= 0) ANNOUNCEMENTS[i] = n; else ANNOUNCEMENTS.push(n)
}
export function newNoticeId(): string { return `WA-ADM-${Date.now().toString(36).toUpperCase().slice(-6)}` }
export function saveNotice(n: Announcement, who: string, isNew: boolean) { putNotice({ ...n, updatedAt: new Date().toISOString() }, who, isNew ? 'Published notice' : 'Edited notice') }
export function endNotice(n: Announcement, who: string) { putNotice({ ...n, endsAt: new Date().toISOString(), updatedAt: new Date().toISOString() }, who, 'Ended notice') }
/** Only notices created here can be removed; built-in notices can be ended or edited. */
export function deleteNotice(id: string, who: string) {
  const adm = loadAdmin()
  saveAdmin(log({ ...adm, notices: adm.notices.filter((x) => x.id !== id) }, who, 'Deleted notice', id))
  const i = ANNOUNCEMENTS.findIndex((a) => a.id === id)
  if (i >= 0 && !BUILT_IN_IDS.has(id)) ANNOUNCEMENTS.splice(i, 1)
}
/** Removes the notices published or edited here and the status changes made to community reports. Reports saved on this device are never touched. */
export function resetAdminChanges(who: string) {
  const adm = loadAdmin()
  saveAdmin(log({ ...EMPTY, audit: adm.audit }, who, 'Reset admin changes', 'Notices and community report status changes'))
}

/* ---------- dashboard numbers (all from the records above) ---------- */
export function summary(now = Date.now()) {
  const reports = allReports()
  const open = reports.filter((r) => r.status !== 'resolved')
  const count = <K extends string>(list: AdminReport[], key: (r: AdminReport) => K) => list.reduce<Record<string, number>>((m, r) => { m[key(r)] = (m[key(r)] ?? 0) + 1; return m }, {})
  const notices = allNotices()
  return {
    total: reports.length,
    open: open.length,
    awaiting: reports.filter((r) => r.status === 'received').length,
    field: reports.filter((r) => r.status === 'field').length,
    resolved: reports.length - open.length,
    byStatus: count(reports, (r) => r.status) as Record<ReportStatus, number>,
    byCategory: count(open, (r) => r.category) as Record<Category, number>,
    byBarangay: Object.entries(count(open, (r) => r.psgc)).map(([psgc, n]) => ({ psgc, name: brgyName(psgc), n })).sort((a, b) => b.n - a.n),
    oldestOpen: [...open].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt)).slice(0, 5),
    activeNotices: notices.filter((a) => phaseOf(a, now) === 'active').length,
    upcomingNotices: notices.filter((a) => phaseOf(a, now) === 'upcoming').length,
    barangays: BARANGAYS.length,
  }
}

export function reportsCsv(list: AdminReport[]): string {
  const q = (v: string) => `"${v.replace(/"/g, '""')}"`
  const rows = [['Reference', 'Origin', 'Problem', 'Status', 'Barangay', 'Purok', 'Submitted', 'Description'].map(q).join(',')]
  for (const r of list) rows.push([r.ref, r.origin, r.category, r.status, r.barangay, r.sitio ?? '', r.submittedAt, r.full?.description ?? ''].map((v) => q(String(v))).join(','))
  return rows.join('\n')
}
