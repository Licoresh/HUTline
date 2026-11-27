import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from 'react'
import { AttributionControl, Map as MapLibreMap, type Map as MLMap } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { BoundaryData, SelectionMethod } from '../types'
import type { Candidate } from '../geo/validate'
import type { GpsAccuracy, GpsError } from '../geo/gps'
import { bboxOf, type BBox } from '../geo/boundaries'
import { CENTER, MAX_BOUNDS, PERF_OPTIONS, addBoundaryLayers, basemapStyle, fallbackStyle, setHighlight } from '../geo/mapStyle'
import { HutPin, Icon, type IconName } from './icons'
import { Banner, Choice, SecondaryButton, TextField } from './ui'
import { useApp } from '../state/store'
/** MapLibre opens the credits expanded; keep them behind the (i) button until it is tapped. */
const collapseCredits = (m: MLMap) => {
  const box = () => m.getContainer().querySelector<HTMLElement>('.maplibregl-ctrl-attrib')
  let tapped = false
  const hide = () => { const b = box(); if (!tapped && b?.classList.contains('maplibregl-compact-show')) b.classList.remove('maplibregl-compact-show') } // contains() first: remove() rewrites the attribute even when nothing changes, which would re-trigger the observer forever
  hide()
  // MapLibre re-opens the box whenever the map style or its sources change, so keep closing it until the person taps (i).
  const el = box()
  if (el) {
    el.addEventListener('pointerdown', (e) => { if ((e.target as HTMLElement).closest('.maplibregl-ctrl-attrib-button')) tapped = true })
    new MutationObserver(hide).observe(el, { attributes: true, attributeFilter: ['class'] })
  }
  m.once('load', hide)
}


/* ---------------- GISLocationPicker ---------------- */
export interface PickerMove { lng: number; lat: number; method: SelectionMethod; touched: boolean }
export interface PickerHandle {
  flyTo: (lng: number, lat: number, method: SelectionMethod, zoom?: number) => void
  fitBounds: (b: BBox) => void
}
interface PickerProps {
  data: BoundaryData | null
  highlight: string[]
  start: { lng: number; lat: number; zoom: number } | { bbox: BBox } | null
  onMoving: () => void
  onMove: (m: PickerMove) => void
  onLocateMe: () => void
  locating?: boolean
  onBasemap: (ok: boolean) => void
  canPin?: (lng: number, lat: number) => boolean
  onBlocked?: () => void
  onSearch?: () => void
  tag?: { text: string; tone: 'ok' | 'warn' | 'bad' | 'none' }
  hint?: boolean
  notice?: string
}

const Ctl = ({ icon, label, onClick, pressed, disabled }: { icon: IconName; label: string; onClick: () => void; pressed?: boolean; disabled?: boolean }) => (
  <button type="button" className="mapBtn" onClick={onClick} aria-label={label} aria-pressed={pressed} disabled={disabled}><Icon name={icon} size={22} /></button>
)

