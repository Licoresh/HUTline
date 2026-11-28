import { Children, createContext, isValidElement, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactElement, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icon, type IconName } from '../components/icons'

/* ---- buttons and badges ---- */
type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'none'
export function Btn({ variant = 'secondary', icon, busy, children, className = '', ...r }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'quiet' | 'danger'; icon?: IconName; busy?: boolean }) {
  return (
    <button {...r} disabled={r.disabled || busy} className={`adm-btn adm-btn--${variant} ${className}`}>
      {icon && <Icon name={icon} size={18} />}{busy ? 'Working…' : children}
    </button>
  )
}
/** The resident app's status chip: a tint, an icon and a label, so colour is never the only signal. */
export const Badge = ({ tone = 'none', icon, children }: { tone?: Tone; icon?: IconName; children: ReactNode }) => <span className={`status status--${tone}`}>{icon && <Icon name={icon} size={14} />}{children}</span>
/** Square icon button for table and card actions. */
export const IconBtn = ({ icon, label, danger, ...r }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string; danger?: boolean }) => <button {...r} aria-label={label} title={label} className={`adm-iconbtn${danger ? ' adm-iconbtn--danger' : ''}`}><Icon name={icon} size={19} /></button>
export const Tile = ({ icon, size, on }: { icon: IconName; size?: 'sm' | 'lg'; on?: boolean }) => <span className={`adm-tile${size ? ` adm-tile--${size}` : ''}${on ? ' adm-tile--on' : ''}`} aria-hidden="true"><Icon name={icon} size={size === 'lg' ? 24 : size === 'sm' ? 18 : 20} /></span>

/* ---- form field ---- */
export function Field({ label, hint, error, icon, children }: { label: string; hint?: string; error?: string; icon?: IconName; children: (p: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) => ReactNode }) {
  const id = useId()
  const d = error || hint ? `${id}-d` : undefined
  return (
    <div className="adm-field">
      <label htmlFor={id} className={icon ? 'adm-field__label' : undefined}>{icon && <Icon name={icon} size={18} />}{label}</label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': d })}
      {(error || hint) && <p id={d} className={error ? 'adm-field__err' : 'adm-field__hint'} role={error ? 'alert' : undefined}>{error ?? hint}</p>}
    </div>
  )
}

/* ---- panel: a side drawer on wide screens, a full-width sheet on phones; dialog = centred modal ---- */
export function Panel({ title, kind = 'drawer', onClose, children, footer }: { title: string; kind?: 'drawer' | 'dialog'; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    ref.current?.focus()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'Tab' && ref.current) { // keep focus inside
        const f = ref.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])')
        if (!f.length) return
        const first = f[0], last = f[f.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
      }
    }
    document.addEventListener('keydown', key)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = ''; prev?.focus?.() }
  }, [onClose])
  return (
    <div className="adm-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} className={`adm-panel adm-panel--${kind}`}>
        <header className="adm-panel__head">
          <h2 id={titleId}>{title}</h2>
          <button className="adm-icon" onClick={onClose} aria-label="Close"><Icon name="close" size={20} /></button>
        </header>
        <div className="adm-panel__body">{children}</div>
        {footer && <footer className="adm-panel__foot">{footer}</footer>}
      </div>
    </div>
  )
}

/** Confirmation before something that cannot be undone. */
export function Confirm({ title, body, confirm, danger, busy, onConfirm, onClose }: { title: string; body: ReactNode; confirm: string; danger?: boolean; busy?: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <Panel kind="dialog" title={title} onClose={onClose} footer={<><Btn variant="secondary" onClick={onClose}>Cancel</Btn><Btn variant={danger ? 'danger' : 'primary'} busy={busy} onClick={onConfirm}>{confirm}</Btn></>}>
      <div className="adm-prose">{body}</div>
    </Panel>
  )
}

/* ---- toasts ---- */
interface Toast { id: number; tone: 'ok' | 'bad'; text: string }
const ToastCtx = createContext<(tone: Toast['tone'], text: string) => void>(() => undefined)
export const useToast = () => useContext(ToastCtx)
export function ToastHost({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([])
  const push = useCallback((tone: Toast['tone'], text: string) => {
    const id = Date.now() + Math.random()
    setList((l) => [...l, { id, tone, text }])
    window.setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 4500)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="adm-toasts" aria-live="polite">
        {list.map((t) => <div key={t.id} className={`adm-toast adm-toast--${t.tone}`} role={t.tone === 'bad' ? 'alert' : 'status'}><Icon name={t.tone === 'ok' ? 'checkCircle' : 'alert'} size={18} />{t.text}</div>)}
      </div>
    </ToastCtx.Provider>
  )
}

/* ---- page parts ---- */
export function PageHead({ title, sub, actions, icon }: { title: string; sub: string; actions?: ReactNode; icon?: IconName }) {
  return (
    <div className="adm-pagehead">
      <div className="adm-pagehead__lead">{icon && <Tile icon={icon} size="lg" />}<div><h1>{title}</h1><p>{sub}</p></div></div>
      {actions && <div className="adm-pagehead__acts">{actions}</div>}
    </div>
  )
}
export function Empty({ icon, title, body, action }: { icon: IconName; title: string; body: string; action?: ReactNode }) {
  return <div className="adm-empty"><Tile icon={icon} size="lg" /><h3>{title}</h3><p>{body}</p>{action}</div>
}
export function ErrorBox({ text, retry }: { text: string; retry?: () => void }) {
  return <div className="adm-error" role="alert"><Icon name="alert" size={20} /><div><b>Something went wrong.</b><p>{text}</p></div>{retry && <Btn onClick={retry}>Try again</Btn>}</div>
}
export function Pager({ page, pages, total, per, onPage }: { page: number; pages: number; total: number; per: number; onPage: (p: number) => void }) {
  if (total <= per) return <p className="adm-pager__count">{total} {total === 1 ? 'record' : 'records'}</p>
  const from = (page - 1) * per + 1, to = Math.min(total, page * per)
  return (
    <nav className="adm-pager" aria-label="Pagination">
      <p className="adm-pager__count">{from}–{to} of {total}</p>
      <div>
        <Btn variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)} icon="left">Previous</Btn>
        <span className="adm-pager__at">Page {page} of {pages}</span>
        <Btn variant="secondary" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next<Icon name="right" size={18} /></Btn>
      </div>
    </nav>
  )
}

