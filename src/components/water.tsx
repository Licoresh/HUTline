import { useEffect, useId, useRef } from 'react'
import type { Lang, ServiceState } from '../types'
import { SOURCE_LABEL, brgyName, hasSchedule, nextRationTrip, serviceFor, supplyOutage, windowState, windowsOn } from '../data/sample'
import { fmtDuration, fmtTime, relDayTime, relDayTimeMid } from '../lib/time'
import { Icon, RationTruck, type IconName } from './icons'
import { SourceInformation, StatusIndicator, type Tone } from './ui'

interface Copy { tone: Tone; icon: IconName; chip: string; headline: string; detail: string }
const TONE: Record<ServiceState, Pick<Copy, 'tone' | 'icon' | 'chip'>> = {
  interruption: { tone: 'bad', icon: 'alert', chip: 'Active interruption notice' },
  planned: { tone: 'warn', icon: 'wrench', chip: 'Planned work in progress' },
  supply: { tone: 'ok', icon: 'drop', chip: 'Scheduled supply' },
  next: { tone: 'info', icon: 'clock', chip: 'Scheduled' },
  none: { tone: 'none', icon: 'info', chip: 'No data for this barangay' },
}

export function pulseCopy(psgc: string | undefined, now: number): Copy & { state: ServiceState; noticeId?: string; updatedAt?: string } {
  const s = serviceFor(psgc, now)
  const base = TONE[s.state]
  const upcoming = s.upcoming && s.state !== 'planned' ? ` Upcoming notice: ${relDayTimeMid(s.upcoming.startsAt, now)}.` : ''
  if (s.notice) {
    const n = s.notice
    const since = `Since ${relDayTimeMid(n.startsAt, now)}`
    const restore = n.restoreBy ? `The notice states the work window ends ${relDayTimeMid(n.restoreBy, now)}.` : 'No restoration time has been confirmed.'
    return { ...base, state: s.state, noticeId: n.id, updatedAt: n.updatedAt, headline: s.state === 'planned' ? 'Planned work under way' : 'Water interruption', detail: `${since}. ${restore}${supplyOutage(psgc) ? ' Water trucks are serving every purok on a rotation.' : ''}${upcoming}` }
  }
  if (s.state === 'supply' && s.current) return { ...base, state: s.state, headline: 'Supply window open', detail: `Scheduled until ${fmtTime(s.current[1])}.${upcoming}` }
  if (s.state === 'next' && s.next) return { ...base, state: s.state, headline: 'Next supply window', detail: `${relDayTime(s.next[0], now)} to ${fmtTime(s.next[1])}.${upcoming}` }
  return { ...base, state: 'none', headline: 'No notice published', detail: `HUTline has no schedule or notice for ${psgc ? brgyName(psgc) : 'this area'} yet. That does not confirm your water is normal.${upcoming}` }
}

export function WaterPulse({ psgc, now, compact, lang: _lang }: { psgc?: string; now: number; compact?: boolean; lang?: Lang }) {
  const c = pulseCopy(psgc, now)
  return (
    <section className={`pulse pulse--${c.state}${compact ? ' pulse--compact' : ''}`} aria-label="Water service status">
      {compact ? <div className="pulse__rings" aria-hidden="true"><i /><i /><i /></div> : <WaterFx />}
      <p className="pulse__area">{psgc ? `${brgyName(psgc)}, Iligan City` : 'Choose your barangay'}</p>
      <h2 className="pulse__status">{c.headline}</h2>
      <p className="pulse__detail">{c.detail}</p>
      <div className="pulse__foot">
        <StatusIndicator tone={c.tone} icon={c.icon}>{c.chip}</StatusIndicator>
        <SourceInformation source={c.state === 'none' ? 'no published notice' : SOURCE_LABEL} updatedAt={c.updatedAt} now={now} />
      </div>
    </section>
  )
}

/**
 * Drops, impact cavities, crown rims and rebound jets share one water silhouette.
 * Short impact profiles resolve the splash; springs carry the smaller waves away.
 */