const STEP_M = 25
export const GISLocationPicker = forwardRef<PickerHandle, PickerProps>(function GISLocationPicker({ data, highlight, start, onMoving, onMove, onLocateMe, locating, onBasemap, canPin, onBlocked, onSearch, tag, hint, notice }, ref) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<MLMap | undefined>(undefined)
  const pending = useRef<SelectionMethod | undefined>(undefined)
  const dataRef = useRef(data)
  const cb = useRef({ onMoving, onMove, onBasemap, canPin, onBlocked })
  const [ready, setReady] = useState(false)
  const [tileError, setTileError] = useState(false)
  const [dragging, setDragging] = useState(false)
  const dragRef = useRef(false)
  const [pad, setPad] = useState(false)
  const { theme } = useApp()
  const themeRef = useRef(theme)
  themeRef.current = theme
  dataRef.current = data
  cb.current = { onMoving, onMove, onBasemap, canPin, onBlocked }

  const styleOk = useRef(false)
  /** Lock the camera to Iligan: no panning away, and zoom-out stops at the full-city view for this viewport size. */
  const lock = () => {
    const m = map.current
    const d = dataRef.current
    if (!m || !d || dragRef.current) return
    const w = m.getCanvas().clientWidth, h = m.getCanvas().clientHeight
    if (!w || !h) return
    const bb = bboxOf(d.city)
    const cam = m.cameraForBounds([[bb[0], bb[1]], [bb[2], bb[3]]], { padding: 12 })
    if (!cam?.zoom) return
    const world = 512 * Math.pow(2, cam.zoom)
    const cx = (bb[0] + bb[2]) / 2, cy = (bb[1] + bb[3]) / 2
    const lngSpan = (w / world) * 360, latSpan = (h / world) * 360 * Math.cos((cy * Math.PI) / 180)
    const hx = (Math.max(lngSpan, bb[2] - bb[0]) / 2) * 1.1, hy = (Math.max(latSpan, bb[3] - bb[1]) / 2) * 1.1
    m.setMaxBounds([[cx - hx, cy - hy], [cx + hx, cy + hy]])
    m.setMinZoom(cam.zoom)
  }
  /** Adds boundary layers once both the style and the GeoJSON are ready, in either order. */
  const attach = () => {
    const m = map.current
    const d = dataRef.current
    if (!m || !d || !styleOk.current || m.getSource('city')) return
    addBoundaryLayers(m, d, themeRef.current)
    lock()
    setReady(true)
  }

  const applyStyle = async () => {
    const m = map.current
    if (!m) return
    const { style, ok } = await basemapStyle(themeRef.current)
    cb.current.onBasemap(ok)
    setTileError(!ok)
    setReady(false)
    styleOk.current = false
    m.setStyle(style)
  }

  useEffect(() => {
    if (!el.current || map.current) return
    const m = new MapLibreMap({
      container: el.current,
      style: fallbackStyle(themeRef.current), ...PERF_OPTIONS,
      center: start && 'lng' in start ? [start.lng, start.lat] : CENTER, zoom: start && 'zoom' in start ? start.zoom : 12,
      minZoom: 9, maxZoom: 19, maxBounds: MAX_BOUNDS, dragRotate: false, pitchWithRotate: false, attributionControl: false,
      dragPan: { linearity: 0.25, deceleration: 3000, maxSpeed: 1800 }, touchPitch: false,
    })
    m.touchZoomRotate.disableRotation()
    m.addControl(new AttributionControl({ compact: true }), 'bottom-left')
    collapseCredits(m)
    if (start && 'bbox' in start) m.fitBounds(start.bbox as [number, number, number, number], { padding: 40, animate: false, maxZoom: 15 })
    m.on('style.load', () => { styleOk.current = true; attach() })
    m.on('movestart', () => { dragRef.current = true; setDragging(true); cb.current.onMoving() })
    m.on('moveend', (e) => {
      dragRef.current = false
      setDragging(false)
      const c = m.getCenter()
      const method = pending.current ?? 'map-pan'
      const touched = !!(e as { originalEvent?: unknown }).originalEvent || !!pending.current
      pending.current = undefined
      cb.current.onMove({ lng: c.lng, lat: c.lat, method, touched })
    })
    m.on('click', (e) => {
      if (cb.current.canPin && !cb.current.canPin(e.lngLat.lng, e.lngLat.lat)) { cb.current.onBlocked?.(); return }
      pending.current = 'map-tap'
      m.easeTo({ center: e.lngLat, duration: 350 })
    })
    m.on('error', (e) => {
      const msg = String((e as unknown as { error?: { message?: string } }).error?.message ?? '')
      if ((e as { sourceId?: string }).sourceId === 'openmaptiles' || /fetch|network|load failed/i.test(msg)) setTileError(true)
    })
    m.on('sourcedata', (e) => { if ((e as { sourceId?: string }).sourceId === 'openmaptiles' && (e as { isSourceLoaded?: boolean }).isSourceLoaded) setTileError(false) })
    map.current = m
    if (import.meta.env.DEV) (window as unknown as { __map?: MLMap }).__map = m
    void applyStyle()
    const ro = new ResizeObserver(() => { m.resize(); lock() })
    ro.observe(el.current)
    return () => { ro.disconnect(); m.remove(); map.current = undefined; setReady(false) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { if (map.current && styleOk.current) void applyStyle() }, [theme]) // eslint-disable-line react-hooks/exhaustive-deps

  // Boundary data may arrive (or be retried) before or after the style finishes loading.
  useEffect(() => { attach() }, [data]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ready && map.current) setHighlight(map.current, highlight) }, [ready, highlight])
  useImperativeHandle(ref, () => ({
    flyTo: (lng, lat, method, zoom) => { pending.current = method; map.current?.easeTo({ center: [lng, lat], zoom: zoom ?? Math.max(map.current.getZoom(), 16), duration: 700 }) },
    fitBounds: (b) => map.current?.fitBounds(b as [number, number, number, number], { padding: 40, maxZoom: 15, duration: 600 }),
  }))

  const nudge = (dx: number, dy: number) => {
    const m = map.current
    if (!m) return
    const c = m.getCenter()
    const dLat = (dy * STEP_M) / 111320
    const dLng = (dx * STEP_M) / (111320 * Math.cos((c.lat * Math.PI) / 180))
    pending.current = 'nudge'
    m.easeTo({ center: [c.lng + dLng, c.lat + dLat], zoom: Math.max(m.getZoom(), 17), duration: 250 })
  }
  const recenter = () => {
    const m = map.current
    if (m && data) m.fitBounds(bboxOf(data.city) as [number, number, number, number], { padding: 24, duration: 700 })
  }

  return (
    <div className="picker">
      <div className="picker__map" ref={el} aria-label="Map of Iligan City. Drag to move the pin, tap a spot to place it, or use the arrow controls." />
      {tag && <div className={`picker__tag picker__tag--${tag.tone}`} data-lift={dragging} role="status">{tag.text}</div>}
      <div className="picker__pin" data-lift={dragging} aria-hidden="true"><HutPin size={44} /></div>
      <span className="picker__dot" data-lift={dragging} aria-hidden="true" />
      {onSearch && <button className="picker__search" onClick={onSearch}><Icon name="pin" size={18} />Search barangay</button>}
      <div className="picker__ctl">
        <div className="mapGroup">
          <Ctl icon="plus" label="Zoom in" onClick={() => map.current?.zoomIn()} />
          <Ctl icon="minus" label="Zoom out" onClick={() => map.current?.zoomOut()} />
        </div>
        <Ctl icon="locate" label={locating ? 'Finding your location' : 'Use my location'} onClick={onLocateMe} disabled={locating} />
        <Ctl icon="home" label="Show all of Iligan City" onClick={recenter} disabled={!data} />
        <Ctl icon="tune" label={pad ? 'Hide arrow controls' : 'Fine-tune with arrows'} pressed={pad} onClick={() => setPad((v) => !v)} />
      </div>
      {hint && !dragging && !notice && <p className="picker__hint">Drag the map. The pin stays in the middle.</p>}
      {notice && <p className="picker__toast" role="alert"><Icon name="alert" size={16} />{notice}</p>}
      {pad && (
        <div className="picker__pad" role="group" aria-label={`Move the pin ${STEP_M} metres`}>
          <button className="mapBtn up" aria-label="Move pin north" onClick={() => nudge(0, 1)}><Icon name="up" /></button>
          <button className="mapBtn left" aria-label="Move pin west" onClick={() => nudge(-1, 0)}><Icon name="left" /></button>
          <button className="mapBtn right" aria-label="Move pin east" onClick={() => nudge(1, 0)}><Icon name="right" /></button>
          <button className="mapBtn down" aria-label="Move pin south" onClick={() => nudge(0, -1)}><Icon name="down" /></button>
        </div>
      )}
      {tileError && (
        <div className="picker__warn" role="status">
          <Icon name="offline" size={16} />
          <span>Basemap didn’t load. Boundaries and the pin still work.</span>
          <button className="btn btn--tertiary btn--sm" onClick={() => void applyStyle()}>Retry</button>
        </div>
      )}
    </div>
  )
})

