import { useEffect, useRef, useState, type FormEvent } from 'react'
import { catLabel, CATEGORIES, STATUS_LABEL } from '../data/sample'
import { Tile } from './ui'
import { HutMark, Icon, type IconName } from '../components/icons'
import './admin.css'
import { currentSession, loadPrefs, markSeen, notifications, savePrefs, signIn, signOut, type Session } from './data'
import { Schedules } from './schedules'
import { Activity, Dashboard, Link, Notices, Reports, Residents, Settings, nav } from './pages'
import { Badge, Btn, Field, ToastHost } from './ui'

const NAV: { to: string; label: string; icon: IconName; match: (p: string) => boolean }[] = [
  { to: '/admin', label: 'Dashboard', icon: 'home', match: (p) => p === '' },
  { to: '/admin/reports', label: 'Reports', icon: 'clipboard', match: (p) => p.startsWith('/reports') },
  { to: '/admin/notices', label: 'Notices', icon: 'bell', match: (p) => p.startsWith('/notices') },
  { to: '/admin/schedules', label: 'Schedules', icon: 'calendar', match: (p) => p.startsWith('/schedules') },
  { to: '/admin/residents', label: 'Residents', icon: 'user', match: (p) => p.startsWith('/residents') },
  { to: '/admin/activity', label: 'Activity', icon: 'list', match: (p) => p.startsWith('/activity') },
  { to: '/admin/settings', label: 'Settings', icon: 'tune', match: (p) => p.startsWith('/settings') },
]

function usePath(): string {
  const [p, setP] = useState(location.pathname + location.search)
  useEffect(() => { const f = () => setP(location.pathname + location.search); window.addEventListener('popstate', f); return () => window.removeEventListener('popstate', f) }, [])
  return p
}

export default function AdminApp() {
  // The resident app's Open admin button links with ?login=1: that always starts at the sign-in screen, even if this tab signed in before.
  const [session, setSession] = useState<Session | null>(() => {
    if (new URLSearchParams(location.search).get('login') === '1') { try { sessionStorage.removeItem('hutline.admin.session') } catch { /* ignore */ } history.replaceState({}, '', location.pathname) }
    return currentSession()
  })
  // The admin site is light mode only, whatever the resident app is set to.
  useEffect(() => {
    const root = document.documentElement
    const prev = root.dataset.theme
    root.dataset.theme = 'light'
    document.title = 'HUTline Admin'
    return () => { if (prev) root.dataset.theme = prev }
  }, [])
  if (!session) return <Gate onIn={setSession} />
  return <ToastHost><Shell session={session} onSession={setSession} onSignOut={() => { signOut(session.name); setSession(null); history.replaceState({}, '', '/admin') }} /></ToastHost>
}

function Gate({ onIn }: { onIn: (s: Session) => void }) {
  const [name, setName] = useState('')
  const [pw, setPw] = useState('')
  const [show, setShow] = useState(false)
  // A prototype: any name and any password (or none) signs you in. The password is not checked.
  const submit = (e: FormEvent) => { e.preventDefault(); onIn(signIn(name)) }
  return (
    <div className="adm adm-gate">
      <form className="adm-gate__card" onSubmit={submit}>
        <div className="adm-gate__brand"><HutMark size={44} /><div><b>HUTline</b><span>Admin</span></div></div>
        <h1>Sign in</h1>
        <Field label="Your name" icon="user" hint="Optional. It is shown next to the changes you make.">{(p) => <input {...p} autoComplete="name" autoFocus value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="Password" icon="lock">{(p) => <div className="adm-pw"><input {...p} type={show ? 'text' : 'password'} autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /><button type="button" className="adm-pw__eye" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}><Icon name="eye" size={20} /></button></div>}</Field>
        <Btn variant="primary" type="submit">Sign in</Btn>
        <a className="adm-btn adm-btn--quiet adm-gate__back" href="/?view=device"><Icon name="globe" size={18} />Open the resident app</a>
      </form>
    </div>
  )
}

