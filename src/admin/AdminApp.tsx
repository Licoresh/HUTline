import { useEffect, useState, type FormEvent } from 'react'
import { Tile } from './ui'
import { HutMark, Icon, type IconName } from '../components/icons'
import './admin.css'
import { currentSession, loadPrefs, savePrefs, signIn, signOut, type Session } from './data'
import { Activity, Dashboard, Link, Notices, Reports, Residents, Settings, nav } from './pages'
import { Btn, Field, ToastHost } from './ui'

const NAV: { to: string; label: string; icon: IconName; match: (p: string) => boolean }[] = [
  { to: '/admin', label: 'Dashboard', icon: 'home', match: (p) => p === '' },
  { to: '/admin/reports', label: 'Reports', icon: 'clipboard', match: (p) => p.startsWith('/reports') },
  { to: '/admin/notices', label: 'Notices', icon: 'bell', match: (p) => p.startsWith('/notices') },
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

/** Shown and filled in on the sign-in screen so a prototype visitor can see what to type. It is not checked. */
const SAMPLE_PASSWORD = 'hutline123'

function Gate({ onIn }: { onIn: (s: Session) => void }) {
  const [name, setName] = useState('')
  const [pw, setPw] = useState(SAMPLE_PASSWORD)
  const [show, setShow] = useState(false)
  // A prototype: any name and any password (or none) signs you in. The sample password is filled in for you.
  const submit = (e: FormEvent) => { e.preventDefault(); onIn(signIn(name)) }
  return (
    <div className="adm adm-gate">
      <form className="adm-gate__card" onSubmit={submit}>
        <div className="adm-gate__brand"><HutMark size={44} /><div><b>HUTline</b><span>Admin</span></div></div>
        <h1>Sign in</h1>
        <Field label="Your name" hint="Optional. It is shown next to the changes you make.">{(p) => <input {...p} autoComplete="name" autoFocus value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="Password" hint={`Sample password: ${SAMPLE_PASSWORD}. Any password works in this prototype.`}>{(p) => <div className="adm-pw"><input {...p} type={show ? 'text' : 'password'} autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /><button type="button" className="adm-pw__eye" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}><Icon name="eye" size={20} /></button></div>}</Field>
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
      <input type="search" value={v} onChange={(e) => setV(e.target.value)} placeholder="Find a report" aria-label="Find a report" />
    </form>
  )
}
