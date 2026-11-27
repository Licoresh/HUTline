import { useState, type ReactNode } from 'react'
import type { Lang } from '../types'
import { brgyName } from '../data/sample'
import { useApp, type MotionPref, type ThemePref } from '../state/store'
import { PageHeader, Screen, useLayout } from '../components/Shell'
import { Icon, type IconName } from '../components/icons'
import { BottomSheet, Choice, PrimaryButton, SecondaryButton, Switch } from '../components/ui'

const LANGS: { id: Lang; label: string; hint: string }[] = [
  { id: 'en', label: 'English', hint: 'Notices and HUTTIE in English' },
  { id: 'fil', label: 'Filipino', hint: 'Mga abiso at HUTTIE sa Filipino' },
  { id: 'ceb', label: 'Cebuano', hint: 'Mga pahibalo ug HUTTIE sa Cebuano' },
]
const THEMES: { id: ThemePref; label: string; hint: string }[] = [
  { id: 'dark', label: 'Dark', hint: 'Easy on the eyes at night' },
  { id: 'light', label: 'Light', hint: 'Soft light surfaces' },
  { id: 'system', label: 'Match device', hint: 'Follows your phone setting' },
]

const MOTIONS: { id: MotionPref; label: string; hint: string }[] = [
  { id: 'on', label: 'On', hint: 'Water drops, ripples and flowing waves' },
  { id: 'reduced', label: 'Reduced', hint: 'Still visuals, no looping motion' },
  { id: 'system', label: 'Match device', hint: 'Follows your phone accessibility setting' },
]

function Row({ icon, label, value, onClick, danger, right }: { icon: IconName; label: string; value?: string; onClick?: () => void; danger?: boolean; right?: ReactNode }) {
  const body = (
    <>
      <span className={`srow__icon${danger ? ' srow__icon--danger' : ''}`}><Icon name={icon} size={18} /></span>
      <span className="srow__label">{label}</span>
      {value && <span className="srow__value">{value}</span>}
      {right ?? (onClick && <Icon name="next" size={18} className="srow__chev" />)}
    </>
  )
  return onClick ? <button className={`srow${danger ? ' srow--danger' : ''}`} onClick={onClick}>{body}</button> : <div className="srow">{body}</div>
}
const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="gsec"><h2 className="gtitle">{title}</h2><div className="group">{children}</div></section>
)

