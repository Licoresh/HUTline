import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './icons'
import { HuttieHero } from './chat'
import { useLayout } from './Shell'
import { PrimaryButton, SecondaryButton } from './ui'
import { catLabel } from '../data/sample'
import type { VoiceState } from '../lib/useVoice'
import type { Lang, ReportDraft } from '../types'

const LANG_LABEL: Record<Lang, string> = { en: 'English', fil: 'Filipino', ceb: 'Bisaya' }

interface Props {
  state: VoiceState
  interim: string
  question?: string
  answer?: string
  /** The sentence HUTTIE is reading right now; the subtitle shows this while it speaks. */
  reading?: string
  error?: string
  lang: Lang
  speechOut: boolean
  engine: 'local' | 'browser'
  level: number
  mouth: number
  /** Bisaya/Tagalog was chosen but the local speech server isn't running, so the browser's voices are used. */
  needsServer: boolean
  draft?: ReportDraft | null
  locating?: boolean
  onMute: () => void
  onInterrupt: () => void
  onClose: () => void
  onDescription?: (text: string) => void
  onUseLocation?: () => void
  onMap?: () => void
  onRecord?: () => void
  onReview?: () => void
  /** A notice or open report already covers this draft. */
  dup?: { title: string; text: string } | null
  onDup?: () => void
  /** Cards over the call, back to front: 'draft' and ids of showcases. The last one is in front; tap a tab to bring it forward. */
  stack?: string[]
  showcases?: Record<string, { title: string; node: ReactNode }>
  onFront?: (id: string) => void
  onClosePanel?: (id: string) => void
}

/** The report draft shown in a card over the voice screen so it can be finished by hand while the conversation continues. */
function DraftBody({ draft, locating, dup, onDup, onDescription, onUseLocation, onMap, onRecord, onReview }: Pick<Props, 'locating' | 'dup' | 'onDup' | 'onDescription' | 'onUseLocation' | 'onMap' | 'onRecord' | 'onReview'> & { draft: ReportDraft }) {
  const loc = draft.location
  const hasVideo = !!draft.evidence
  const ready = !!(draft.category && draft.description.trim() && loc)
  return (
    <>
      <div className="vdraft__rows">
        <div className="vdraft__row"><span className="vdraft__k">Problem</span><span className="vdraft__v">{draft.category ? catLabel(draft.category) : 'Not chosen yet'}</span></div>
        <label className="vdraft__row vdraft__row--col"><span className="vdraft__k">Details</span>
          <textarea className="vdraft__text" rows={2} value={draft.description} placeholder="Type the details yourself" onChange={(e) => onDescription?.(e.target.value.slice(0, 280))} aria-label="Describe the problem" />
        </label>
        <div className="vdraft__row"><span className="vdraft__k">Location</span>
          <span className="vdraft__v" data-ok={!!loc}>{loc ? <><Icon name="checkCircle" size={16} />{loc.barangayName}, inside Iligan City{loc.method === 'gps' && loc.gpsAccuracyM ? ` · GPS ±${loc.gpsAccuracyM} m` : ''}</> : locating ? 'Finding you…' : draft.suggestedBarangay ? 'Not confirmed yet' : 'Not set'}</span>
        </div>
        <div className="vdraft__row"><span className="vdraft__k">Video</span><span className="vdraft__v" data-ok={hasVideo}>{hasVideo ? <><Icon name="checkCircle" size={16} />Added</> : 'Not added yet (5 seconds)'}</span></div>
      </div>
      {dup && (
        <div className="vdraft__dup" role="alert">
          <Icon name="alert" size={18} /><div><b>{dup.title}</b><p>{dup.text}</p></div>
          <SecondaryButton small onClick={onDup}>See details</SecondaryButton>
        </div>
      )}
      <div className="vdraft__acts">
        <SecondaryButton small icon="locate" onClick={onUseLocation} disabled={locating}>Use my current location</SecondaryButton>
        <SecondaryButton small icon="pin" onClick={onMap}>Choose on map</SecondaryButton>
        <SecondaryButton small icon="video" onClick={onRecord}>Record video</SecondaryButton>
      </div>
      <PrimaryButton block icon="next" onClick={onReview} disabled={!ready || !!dup}>{dup ? 'Already reported' : ready ? 'Review and submit' : 'Set the location to continue'}</PrimaryButton>
    </>
  )
}

