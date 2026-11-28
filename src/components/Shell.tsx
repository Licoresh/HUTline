import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Tab } from '../types'
import { useApp } from '../state/store'
import { HutMark, Icon, type IconName } from './icons'
import { IconButton } from './ui'

export type Layout = 'compact' | 'medium' | 'expanded'
const LayoutCtx = createContext<{ layout: Layout; overlay: HTMLElement | null }>({ layout: 'compact', overlay: null })
export const useLayout = () => useContext(LayoutCtx)

/** Persistent frame: safe areas, container-based layout class, offline notice, overlay layer, keyboard awareness. */
export function AppShell({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [layout, setLayout] = useState<Layout>('compact')
  const [overlay, setOverlay] = useState<HTMLElement | null>(null)
  const { online } = useApp()

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => {
      const w = e.contentRect.width
      setLayout(w >= 840 ? 'expanded' : w >= 600 ? 'medium' : 'compact')
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Keyboard: on real devices the visual viewport shrinks; hide the dock so it never covers the composer.
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const on = () => ref.current?.toggleAttribute('data-kb', window.innerHeight - vv.height > 140)
    vv.addEventListener('resize', on)
    return () => vv.removeEventListener('resize', on)
  }, [])

  return (
    <div className="shell" ref={ref} data-layout={layout}>
      <LayoutCtx.Provider value={{ layout, overlay }}>
        {!online && (
          <div className="shell__notice" role="status">
            <Icon name="offline" size={16} /> You’re offline. Showing the last saved information.
          </div>
        )}
        {children}
      </LayoutCtx.Provider>
      <div className="overlay-root" ref={setOverlay} />
    </div>
  )
}

interface ScreenProps {
  header?: ReactNode
  footer?: ReactNode
  dock?: boolean
  variant?: 'tab' | 'full' | 'dark'
  scroll?: boolean
  children: ReactNode
}
export function Screen({ header, footer, dock, variant, scroll = true, children }: ScreenProps) {
  const v = variant ?? (dock ? 'tab' : 'full')
  return (
    <div className={`screen screen--${v}`}>
      {header}
      <main className={scroll ? 'main' : 'main main--fixed'} id="main">{children}</main>
      {footer && <div className="footer"><div className="footer__inner">{footer}</div></div>}
      {dock && <HUTDock />}
    </div>
  )
}