export function Me() {
  const { s, patch, push, visibleReports, unread, theme } = useApp()
  const [sheet, setSheet] = useState<'lang' | 'theme' | 'motion' | 'about'>()
  const { layout } = useLayout()
  const wide = layout === 'expanded'
  const resident = s.user === 'resident'
  const name = resident ? 'Alex Santos' : 'Guest'

  return (
    <Screen dock header={<PageHeader title="Profile" icon="user" />}>
      <div className={wide ? 'page page--wide cols2' : 'page stack-6'}>
        <div className="stack-6">
        <section className="pcard" aria-label="Your profile">
          <span className="avatar" aria-hidden="true">{resident ? 'AS' : <Icon name="user" size={30} />}</span>
          <div className="pcard__text">
            <p className="pcard__name">{name}</p>
            <p className="pcard__mail">{resident ? 'alex.santos@hutline.test' : 'Not signed in'}</p>
            <p className="pcard__loc"><Icon name="pin" size={14} />{s.areaPsgc ? `${brgyName(s.areaPsgc)}, Iligan City` : 'No barangay chosen'}</p>
          </div>
        </section>
        {!resident && (
          <div className="stack-3">
            <p className="secondary">Sign in to submit problem reports and follow them from your phone.</p>
            <PrimaryButton block onClick={() => push({ name: 'signin' })}>Sign in</PrimaryButton>
          </div>
        )}

        <Group title="Activity">
          <Row icon="clipboard" label="My reports" value={resident ? String(visibleReports.length) : undefined} onClick={() => push({ name: 'reports' })} />
          <Row icon="bell" label="Notifications" value={unread ? `${unread} new` : undefined} onClick={() => push({ name: 'notifications' })} />
        </Group>

        <Group title="Preferences">
          <Row icon="pin" label="My barangay" value={s.areaPsgc ? brgyName(s.areaPsgc) : 'Choose'} onClick={() => push({ name: 'area' })} />
          <Row icon="globe" label="Language" value={LANGS.find((l) => l.id === s.lang)?.label} onClick={() => setSheet('lang')} />
          <Row icon={theme === 'dark' ? 'moon' : 'sun'} label="Appearance" value={THEMES.find((t) => t.id === s.theme)?.label} onClick={() => setSheet('theme')} />
          <Row icon="drop" label="Animations" value={MOTIONS.find((m) => m.id === s.motion)?.label} onClick={() => setSheet('motion')} />
        </Group>

        </div>
        <div className="stack-6">
        <Group title="Notify me about">
          <Row icon="drop" label="Water notices" right={<Switch label="Water notices" checked={s.prefs.notices} onChange={(v) => patch({ prefs: { ...s.prefs, notices: v } })} />} />
          <Row icon="clipboard" label="Report updates" right={<Switch label="Report updates" checked={s.prefs.reports} onChange={(v) => patch({ prefs: { ...s.prefs, reports: v } })} />} />
        </Group>

        <Group title="Privacy">
          <Row icon="locate" label="Location" value="Only when you ask" />
          <Row icon="camera" label="Camera" value="Only while recording" />
          <Row icon="lock" label="Reports and videos" value="Private to you" />
        </Group>

        <Group title="About">
          <Row icon="info" label="About HUTline" value="v1.0" onClick={() => setSheet('about')} />
          {resident && <Row icon="logout" label="Sign out" danger onClick={() => patch({ user: 'guest' })} />}
        </Group>
        </div>
      </div>

      {sheet === 'lang' && (
        <BottomSheet title="Language" onClose={() => setSheet(undefined)}>
          <div className="choices" role="radiogroup" aria-label="Language">
            {LANGS.map((l) => <Choice key={l.id} checked={s.lang === l.id} label={l.label} hint={l.hint} onSelect={() => { patch({ lang: l.id }); setSheet(undefined) }} />)}
          </div>
        </BottomSheet>
      )}
      {sheet === 'theme' && (
        <BottomSheet title="Appearance" onClose={() => setSheet(undefined)}>
          <div className="choices" role="radiogroup" aria-label="Appearance">
            {THEMES.map((t) => <Choice key={t.id} checked={s.theme === t.id} label={t.label} hint={t.hint} onSelect={() => { patch({ theme: t.id }); setSheet(undefined) }} />)}
          </div>
        </BottomSheet>
      )}
      {sheet === 'motion' && (
        <BottomSheet title="Animations" onClose={() => setSheet(undefined)}>
          <div className="choices" role="radiogroup" aria-label="Animations">
            {MOTIONS.map((m) => <Choice key={m.id} checked={s.motion === m.id} label={m.label} hint={m.hint} onSelect={() => { patch({ motion: m.id }); setSheet(undefined) }} />)}
          </div>
        </BottomSheet>
      )}
      {sheet === 'about' && (
        <BottomSheet title="About HUTline" onClose={() => setSheet(undefined)}>
          <div className="stack-3">
            <p>HUTline 1.0 · Help, Updates &amp; Tracking for water service in Iligan City.</p>
            <p className="meta">Map © OpenStreetMap contributors via OpenFreeMap. Iligan City outline: OpenStreetMap relation 3818838 (ODbL). Barangay boundaries: PSGC 2023 mapped boundaries (philippines-json-maps, MIT); they guide barangay detection and are not a certified survey.</p>
            <SecondaryButton block onClick={() => setSheet(undefined)}>Close</SecondaryButton>
          </div>
        </BottomSheet>
      )}
    </Screen>
  )
}