export function WaterFx() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    const reduced = document.documentElement.dataset.motion === 'reduced' // the app's own motion setting, like the rest of the interface
    const STEP = 1 / 120
    let W = 0, H = 0, N = 0, raf = 0, visible = true, last = 0, acc = 0, spawn = 0.3, clock = 0
    let h = new Float32Array(0), v = new Float32Array(0)
    const drops: { x: number; y: number; vy: number; r: number; born: number; contact?: number }[] = []
    const bits: { x: number; y: number; px: number; py: number; vx: number; vy: number; life: number; r: number }[] = []
    const rings: { x: number; y: number; age: number; power: number }[] = []
    const colour = () => getComputedStyle(cv).getPropertyValue('--water').trim() || '#2f9bff'
    let water = colour()
    const level = () => Math.max(12, Math.min(18, H * 0.07)) // resting water height
    const resize = () => {
      const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1)
      W = r.width; H = r.height
      cv.width = Math.max(1, Math.round(W * dpr)); cv.height = Math.max(1, Math.round(H * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      N = Math.max(24, Math.ceil(W / 1.5)); h = new Float32Array(N); v = new Float32Array(N)
      water = colour()
      if (reduced && W > 0) draw(0)
    }
    const ambient = (i: number, tm: number) => Math.sin(i * 0.1 + tm * 0.9) * 0.7 + Math.sin(i * 0.043 - tm * 0.6) * 0.9
    const surfaceY = (i: number, tm: number) => {
      const x = i * W / (N - 1)
      let y = H - level() - h[i] - ambient(i, tm)
      for (const impact of rings) {
        const t = impact.age, dx = x - impact.x
        const power = impact.power / 3.2
        // An open cavity flanked by two rising rims, all part of the filled water.
        const opening = Math.sin(Math.PI * Math.min(1, t / 0.30))
        const radius = 4 + Math.min(t / 0.30, 1) * 12
        const cavity = 14 * opening * Math.exp(-Math.pow(dx / (radius * 0.78), 2))
        const crown = 13 * opening * Math.exp(-Math.pow((Math.abs(dx) - radius) / 3.2, 2))
        // The cavity closes and throws a narrow, connected jet back upward.
        const rebound = t > 0.18 && t < 0.62 ? Math.sin(Math.PI * (t - 0.18) / 0.44) : 0
        y += power * (cavity - crown - 17 * rebound * Math.exp(-Math.pow(dx / 3.1, 2)))
      }
      return y
    }
    const idx = (x: number) => Math.max(1, Math.min(N - 2, Math.round((x / W) * (N - 1))))
    const hit = (x: number, r: number, speed: number, y: number) => {
      const i = idx(x), p = Math.min(3.2, 0.9 + speed * 0.004 + r * 0.25)
      // Push down at the point of contact, then let that depression travel outward.
      for (let k = -5; k <= 5; k++) if (i + k > 0 && i + k < N - 1) v[i + k] -= p * 0.28 * Math.exp(-(k * k) / 6)
      rings.push({ x, y, age: 0, power: p })
      for (let k = 0; k < 7; k++) {
        const s = k < 4 ? (k % 2 ? 1 : -1) : (Math.random() < 0.5 ? 1 : -1) // the crown goes out both sides
        bits.push({ x, y, px: x, py: y, vx: s * (22 + Math.random() * 45), vy: -(65 + Math.random() * 65), life: 1, r: 0.8 + Math.random() * 0.9 })
      }
    }
    const simulate = () => {
      clock += STEP
      // water: springs pulling the surface back to rest, then spreading each push to the neighbours (a travelling ripple)
      // A ripple travels outward and dies away; the water does not wobble as a whole (that looks like jelly), so there is almost no
      // pull back to rest, strong damping, and the ends soak the waves up.
      for (let i = 1; i < N - 1; i++) v[i] += 0.3 * (h[i - 1] + h[i + 1] - 2 * h[i]) - 0.0015 * h[i]
      for (let i = 1; i < N - 1; i++) { v[i] *= 0.985; h[i] += v[i] }
      const edge = Math.min(24, N >> 2)
      for (let k = 0; k < edge; k++) { const s = 0.9 + 0.1 * (k / edge); h[k] *= s; v[k] *= s; h[N - 1 - k] *= s; v[N - 1 - k] *= s }
      spawn -= STEP
      if (spawn <= 0 && !reduced) { drops.push({ x: 26 + Math.random() * Math.max(1, W - 52), y: -14, vy: 100 + Math.random() * 50, r: 3.2 + Math.random() * 1.5, born: clock }); spawn = 0.48 + Math.random() * 0.35 }
      for (let k = drops.length - 1; k >= 0; k--) {
        const d = drops[k]
        d.vy += 560 * STEP; d.y += d.vy * STEP
        const contactY = surfaceY(idx(d.x), clock)
        if (d.contact === undefined && d.y + d.r >= contactY) {
          d.contact = clock
          hit(d.x, d.r, d.vy, contactY)
        }
        // Keep the drop briefly as it enters the cavity; the water fill occludes it.
        if (d.contact !== undefined && clock - d.contact > 0.045) drops.splice(k, 1)
      }
      for (let k = bits.length - 1; k >= 0; k--) {
        const b = bits[k]
        b.px = b.x; b.py = b.y; b.vy += 460 * STEP; b.x += b.vx * STEP; b.y += b.vy * STEP; b.life -= STEP * 1.8
        if (b.life <= 0 || b.y > H - level() + 4) bits.splice(k, 1)
      }
      for (let k = rings.length - 1; k >= 0; k--) { rings[k].age += STEP; if (rings[k].age > 1.2) rings.splice(k, 1) }
    }
    const draw = (tm: number) => {
      ctx.clearRect(0, 0, W, H)
      const y0 = H - level()
      // drops: a streak that lengthens with speed and a teardrop that stretches as it falls; both in the water's colour
      for (const d of drops) {
        const fade = Math.min(1, (clock - d.born) * 3), len = Math.min(54, d.vy * 0.12), stretch = 1 + Math.min(0.6, d.vy / 900)
        const g = ctx.createLinearGradient(0, d.y - len, 0, d.y)
        g.addColorStop(0, water + '00'); g.addColorStop(1, water + 'aa')
        ctx.globalAlpha = fade; ctx.strokeStyle = g; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(d.x, d.y - len); ctx.lineTo(d.x, d.y - d.r); ctx.stroke()
        ctx.beginPath(); ctx.moveTo(d.x, d.y - d.r * 2.2 * stretch)
        ctx.quadraticCurveTo(d.x + d.r * 1.15, d.y - d.r * 0.3, d.x, d.y + d.r); ctx.quadraticCurveTo(d.x - d.r * 1.15, d.y - d.r * 0.3, d.x, d.y - d.r * 2.2 * stretch)
        const f = ctx.createRadialGradient(d.x - d.r * 0.35, d.y - d.r * 0.5, 0.5, d.x, d.y, d.r * 1.7)
        f.addColorStop(0, 'rgba(255,255,255,0.97)'); f.addColorStop(0.45, water + 'ee'); f.addColorStop(1, water + 'cc')
        ctx.fillStyle = f; ctx.fill(); ctx.globalAlpha = 1
      }
      const surf = () => {
        ctx.beginPath(); ctx.moveTo(0, H)
        for (let i = 0; i < N; i++) ctx.lineTo((i / (N - 1)) * W, surfaceY(i, tm))
        ctx.lineTo(W, H); ctx.closePath()
      }
      // A second flat fill would cover the cavity and make the surface look sealed.
      surf()
      const body = ctx.createLinearGradient(0, y0 - 10, 0, H)
      body.addColorStop(0, water + 'd0'); body.addColorStop(0.5, water + '99'); body.addColorStop(1, water + '66')
      ctx.fillStyle = body; ctx.fill()
      // the crest: brighter and thicker where the water is moving, so a landing drop lights up the surface
      ctx.lineCap = 'round'
      for (let i = 1; i < N; i++) {
        const move = Math.min(1, Math.abs(v[i]) * 1.4 + Math.abs(h[i]) * 0.25)
        ctx.strokeStyle = `rgba(235,250,255,${0.24 + move * 0.40})`; ctx.lineWidth = 0.8 + move * 0.5
        ctx.beginPath(); ctx.moveTo(((i - 1) / (N - 1)) * W, surfaceY(i - 1, tm)); ctx.lineTo((i / (N - 1)) * W, surfaceY(i, tm)); ctx.stroke()
      }
      for (const r of rings) {
        const p = r.age / 1.2
        ctx.strokeStyle = `rgba(255,255,255,${0.5 * (1 - p) * Math.min(1, r.power / 5)})`; ctx.lineWidth = 1.2
        // Rings stay on the water, outside the opening, rather than bridging it.
        if (r.age > 0.24) {
          ctx.beginPath(); ctx.ellipse(r.x, r.y + 3, 5 + p * 42, 1.3 + p * 4, 0, 0.05, Math.PI - 0.05); ctx.stroke()
        }
      }
      for (const b of bits) { // splash droplets with a short tail
        ctx.globalAlpha = Math.max(0, b.life) * 0.9; ctx.strokeStyle = '#fff'; ctx.lineWidth = b.r * 1.2; ctx.lineCap = 'round'
        ctx.beginPath(); ctx.moveTo(b.px - b.vx * 0.012, b.py - b.vy * 0.012); ctx.lineTo(b.x, b.y); ctx.stroke()
      }
      ctx.globalAlpha = 1
    }
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      if (!visible) { last = now; return }
      acc += Math.min(0.1, (now - last) / 1000 || 0.016); last = now
      let n = 0
      while (acc >= STEP && n++ < 12) { simulate(); acc -= STEP }
      draw(clock)
    }
    resize()
    const ro = new ResizeObserver(resize); ro.observe(cv)
    const io = new IntersectionObserver((e) => { visible = e[0]?.isIntersecting ?? true }); io.observe(cv)
    if (reduced) draw(0); else raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect() }
  }, [])
  return <canvas ref={ref} className="pulse__rain pulse__fx" aria-hidden="true" />
}