/* ---------------- MiniMap (read-only, report details) ---------------- */
export function MiniMap({ lng, lat }: { lng: number; lat: number }) {
  const el = useRef<HTMLDivElement>(null)
  const [ok, setOk] = useState(true)
  const { theme } = useApp()
  useEffect(() => {
    if (!el.current) return
    const m = new MapLibreMap({ container: el.current, style: fallbackStyle(theme), ...PERF_OPTIONS, center: [lng, lat], zoom: 15.5, interactive: false, attributionControl: false })
    m.addControl(new AttributionControl({ compact: true }), 'bottom-left')
    collapseCredits(m)
    let live = true
    void basemapStyle(theme).then(({ style, ok: o }) => { if (live) { setOk(o); m.setStyle(style) } })
    return () => { live = false; m.remove() }
  }, [lng, lat, theme])
  return (
    <div className="mini">
      <div className="mini__map" ref={el} role="img" aria-label="Map showing the reported location" />
      <div className="picker__pin" aria-hidden="true"><HutPin size={32} /></div>
      {!ok && <p className="picker__warn" role="status">Basemap unavailable offline</p>}
    </div>
  )
}

/* ---------------- LocationValidationPanel ---------------- */
export type PanelState =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'loading-data' }
  | { kind: 'data-error'; message: string }
  | { kind: 'valid'; barangay: Candidate }
  | { kind: 'ambiguous'; candidates: Candidate[] }
  | { kind: 'outside' }
  | { kind: 'unmatched' }
  | { kind: 'invalid' }

