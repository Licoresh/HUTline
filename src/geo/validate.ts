import booleanPointInPolygon from '@turf/boolean-point-in-polygon'
import pointToLineDistance from '@turf/point-to-line-distance'
import polygonToLine from '@turf/polygon-to-line'
import { point } from '@turf/helpers'
import type { BarangayFeature, BoundaryData, GeoStatus, LocationRecord, SelectionMethod } from '../types'
import { bboxOf } from './boundaries'

/** Hires PSGC 2023 polygons: an edge within this distance makes the barangay uncertain, so the resident confirms. */
export const NEAR_BOUNDARY_M = 25
const BBOX_MARGIN_DEG = 0.003

export interface Candidate { psgc: string; name: string; relation: 'inside' | 'near'; distanceM: number }
export type ValidationResult =
  | { status: 'data_unavailable' }
  | { status: 'invalid_coordinate' }
  | { status: 'outside_city' }
  | { status: 'unmatched' }
  | { status: 'valid'; barangay: Candidate }
  | { status: 'ambiguous'; candidates: Candidate[] }

function edgeDistanceM(pt: ReturnType<typeof point>, f: BarangayFeature): number {
  const lines = polygonToLine(f as never) as unknown as { type: string; features?: unknown[] }
  const all = lines.type === 'FeatureCollection' ? (lines.features as never[]) : [lines as never]
  return Math.min(...all.map((l) => pointToLineDistance(pt, l, { units: 'meters' })))
}

/** Longitude first, then latitude. Pure function over loaded boundary data. */
export function validateLocation(lng: number, lat: number, data: BoundaryData | null): ValidationResult {
  if (!data || !data.barangays.length) return { status: 'data_unavailable' }
  if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lng) > 180 || Math.abs(lat) > 90) return { status: 'invalid_coordinate' }
  const pt = point([lng, lat])
  // City membership: the city outline OR any barangay polygon (the two sources disagree slightly at the edges).
  const inCity = booleanPointInPolygon(pt, data.city) || data.barangays.some((b) => booleanPointInPolygon(pt, b as never))
  if (!inCity) return { status: 'outside_city' }

  const cands: Candidate[] = []
  for (const b of data.barangays) {
    const [x0, y0, x1, y1] = bboxOf(b)
    if (lng < x0 - BBOX_MARGIN_DEG || lng > x1 + BBOX_MARGIN_DEG || lat < y0 - BBOX_MARGIN_DEG || lat > y1 + BBOX_MARGIN_DEG) continue
    const inside = booleanPointInPolygon(pt, b as never)
    const d = edgeDistanceM(pt, b)
    if (inside) cands.push({ psgc: b.properties.psgc, name: b.properties.name, relation: 'inside', distanceM: Math.round(d) })
    else if (d <= NEAR_BOUNDARY_M) cands.push({ psgc: b.properties.psgc, name: b.properties.name, relation: 'near', distanceM: Math.round(d) })
  }
  if (!cands.length) return { status: 'unmatched' }
  const inside = cands.filter((c) => c.relation === 'inside')
  if (inside.length === 1 && cands.length === 1) return { status: 'valid', barangay: inside[0] }
  cands.sort((a, b) => (a.relation === b.relation ? a.distanceM - b.distanceM : a.relation === 'inside' ? -1 : 1))
  return { status: 'ambiguous', candidates: cands }
}

export interface SelectionInput { lng: number; lat: number; method: SelectionMethod; gpsAccuracyM?: number; clarifiedPsgc?: string }
export type SubmitCheck =
  | { ok: true; record: LocationRecord }
  | { ok: false; reason: Exclude<ValidationResult['status'], 'valid' | 'ambiguous'> | 'clarification_required' | 'mismatch' }

/** Builds the stored record only from a fresh validation; used at confirm time and again at submit time. */
export function buildLocationRecord(sel: SelectionInput, data: BoundaryData | null): SubmitCheck {
  const v = validateLocation(sel.lng, sel.lat, data)
  if (v.status === 'data_unavailable' || v.status === 'invalid_coordinate' || v.status === 'outside_city' || v.status === 'unmatched') return { ok: false, reason: v.status }
  let chosen: Candidate
  let vs: GeoStatus = 'valid'
  if (v.status === 'valid') chosen = v.barangay
  else {
    if (!sel.clarifiedPsgc) return { ok: false, reason: 'clarification_required' }
    const c = v.candidates.find((x) => x.psgc === sel.clarifiedPsgc)
    if (!c) return { ok: false, reason: 'mismatch' }
    chosen = c
    vs = 'clarified'
  }
  return {
    ok: true,
    record: {
      lng: sel.lng, lat: sel.lat, barangayPsgc: chosen.psgc, barangayName: chosen.name, city: 'Iligan City',
      method: sel.method, gpsAccuracyM: sel.gpsAccuracyM, datasetVersion: data!.datasetVersion,
      validationStatus: vs, validatedAt: new Date().toISOString(),
    },
  }
}

/** Submission guard: re-run the geometry check on the stored coordinate and require the same barangay. */
export function revalidateRecord(rec: LocationRecord, data: BoundaryData | null): SubmitCheck {
  const r = buildLocationRecord(
    { lng: rec.lng, lat: rec.lat, method: rec.method, gpsAccuracyM: rec.gpsAccuracyM, clarifiedPsgc: rec.validationStatus === 'clarified' ? rec.barangayPsgc : undefined },
    data,
  )
  if (!r.ok) return r
  return r.record.barangayPsgc === rec.barangayPsgc ? r : { ok: false, reason: 'mismatch' }
}