const pct = (d: Date) => ((d.getHours() * 60 + d.getMinutes()) / 1440) * 100

export function Waterline({ psgc, now }: { psgc?: string; now: number }) {
  const day = new Date(now)
  const wins = windowsOn(psgc, day)
  const notice = serviceFor(psgc, now).notice
  const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime()
  const cut = notice ? { a: Math.max(dayStart, new Date(notice.startsAt).getTime()), b: Math.min(dayStart + 86400000, notice.endsAt ? new Date(notice.endsAt).getTime() : dayStart + 86400000) } : null
  const label = `Today's supply windows: ${wins.length ? wins.map((w) => `${fmtTime(w[0])} to ${fmtTime(w[1])}`).join(' and ') : 'none published'}. ${notice ? 'An interruption notice is active.' : ''} Now ${fmtTime(now)}.`
  return (
    <div className="waterline">
      <div className="waterline__track" role="img" aria-label={label}>
        {wins.map(([a, b], i) => <span key={i} className="waterline__band" style={{ left: `${pct(a)}%`, width: `${pct(b) - pct(a)}%` }} />)}
        {cut && cut.b > cut.a && <span className="waterline__band waterline__band--cut" style={{ left: `${((cut.a - dayStart) / 86400000) * 100}%`, width: `${((cut.b - cut.a) / 86400000) * 100}%` }} />}
      </div>
      <span className="waterline__now" style={{ left: `${pct(day)}%` }} aria-hidden="true" />
      <div className="waterline__ticks" aria-hidden="true"><span>12 AM</span><span>6 AM</span><span>12 PM</span><span>6 PM</span><span>12 AM</span></div>
      <div className="waterline__legend">
        <span><i />Scheduled supply</span>
        {cut && <span><i className="cut" />Interruption notice</span>}
        <span className="num">Now {fmtTime(now)}</span>
      </div>
    </div>
  )
}

