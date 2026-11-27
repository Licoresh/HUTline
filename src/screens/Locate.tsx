import { useEffect, useMemo, useRef, useState } from 'react'
import { buildLocationRecord, validateLocation } from '../geo/validate'
import { bboxOf, ringCentroid } from '../geo/boundaries'
import { BARANGAYS } from '../data/sample'
import { CENTER } from '../geo/mapStyle'
import { gpsAccuracy, requestPosition, type GpsAccuracy, type GpsError } from '../geo/gps'
import type { SelectionMethod } from '../types'
import { nextStepFor, useApp } from '../state/store'
import { useDuplicateCheck } from './useDuplicate'
import { GISLocationPicker, LocationValidationPanel, type PanelState, type PickerHandle, type PickerMove } from '../components/geo'
import { PageHeader, Screen, useLayout } from '../components/Shell'
import { Banner, BottomSheet, Dialog, PrimaryButton, SearchField, SecondaryButton } from '../components/ui'
import { Icon } from '../components/icons'

export function Locate() {
  const { s, setDraft, replace, boundaries } = useApp()
  const checkDuplicate = useDuplicateCheck()
  const { layout } = useLayout()
  const d = s.draft
  const picker = useRef<PickerHandle>(null)
  const data = boundaries.data
  const [sel, setSel] = useState<{ lng: number; lat: number; method: SelectionMethod } | null>(d.location ? { lng: d.location.lng, lat: d.location.lat, method: d.location.method } : null)
  const [moving, setMoving] = useState(false)
  const [chosen, setChosen] = useState<string>()
  const [landmark, setLandmark] = useState(d.landmark)
  const [gps, setGps] = useState<{ accuracyM?: number; level?: GpsAccuracy; error?: GpsError }>()
  const [ask, setAsk] = useState(false)
  const [locating, setLocating] = useState(false)
  const [failed, setFailed] = useState(false)
  const fitted = useRef(false)
  const lastValid = useRef<{ lng: number; lat: number }>(d.location ? { lng: d.location.lng, lat: d.location.lat } : { lng: CENTER[0], lat: CENTER[1] })
  const [notice, setNotice] = useState<string>()
  const [searching, setSearching] = useState(false)
  const [q, setQ] = useState('')
  const noticeTimer = useRef(0)
  const warn = () => { setNotice('That spot is outside Iligan City, so the pin can’t go there.'); window.clearTimeout(noticeTimer.current); noticeTimer.current = window.setTimeout(() => setNotice(undefined), 2800) }
  const insideCity = (lng: number, lat: number) => !data || validateLocation(lng, lat, data).status !== 'outside_city'

  const start = useMemo(() => (d.location ? { lng: d.location.lng, lat: d.location.lat, zoom: 17 } : null), []) // eslint-disable-line react-hooks/exhaustive-deps

  // Conversation hand-off: orient the map around the suggested barangay without placing a pin.
  useEffect(() => {
    if (fitted.current || !data || d.location || !d.suggestedBarangay) return
    const f = data.barangays.find((b) => b.properties.psgc === d.suggestedBarangay)
    if (f) { fitted.current = true; picker.current?.fitBounds(bboxOf(f)) }
  }, [data, d.location, d.suggestedBarangay])

  const result = useMemo(() => (sel && data ? validateLocation(sel.lng, sel.lat, data) : null), [sel, data])
  useEffect(() => { setChosen(undefined) }, [sel?.lng, sel?.lat])

  let panel: PanelState
  if (boundaries.status === 'loading') panel = { kind: 'loading-data' }
  else if (boundaries.status === 'error') panel = { kind: 'data-error', message: boundaries.error ?? '' }
  else if (!sel) panel = { kind: 'idle' }
  else if (moving) panel = { kind: 'checking' }
  else if (!result || result.status === 'data_unavailable') panel = { kind: 'data-error', message: '' }
  else if (result.status === 'valid') panel = { kind: 'valid', barangay: result.barangay }
  else if (result.status === 'ambiguous') panel = { kind: 'ambiguous', candidates: result.candidates }
  else if (result.status === 'outside_city') panel = { kind: 'outside' }
  else if (result.status === 'unmatched') panel = { kind: 'unmatched' }
  else panel = { kind: 'invalid' }

  const hlKey = !moving && result?.status === 'valid' ? result.barangay.psgc : !moving && result?.status === 'ambiguous' ? result.candidates.map((c) => c.psgc).join(',') : ''
  const highlight = useMemo(() => (hlKey ? hlKey.split(',') : []), [hlKey])
  const canConfirm = panel.kind === 'valid' || (panel.kind === 'ambiguous' && !!chosen)
  const pickedName = panel.kind === 'valid' ? panel.barangay.name : panel.kind === 'ambiguous' ? panel.candidates.find((c) => c.psgc === chosen)?.name : undefined
  const tag = panel.kind === 'valid' ? { text: panel.barangay.name, tone: 'ok' as const } : panel.kind === 'ambiguous' ? { text: 'Near a barangay edge', tone: 'warn' as const } : panel.kind === 'unmatched' ? { text: 'No barangay here', tone: 'bad' as const } : panel.kind === 'checking' ? { text: 'Checking…', tone: 'none' as const } : undefined

  const onMove = (m: PickerMove) => {
    setMoving(false)
    if (!insideCity(m.lng, m.lat)) { warn(); picker.current?.flyTo(lastValid.current.lng, lastValid.current.lat, 'map-pan'); return } // never rest a pin outside Iligan
    lastValid.current = { lng: m.lng, lat: m.lat }
    if (m.touched || sel) setSel({ lng: m.lng, lat: m.lat, method: m.method })
  }
  const jumpTo = (psgc: string) => {
    const f = data?.barangays.find((b) => b.properties.psgc === psgc)
    setSearching(false); setQ('')
    if (f) { const [lng, lat] = ringCentroid(f); picker.current?.flyTo(lng, lat, 'map-tap', 15.5) }
  }

  const locateMe = async () => {
    setAsk(false); setLocating(true); setGps(undefined)
    try {
      const fix = await requestPosition()
      setGps({ accuracyM: fix.accuracyM, level: gpsAccuracy(fix.accuracyM) })
      picker.current?.flyTo(fix.lng, fix.lat, 'gps', fix.accuracyM > 100 ? 16 : 17)
    } catch (e) { setGps({ error: e as GpsError }) }
    setLocating(false)
  }

  const confirm = () => {
    if (!sel) return
    const r = buildLocationRecord({ lng: sel.lng, lat: sel.lat, method: sel.method, gpsAccuracyM: sel.method === 'gps' ? gps?.accuracyM : undefined, clarifiedPsgc: chosen }, data)
    if (!r.ok) return setFailed(true)
    const next = { ...d, location: r.record, landmark }
    setDraft({ location: r.record, landmark })
    // already covered by a notice or an open report? Say so now, before a video is recorded.
    if (checkDuplicate(next)) return replace({ name: 'report', step: 'duplicate' })
    replace(nextStepFor(next))
  }

  return (
    <Screen
      variant="full" scroll={false}
      header={<PageHeader title="Select problem location" sub="Step 3 of 5 · put the pin on the problem" back small />}
      footer={<PrimaryButton block icon="check" disabled={!canConfirm} onClick={confirm}>{pickedName ? `Confirm location · ${pickedName}` : 'Confirm location'}</PrimaryButton>}
    >
      <div className={layout === 'expanded' ? 'locate locate--split' : 'locate'}>
        <GISLocationPicker
          ref={picker} data={data} highlight={highlight} start={start} locating={locating}
          onMoving={() => setMoving(true)} onMove={onMove} onLocateMe={() => setAsk(true)} onBasemap={() => undefined}
          canPin={insideCity} onBlocked={warn} onSearch={() => setSearching(true)} tag={tag} hint={!sel} notice={notice}
        />
        <div className="locate__panel">
          {failed && <div style={{ marginBottom: 'var(--s-3)' }}><Banner tone="bad" role="alert">That location can’t be confirmed. Move the pin and try again.</Banner></div>}
          <LocationValidationPanel
            state={panel} method={sel?.method ?? 'map-pan'} gps={gps} chosen={chosen} onChoose={setChosen}
            landmark={landmark} onLandmark={setLandmark} onRetry={boundaries.retry} onLocateMe={() => setAsk(true)} locating={locating}
            tech={sel && data ? { lng: sel.lng, lat: sel.lat, version: data.datasetVersion, limits: data.limitations } : null}
          />
        </div>
      </div>
      {searching && (
        <BottomSheet title="Jump to a barangay" onClose={() => setSearching(false)}>
          <div className="stack-3">
            <SearchField label="Search barangays" placeholder="For example Tibanga" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" data-autofocus />
            <ul className="list" style={{ maxHeight: '46vh', overflowY: 'auto' }}>
              {BARANGAYS.filter((b) => !q.trim() || b.name.toLowerCase().includes(q.trim().toLowerCase()) || b.aliases.some((a) => a.includes(q.trim().toLowerCase()))).map((b) => (
                <li key={b.psgc}><button className="item" onClick={() => jumpTo(b.psgc)}><span className="item__lead"><Icon name="pin" size={18} /></span><span className="item__body"><span className="item__title">{b.name}</span></span><Icon name="next" size={18} className="item__chev" /></button></li>
              ))}
            </ul>
          </div>
        </BottomSheet>
      )}
      {ask && (
        <Dialog
          title="Use your location?"
          onClose={() => setAsk(false)}
          actions={<><PrimaryButton onClick={() => void locateMe()}>Share once</PrimaryButton><SecondaryButton onClick={() => setAsk(false)}>Not now</SecondaryButton></>}
        >
          <p className="secondary">HUTline will ask your browser for your position one time, only to move the map near you. It does not track you or save your location unless you confirm a pin.</p>
          <p className="secondary">Remember: the pin marks the <b>problem</b>, which can be somewhere else, even if you’re outside Iligan City.</p>
        </Dialog>
      )}
    </Screen>
  )
}
