import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import { Icon, type IconName } from './icons'
import { useLayout } from './Shell'
import { fmtUpdated } from '../lib/time'

type Btn = ButtonHTMLAttributes<HTMLButtonElement> & { icon?: IconName; block?: boolean; small?: boolean }
const btn = (kind: string) => ({ icon, block, small, className = '', children, type = 'button', ...r }: Btn) => (
  <button type={type} className={`btn btn--${kind}${block ? ' btn--block' : ''}${small ? ' btn--sm' : ''} ${className}`} {...r}>
    {icon && <Icon name={icon} size={20} />}
    {children}
  </button>
)
export const PrimaryButton = btn('primary')
export const SecondaryButton = btn('secondary')
export const TertiaryButton = btn('tertiary')

export function IconButton({ label, icon, badge, className = '', ...r }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; icon: IconName; badge?: number }) {
  return (
    <button type="button" className={`iconbtn ${className}`} aria-label={badge ? `${label}, ${badge} unread` : label} {...r}>
      <Icon name={icon} size={24} />
      {!!badge && <span className="iconbtn__badge" aria-hidden="true">{badge}</span>}
    </button>
  )
}

interface FieldProps { label: string; hint?: string; error?: string; optional?: boolean }
export function TextField({ label, hint, error, optional, id, ...r }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const uid = useId(), fid = id ?? uid
  return (
    <div className={`field${error ? ' field--invalid' : ''}`}>
      <label className="field__label" htmlFor={fid}>{label}{optional && <span className="field__opt"> (optional)</span>}</label>
      <input id={fid} className="field__input" aria-invalid={!!error} aria-describedby={error ? `${fid}-e` : hint ? `${fid}-h` : undefined} {...r} />
      {hint && !error && <p className="field__hint" id={`${fid}-h`}>{hint}</p>}
      {error && <p className="field__error" id={`${fid}-e`} role="alert"><Icon name="alert" size={16} />{error}</p>}
    </div>
  )
}
export function TextArea({ label, hint, error, optional, id, ...r }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const uid = useId(), fid = id ?? uid
  return (
    <div className={`field${error ? ' field--invalid' : ''}`}>
      <label className="field__label" htmlFor={fid}>{label}{optional && <span className="field__opt"> (optional)</span>}</label>
      <textarea id={fid} className="field__input" aria-invalid={!!error} aria-describedby={error ? `${fid}-e` : hint ? `${fid}-h` : undefined} {...r} />
      {hint && !error && <p className="field__hint" id={`${fid}-h`}>{hint}</p>}
      {error && <p className="field__error" id={`${fid}-e`} role="alert"><Icon name="alert" size={16} />{error}</p>}
    </div>
  )
}
export function SearchField({ label, ...r }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId()
  return (
    <div className="field">
      <label className="sr-only" htmlFor={id}>{label}</label>
      <div className="search"><Icon name="pin" size={20} /><input id={id} type="search" className="field__input" {...r} /></div>
    </div>
  )
}

export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'none'
export function StatusIndicator({ tone, icon, children }: { tone: Tone; icon: IconName; children: ReactNode }) {
  return <span className={`status status--${tone}`}><Icon name={icon} size={16} />{children}</span>
}

export function SourceInformation({ source, updatedAt, now, note }: { source: string; updatedAt?: string; now?: number; note?: string }) {
  return (
    <p className="source">
      <Icon name="info" size={14} />
      <span>Source: {source}{updatedAt && now ? ` · ${fmtUpdated(updatedAt, now)}` : ''}{note ? ` · ${note}` : ''}</span>
    </p>
  )
}

export function Banner({ tone = 'info', icon = 'info', children, role }: { tone?: 'info' | 'warn' | 'bad' | 'ok'; icon?: IconName; children: ReactNode; role?: 'status' | 'alert' }) {
  return <div className={`banner banner--${tone}`} role={role}><Icon name={icon} size={18} /><div>{children}</div></div>
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className="switch" onClick={() => onChange(!checked)} />
}

export function Choice({ checked, onSelect, label, hint, children, icon }: { checked: boolean; onSelect: () => void; label: string; hint?: string; children?: ReactNode; icon?: IconName }) {
  return (
    <button type="button" role="radio" aria-checked={checked} className="choice" onClick={onSelect}>
      {icon && <span className="choice__icon" aria-hidden="true"><Icon name={icon} size={20} /></span>}
      <span className="choice__radio" aria-hidden="true" />
      <span className="choice__text"><span className="choice__label">{label}</span>{hint && <span className="choice__hint">{hint}</span>}</span>
      {children}
    </button>
  )
}