/** Bucket that fills as the supply window approaches (or drains as it closes). Water ripples and a drop falls in. */
export function WaterBucket({ fill, open }: { fill: number; open: boolean }) {
  const id = useId().replace(/:/g, '')
  const level = 96 - Math.max(0.08, Math.min(1, fill)) * 62 // y of the water surface
  return (
    <svg className="bucket" viewBox="0 0 84 104" role="img" aria-label={`${open ? 'Supply window open' : 'Supply window approaching'}: bucket ${Math.round(fill * 100)} percent full`}>
      <defs>
        <clipPath id={`${id}c`}><path d="M12 30 H72 L65 92 Q64 97 59 97 H25 Q20 97 19 92 Z" /></clipPath>
        <linearGradient id={`${id}w`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--c-aqua-300)" /><stop offset="1" stopColor="var(--c-teal-600)" /></linearGradient>
      </defs>
      <path d="M17 32 Q42 -6 67 32" fill="none" stroke="var(--c-line-strong)" strokeWidth="3" strokeLinecap="round" />
      <path d="M12 30 H72 L65 92 Q64 97 59 97 H25 Q20 97 19 92 Z" fill="var(--c-aqua-050)" stroke="var(--c-teal-500)" strokeWidth="2.5" strokeLinejoin="round" />
      <g clipPath={`url(#${id}c)`}>
        <g className="bucket__level" style={{ transform: `translateY(${level}px)` }}>
          <g className="bucket__wave bucket__wave--b"><path d="M-84 0 Q-73.500 -5 -63 0 T-42 0 T-21 0 T0 0 T21 0 T42 0 T63 0 T84 0 T105 0 T126 0 V80 H-84 Z" fill="var(--c-teal-500)" opacity="0.45" /></g>
          <g className="bucket__wave"><path d="M-84 0 Q-73.500 -5 -63 0 T-42 0 T-21 0 T0 0 T21 0 T42 0 T63 0 T84 0 T105 0 T126 0 V80 H-84 Z" fill={`url(#${id}w)`} /></g>
        </g>
      </g>
      <ellipse cx="42" cy="30" rx="30" ry="3.500" fill="none" stroke="var(--c-teal-500)" strokeWidth="2" opacity="0.9" />
      <path className="bucket__drop" d="M42 4 C45 9 47 12 47 14.500 A5 5 0 0 1 37 14.500 C37 12 39 9 42 4 Z" fill="var(--c-aqua-300)" style={{ ['--land' as string]: `${level - 4}px` }} />
      <ellipse className="bucket__ring" cx="42" cy={level} rx="14" ry="2.500" fill="none" stroke="var(--c-aqua-300)" strokeWidth="1.500" style={{ transformOrigin: `42px ${level}px` }} />
    </svg>
  )
}