interface PanelProps {
  state: PanelState
  method: SelectionMethod
  gps?: { accuracyM?: number; level?: GpsAccuracy; error?: GpsError }
  chosen?: string
  onChoose: (psgc: string) => void
  landmark: string
  onLandmark: (v: string) => void
  onRetry: () => void
  tech: { lng: number; lat: number; version: string; limits: string[] } | null
  note?: ReactNode
  onLocateMe?: () => void
  locating?: boolean
}

export const OUTSIDE_MESSAGE = 'This location is outside Iligan City. Please move the pin to a location within the city.'
const GPS_ERR: Record<GpsError, string> = {
  denied: 'Location permission was denied. Move the map to place the pin yourself.',
  unavailable: 'Your location couldn’t be found. Move the map to place the pin yourself.',
  timeout: 'Finding your location took too long. Move the map to place the pin yourself.',
  unsupported: 'This device can’t share its location. Move the map to place the pin yourself.',
}

export function LocationValidationPanel({ state, method, gps, chosen, onChoose, landmark, onLandmark, onRetry, tech, note, onLocateMe, locating }: PanelProps) {
  const head = (eyebrow: string, icon: IconName, title: string, tone: 'ok' | 'warn' | 'bad' | 'none') => (
    <div className="lvp__head" data-tone={tone}>
      <span className="lvp__icon"><Icon name={icon} size={20} /></span>
      <div><p className="lvp__eyebrow">{eyebrow}</p><h2 className="lvp__title">{title}</h2></div>
    </div>
  )
  let body: ReactNode
  switch (state.kind) {
    case 'idle': body = <>{head('Place the pin', 'pin', 'Move the map under the pin', 'none')}<p className="secondary">Drag the map or tap a spot. The pin marks the problem, not where you are.</p></>; break
    case 'checking': body = <div className="lvp__head" data-tone="none" role="status"><span className="spinner" /><div><p className="lvp__eyebrow">Checking</p><h2 className="lvp__title">Checking location…</h2></div></div>; break
    case 'loading-data': body = <div className="lvp__head" data-tone="none" role="status"><span className="spinner" /><div><p className="lvp__eyebrow">Loading</p><h2 className="lvp__title">Loading city boundaries…</h2></div></div>; break
    case 'data-error': body = (
      <div className="stack-3" role="alert">
        {head('Can’t validate yet', 'alert', 'Boundary data didn’t load', 'bad')}
        <p className="secondary">Reports must be checked against the Iligan City boundary, so submitting is paused. Your draft is saved. {state.message}</p>
        <SecondaryButton icon="refresh" onClick={onRetry}>Retry loading boundaries</SecondaryButton>
      </div>
    ); break
    case 'valid': body = (
      <div className="stack-3">
        {head('Inside Iligan City', 'checkCircle', `${state.barangay.name}, Iligan City`, 'ok')}
        {method === 'gps' && gps?.accuracyM !== undefined && <p className={`secondary${gps.level === 'poor' ? ' lvp__warn' : ''}`}>GPS accuracy about {gps.accuracyM} m{gps.level === 'poor' ? '. That is rough: move the map to fine-tune the pin.' : '.'}</p>}
        <TextField label="Nearby landmark" optional placeholder="For example, beside the covered court" value={landmark} onChange={(e) => onLandmark(e.target.value)} maxLength={80} />
      </div>
    ); break
    case 'ambiguous': body = (
      <div className="stack-3">
        {head('Near a barangay boundary', 'info', 'Which barangay is this in?', 'warn')}
        <p className="secondary">The pin is right next to a barangay line, so HUTline won’t guess. Choose the barangay that matches the problem spot.</p>
        <div className="choices" role="radiogroup" aria-label="Barangay">
          {state.candidates.map((c) => <Choice key={c.psgc} checked={chosen === c.psgc} onSelect={() => onChoose(c.psgc)} label={c.name} hint={c.relation === 'inside' ? 'Pin is inside this boundary' : `About ${c.distanceM} m outside this boundary`} />)}
        </div>
        {chosen && <TextField label="Nearby landmark" optional placeholder="For example, beside the covered court" value={landmark} onChange={(e) => onLandmark(e.target.value)} maxLength={80} />}
      </div>
    ); break
    case 'outside': body = <div className="stack-3" role="alert">{head('Outside Iligan City', 'alert', 'Can’t report this spot', 'bad')}<p className="lvp__msg">{OUTSIDE_MESSAGE}</p></div>; break
    case 'unmatched': body = (
      <div className="stack-3" role="alert">
        {head('Barangay not matched', 'alert', 'No barangay boundary here', 'warn')}
        <p className="secondary">This spot is within Iligan City limits, but no barangay boundary covers it (for example open water). HUTline won’t assign the nearest barangay. Move the pin onto land nearby.</p>
      </div>
    ); break
    case 'invalid': body = <div className="stack-3" role="alert">{head('Invalid position', 'alert', 'That position isn’t valid', 'bad')}<p className="secondary">Move the map and try again.</p></div>; break
  }
  return (
    <section className="lvp" aria-label="Location check" aria-live="polite">
      {gps?.error && state.kind !== 'valid' && <div style={{ marginBottom: 'var(--s-3)' }}><Banner tone="warn" icon="info">{GPS_ERR[gps.error]}</Banner></div>}
      {gps?.error && state.kind === 'valid' && <div style={{ marginBottom: 'var(--s-3)' }}><Banner tone="info" icon="info">{GPS_ERR[gps.error]}</Banner></div>}
      {body}
      {onLocateMe && state.kind !== 'checking' && <div style={{ marginTop: 'var(--s-3)' }}><SecondaryButton icon="locate" small onClick={onLocateMe} disabled={locating}>{locating ? 'Finding your location…' : 'Use my current location'}</SecondaryButton></div>}
      {note}
      {tech && (
        <details className="lvp__tech">
          <summary>Technical details</summary>
          <p className="meta num">Longitude {tech.lng.toFixed(5)}, latitude {tech.lat.toFixed(5)} (WGS84). Boundary data {tech.version}. Stored privately with your report; never shown publicly.</p>
          <ul className="meta">{tech.limits.map((l) => <li key={l}>{l}</li>)}</ul>
        </details>
      )}
    </section>
  )
}