/** One line of a settings page: what it is and what it does on the left, the control on the right (stacked on phones). */
export function SettingRow({ title, desc, children, danger }: { title: string; desc?: ReactNode; children?: ReactNode; danger?: boolean }) {
  return (
    <div className={`adm-srow${danger ? ' adm-srow--danger' : ''}`}>
      <div className="adm-srow__text"><b>{title}</b>{desc && <p>{desc}</p>}</div>
      {children && <div className="adm-srow__ctl">{children}</div>}
    </div>
  )
}
export function Toggle({ on, label, onChange }: { on: boolean; label: string; onChange: (v: boolean) => void }) {
  return <button role="switch" aria-checked={on} aria-label={label} className={`adm-switch${on ? ' adm-switch--on' : ''}`} onClick={() => onChange(!on)}><i /></button>
}

/* ---- dropdown: a custom list in place of the browser's own, so it matches the rest of the site ---- */
export function Select({ value, onChange, children, id, className = '', ...aria }: { value: string | number; onChange: (e: { target: { value: string } }) => void; children: ReactNode; id?: string; className?: string; 'aria-label'?: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) {
  const opts = Children.toArray(children).filter(isValidElement).map((c) => { const e = c as ReactElement<{ value: string | number; children: ReactNode }>; return { value: String(e.props.value), label: e.props.children } })
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(0)
  const [box, setBox] = useState<{ left: number; width: number; top?: number; bottom?: number; max: number }>({ left: 0, width: 0, max: 280 })
  const btn = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const cur = Math.max(0, opts.findIndex((o) => o.value === String(value)))
  const place = () => {
    const r = btn.current!.getBoundingClientRect(); const below = window.innerHeight - r.bottom - 12; const up = below < 200 && r.top > below
    setBox(up ? { left: r.left, width: r.width, bottom: window.innerHeight - r.top + 6, max: Math.min(280, r.top - 12) } : { left: r.left, width: r.width, top: r.bottom + 6, max: Math.min(280, below) })
  }
  const show = () => { place(); setAt(cur); setOpen(true) }
  const pick = (i: number) => { setOpen(false); btn.current?.focus(); if (opts[i] && opts[i].value !== String(value)) onChange({ target: { value: opts[i].value } }) }
  useEffect(() => {
    if (!open) return
    const out = (e: Event) => { if (!list.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false) }
    const close = () => setOpen(false)
    const sc = (e: Event) => { if (!list.current?.contains(e.target as Node) && e.target !== list.current) setOpen(false) }
    document.addEventListener('mousedown', out); window.addEventListener('resize', close); document.addEventListener('scroll', sc, true)
    return () => { document.removeEventListener('mousedown', out); window.removeEventListener('resize', close); document.removeEventListener('scroll', sc, true) }
  }, [open])
  useEffect(() => {
    const l = list.current, c = l?.children[at] as HTMLElement | undefined
    if (!open || !l || !c) return
    if (c.offsetTop < l.scrollTop) l.scrollTop = c.offsetTop - 6
    else if (c.offsetTop + c.offsetHeight > l.scrollTop + l.clientHeight) l.scrollTop = c.offsetTop + c.offsetHeight - l.clientHeight + 6
  }, [open, at])
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && open) { e.nativeEvent.stopPropagation(); e.preventDefault(); setOpen(false); return }
    if (e.key === 'Tab') { setOpen(false); return }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '].includes(e.key)) {
      e.preventDefault()
      if (!open) { if (e.key !== 'Home' && e.key !== 'End') show(); return }
      if (e.key === 'ArrowDown') setAt((a) => Math.min(opts.length - 1, a + 1))
      else if (e.key === 'ArrowUp') setAt((a) => Math.max(0, a - 1))
      else if (e.key === 'Home') setAt(0)
      else if (e.key === 'End') setAt(opts.length - 1)
      else pick(at)
    }
  }
  const lid = useId()
  return (
    <>
      <button ref={btn} type="button" id={id} className={`adm-select2 ${className}`} role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? lid : undefined} aria-activedescendant={open ? `${lid}-${at}` : undefined} {...aria} onClick={() => (open ? setOpen(false) : show())} onKeyDown={key}>
        <span>{opts[cur]?.label}</span><Icon name="down" size={20} />
      </button>
      {open && createPortal(
        <ul ref={list} id={lid} role="listbox" className="adm-menu2" style={{ left: box.left, width: box.width, top: box.top, bottom: box.bottom, maxHeight: box.max }}>
          {opts.map((o, i) => <li key={o.value} id={`${lid}-${i}`} role="option" aria-selected={i === cur} className={`${i === at ? 'is-at ' : ''}${i === cur ? 'is-on' : ''}`} onMouseEnter={() => setAt(i)} onMouseDown={(e) => { e.preventDefault(); pick(i) }}><span>{o.label}</span>{i === cur && <Icon name="check" size={18} />}</li>)}
        </ul>, document.body)}
    </>
  )
}