export function WaterWindow({ psgc, now }: { psgc?: string; now: number }) {
  if (!hasSchedule(psgc)) return null
  const w = windowState(psgc, now)
  const win = w.current ?? w.next
  if (!win) return null
  const open = !!w.current
  const total = win[1].getTime() - win[0].getTime()
  const fill = open ? (win[1].getTime() - now) / total : 1 - Math.min(1, (win[0].getTime() - now) / (12 * 3600000))
  const count = open ? `Closes in ${fmtDuration(win[1].getTime() - now)}` : `Opens in ${fmtDuration(win[0].getTime() - now)}`
  return (
    <div className="window">
      <WaterBucket fill={fill} open={open} />
      <div className="window__text">
        <p className="window__label">{open ? 'Supply window open' : 'Next supply window'}</p>
        <p className="window__time">{fmtTime(win[0])} – {fmtTime(win[1])}</p>
        <p className="window__count">{relDayTime(win[0], now).split(',')[0]} · {count}</p>
      </div>
    </div>
  )
}

export const ServiceIcon = ({ state }: { state: ServiceState }) => <Icon name={TONE[state].icon} size={20} />

/** Next (or current) water-truck trip for barangays served by a ration rotation. */
export function RationTrip({ psgc, now }: { psgc?: string; now: number }) {
  const trip = nextRationTrip(psgc, now)
  if (!trip) return null
  const { row, start, end, live } = trip
  const count = live ? `Serving now · ends in ${fmtDuration(end.getTime() - now)}` : `Arrives in ${fmtDuration(start.getTime() - now)}`
  return (
    <div className="rtripbox"><div className="window rtrip">
      <RationTruck size={108} />
      <div className="window__text">
        <p className="window__label">{live ? 'Water truck serving now' : 'Next water truck'}</p>
        <p className="window__time">{fmtTime(start)} – {fmtTime(end)}</p>
        <p className="window__count">{relDayTime(start, now).split(',')[0]} · {count}</p>
        {row.group && <span className="rtrip__chip"><Icon name="pin" size={14} />{row.group}</span>}
      </div>
    </div></div>
  )
}
