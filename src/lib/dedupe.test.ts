import { describe, expect, it } from 'vitest'
import { findDuplicate, metersBetween } from './dedupe'
import { COMMUNITY_REPORTS, NOW, SEED_REPORTS } from '../data/sample'
import seed from '../data/seed-points.json'
import type { Category, LocationRecord } from '../types'

const loc = (name: keyof typeof seed, dLng = 0, dLat = 0): LocationRecord => {
  const p = seed[name] as { psgc: string; lng: number; lat: number }
  return { lng: p.lng + dLng, lat: p.lat + dLat, barangayPsgc: p.psgc, barangayName: String(name), city: 'Iligan City', method: 'map-pan', datasetVersion: 'test', validationStatus: 'valid', validatedAt: new Date().toISOString() }
}
const find = (category: Category, location: LocationRecord, sitio?: string) => findDuplicate({ category, location, sitio }, { mine: SEED_REPORTS, community: COMMUNITY_REPORTS, now: NOW })

describe('duplicate report detection', () => {
  it('blocks "no water" and "low pressure" while a notice for the barangay is active, and shows that notice', () => {
    for (const c of ['no-water', 'low-pressure'] as const) {
      const d = find(c, loc('Tibanga'))
      expect(d?.kind, c).toBe('notice')
      expect(d && d.kind === 'notice' && d.notice.id).toBe('WA-26-1141')
    }
  })
  it('does not block a different problem during the notice (a burst pipe, bad water, something else)', () => {
    expect(find('quality', loc('Tibanga'))).toBeNull()
    expect(find('other', loc('Tibanga', 0.01))).toBeNull()
    // a leak at a new spot is its own problem
    expect(find('leak', loc('Tibanga', 0.0062))).toBeNull()
  })
  it('catches your own open report of the same problem at the same place', () => {
    const d = find('leak', loc('Tibanga', 0.0004))
    expect(d?.kind).toBe('mine')
    expect(d && d.kind === 'mine' && d.report.ref).toBe('HUT-6W2NPE')
  })
  it('catches a neighbour’s open report nearby, but not one that is far away', () => {
    const near = find('leak', loc('Poblacion', 0.0006))
    expect(near?.kind).toBe('community')
    expect(find('leak', loc('Poblacion', 0.0035))).toBeNull() // about 380 m away
  })
  it('treats no water / low pressure as area-wide (same barangay) but not across barangays or puroks', () => {
    expect(find('low-pressure', loc('Tubod', 0.004))?.kind).toBe('community') // same barangay, even 400 m away
    expect(find('low-pressure', loc('Poblacion'))).toBeNull() // another barangay
    expect(find('no-water', loc('Pala-o', 0.002), 'Purok 2')?.kind).toBe('community')
    expect(find('no-water', loc('Pala-o', 0.002), 'Purok 5')).toBeNull() // a different purok is a different area
  })
  it('never blocks because of a resolved report', () => {
    const resolved = SEED_REPORTS.find((r) => r.status === 'resolved')!
    const d = findDuplicate({ category: resolved.category, location: resolved.location }, { mine: [resolved], community: [], now: NOW, notices: [] })
    expect(d).toBeNull()
  })
  it('measures distance in metres', () => {
    expect(Math.round(metersBetween({ lng: 124.24, lat: 8.24 }, { lng: 124.243, lat: 8.24 }))).toBe(330)
  })
})