interface HeaderProps { title: string; sub?: string; back?: boolean | (() => void); actions?: ReactNode; small?: boolean; brand?: boolean; icon?: IconName }
export function PageHeader({ title, sub, back, actions, small, brand, icon }: HeaderProps) {
  const { back: goBack } = useApp()
  return (
    <header className="header">
      {back && <IconButton label="Back" icon="back" className="header__lead" onClick={typeof back === 'function' ? back : goBack} />}
      {brand && <HutMark size={32} />}
      {icon && <span className="header__icon" aria-hidden="true"><Icon name={icon} size={22} /></span>}
      <div className="header__text">
        <h1 className={small ? 'header__title header__title--small' : 'header__title'}>{title}</h1>
        {sub && <p className="header__sub">{sub}</p>}
      </div>
      {actions && <div className="header__actions">{actions}</div>}
    </header>
  )
}

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'updates', label: 'Updates', icon: 'list' },
  { id: 'schedule', label: 'Schedule', icon: 'calendar' },
  { id: 'ask', label: 'HUTTIE', icon: 'chat' },
  { id: 'me', label: 'Me', icon: 'user' },
]
export function HUTDock() {
  const { s, goTab } = useApp()
  const top = s.stack[s.stack.length - 1]
  const active = top.name === 'tab' ? top.tab : undefined
  return (
    <nav className="dock" aria-label="Main">
      {TABS.map((t) => (
        <button key={t.id} className="dock__item" aria-current={active === t.id ? 'page' : undefined} onClick={() => goTab(t.id)}>
          <Icon name={t.icon} size={24} />
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  )
}

/* ===== Desktop preview: lives outside the app; real phones/tablets get the app edge to edge ===== */
function useMedia(q: string) {
  const [m, setM] = useState(() => window.matchMedia(q).matches)
  useEffect(() => {
    const mq = window.matchMedia(q)
    const f = () => setM(mq.matches)
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [q])
  return m
}
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))

export function DevicePreview({ children }: { children: ReactNode }) {
  // The admin site links here with ?view=device so the resident app always opens in its phone and tablet preview, at any window size.
  const forced = typeof location !== 'undefined' && new URLSearchParams(location.search).get('view') === 'device'
  const framed = useMedia('(min-width: 900px) and (pointer: fine)') || forced
  const [mode, setMode] = useState<'phone' | 'tablet'>(() => {
    try { return localStorage.getItem('hutline.preview') === 'tablet' ? 'tablet' : 'phone' } catch { return 'phone' }
  })
  const [orient, setOrient] = useState<'landscape' | 'portrait'>(() => {
    try { return localStorage.getItem('hutline.orient') === 'portrait' ? 'portrait' : 'landscape' } catch { return 'landscape' }
  })
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight })
  const [clock, setClock] = useState(() => new Date())

  useEffect(() => {
    const f = () => setVp({ w: window.innerWidth, h: window.visualViewport?.height ?? window.innerHeight })
    window.addEventListener('resize', f)
    window.visualViewport?.addEventListener('resize', f)
    const i = setInterval(() => setClock(new Date()), 20000)
    return () => { window.removeEventListener('resize', f); window.visualViewport?.removeEventListener('resize', f); clearInterval(i) }
  }, [])
  useEffect(() => { try { localStorage.setItem('hutline.preview', mode); localStorage.setItem('hutline.orient', orient) } catch { /* ignore */ } }, [mode, orient])

  if (!framed) return <div className="native" style={{ ['--app-h' as string]: `${vp.h}px` }}>{children}</div>

  const pad = mode === 'phone' ? 12 : 14
  const avail = { w: vp.w - 48, h: vp.h - 76 }
  const portrait = mode === 'tablet' && orient === 'portrait'
  const sw = mode === 'phone' ? 390 : portrait ? 768 : 1024
  const sh = mode === 'phone' ? clamp(avail.h - 2 * pad, 560, 844) : portrait ? 1024 : 768
  const tw = sw + 2 * pad, th = sh + 2 * pad
  const k = Math.min(1, avail.w / tw, avail.h / th)
  const time = clock.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit', hour12: false })

  return (
    <div className="stage">
      <div className="stage__bar">
        <div className="stage__brand">
          <HutMark size={32} />
          <div>HUTline<small>Resident app preview</small></div>
        </div>
        <div className="row">
          {mode === 'tablet' && (
            <div className="stage__switch" role="group" aria-label="Tablet orientation">
              <button aria-pressed={orient === 'portrait'} onClick={() => setOrient('portrait')}>Portrait</button>
              <button aria-pressed={orient === 'landscape'} onClick={() => setOrient('landscape')}>Landscape</button>
            </div>
          )}
          <div className="stage__switch" role="group" aria-label="Preview device">
            <button aria-pressed={mode === 'phone'} onClick={() => setMode('phone')}>Phone</button>
            <button aria-pressed={mode === 'tablet'} onClick={() => setMode('tablet')}>Tablet</button>
          </div>
          <a className="btn btn--secondary btn--sm" href="/admin?login=1">Open admin</a>
          <button className="btn btn--tertiary btn--sm" onClick={() => { try { localStorage.clear() } catch { /* ignore */ } location.reload() }}>Reset app data</button>
        </div>
      </div>
      <div className="stage__viewport">
        <div className="device-fit" style={{ width: tw * k, height: th * k }}>
          <div className={`device device--${mode}`} style={{ width: tw, height: th, transform: k < 1 ? `scale(${k})` : undefined }}>
            <div className="device__screen" style={{ width: sw, height: sh }}>
              <div className="device__status" aria-hidden="true">
                <span>{time}</span>
                <span className="row" style={{ gap: 6 }}><Icon name="signal" size={16} /><svg width="24" height="12" viewBox="0 0 24 12"><rect x=".5" y=".5" width="20" height="11" rx="3" fill="none" stroke="currentColor" /><rect x="2" y="2" width="14" height="8" rx="1.5" fill="currentColor" /><rect x="21.500" y="4" width="2" height="4" rx="1" fill="currentColor" /></svg></span>
              </div>
              <div className="device__island" aria-hidden="true" />
              {children}
              <div className="device__home" aria-hidden="true" />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
