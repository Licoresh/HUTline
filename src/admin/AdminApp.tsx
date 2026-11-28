import { useEffect, useState, type FormEvent } from 'react'
import { HutMark, Icon, type IconName } from '../components/icons'
import './admin.css'
import { currentSession, signIn, signOut, type Session } from './data'
import { Activity, Dashboard, Link, Notices, Reports, Settings } from './pages'
import { Btn, Field, ToastHost } from './ui'

const NAV: { to: string; label: string; icon: IconName; match: (p: string) => boolean }[] = [
  { to: '/admin', label: 'Dashboard', icon: 'home', match: (p) => p === '' },
  { to: '/admin/reports', label: 'Reports', icon: 'clipboard', match: (p) => p.startsWith('/reports') },
  { to: '/admin/notices', label: 'Notices', icon: 'bell', match: (p) => p.startsWith('/notices') },
  { to: '/admin/activity', label: 'Activity', icon: 'list', match: (p) => p.startsWith('/activity') },
  { to: '/admin/settings', label: 'Settings', icon: 'tune', match: (p) => p.startsWith('/settings') },
]

function usePath(): string {
  const [p, setP] = useState(location.pathname)
  useEffect(() => { const f = () => setP(location.pathname); window.addEventListener('popstate', f); return () => window.removeEventListener('popstate', f) }, [])
  return p
}

export default function AdminApp() {
  const [session, setSession] = useState<Session | null>(currentSession)
  // The admin site is light mode only, whatever the resident app is set to.
  useEffect(() => {
    const root = document.documentElement
    const prev = root.dataset.theme
    root.dataset.theme = 'light'
    document.title = 'HUTline Admin'
    return () => { if (prev) root.dataset.theme = prev }
  }, [])
  if (!session) return <Gate onIn={setSession} />
  return <ToastHost><Shell session={session} onSignOut={() => { signOut(session.name); setSession(null); history.replaceState({}, '', '/admin') }} /></ToastHost>
}

function Gate({ onIn }: { onIn: (s: Session) => void }) {
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [err, setErr] = useState<{ name?: string; code?: string }>({})
  const [busy, setBusy] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const x: typeof err = {}
    if (name.trim().length < 2) x.name = 'Enter your name so changes show who made them.'
    if (!code.trim()) x.code = 'Enter the admin access code.'
    setErr(x)
    if (x.name || x.code) return
    setBusy(true)
    const s = signIn(name, code)
    if (s) onIn(s); else { setErr({ code: 'That access code is not correct.' }); setBusy(false) }
  }
  return (
    <div className="adm adm-gate">
      <form className="adm-gate__card" onSubmit={submit} noValidate>
        <div className="adm-gate__brand"><HutMark size={40} /><div><b>HUTline</b><span>Admin</span></div></div>
        <h1>Sign in to the admin site</h1>
        <p className="adm-muted">For HUTline service staff. Residents use the resident app.</p>
        <Field label="Your name" error={err.name}>{(p) => <input {...p} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="Admin access code" error={err.code}>{(p) => <input {...p} type="password" autoComplete="current-password" value={code} onChange={(e) => setCode(e.target.value)} />}</Field>
        <Btn variant="primary" type="submit" busy={busy}>Sign in</Btn>
        <a className="adm-gate__back" href="/?view=device">Open the resident app</a>
      </form>
    </div>
  )
}

function Shell({ session, onSignOut }: { session: Session; onSignOut: () => void }) {
  const path = usePath()
  const rest = path.replace(/^\/admin/, '').replace(/\/+$/, '')
  const detailRef = rest.startsWith('/reports/') ? decodeURIComponent(rest.slice('/reports/'.length)) : undefined
  const page = (() => {
    if (rest === '') return <Dashboard />
    if (rest === '/reports' || detailRef) return <Reports detailRef={detailRef} who={session.name} />
    if (rest === '/notices') return <Notices who={session.name} />
    if (rest === '/activity') return <Activity />
    if (rest === '/settings') return <Settings session={session} onSignOut={onSignOut} />
    return <NotFound />
  })()
  const current = NAV.find((n) => n.match(rest))
  useEffect(() => { document.title = `${current?.label ?? 'Admin'} · HUTline Admin`; window.scrollTo(0, 0) }, [current?.label, detailRef])

  return (
    <div className="adm">
      <aside className="adm-side" aria-label="Admin navigation">
        <div className="adm-side__brand"><HutMark size={32} /><div><b>HUTline</b><span>Admin</span></div></div>
        <nav className="adm-side__nav">
          {NAV.map((n) => <Link key={n.to} to={n.to} className="adm-nav" aria-current={n === current ? 'page' : undefined}><Icon name={n.icon} size={20} /><span>{n.label}</span></Link>)}
        </nav>
        <div className="adm-side__foot">
          <a className="adm-nav" href="/?view=device"><Icon name="globe" size={20} /><span>Resident app</span></a>
        </div>
      </aside>
      <div className="adm-main">
        <header className="adm-top">
          <div className="adm-top__brand"><HutMark size={28} /><b>HUTline Admin</b></div>
          <span className="adm-top__where">HUTline Admin</span>
          <div className="adm-top__user">
            <span className="adm-top__name"><Icon name="user" size={18} />{session.name}</span>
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
