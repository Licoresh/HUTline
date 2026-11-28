import { useId, useRef, useState, type KeyboardEvent } from 'react'
import type { ChatAction, ChatCard, ChatMessageData } from '../types'
import { STATUS_LABEL, STATUS_ORDER, annById, brgyName, catLabel, rationFor } from '../data/sample'
import { useApp } from '../state/store'
import { fmtDayTime } from '../lib/time'
import { Icon } from './icons'
import { SecondaryButton, SourceInformation, PrimaryButton } from './ui'
import { RationTrip, WaterPulse, Waterline, WaterWindow } from './water'
import { ReportStatusChip, areaNames, noticeWhen, phaseChip } from './items'
import { StatusIndicator } from './ui'
import { fmtClock } from '../lib/video'

/** HUTTIE's mark: a HUD orb with counter-rotating rings around the brand drop. */
export function HuttieOrb({ size = 36, busy }: { size?: number; busy?: boolean }) {
  return (
    <span className={`orb${busy ? ' orb--busy' : ''}`} style={{ width: size, height: size }} role="img" aria-label="HUTTIE">
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="22" className="orb__bg" />
        <circle cx="24" cy="24" r="19" className="orb__ring orb__ring--a" />
        <circle cx="24" cy="24" r="15" className="orb__ring orb__ring--b" />
        <path d="M24 12c3.600 4.500 6 7.400 6 10.400a6 6 0 0 1-12 0c0-3 2.400-5.900 6-10.400z" className="orb__drop" />
      </svg>
    </span>
  )
}

