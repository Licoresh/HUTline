import type { ReactNode } from 'react'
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
  /** Closes the report draft panel (the draft itself is kept). */
  onCloseDraft?: () => void
  /** Notices, schedules and other cards HUTTIE refers to ("check this"); shown over the call until closed. */
  showcase?: ReactNode
  onCloseShowcase?: () => void
}

/** Report draft shown over the voice screen so it can be finished by hand while the conversation continues. */
function DraftPanel({ draft, locating, dup, onDup, onDescription, onUseLocation, onMap, onRecord, onReview, onCloseDraft, onStop, speaking }: Pick<Props, 'draft' | 'locating' | 'dup' | 'onDup' | 'onDescription' | 'onUseLocation' | 'onMap' | 'onRecord' | 'onReview' | 'onCloseDraft'> & { onStop: () => void; speaking: boolean }) {
  if (!draft) return null
  const loc = draft.location
  const hasVideo = !!draft.evidence
  const ready = !!(draft.category && draft.description.trim() && loc)
  return (
    <section className="vdraft" aria-label="Report draft">
      <header className="vdraft__head"><span className="vdraft__ic"><Icon name="clipboard" size={18} /></span><h2 className="h-comp">Report draft</h2><span className="vdraft__tag">Not submitted</span>{speaking && <button className="vpanel__stop" onClick={onStop}>Stop</button>}<button className="vpanel__x" onClick={onCloseDraft} aria-label="Close report draft"><Icon name="close" size={18} /></button></header>
      <div className="vdraft__rows">
        <div className="vdraft__row"><span className="vdraft__k">Problem</span><span className="vdraft__v">{draft.category ? catLabel(draft.category) : 'Not chosen yet'}</span></div>
        <label className="vdraft__row vdraft__row--col"><span className="vdraft__k">Details</span>
          <textarea className="vdraft__text" rows={2} value={draft.description} onChange={(e) => onDescription?.(e.target.value.slice(0, 280))} aria-label="Describe the problem" />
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
    </section>
  )
}

/** Full-screen spoken conversation, separate from the text chat. The text of the exchange also lands in the chat thread. */
export function VoiceMode({ state, interim, question, answer, error, lang, speechOut, engine, level, mouth, needsServer, draft, locating, dup, onDup, onMute, onInterrupt, onClose, onDescription, onUseLocation, onMap, onRecord, onReview, onCloseDraft, showcase, onCloseShowcase }: Props) {
  const { overlay } = useLayout()
  if (!overlay) return null
  const status = state === 'listening' ? 'Listening…'
    : state === 'thinking' ? 'Thinking…'
    : state === 'speaking' ? 'HUTTIE is speaking'
    : state === 'paused' ? 'Microphone is off'
    : 'Getting ready…'
  const hint = state === 'speaking' ? (engine === 'local' ? 'Talk or tap HUTTIE to interrupt' : 'Tap HUTTIE to interrupt') : state === 'paused' ? 'Tap the microphone to keep talking' : state === 'listening' ? 'Ask about water notices, schedules, trucks or your reports' : ''
  const caption = state === 'listening' ? (interim ? `“${interim}”` : hint)
    : state === 'thinking' ? (question ? `“${question}”` : '')
    : state === 'speaking' ? (answer ?? '')
    : hint
  return createPortal(
    <div className={`vmode${draft || showcase ? ' vmode--draft' : ''}`} data-state={state} data-engine={engine} style={{ ['--lvl' as string]: level.toFixed(2) }} role="dialog" aria-modal="true" aria-label="Voice conversation with HUTTIE">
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
          : <p className={`vmode__caption${state === 'speaking' ? ' vmode__caption--answer' : ''}`}>{caption}</p>}
        {needsServer && !error && <p className="vmode__note"><Icon name="info" size={14} /><span>Bisaya and Tagalog voices need the local speech server. Run <b>npm run speech</b>; until then HUTTIE uses the browser’s voice, which can’t speak Bisaya.</span></p>}
        {!speechOut && !error && <p className="vmode__note">This browser can’t speak answers aloud, so replies appear here and in the chat.</p>}
      </div>

      <DraftPanel draft={draft} locating={locating} dup={dup} onDup={onDup} onDescription={onDescription} onUseLocation={onUseLocation} onMap={onMap} onRecord={onRecord} onReview={onReview} onCloseDraft={onCloseDraft} onStop={onInterrupt} speaking={state === 'speaking'} />
      {!draft && showcase && (
        <section className="vdraft vshow" aria-label="On screen">
          <header className="vdraft__head"><span className="vdraft__ic"><Icon name="info" size={18} /></span><h2 className="h-comp">On screen</h2>{state === 'speaking' && <button className="vpanel__stop" onClick={onInterrupt}>Stop</button>}<button className="vpanel__x" onClick={onCloseShowcase} aria-label="Close"><Icon name="close" size={18} /></button></header>
          <div className="vshow__body">{showcase}</div>
        </section>
      )}

      <footer className="vmode__ctrl">
        <button className="vmode__btn" data-off={state === 'paused'} onClick={onMute} aria-pressed={state === 'paused'} aria-label={state === 'paused' ? 'Turn microphone on' : 'Turn microphone off'}>
          <Icon name={state === 'paused' ? 'micOff' : 'mic'} size={26} />
          <span>{state === 'paused' ? 'Unmute' : 'Mute'}</span>
        </button>
        <button className="vmode__btn vmode__btn--end" onClick={onClose} aria-label="End voice conversation">
          <Icon name="close" size={26} />
          <span>End</span>
        </button>
      </footer>
    </div>,
    overlay,
  )
}