function Shell({ session, onSession, onSignOut }: { session: Session; onSession: (s: Session) => void; onSignOut: () => void }) {
  const [rail, setRail] = useState(() => loadPrefs().rail)
  const setRailTo = (v: boolean) => { setRail(v); savePrefs({ rail: v }) }
  const toggleRail = () => setRailTo(!rail)
  // "/" jumps to the search box, like most work tools
  useEffect(() => {
    const key = (e: KeyboardEvent) => { const t = e.target as HTMLElement; if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !t.isContentEditable) { e.preventDefault(); document.querySelector<HTMLInputElement>('.adm-top__search input')?.focus() } }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])
  const full = usePath()
  const path = full.split('?')[0]
  const rest = path.replace(/^\/admin/, '').replace(/\/+$/, '')
  const detailRef = rest.startsWith('/reports/') ? decodeURIComponent(rest.slice('/reports/'.length)) : undefined
  const residentId = rest.startsWith('/residents/') ? decodeURIComponent(rest.slice('/residents/'.length)) : undefined
  const page = (() => {
    if (rest === '') return <Dashboard name={session.name} />
    if (rest === '/reports' || detailRef) return <Reports key={full.includes('/reports/') ? 'detail' : full} detailRef={detailRef} who={session.name} />
    if (rest === '/notices') return <Notices who={session.name} />
    if (rest === '/schedules') return <Schedules who={session.name} />
    if (rest === '/residents' || residentId) return <Residents key={residentId ? 'detail' : 'list'} detailId={residentId} who={session.name} />
    if (rest === '/activity') return <Activity />
    if (rest === '/settings' || rest.startsWith('/settings/')) return <Settings section={rest.split('/')[2] ?? 'account'} session={session} rail={rail} onRail={setRailTo} onSession={onSession} onSignOut={onSignOut} />
    return <NotFound />
  })()
  const current = NAV.find((n) => n.match(rest))
  useEffect(() => { document.title = `${current?.label ?? 'Admin'} · HUTline Admin`; window.scrollTo(0, 0) }, [current?.label, detailRef])

  return (
    <div className={`adm${rail ? ' adm--rail' : ''}`}>
      <aside className="adm-side" aria-label="Admin navigation">
        <div className="adm-side__brand">
          <HutMark size={32} /><div><b>HUTline</b><span>Admin</span></div>
          <button className="adm-menu" onClick={toggleRail} aria-expanded={!rail} aria-label={rail ? 'Expand the sidebar' : 'Collapse the sidebar'} title={rail ? 'Expand the sidebar' : 'Collapse the sidebar'}><Icon name="list" size={22} /></button>
        </div>
        <nav className="adm-side__nav">
          {NAV.map((n) => <Link key={n.to} to={n.to} className="adm-nav" aria-current={n === current ? 'page' : undefined}><Tile icon={n.icon} size="sm" /><span>{n.label}</span></Link>)}
        </nav>
        <div className="adm-side__foot">
          <a className="adm-nav" href="/?view=device"><Tile icon="globe" size="sm" /><span>Resident app</span></a>
        </div>
      </aside>
      <div className="adm-main">
        <header className="adm-top">
          <div className="adm-top__brand"><HutMark size={28} /><b>HUTline Admin</b></div>
          <span className="adm-top__where">HUTline Admin</span>
          <TopSearch />
          <div className="adm-top__user">
            <Bell />
            <span className="adm-top__name"><Tile icon="user" size="sm" />{session.name}</span>
            <Btn variant="quiet" icon="logout" onClick={onSignOut}><span className="adm-hide-sm">Sign out</span></Btn>
          </div>
        </header>
        <main className="adm-content" id="main" tabIndex={-1}>{page}</main>
      </div>
      <nav className="adm-tabbar" aria-label="Admin navigation">
        {NAV.map((n) => <Link key={n.to} to={n.to} className="adm-tab" aria-current={n === current ? 'page' : undefined}><Icon name={n.icon} size={22} /><span>{n.label}</span></Link>)}
      </nav>
    </div>
  )
}