/** HUTTIE core: a nerdy water droplet. Asleep when idle (closed eyes, closed book, Zzz); wakes up and reads when asked. */
const WAVE_PATH = 'M-80 0 Q-70 -7 -60 0 T-40 0 T-20 0 T0 0 T20 0 T40 0 T60 0 T80 0 T100 0 T120 0 T140 0 T160 0 V120 H-80 Z'
export function HuttieHero({ mood, busy, size = 'lg', agent, talking, mouth = -1 }: { mood: 'sleep' | 'awake'; busy?: boolean; size?: 'lg' | 'sm'; agent?: boolean; talking?: boolean; mouth?: number }) {
  const talk = talking ? { 'data-talk': mouth >= 0 ? 'measured' : 'auto', style: mouth >= 0 ? ({ ['--mouth' as string]: (0.12 + mouth * 0.88).toFixed(2) } as React.CSSProperties) : undefined } : {}
  const id = useId().replace(/:/g, '')
  const drop = 'M60 6 C78 32 102 58 102 86 A42 42 0 0 1 18 86 C18 58 42 32 60 6 Z'
  const label = mood === 'sleep' ? 'Sleeping' : busy ? 'Reading your question' : 'Awake'
  const core = (
    <div className="hero__core" aria-hidden="true">
      <svg viewBox="0 0 120 150" className="hdrop" focusable="false">
        <defs>
          <clipPath id={`${id}c`}><path d={drop} /></clipPath>
          <linearGradient id={`${id}b`} x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stopColor="#bfe8ff" stopOpacity="0.9" /><stop offset="0.45" stopColor="#4aa6ff" stopOpacity="0.85" /><stop offset="1" stopColor="#1240b8" stopOpacity="0.95" /></linearGradient>
          <linearGradient id={`${id}w`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7fd6ff" /><stop offset="1" stopColor="#1b5ee0" /></linearGradient>
        </defs>
        <g className="hdrop__ripples">
          <ellipse className="hdrop__rip" cx="60" cy="142" rx="34" ry="8" />
          <ellipse className="hdrop__rip hdrop__rip--2" cx="60" cy="142" rx="34" ry="8" />
          <ellipse className="hdrop__rip hdrop__rip--3" cx="60" cy="142" rx="34" ry="8" />
        </g>
        <g className="hdrop__pop"><g className="hdrop__float">
          <path d={drop} fill={`url(#${id}b)`} />
          <g clipPath={`url(#${id}c)`}>
            <g transform="translate(0 70)">
              <g className="hdrop__wave hdrop__wave--back"><path d={WAVE_PATH} fill="#a6e4ff" fillOpacity="0.45" /></g>
              <g className="hdrop__wave"><path d={WAVE_PATH} fill={`url(#${id}w)`} fillOpacity="0.9" transform="translate(0 6)" /></g>
            </g>
          </g>
          <path d={drop} fill="none" stroke="#dff4ff" strokeOpacity="0.9" strokeWidth="2" />
          <circle cx="30" cy="96" r="2.4" fill="#fff" fillOpacity="0.85" />
          <g className="hdrop__eyes">
            <circle cx="46" cy="72" r="3.4" fill="#0b2a6b" /><circle cx="74" cy="72" r="3.4" fill="#0b2a6b" />
            <circle cx="47.2" cy="70.8" r="1.1" fill="#fff" /><circle cx="75.2" cy="70.8" r="1.1" fill="#fff" />
          </g>
          <g className="hdrop__sleepeyes" fill="none" stroke="#0b2a6b" strokeWidth="2.6" strokeLinecap="round">
            <path d="M39 70 Q46 76 53 70" /><path d="M67 70 Q74 76 81 70" />
          </g>
          <g className="hdrop__glasses">
            <g fill="#ffffff" fillOpacity="0.28" stroke="#0b2a6b" strokeWidth="2.6"><circle cx="46" cy="68" r="13" /><circle cx="74" cy="68" r="13" /></g>
            <path d="M59 66 Q60 63.500 61 66" fill="none" stroke="#0b2a6b" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M33 66 L24 62 M87 66 L96 62" stroke="#0b2a6b" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M38 62 A10 10 0 0 1 46 57" fill="none" stroke="#fff" strokeOpacity="0.85" strokeWidth="1.8" strokeLinecap="round" />
          </g>
          <path className="hdrop__smile" d="M53 88 Q60 93 67 88" fill="none" stroke="#0b2a6b" strokeWidth="2.2" strokeLinecap="round" />
          <g className="hdrop__mouth"><ellipse cx="60" cy="91" rx="6.5" ry="5" fill="#0b2a6b" /><ellipse cx="60" cy="93.4" rx="3.6" ry="1.8" fill="#ff7a8a" /></g>
          <ellipse className="hdrop__snore" cx="60" cy="91" rx="3" ry="3.6" fill="#0b2a6b" />
          {agent ? (
            <g className="hdrop__agent">
              <path d="M20 76 C12 -2 108 -2 100 76" fill="none" stroke="#143a8c" strokeWidth="5" strokeLinecap="round" />
              <path d="M20 76 C12 -2 108 -2 100 76" fill="none" stroke="#5fb4ff" strokeWidth="2" strokeLinecap="round" />
              <rect x="9" y="62" width="14" height="26" rx="7" fill="#2f6fe0" stroke="#143a8c" strokeWidth="2" />
              <rect x="97" y="62" width="14" height="26" rx="7" fill="#2f6fe0" stroke="#143a8c" strokeWidth="2" />
              <path d="M15 87 Q20 108 50 98" fill="none" stroke="#143a8c" strokeWidth="2.6" strokeLinecap="round" />
              <ellipse cx="53" cy="97.500" rx="6" ry="4" fill="#143a8c" /><ellipse cx="52" cy="96.500" rx="2.600" ry="1.400" fill="#7fd6ff" />
              <g fill="#e5384a" stroke="#8f1626" strokeWidth="1.800" strokeLinejoin="round">
                <path d="M58 117 L50 128 L56 126 L60 120 Z" /><path d="M62 117 L70 128 L64 126 L60 120 Z" />
                <path d="M60 114 C50 104 36 106 38 114 C36 122 50 124 60 114 Z" /><path d="M60 114 C70 104 84 106 82 114 C84 122 70 124 60 114 Z" />
                <rect x="55.500" y="109" width="9" height="10" rx="4" />
              </g>
            </g>
          ) : (<>
          <g className="hdrop__book hdrop__book--open">
            <path d="M60 104 Q42 97 22 102 L22 128 Q42 123 60 130 Z" fill="#f4faff" stroke="#143a8c" strokeWidth="2" strokeLinejoin="round" />
            <path d="M60 104 Q78 97 98 102 L98 128 Q78 123 60 130 Z" fill="#e6f2ff" stroke="#143a8c" strokeWidth="2" strokeLinejoin="round" />
            <path d="M60 104 V130" stroke="#143a8c" strokeWidth="2" />
            <g stroke="#7aa6e6" strokeWidth="1.6" strokeLinecap="round"><path d="M29 109 Q41 106 53 109" /><path d="M29 115 Q41 112 53 115" /><path d="M29 121 Q41 118 46 120" /><path d="M67 109 Q79 106 91 109" /><path d="M67 115 Q79 112 91 115" /></g>
            <path className="hdrop__page" d="M60 104 Q78 97 98 102 L98 128 Q78 123 60 130 Z" fill="#ffffff" stroke="#143a8c" strokeWidth="1.6" strokeLinejoin="round" />
          </g>
          <g className="hdrop__book hdrop__book--closed">
            <rect x="26" y="106" width="68" height="24" rx="4" fill="#2f6fe0" stroke="#143a8c" strokeWidth="2" />
            <rect x="26" y="106" width="9" height="24" rx="3" fill="#1c4cb8" stroke="#143a8c" strokeWidth="2" />
            <path d="M44 114 H84 M44 120 H74" stroke="#cfe6ff" strokeWidth="2" strokeLinecap="round" />
          </g>
          <circle cx="24" cy="127" r="5.5" fill="#cfeaff" stroke="#143a8c" strokeWidth="2" />
          <circle cx="96" cy="127" r="5.5" fill="#cfeaff" stroke="#143a8c" strokeWidth="2" />
          </>)}
        </g></g>
        <g className="hdrop__zzz" fill="#ffffff" stroke="#143a8c" strokeWidth="0.8" fontFamily="var(--font-num)" fontWeight="700">
          <text className="z z1" x="88" y="52" fontSize="11">z</text>
          <text className="z z2" x="94" y="40" fontSize="14">z</text>
          <text className="z z3" x="100" y="27" fontSize="17">Z</text>
        </g>
      </svg>
    </div>
  )
  if (size === 'sm') {
    return (
      <div className={`hero hero--sm${busy ? ' hero--busy' : ''}${talking ? ' hero--talk' : ''}`} {...talk} data-mood={mood} role="status" aria-label={`HUTTIE is ${label.toLowerCase()}`}>
        {core}
        <div className="hero__smtext"><span className="hero__name hero__name--sm">HUTTIE</span><span className="hero__status">{label}</span></div>
      </div>
    )
  }
  return (
    <div className={`hero${busy ? ' hero--busy' : ''}${talking ? ' hero--talk' : ''}`} {...talk} data-mood={mood} role="status" aria-label={`HUTTIE is ${label.toLowerCase()}`}>
      {core}
      <h2 className="hero__name">HUTTIE</h2>
      <p className="hero__sub">{mood === 'sleep' ? 'Zzz… ask me anything to wake me up' : 'Your water service assistant'}</p>
      <span className="hero__status">{label}</span>
    </div>
  )
}

export function ChatMessage({ m, children }: { m: ChatMessageData; children?: React.ReactNode }) {
  if (m.role === 'user') return <div className="msg msg--user"><p className="msg__bubble">{m.text}</p></div>
  return (
    <div className="msg">
      <span className="msg__avatar"><HuttieOrb size={32} /></span>
      <div className="msg__body">
        <p className="msg__text">{m.text}</p>
        {children}
      </div>
    </div>
  )
}

export function ContextualChatResponse({ m, onAction, onAsk, latest }: { m: ChatMessageData; onAction: (a: ChatAction) => void; onAsk?: (text: string) => void; latest?: boolean }) {
  const { s, now, push, visibleReports } = useApp()
  const card = (c: ChatCard, i: number) => {
    switch (c.type) {
      case 'status': return <WaterPulse key={i} psgc={c.psgc} now={now} compact />
      case 'notice': {
        const a = annById(c.id)
        if (!a) return null
        const chip = phaseChip(a, now)
        return (
          <div key={i} className="msg__block stack-2">
            <StatusIndicator tone={chip.tone} icon={chip.icon}>{chip.label}</StatusIndicator>
            <p className="h-comp">{a.title[s.lang]}</p>
            <p className="secondary">{areaNames(a)}</p>
            <p className="secondary num">{noticeWhen(a, now)}</p>
            <SecondaryButton small onClick={() => push({ name: 'notice', id: a.id })}>Read notice</SecondaryButton>
          </div>
        )
      }
      case 'supply': return <div key={i} className="msg__block stack-3"><p className="h-comp">{brgyName(c.psgc)}: supply today</p><Waterline psgc={c.psgc} now={now} /><WaterWindow psgc={c.psgc} now={now} /><SourceInformation source="HUTline Service Desk" /></div>
      case 'ration': return (
        <div key={i} className="msg__block stack-2">
          <p className="h-comp">{brgyName(c.psgc)}: water truck rotation</p>
          <RationTrip psgc={c.psgc} now={now} />
          {rationFor(c.psgc)?.map((r) => <p key={r.days} className="secondary"><b className="num">{r.days}</b>{r.group ? ` · ${r.group}` : ''}<br />{r.time}</p>)}
          <SourceInformation source="HUTline Service Desk" />
        </div>
      )
      case 'report': {
        const r = visibleReports.find((x) => x.ref === c.ref)
        if (!r) return null
        return (
          <div key={i} className="msg__block rpc">
            <div className="rpc__top"><span className="nitem__tag">{r.ref}</span><ReportStatusChip status={r.status} /></div>
            <p className="rpc__title">{catLabel(r.category)}</p>
            <p className="rpc__meta"><Icon name="pin" size={15} /><span>{r.location.barangayName}, Iligan City</span></p>
            {r.status === 'invalid' ? <p className="rpc__meta"><span>{r.events[r.events.length - 1]?.note}</span></p> : (
              <span className="rprog" role="img" aria-label={`Step ${STATUS_ORDER.indexOf(r.status) + 1} of 4: ${STATUS_LABEL[r.status]}`}>
                {STATUS_ORDER.map((st, k) => <i key={st} data-on={k <= STATUS_ORDER.indexOf(r.status)} data-cur={st === r.status} />)}
                <span className="rprog__t">{STATUS_ORDER.indexOf(r.status) + 1}/4 · {STATUS_LABEL[r.status]}</span>
              </span>)}
            {r.evidence && r.evidence.kind !== 'none' && <p className="rpc__meta"><Icon name="video" size={15} /><span>Video attached · {fmtClock(r.evidence.durationS ?? 5)}</span></p>}
            <SecondaryButton block small icon="clipboard" onClick={() => push({ name: 'reportDetail', ref: r.ref })}>Open report</SecondaryButton>
          </div>
        )
      }
      case 'draft': {
        const d = s.draft
        return (
          <div key={i} className="msg__block stack-2">
            <p className="eyebrow">Draft report · not submitted</p>
            <dl className="kv">
              <dt>Type</dt><dd>{d.category ? catLabel(d.category) : 'Not chosen yet'}</dd>
              <dt>Barangay</dt><dd>{d.location ? `${d.location.barangayName} (confirmed on map)` : d.suggestedBarangay ? `${brgyName(d.suggestedBarangay)} (suggested, not confirmed)` : 'Set when you confirm the location'}</dd>
              <dt>Location</dt><dd>{d.location ? 'Confirmed' : 'Not placed on the map yet'}</dd>
              <dt>Video</dt><dd>{d.evidence?.confirmed ? (d.evidence.kind === 'none' ? 'Continuing without video' : 'Attached') : 'Not added yet'}</dd>
            </dl>
          </div>
        )
      }
    }
  }
  return (
    <>
      {m.understood && <p className="msg__understood"><Icon name="edit" size={13} /><span>Understood as: {m.understood}</span></p>}
      {m.cards && <div className="msg__blocks">{m.cards.map(card)}</div>}
      {m.actions && (
        <div className="msg__actions">
          {m.actions.map((a, i) => (i === 0 ? <PrimaryButton key={a.id} small onClick={() => onAction(a)}>{a.label}</PrimaryButton> : <SecondaryButton key={a.id} small onClick={() => onAction(a)}>{a.label}</SecondaryButton>))}
        </div>
      )}
      {latest && m.followUps && m.followUps.length > 0 && onAsk && (
        <div className="msg__chips" role="group" aria-label="Suggested questions">
          {m.followUps.map((q) => <button key={q} className="chip" onClick={() => onAsk(q)}>{q}</button>)}
        </div>
      )}
      {m.sources && <div style={{ marginTop: 'var(--s-3)' }}><SourceInformation source={m.sources.join(' · ')} /></div>}
      <p className="meta" style={{ marginTop: 'var(--s-2)' }}>{fmtDayTime(m.at)}</p>
    </>
  )
}

export function ChatComposer({ onSend, suggestions, busy, onVoice }: { onSend: (t: string) => void; suggestions: string[]; busy?: boolean; onVoice?: () => void }) {
  const [v, setV] = useState('')
  const ta = useRef<HTMLTextAreaElement>(null)
  const send = () => {
    const t = v.trim()
    if (!t || busy) return
    onSend(t); setV('')
    if (ta.current) ta.current.style.height = ''
  }
  const key = (e: KeyboardEvent) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }
  return (
    <div className="composer">
      {!v && suggestions.length > 0 && <div className="composer__chips">{suggestions.map((q) => <button key={q} className="chip" onClick={() => onSend(q)} disabled={busy}>{q}</button>)}</div>}
      <div className="composer__row">
        <label className="sr-only" htmlFor="huttie-input">Message HUTTIE</label>
        <textarea
          id="huttie-input" ref={ta} className="composer__input" rows={1} value={v} placeholder="Ask about water…" enterKeyHint="send"
          onChange={(e) => { setV(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(e.target.scrollHeight, 132)}px` }} onKeyDown={key}
        />
        {onVoice && (
          <button className="composer__voice" onClick={onVoice} aria-label="Talk to HUTTIE with your voice" disabled={busy}>
            <Icon name="wave" size={22} />
          </button>
        )}
        <button className="composer__send" onClick={send} disabled={!v.trim() || busy} aria-label="Send message"><Icon name="send" size={22} /></button>
      </div>
    </div>
  )
}
