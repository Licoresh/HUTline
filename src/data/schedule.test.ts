import { afterEach, describe, expect, it } from 'vitest'
import { BARANGAYS, SCHEDULE_OVERRIDES, baseSchedule, hasSchedule, makeRationRow, rationFor, windowsOn, type Win } from './sample'

const psgc = BARANGAYS.find((b) => b.name === 'Ditucalan')!.psgc
const monday = (() => { const d = new Date(2026, 5, 1); while (d.getDay() !== 1) d.setDate(d.getDate() + 1); return d })()

afterEach(() => { delete SCHEDULE_OVERRIDES[psgc] })

describe('schedules saved from the admin site', () => {
  it('replace the sample supply windows for that barangay only', () => {
    const before = windowsOn(psgc, monday).map((w) => [w[0].getHours() * 60 + w[0].getMinutes(), w[1].getHours() * 60 + w[1].getMinutes()])
    expect(before).toEqual([[240, 600]])
    const week: Record<number, Win[]> = { 0: [], 1: [[210, 480], [1020, 1200]], 2: [], 3: [], 4: [], 5: [], 6: [] }
    SCHEDULE_OVERRIDES[psgc] = { supply: week }
    expect(windowsOn(psgc, monday)).toHaveLength(2)
    expect(hasSchedule(psgc)).toBe(true)
    const other = BARANGAYS.find((b) => b.name === 'Poblacion')!.psgc
    expect(windowsOn(other, monday)).toHaveLength(2) // untouched: the sample weekday windows
  })
  it('a week with no times means no schedule', () => {
    SCHEDULE_OVERRIDES[psgc] = { supply: { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] } }
    expect(hasSchedule(psgc)).toBe(false)
  })
  it('replace the truck trips, and an empty list means none', () => {
    SCHEDULE_OVERRIDES[psgc] = { ration: [makeRationRow([1, 4], [[360, 540]], { group: 'Purok 1' })] }
    const r = rationFor(psgc)!
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ days: 'Mon · Thu', time: '6:00 AM – 9:00 AM', group: 'Purok 1' })
    SCHEDULE_OVERRIDES[psgc] = { ration: [] }
    expect(rationFor(psgc)).toBeNull()
  })
  it('writes one day as its full name and sorts days and times', () => {
    expect(makeRationRow([0], [[420, 600]]).days).toBe('Sunday')
    const r = makeRationRow([5, 1, 3], [[900, 1020], [360, 540]])
    expect(r.days).toBe('Mon · Wed · Fri')
    expect(r.slots).toEqual([[360, 540], [900, 1020]])
  })
  it('exposes the sample schedule as plain data to start editing from', () => {
    const b = baseSchedule(psgc)
    expect(b.supply?.[1]).toEqual([[240, 600]])
    expect(b.ration).toHaveLength(2)
    b.supply![1].push([0, 1])
    expect(baseSchedule(psgc).supply?.[1]).toEqual([[240, 600]]) // a copy, not the original
  })
})