function NotFound() {
  return <div className="adm-empty"><span><Icon name="alert" size={26} /></span><h3>This page does not exist</h3><p>Use the navigation to go to a page that does.</p><Link to="/admin" className="adm-btn adm-btn--primary">Go to the dashboard</Link></div>
}

/** Find a report from any page: type a reference or a word and the Reports page opens filtered. */
function TopSearch() {
  const [v, setV] = useState('')
  return (
    <form className="adm-top__search" role="search" onSubmit={(e) => { e.preventDefault(); if (v.trim()) { nav(`/admin/reports?q=${encodeURIComponent(v.trim())}`); setV('') } }}>
      <Icon name="search" size={20} /><input type="search" value={v} onChange={(e) => setV(e.target.value)} placeholder="Find a report" aria-label="Find a report" />
    </form>
  )
}

/** Reports that are still open and that this admin has not opened yet. Opening one, or "Mark all as read", clears its dot. */
function Bell() {
  const [open, setOpen] = useState(false)
  const [, bump] = useState(0)
  const [view, setView] = useState<'all' | 'new'>('all')
  const box = useRef<HTMLDivElement>(null)
  const list = notifications()
  const unread = list.filter((n) => n.unread).length
  const shown = view === 'new' ? list.filter((n) => n.unread) : list
  useEffect(() => {
    if (!open) return
    const out = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', out); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc) }
  }, [open])
  const ago = (iso: string) => { const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 6e4)); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago` }
  return (
    <div className="adm-bell" ref={box}>
      <button className="adm-bell__btn" aria-label={unread ? `Notifications, ${unread} new` : 'Notifications'} aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}>
        <Icon name="bell" size={22} />{unread > 0 && <b>{unread > 9 ? '9+' : unread}</b>}
      </button>
      {open && (
        <div className="adm-bell__pop" role="region" aria-label="Notifications">
          <div className="adm-bell__head">
            <Tile icon="bell" size="sm" /><h2>Notifications</h2>{unread > 0 && <span className="adm-bell__count">{unread} new</span>}
            <button className="adm-bell__all" disabled={!unread} onClick={() => { markSeen(list.map((n) => n.report.ref)); bump((x) => x + 1) }}>Mark all read</button>
          </div>
          <div className="adm-bell__tabs" role="group" aria-label="Show">
            {([['all', 'All', list.length], ['new', 'Unread', unread]] as const).map(([id, label, n]) => <button key={id} aria-pressed={view === id} onClick={() => setView(id)}>{label}<span>{n}</span></button>)}
          </div>
          {shown.length === 0 ? <p className="adm-bell__none"><Icon name="checkCircle" size={22} />{list.length === 0 ? 'Nothing needs a look. Open reports show up here.' : 'You are all caught up.'}</p> : (
            <ul>
              {shown.slice(0, 6).map(({ report: r, unread: u }) => (
                <li key={r.ref}>
                  <Link to={`/admin/reports/${r.ref}`} className={`adm-bell__row${u ? ' is-new' : ''}`} onNav={() => { markSeen([r.ref]); setOpen(false) }}>
                    <Tile icon={CATEGORIES.find((c) => c.id === r.category)?.icon ?? 'clipboard'} />
                    <span>
                      <b>{catLabel(r.category)}</b>
                      <small>{r.barangay}{r.sitio ? ` · ${r.sitio}` : ''}</small>
                      <small className="adm-bell__meta"><Badge tone={r.status === 'field' ? 'warn' : r.status === 'review' ? 'info' : 'none'}>{STATUS_LABEL[r.status]}</Badge>{ago(r.submittedAt)}</small>
                    </span>
                    {u && <i aria-label="Unread" />}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link to="/admin/reports" className="adm-bell__foot" onNav={() => setOpen(false)}>View all reports<Icon name="right" size={16} /></Link>
        </div>
      )}
    </div>
  )
}