/** Full-screen spoken conversation, separate from the text chat. The text of the exchange also lands in the chat thread. */
export function VoiceMode({ state, interim, question, answer, reading, error, lang, speechOut, engine, level, mouth, needsServer, draft, locating, dup, onDup, onMute, onInterrupt, onClose, onDescription, onUseLocation, onMap, onRecord, onReview, stack = [], showcases = {}, onFront, onClosePanel }: Props) {
  const { overlay } = useLayout()
  const capRef = useRef<HTMLParagraphElement>(null)
  const [blocked, setBlocked] = useState(false)
  // When cards over the call squeeze the subtitle until it is cut off, it is shown on the cards instead (faint, still readable).
  useLayoutEffect(() => {
    const check = () => { const el = capRef.current; setBlocked(!!el && stack.length > 0 && el.scrollHeight > el.clientHeight + 2) }
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [stack.length, state, interim, answer, reading, question, error])
  if (!overlay) return null
  const status = state === 'listening' ? 'Listening…'
    : state === 'thinking' ? 'Thinking…'
    : state === 'speaking' ? 'HUTTIE is speaking'
    : state === 'paused' ? 'Microphone is off'
    : 'Getting ready…'
  const hint = state === 'speaking' ? (engine === 'local' ? 'Talk or tap HUTTIE to interrupt' : 'Say a clear phrase or tap HUTTIE to interrupt') : state === 'paused' ? 'Tap the microphone to keep talking' : state === 'listening' ? 'Ask about water notices, schedules, trucks or your reports' : ''
  // Words appear only once something was said: no "…" placeholder, and the hint never floats over the cards.
  const heard = interim && interim !== '…' ? interim : ''
  const spoken = state === 'listening' ? (heard ? `“${heard}”` : '') : state === 'thinking' ? (question ? `“${question}”` : '') : state === 'speaking' ? (reading || answer || '') : ''
  const caption = state === 'listening' ? (heard ? `“${heard}”` : hint)
    : state === 'thinking' ? (question ? `“${question}”` : '')
    : state === 'speaking' ? (reading || answer || '')
    : hint
  return createPortal(
    <div className={`vmode${stack.length ? ' vmode--draft' : ''}`} data-state={state} data-engine={engine} style={{ ['--lvl' as string]: level.toFixed(2) }} role="dialog" aria-modal="true" aria-label="Voice conversation with HUTTIE">
      <header className="vmode__top">
        <span className="vmode__badge"><Icon name="wave" size={16} />Voice · {LANG_LABEL[lang]}{engine === 'local' ? ' · Bisaya & Tagalog' : ''}</span>
        <button className="vmode__x" onClick={onClose} aria-label="End voice conversation"><Icon name="close" size={22} /></button>
      </header>

      <button className="vmode__stage" onClick={onInterrupt} aria-label={state === 'speaking' ? 'Interrupt HUTTIE' : 'HUTTIE'}>
        <span className="vmode__ring vmode__ring--a" aria-hidden="true" />
        <span className="vmode__ring vmode__ring--b" aria-hidden="true" />
        <span className="vmode__ring vmode__ring--c" aria-hidden="true" />
        <span className="vmode__orb"><HuttieHero agent size="sm" mood="awake" busy={state === 'listening' || state === 'speaking' || state === 'thinking'} talking={state === 'speaking'} mouth={mouth} /></span>
      </button>

      <div className="vmode__body">
        <p className="vmode__agent">HUTTIE · HUTline Service Desk</p>
        <p className="vmode__status" role="status" aria-live="polite">{status}</p>
        {error
          ? <p className="vmode__err" role="alert"><Icon name="alert" size={16} />{error}</p>
          : <p ref={capRef} className={`vmode__caption${state === 'speaking' ? ' vmode__caption--answer' : ''}${blocked ? ' vmode__caption--hidden' : ''}`}>{caption}</p>}
        {needsServer && !error && <p className="vmode__note"><Icon name="info" size={14} /><span>Bisaya and Tagalog voices need the local speech server. Run <b>npm run speech</b>; until then HUTTIE uses the browser’s voice, which can’t speak Bisaya.</span></p>}
        {!speechOut && !error && <p className="vmode__note">This browser can’t speak answers aloud, so replies appear here and in the chat.</p>}
      </div>

      {stack.length > 0 && (
        <div className="vstack" style={{ ['--n' as string]: stack.length }} role="group" aria-label="Open cards">
          {blocked && spoken && !error && <p className="vmode__sub" aria-hidden="true"><span>{spoken}</span></p>}
          {stack.map((id, i) => {
            const depth = stack.length - 1 - i // 0 = in front
            const isDraft = id === 'draft'
            const card = isDraft ? { title: 'Report draft', node: null } : showcases[id]
            if (!card || (isDraft && !draft)) return null
            return (
              <section key={id} className={`vcard${depth === 0 ? ' vcard--front' : ''}`} style={{ ['--d' as string]: depth, zIndex: 10 - depth }} aria-label={card.title}>
                <header className="vcard__head" onClick={depth ? () => onFront?.(id) : undefined} role={depth ? 'button' : undefined} tabIndex={depth ? 0 : undefined} onKeyDown={depth ? (e) => { if (e.key === 'Enter' || e.key === ' ') onFront?.(id) } : undefined} aria-label={depth ? `Bring ${card.title} to the front` : undefined}>
                  <span className="vdraft__ic"><Icon name={isDraft ? 'clipboard' : 'info'} size={18} /></span>
                  <h2 className="h-comp">{card.title}</h2>
                  {isDraft && <span className="vdraft__tag">Not submitted</span>}
                  <span className="vcard__sp" />
                  {depth === 0 && state === 'speaking' && <button className="vpanel__stop" onClick={onInterrupt}>Stop</button>}
                  <button className="vpanel__x" onClick={(e) => { e.stopPropagation(); onClosePanel?.(id) }} aria-label={`Close ${card.title}`}><Icon name="close" size={18} /></button>
                </header>
                {depth === 0 && <div className="vcard__body">{isDraft && draft ? <DraftBody draft={draft} locating={locating} dup={dup} onDup={onDup} onDescription={onDescription} onUseLocation={onUseLocation} onMap={onMap} onRecord={onRecord} onReview={onReview} /> : card.node}</div>}
              </section>
            )
          })}
        </div>
      )}

      <footer className="vmode__ctrl">
        <button className="vmode__btn" data-off={state === 'paused'} onClick={onMute} aria-pressed={state === 'paused'} aria-label={state === 'paused' ? 'Turn microphone on' : 'Turn microphone off'}>
          <Icon name={state === 'paused' ? 'micOff' : 'mic'} size={26} />
          <span>{state === 'paused' ? 'Unmute' : 'Mute'}</span>
        </button>
        {stack.length > 0 && state === 'speaking' && <button className="vmode__btn vmode__btn--interrupt" onClick={onInterrupt} aria-label="Interrupt HUTTIE and listen">
          <Icon name="wave" size={26} />
          <span>Interrupt</span>
        </button>}
        <button className="vmode__btn vmode__btn--end" onClick={onClose} aria-label="End voice conversation">
          <Icon name="close" size={26} />
          <span>End</span>
        </button>
      </footer>
    </div>,
    overlay,
  )
}