/* ---------- focus-managed overlays ---------- */
function useTrap(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const el = ref.current!
    const focusables = () => Array.from(el.querySelectorAll<HTMLElement>('button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])')).filter((n) => !n.hasAttribute('disabled'))
    ;(el.querySelector<HTMLElement>('[data-autofocus]') ?? focusables()[0] ?? el).focus()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose() }
      if (e.key !== 'Tab') return
      const f = focusables()
      if (!f.length) return
      const first = f[0], last = f[f.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    el.addEventListener('keydown', key)
    return () => { el.removeEventListener('keydown', key); prev?.focus?.() }
  }, [onClose])
  return ref
}

export function BottomSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { overlay } = useLayout()
  const ref = useTrap(onClose)
  const id = useId()
  if (!overlay) return null
  return createPortal(
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby={id} ref={ref} tabIndex={-1}>
        <div className="sheet__grab" aria-hidden="true" />
        <div className="sheet__head">
          <h2 className="h-section" id={id}>{title}</h2>
          <IconButton label="Close" icon="close" onClick={onClose} />
        </div>
        <div className="sheet__body">{children}</div>
      </div>
    </div>,
    overlay,
  )
}

export function Dialog({ title, onClose, children, actions }: { title: string; onClose: () => void; children: ReactNode; actions: ReactNode }) {
  const { overlay } = useLayout()
  const ref = useTrap(onClose)
  const id = useId()
  if (!overlay) return null
  return createPortal(
    <div className="scrim scrim--dialog" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="alertdialog" aria-modal="true" aria-labelledby={id} ref={ref} tabIndex={-1}>
        <h2 className="h-section" id={id}>{title}</h2>
        <div className="stack-3" style={{ marginTop: 'var(--s-3)' }}>{children}</div>
        <div className="dialog__actions">{actions}</div>
      </div>
    </div>,
    overlay,
  )
}

/* ---------- states ---------- */
export function EmptyState({ icon = 'info', title, body, action }: { icon?: IconName; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="state">
      <div className="state__icon"><Icon name={icon} size={24} /></div>
      <h2 className="state__title">{title}</h2>
      <p className="state__body">{body}</p>
      {action}
    </div>
  )
}
export function ErrorState({ title, body, onRetry, retryLabel = 'Try again' }: { title: string; body: string; onRetry?: () => void; retryLabel?: string }) {
  return (
    <div className="state state--error" role="alert">
      <div className="state__icon"><Icon name="alert" size={24} /></div>
      <h2 className="state__title">{title}</h2>
      <p className="state__body">{body}</p>
      {onRetry && <SecondaryButton icon="refresh" onClick={onRetry}>{retryLabel}</SecondaryButton>}
    </div>
  )
}
export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="skeleton" role="status" aria-label={label}>
      <i /><i /><i />
      <span className="sr-only">{label}</span>
    </div>
  )
}

/** Compact notification row (Facebook-style): icon, 1-line title, 1-line preview, then time and source. Tap to read the rest. */
export function NotificationItem({ icon, tone, title, body, sub, tag, time, unread, onClick }: { icon: IconName; tone: Tone; title: string; body: string; sub?: string; tag?: string; time: string; unread: boolean; onClick: () => void }) {
  return (
    <li>
      <button className="nitem" data-unread={unread} onClick={onClick} aria-label={`${unread ? 'New. ' : ''}${title}. ${body} ${time}`}>
        <span className={`nitem__icon nitem__icon--${tone}`}><Icon name={icon} size={20} /></span>
        <span className="nitem__main">
          <span className="nitem__title">{title}</span>
          <span className="nitem__body">{body}</span>
          <span className="nitem__meta"><span className="nitem__time">{time}</span>{tag && <><i aria-hidden="true">·</i><span>{tag}</span></>}{sub && <><i aria-hidden="true">·</i><span className="nitem__sub">{sub}</span></>}</span>
        </span>
        {unread && <i className="nitem__dot" aria-hidden="true" />}
      </button>
    </li>
  )
}
