import { useMemo, useState } from 'react'
import { Icon } from '../components/icons'
import { BARANGAYS, FOCUS_PSGC, brgyName, hm, makeRationRow, type RationRow, type Win } from '../data/sample'
import { resetSchedule, saveSchedule, savedSchedule, scheduleFor } from './data'
import { Badge, Btn, Confirm, Field, IconBtn, PageHead, Panel, Select, Tile, useToast } from './ui'

/* ---- helpers ---- */
const DAYS = [
  { d: 1, s: 'Mon', l: 'Monday' }, { d: 2, s: 'Tue', l: 'Tuesday' }, { d: 3, s: 'Wed', l: 'Wednesday' }, { d: 4, s: 'Thu', l: 'Thursday' },
  { d: 5, s: 'Fri', l: 'Friday' }, { d: 6, s: 'Sat', l: 'Saturday' }, { d: 0, s: 'Sun', l: 'Sunday' },
]
const toMin = (v: string) => { const [h, m] = v.split(':').map(Number); return (h || 0) * 60 + (m || 0) }
const toStr = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const rid = () => Math.random().toString(36).slice(2, 9)
const range = (w: Win) => `${hm(w[0])} – ${hm(w[1])}`

type Supply = Record<number, Win[]>
interface Trip { id: string; group: string; dow: number[]; slots: Win[]; stops: string; note: string }
const toTrips = (rows: RationRow[]): Trip[] => rows.map((r) => ({ id: rid(), group: r.group ?? '', dow: [...r.dow], slots: r.slots.map((s) => [...s] as Win), stops: (r.stops ?? []).join('\n'), note: r.note ?? '' }))
const fromTrips = (trips: Trip[]): RationRow[] => trips.map((t) => {
  const stops = t.stops.split('\n').map((x) => x.trim()).filter(Boolean)
  return makeRationRow(t.dow, t.slots, { group: t.group.trim() || undefined, stops: stops.length ? stops : undefined, note: t.note.trim() || undefined })
})

/** One message per time slot: empty when fine. */
function slotErrors(slots: Win[]): (string | undefined)[] {
  return slots.map((s, i) => {
    if (s[1] <= s[0]) return 'The end must be after the start.'
    if (slots.some((o, j) => j !== i && s[0] < o[1] && o[0] < s[1])) return 'This overlaps another time.'
    return undefined
  })
}

/* ---- the time editor used for supply days and truck trips ---- */
function Slots({ slots, onChange, label, max = 4 }: { slots: Win[]; onChange: (s: Win[]) => void; label: string; max?: number }) {
  const errs = slotErrors(slots)
  const set = (i: number, k: 0 | 1, v: string) => { if (!v) return; onChange(slots.map((s, j) => (j === i ? (k === 0 ? [toMin(v), s[1]] : [s[0], toMin(v)]) : s) as Win)) }
  const add = () => {
    const last = slots[slots.length - 1]
    const a = last ? Math.min(last[1] + 60, 22 * 60) : 6 * 60
    onChange([...slots, [a, Math.min(a + 180, 23 * 60 + 59)]])
  }
  return (
    <div className="adm-sch__slots">
      {slots.length === 0 && <p className="adm-sch__none">No time set</p>}
      {slots.map((s, i) => (
        <div key={i} className="adm-sch__slot" data-bad={errs[i] ? 'true' : undefined}>
          <div className="adm-sch__times">
            <input type="time" value={toStr(s[0])} onChange={(e) => set(i, 0, e.target.value)} aria-label={`${label} ${i + 1}, from`} />
            <span aria-hidden="true">to</span>
            <input type="time" value={toStr(s[1])} onChange={(e) => set(i, 1, e.target.value)} aria-label={`${label} ${i + 1}, until`} />
            <IconBtn danger icon="trash" label={`Remove ${label.toLowerCase()} ${i + 1}`} onClick={() => onChange(slots.filter((_, j) => j !== i))} />
          </div>
          {errs[i] && <p className="adm-field__err" role="alert">{errs[i]}</p>}
        </div>
      ))}
      {slots.length < max && <button type="button" className="adm-sch__add" onClick={add}><Icon name="plus" size={18} />Add time</button>}
    </div>
  )
}

/** The first supply window or truck trip from now on, in plain words, so the admin can see what residents will read. */
function nextText(supply: Supply, trips: Trip[]) {
  const now = Date.now()
  const day = (d: Date) => { const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate()).getTime()) / 864e5); return diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : DAYS.find((x) => x.d === d.getDay())!.l }
  const find = (get: (dow: number) => Win[]) => {
    for (let i = 0; i < 8; i++) {
      const d = new Date(now + i * 864e5)
      for (const w of [...get(d.getDay())].sort((a, b) => a[0] - b[0])) {
        const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, w[1]).getTime()
        if (end > now) return `${day(d)}, ${range(w)}`
      }
    }
    return null
  }
  return { supply: find((dow) => supply[dow] ?? []), truck: find((dow) => trips.filter((t) => t.dow.includes(dow)).flatMap((t) => t.slots)) }
}

