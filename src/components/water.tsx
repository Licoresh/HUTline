import { useId } from 'react'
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
      {compact ? <div className="pulse__rings" aria-hidden="true"><i /><i /><i /></div> : <PulseRain />}
      <p className="pulse__area">{psgc ? `${brgyName(psgc)}, Iligan City` : 'Choose your barangay'}</p>
      <h2 className="pulse__status">{c.headline}</h2>
      <p className="pulse__detail">{c.detail}</p>
      <div className="pulse__foot">
        <StatusIndicator tone={c.tone} icon={c.icon}>{c.chip}</StatusIndicator>
        <SourceInformation source={c.state === 'none' ? 'no published notice' : SOURCE_LABEL} updatedAt={c.updatedAt} now={now} />
      </div>
      {!compact && (
        <div className="pulse__waves" aria-hidden="true">
          <svg className="pulse__wave pulse__wave--back" viewBox="0 0 800 24" preserveAspectRatio="none"><path d={WAVE} /></svg>
          <svg className="pulse__wave" viewBox="0 0 800 24" preserveAspectRatio="none"><path d={WAVE} /></svg>
        </div>
      )}
    </section>
  )
}

/** Rain shower: clear droplets fall across the card and land in the water at the bottom, each sending out a ripple. */
const DROPS = [
  { x: 8, d: 0.0, t: 2.3 }, { x: 17, d: 1.1, t: 2.7 }, { x: 26, d: 0.5, t: 2.1 }, { x: 35, d: 1.7, t: 2.5 },
  { x: 44, d: 0.2, t: 2.9 }, { x: 53, d: 1.3, t: 2.2 }, { x: 62, d: 0.8, t: 2.6 }, { x: 71, d: 1.9, t: 2.4 },
  { x: 80, d: 0.4, t: 2.8 }, { x: 88, d: 1.5, t: 2.2 }, { x: 94, d: 0.9, t: 2.6 },
]
function PulseRain() {
  return (
    <div className="pulse__rain" aria-hidden="true">
      {DROPS.map((p) => (
        <span key={p.x} className="rdrop" style={{ left: `${p.x}%`, ['--d' as string]: `${p.d}s`, ['--t' as string]: `${p.t}s` }}>
          <i className="rdrop__fall" /><b className="rdrop__ring" />
        </span>
      ))}
    </div>
  )
}

const WAVE = 'M0 12 Q25 2 50 12 T100 12 T150 12 T200 12 T250 12 T300 12 T350 12 T400 12 T450 12 T500 12 T550 12 T600 12 T650 12 T700 12 T750 12 T800 12 V24 H0 Z'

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
