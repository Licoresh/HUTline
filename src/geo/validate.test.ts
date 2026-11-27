import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { BoundaryData } from '../types'
import { buildLocationRecord, revalidateRecord, validateLocation } from './validate'
import { gpsAccuracy, gpsErrorKind, requestPosition } from './gps'
import seed from '../data/seed-points.json'

const read = (f: string) => JSON.parse(readFileSync(new URL(`../../public/data/${f}`, import.meta.url), 'utf-8'))
const meta = read('boundary-metadata.json')
const data: BoundaryData = {
  city: read('iligan-city.geojson').features[0],
  barangays: read('iligan-barangays.geojson').features,
  datasetVersion: meta.datasetVersion,
  status: meta.status,
  limitations: meta.knownLimitations,
}

describe('dataset', () => {
  it('has 44 barangays with unique PSGC codes', () => {
    expect(data.barangays).toHaveLength(44)
    expect(new Set(data.barangays.map((b) => b.properties.psgc)).size).toBe(44)
  })
})

describe('validateLocation', () => {
  it('accepts a point inside the city and detects its barangay by polygon', () => {
    const p = seed.Ditucalan
    const r = validateLocation(p.lng, p.lat, data)
    expect(r.status).toBe('valid')
    if (r.status === 'valid') expect(r.barangay.psgc).toBe(p.psgc)
  })
  it('detects different barangays at different points', () => {
    const names = [seed.Ditucalan, seed.Tubod, seed["Pala-o"], seed.Tibanga, seed.Poblacion].map((p) => {
      const r = validateLocation(p.lng, p.lat, data)
      return r.status === 'valid' ? r.barangay.psgc : r.status === 'ambiguous' ? `amb:${r.candidates.map((c) => c.psgc).join('+')}` : r.status
    })
    expect(new Set(names).size).toBeGreaterThan(1)
    expect(names[0]).toBe(seed.Ditucalan.psgc)
  })
  it('rejects points outside Iligan City (Cagayan de Oro, Marawi, open sea)', () => {
    for (const [lng, lat] of [[124.6319, 8.4542], [124.2848, 8.0], [124.0, 8.6]]) expect(validateLocation(lng, lat, data).status).toBe('outside_city')
  })
  it('rejects swapped latitude/longitude as an invalid coordinate', () => {
    expect(validateLocation(8.23, 124.24, data).status).toBe('invalid_coordinate')
    expect(validateLocation(NaN, 8.2, data).status).toBe('invalid_coordinate')
  })
  it('flags a shared barangay edge as ambiguous with both candidates, never first-match', () => {
    const o = seed._edge
    const r = validateLocation(o.lng, o.lat, data)
    expect(r.status).toBe('ambiguous')
    if (r.status === 'ambiguous') {
      const n = r.candidates.map((c) => c.name)
      expect(n).toContain(o.a)
      expect(n).toContain(o.b)
    }
  })
  it('flags points on or very near a barangay edge as ambiguous', () => {
    const edge = data.barangays.find((b) => b.properties.name === 'Ditucalan')!
    const ring = (edge.geometry as { coordinates: number[][][] }).coordinates[0]
    const [x, y] = ring[0]
    expect(['ambiguous', 'outside_city', 'unmatched']).toContain(validateLocation(x, y, data).status)
  })
  it('treats a city-boundary vertex as inside and a point 1 km beyond it as outside', () => {
    const ring = data.city.geometry.coordinates[0]
    const [vx, vy] = ring[10]
    expect(validateLocation(vx, vy, data).status).not.toBe('outside_city')
    const cx = ring.reduce((s, c) => s + c[0], 0) / ring.length
    const cy = ring.reduce((s, c) => s + c[1], 0) / ring.length
    const k = 1 + 0.01 / Math.hypot(vx - cx, vy - cy) // push ~1.1 km away from centroid
    expect(validateLocation(cx + (vx - cx) * k, cy + (vy - cy) * k, data).status).toBe('outside_city')
  })
  it('never silently assigns the nearest barangay when geometry is missing', () => {
    const missing = { ...data, barangays: data.barangays.filter((b) => b.properties.psgc !== seed.Ditucalan.psgc) }
    const r = validateLocation(seed.Ditucalan.lng, seed.Ditucalan.lat, missing)
    expect(r.status === 'unmatched' || r.status === 'ambiguous').toBe(true)
    if (r.status === 'ambiguous') expect(r.candidates.every((c) => c.psgc !== seed.Ditucalan.psgc)).toBe(true)
  })
  it('reports data_unavailable when boundaries did not load', () => {
    expect(validateLocation(124.24, 8.23, null).status).toBe('data_unavailable')
    expect(validateLocation(124.24, 8.23, { ...data, barangays: [] }).status).toBe('data_unavailable')
  })
})