/* ================= the page ================= */
export function Schedules({ who }: { who: string }) {
  const toast = useToast()
  const sorted = useMemo(() => [...BARANGAYS].sort((a, b) => a.name.localeCompare(b.name)), [])
  const [psgc, setPsgc] = useState(FOCUS_PSGC)
  const load = (p: string) => { const s = scheduleFor(p); return { supply: s.supply, trips: toTrips(s.ration), edited: s.edited, sample: s.fromSample, snap: JSON.stringify({ s: s.supply, t: fromTrips(toTrips(s.ration)) }) } }
  const [init, setInit] = useState(() => load(FOCUS_PSGC))
  const [supply, setSupply] = useState<Supply>(init.supply)
  const [trips, setTrips] = useState<Trip[]>(init.trips)
  const [tab, setTab] = useState<'supply' | 'trips'>('supply')
  const [tried, setTried] = useState(false)
  const [copy, setCopy] = useState<null | { from: string; supply: boolean; trips: boolean }>(null)
  const [confirm, setConfirm] = useState<null | { kind: 'reset' } | { kind: 'switch'; to: string } | { kind: 'trip'; id: string }>(null)

  const dirty = JSON.stringify({ s: supply, t: fromTrips(trips) }) !== init.snap
  const open = (p: string) => { const l = load(p); setPsgc(p); setInit(l); setSupply(l.supply); setTrips(l.trips); setTried(false); setConfirm(null) }
  const pick = (p: string) => { if (p === psgc) return; if (dirty) setConfirm({ kind: 'switch', to: p }); else open(p) }

  const supplyBad = DAYS.some(({ d }) => slotErrors(supply[d] ?? []).some(Boolean))
  const tripBad = (t: Trip) => t.dow.length === 0 || t.slots.length === 0 || slotErrors(t.slots).some(Boolean)
  const anyBad = supplyBad || trips.some(tripBad)
  const windows = DAYS.reduce((n, { d }) => n + (supply[d] ?? []).length, 0)
  const next = useMemo(() => nextText(supply, trips), [supply, trips])

  const save = () => {
    setTried(true)
    if (anyBad) { toast('bad', 'Fix the times marked in red first.'); return }
    try {
      saveSchedule(psgc, supply, fromTrips(trips), who)
      toast('ok', `${brgyName(psgc)} schedule saved. Residents see it the next time they open the app.`)
      open(psgc)
    } catch { toast('bad', 'The schedule could not be saved. Storage may be full or blocked.') }
  }
  // barangays that have something to copy: a saved schedule or a sample one
  const sources = useMemo(() => sorted.filter((b) => b.psgc !== psgc).filter((b) => { const s = scheduleFor(b.psgc); return s.ration.length > 0 || Object.values(s.supply).some((w) => w.length > 0) }), [sorted, psgc])
  const startCopy = () => setCopy({ from: sources[0]?.psgc ?? '', supply: true, trips: true })
  const doCopy = () => {
    if (!copy || !copy.from) return
    const s = scheduleFor(copy.from)
    if (copy.supply) setSupply(Object.fromEntries(DAYS.map(({ d }) => [d, (s.supply[d] ?? []).map((w) => [...w] as Win)])))
    if (copy.trips) setTrips(toTrips(s.ration))
    toast('ok', `Copied from ${brgyName(copy.from)}. Check it, then press Save schedule.`)
    setCopy(null)
  }
  const setDay = (d: number, w: Win[]) => setSupply((s) => ({ ...s, [d]: w }))
  const setTrip = (id: string, patch: Partial<Trip>) => setTrips((l) => l.map((t) => (t.id === id ? { ...t, ...patch } : t)))
  const status = init.edited ? <Badge tone="ok" icon="checkCircle">Edited here</Badge> : init.sample ? <Badge tone="none" icon="calendar">Sample schedule</Badge> : <Badge tone="warn" icon="alert">No schedule yet</Badge>

  return (
    <>
      <PageHead icon="calendar" title="Schedules" sub="Supply times and water-truck trips. Residents see them for their barangay, and HUTTIE reads them out." />

      <section className="adm-card adm-sch__pick" aria-label="Choose a barangay">
        <Field label="Barangay" icon="pin">{(p) => <Select {...p} value={psgc} onChange={(e) => pick(e.target.value)}>{sorted.map((b) => <option key={b.psgc} value={b.psgc}>{b.name}{savedSchedule(b.psgc) ? ' · edited' : ''}</option>)}</Select>}</Field>
        <div className="adm-sch__state">{status}<Btn variant="secondary" icon="copy" disabled={sources.length === 0} onClick={startCopy}>Copy from another barangay</Btn>{init.edited && <Btn variant="secondary" icon="refresh" onClick={() => setConfirm({ kind: 'reset' })}>Back to sample</Btn>}</div>
      </section>

      <div className="adm-sch__tabs adm-tabs" role="group" aria-label="Schedule type">
        <button aria-pressed={tab === 'supply'} onClick={() => setTab('supply')}><Icon name="drop" size={18} />Supply windows<span>{windows}</span></button>
        <button aria-pressed={tab === 'trips'} onClick={() => setTab('trips')}><Icon name="tanker" size={18} />Truck trips<span>{trips.length}</span></button>
      </div>

      <div className="adm-sch__layout">
        <div className="adm-sch__main">
          {tab === 'supply' ? (
            <>
              <div className="adm-sch__bar">
                <p className="adm-muted">When the taps run. Add one or more times for each day.</p>
                <Btn variant="secondary" icon="copy" onClick={() => setSupply((s) => Object.fromEntries(DAYS.map(({ d }) => [d, (s[1] ?? []).map((w) => [...w] as Win)])))}>Copy Monday to every day</Btn>
              </div>
              <ul className="adm-sch__days">
                {DAYS.map(({ d, l }) => {
                  const list = supply[d] ?? []
                  return (
                    <li key={d} className="adm-sch__day">
                      <div className="adm-sch__dayhead"><Tile icon="calendar" size="sm" /><h3>{l}</h3><span className="adm-sch__count">{list.length === 0 ? 'Off' : `${list.length} ${list.length === 1 ? 'time' : 'times'}`}</span></div>
                      <Slots slots={list} onChange={(w) => setDay(d, w)} label={`${l} time`} />
                    </li>
                  )
                })}
              </ul>
            </>
          ) : (
            <>
              <div className="adm-sch__bar">
                <p className="adm-muted">Where and when the water truck comes. Each trip can have its own days, times and stops.</p>
                <Btn variant="primary" icon="plus" onClick={() => setTrips((l) => [...l, { id: rid(), group: '', dow: [1], slots: [[360, 540]], stops: '', note: '' }])}>Add truck trip</Btn>
              </div>
              {trips.length === 0 ? (
                <div className="adm-empty"><Tile icon="tanker" size="lg" /><h3>No truck trips</h3><p>Add a trip so residents know when the truck comes to this barangay.</p><Btn variant="primary" icon="plus" onClick={() => setTrips([{ id: rid(), group: '', dow: [1], slots: [[360, 540]], stops: '', note: '' }])}>Add truck trip</Btn></div>
              ) : (
                <ul className="adm-sch__trips">
                  {trips.map((t, n) => (
                    <li key={t.id} className="adm-sch__trip">
                      <div className="adm-sch__triphead"><Tile icon="tanker" size="sm" /><h3>{t.group.trim() || `Trip ${n + 1}`}</h3><IconBtn danger icon="trash" label={`Delete trip ${n + 1}`} onClick={() => setConfirm({ kind: 'trip', id: t.id })} /></div>
                      <Field label="Who it serves" icon="user" hint="For example Puroks 1–3 or Priority refill. Optional.">{(p) => <input {...p} value={t.group} maxLength={60} onChange={(e) => setTrip(t.id, { group: e.target.value })} />}</Field>
                      <fieldset className="adm-fieldset">
                        <legend className="adm-field__label"><Icon name="calendar" size={18} />Days</legend>
                        <div className="adm-sch__dow">
                          {DAYS.map(({ d, s, l }) => <button key={d} type="button" aria-pressed={t.dow.includes(d)} aria-label={l} onClick={() => setTrip(t.id, { dow: t.dow.includes(d) ? t.dow.filter((x) => x !== d) : [...t.dow, d] })}>{s}</button>)}
                        </div>
                        {tried && t.dow.length === 0 && <p className="adm-field__err" role="alert">Choose at least one day.</p>}
                      </fieldset>
                      <fieldset className="adm-fieldset">
                        <legend className="adm-field__label"><Icon name="clock" size={18} />Times</legend>
                        <Slots slots={t.slots} onChange={(s) => setTrip(t.id, { slots: s })} label="Trip time" max={3} />
                        {tried && t.slots.length === 0 && <p className="adm-field__err" role="alert">Add at least one time.</p>}
                      </fieldset>
                      <Field label="Stops, one per line" icon="pin" hint="Where the truck waits. Optional.">{(p) => <textarea {...p} rows={3} value={t.stops} maxLength={400} onChange={(e) => setTrip(t.id, { stops: e.target.value })} />}</Field>
                      <Field label="Note" icon="info" hint="Who can refill, or what to bring. Optional.">{(p) => <input {...p} value={t.note} maxLength={160} onChange={(e) => setTrip(t.id, { note: e.target.value })} />}</Field>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>

        <aside className="adm-card adm-sch__preview" aria-label="What residents will see">
          <div className="adm-card__head"><h2><Tile icon="eye" size="sm" />What residents will see</h2></div>
          <dl>
            <div><dt><Icon name="drop" size={16} />Next supply window</dt><dd>{next.supply ?? 'None set'}</dd></div>
            <div><dt><Icon name="tanker" size={16} />Next truck trip</dt><dd>{next.truck ?? 'None set'}</dd></div>
            <div><dt><Icon name="pin" size={16} />Barangay</dt><dd>{brgyName(psgc)}</dd></div>
          </dl>
          {init.edited && savedSchedule(psgc) && <p className="adm-muted adm-tiny">Last saved by {savedSchedule(psgc)!.by}, {new Date(savedSchedule(psgc)!.updatedAt).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })}.</p>}
        </aside>
      </div>

      <div className="adm-sch__save" data-dirty={dirty ? 'true' : undefined} role="region" aria-label="Save changes">
        <p>{dirty ? (anyBad ? 'Some times need fixing.' : 'You have unsaved changes.') : 'No unsaved changes.'}</p>
        <div className="adm-sch__saveacts">
          <Btn variant="secondary" disabled={!dirty} onClick={() => open(psgc)}>Discard</Btn>
          <Btn variant="primary" disabled={!dirty} onClick={save}>Save schedule</Btn>
        </div>
      </div>

      {copy && (
        <Panel kind="dialog" title="Copy a schedule" onClose={() => setCopy(null)} footer={<><Btn variant="secondary" onClick={() => setCopy(null)}>Cancel</Btn><Btn variant="primary" icon="copy" disabled={!copy.from || (!copy.supply && !copy.trips)} onClick={doCopy}>Copy to {brgyName(psgc)}</Btn></>}>
          <div className="adm-form">
            <Field label="Copy from" icon="pin" hint="The copy replaces what is on this page. Nothing changes for residents until you save.">{(p) => <Select {...p} value={copy.from} onChange={(e) => setCopy({ ...copy, from: e.target.value })}>{sources.map((b) => <option key={b.psgc} value={b.psgc}>{b.name}{savedSchedule(b.psgc) ? ' · edited' : ''}</option>)}</Select>}</Field>
            <fieldset className="adm-fieldset">
              <legend className="adm-field__label"><Icon name="check" size={18} />What to copy</legend>
              <label className={`adm-areaopt${copy.supply ? ' is-on' : ''}`}><input type="checkbox" checked={copy.supply} onChange={(e) => setCopy({ ...copy, supply: e.target.checked })} /><span className="adm-areaopt__box" aria-hidden="true"><Icon name="check" size={14} /></span><span><b>Supply windows</b><small>The times the taps run each day</small></span></label>
              <label className={`adm-areaopt${copy.trips ? ' is-on' : ''}`}><input type="checkbox" checked={copy.trips} onChange={(e) => setCopy({ ...copy, trips: e.target.checked })} /><span className="adm-areaopt__box" aria-hidden="true"><Icon name="check" size={14} /></span><span><b>Truck trips</b><small>Days, times and stops of the water truck</small></span></label>
            </fieldset>
          </div>
        </Panel>
      )}
      {confirm?.kind === 'reset' && <Confirm title="Go back to the sample schedule?" confirm="Go back" danger onClose={() => setConfirm(null)} onConfirm={() => { resetSchedule(psgc, who); toast('ok', `${brgyName(psgc)} is back on the sample schedule.`); open(psgc) }} body={<p>The schedule you saved for {brgyName(psgc)} is removed. Residents see the sample schedule again.</p>} />}
      {confirm?.kind === 'switch' && <Confirm title="Discard your changes?" confirm="Discard and switch" danger onClose={() => setConfirm(null)} onConfirm={() => open(confirm.to)} body={<p>You changed the schedule for {brgyName(psgc)} and have not saved it. Switching to another barangay discards those changes.</p>} />}
      {confirm?.kind === 'trip' && <Confirm title="Delete this truck trip?" confirm="Delete trip" danger onClose={() => setConfirm(null)} onConfirm={() => { setTrips((l) => l.filter((t) => t.id !== confirm.id)); setConfirm(null) }} body={<p>The trip is removed from this schedule once you save.</p>} />}
    </>
  )
}
