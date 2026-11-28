import { useId, useMemo, useState } from 'react'
import { BARANGAYS } from '../data/sample'
import { norm } from '../lib/chat'
import { useApp } from '../state/store'
import { HutMark, Icon } from '../components/icons'
import { PageHeader, Screen } from '../components/Shell'
import { Banner, EmptyState, PrimaryButton, SearchField, SecondaryButton, TertiaryButton } from '../components/ui'

/** A droplet forms, falls, hits the water: crown splash, flying droplets, and perspective ripples. */
const SPLASH = [
  { dx: -46, up: -34, s: 1 }, { dx: -26, up: -52, s: 0.8 }, { dx: 0, up: -62, s: 1.1 }, { dx: 24, up: -50, s: 0.75 }, { dx: 44, up: -36, s: 0.95 },
]
function DropScene() {
  const id = useId().replace(/:/g, '')
  return (
    <div className="dscene" aria-hidden="true">
      <svg viewBox="0 0 300 250" focusable="false">
        <defs>
          <radialGradient id={`${id}d`} cx="38%" cy="34%" r="75%"><stop offset="0" stopColor="#eaffff" /><stop offset=".35" stopColor="#8fdcff" /><stop offset="1" stopColor="#1b86d4" /></radialGradient>
          <radialGradient id={`${id}p`} cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#57c7f2" stopOpacity=".55" /><stop offset=".7" stopColor="#1f8fd0" stopOpacity=".28" /><stop offset="1" stopColor="#1f8fd0" stopOpacity="0" /></radialGradient>
          <linearGradient id={`${id}j`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d8f6ff" /><stop offset="1" stopColor="#4fb8ec" /></linearGradient>
        </defs>
        <ellipse cx="150" cy="206" rx="146" ry="36" fill={`url(#${id}p)`} />
        <g className="dscene__ripples" fill="none" stroke="#bdeeff" strokeWidth="2.2">
          <ellipse cx="150" cy="206" rx="120" ry="28" /><ellipse cx="150" cy="206" rx="120" ry="28" /><ellipse cx="150" cy="206" rx="120" ry="28" />
        </g>
        <ellipse className="dscene__dimple" cx="150" cy="206" rx="22" ry="5" fill="#0d4f86" opacity=".0" />
        <g className="dscene__crown" fill={`url(#${id}j)`} opacity=".85">
          <path d="M122 208c-8-12-9-26-2-36 2 9 8 14 15 16 4 1 8 3 10 6v14z" /><path d="M178 208c8-12 9-26 2-36-2 9-8 14-15 16-4 1-8 3-10 6v14z" />
        </g>
        <path className="dscene__jet" d="M150 206c-7-2-9-22-6-40 1.500-9 4.500-16 6-22 1.500 6 4.500 13 6 22 3 18 1 38-6 40z" fill={`url(#${id}j)`} opacity=".92" />
        {SPLASH.map((p, i) => (
          <g key={i} className="dscene__spl" style={{ ['--dx' as string]: `${p.dx}px`, ['--up' as string]: `${p.up}px`, ['--s' as string]: p.s }}>
            <circle cx="150" cy="198" r="3.600" fill="#bfeeff" /><circle cx="148.800" cy="196.800" r="1.100" fill="#fff" />
          </g>
        ))}
        <g className="dscene__drop">
          <path d="M150 38c3 6.500 13 19 13 31a13 13 0 0 1-26 0c0-12 10-24.500 13-31z" fill={`url(#${id}d)`} />
          <path d="M143.500 56c-2 4-3.200 8-2.400 12" stroke="#fff" strokeWidth="2.600" strokeLinecap="round" fill="none" opacity=".85" />
          <ellipse cx="156" cy="75.500" rx="4.200" ry="2" fill="#fff" opacity=".35" />
        </g>
      </svg>
    </div>
  )
}

export function Welcome() {
  const { patch, push, goHome } = useApp()
  return (
    <Screen variant="full">
      <div className="welcome">
        <div className="welcome__body">
          <div className="welcome__brand">
            <HutMark size={48} />
            <div><b>HUTline</b><span>Help, updates &amp; tracking</span></div>
          </div>
          <h1 className="welcome__title">Water questions, guided to the right next step.</h1>
          <p className="welcome__lead">See water notices and supply schedules for your barangay, ask HUTTIE, and report a problem with a pin on the map and a five-second video.</p>
        </div>
        <DropScene />
        <div className="welcome__actions">
          <PrimaryButton block onClick={() => push({ name: 'area', first: true })}>Choose my barangay</PrimaryButton>
          <SecondaryButton block onClick={() => { patch({ onboarded: true }); goHome() }}>Continue as guest</SecondaryButton>
          <p className="meta">Guests can read notices, check schedules, ask HUTTIE and draft a report. Sign in to submit and track reports.</p>
        </div>
      </div>
    </Screen>
  )
}

export function AreaPicker({ first }: { first?: boolean }) {
  const { s, patch, back, goHome } = useApp()
  const [q, setQ] = useState('')
  const list = useMemo(() => {
    const n = norm(q)
    return BARANGAYS.filter((b) => !n || norm(b.name).includes(n) || b.aliases.some((a) => norm(a).includes(n))).sort((a, b) => Number(b.psgc === s.areaPsgc) - Number(a.psgc === s.areaPsgc) || a.name.localeCompare(b.name)) // your barangay first
  }, [q, s.areaPsgc])
  const choose = (psgc: string) => {
    patch({ areaPsgc: psgc, onboarded: true })
    if (first) goHome()
    else back()
  }
  return (
    <Screen header={<PageHeader title="Choose your barangay" sub="Iligan City has 44 barangays. Notices and schedules follow your choice." back />}>
      <div className="page page--wide stack-4">
        <SearchField label="Search barangays" placeholder="Search, for example Tibanga" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
        {list.length ? (
          <ul className="list list--grid" aria-label="Barangays">
            {list.map((b) => (
              <li key={b.psgc}>
                <button className="item" onClick={() => choose(b.psgc)} aria-current={s.areaPsgc === b.psgc ? 'true' : undefined}>
                  <span className="item__lead"><Icon name="pin" size={20} /></span>
                  <span className="item__body"><span className="item__title">{b.name}</span><span className="item__meta">Iligan City</span></span>
                  {s.areaPsgc === b.psgc ? <span className="item__sel"><Icon name="checkCircle" size={18} />Selected</span> : <Icon name="next" size={20} className="item__chev" />}
                </button>
              </li>
            ))}
          </ul>
        ) : <EmptyState icon="pin" title="No barangay matches" body={`Nothing in Iligan City matches “${q}”. Check the spelling or try part of the name.`} action={<TertiaryButton onClick={() => setQ('')}>Clear search</TertiaryButton>} />}
      </div>
    </Screen>
  )
}

export function SignIn() {
  const { patch, back } = useApp()
  return (
    <Screen header={<PageHeader title="Sign in" back />}>
      <div className="page stack-4">
        <Banner tone="info">You’ll be signed in on this device. No password is needed.</Banner>
        <p className="secondary">Why sign in? Reports contain a private location. Only the signed-in resident can see their own reports and videos.</p>
        <PrimaryButton block onClick={() => { patch({ user: 'resident' }); back() }}>Continue as Alex Santos</PrimaryButton>
        <SecondaryButton block onClick={back}>Not now</SecondaryButton>
      </div>
    </Screen>
  )
}