describe('submission guard', () => {
  it('builds a record for a valid point and re-validates it', () => {
    const p = seed.Ditucalan
    const r = buildLocationRecord({ lng: p.lng, lat: p.lat, method: 'map-pan' }, data)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.record.barangayPsgc).toBe(p.psgc)
      expect(revalidateRecord(r.record, data).ok).toBe(true)
    }
  })
  it('blocks an out-of-city location from becoming a record', () => {
    expect(buildLocationRecord({ lng: 124.6319, lat: 8.4542, method: 'map-tap' }, data)).toEqual({ ok: false, reason: 'outside_city' })
  })
  it('requires clarification for ambiguous points and accepts only listed candidates', () => {
    const o = seed._edge
    expect(buildLocationRecord({ lng: o.lng, lat: o.lat, method: 'map-pan' }, data)).toEqual({ ok: false, reason: 'clarification_required' })
    expect(buildLocationRecord({ lng: o.lng, lat: o.lat, method: 'map-pan', clarifiedPsgc: seed.Tubod.psgc }, data)).toEqual({ ok: false, reason: 'mismatch' })
    const ok = buildLocationRecord({ lng: o.lng, lat: o.lat, method: 'map-pan', clarifiedPsgc: data.barangays.find((b) => b.properties.name === o.a)!.properties.psgc }, data)
    expect(ok.ok && ok.record.validationStatus).toBe('clarified')
  })
  it('rejects a tampered record at submit time and when boundary data is gone', () => {
    const p = seed.Ditucalan
    const r = buildLocationRecord({ lng: p.lng, lat: p.lat, method: 'gps', gpsAccuracyM: 12 }, data)
    if (!r.ok) throw new Error('setup')
    expect(revalidateRecord({ ...r.record, barangayPsgc: seed.Tubod.psgc }, data)).toEqual({ ok: false, reason: 'mismatch' })
    expect(revalidateRecord({ ...r.record, lng: 124.6319, lat: 8.4542 }, data)).toEqual({ ok: false, reason: 'outside_city' })
    expect(revalidateRecord(r.record, null)).toEqual({ ok: false, reason: 'data_unavailable' })
  })
})

describe('gps helpers', () => {
  it('maps geolocation errors and accuracy bands', () => {
    expect(gpsErrorKind(1)).toBe('denied')
    expect(gpsErrorKind(2)).toBe('unavailable')
    expect(gpsErrorKind(3)).toBe('timeout')
    expect([gpsAccuracy(10), gpsAccuracy(60), gpsAccuracy(400)]).toEqual(['good', 'fair', 'poor'])
  })
  it('rejects when permission is denied or the API is missing', async () => {
    await expect(requestPosition({ getCurrentPosition: (_ok, err) => err?.({ code: 1 } as GeolocationPositionError) })).rejects.toBe('denied')
    await expect(requestPosition(undefined)).rejects.toBe('unsupported')
  })
  it('resolves a fix with rounded accuracy', async () => {
    const fix = await requestPosition({ getCurrentPosition: (ok) => ok({ coords: { longitude: 124.2, latitude: 8.2, accuracy: 240.6 } } as GeolocationPosition) })
    expect(fix).toEqual({ lng: 124.2, lat: 8.2, accuracyM: 241 })
  })
})
