import { useEffect, useState } from 'react'
import type { Announcement } from '../types'
import { ANNOUNCEMENTS, SOURCE_LABEL, annById, brgyName, noticesFor, phaseOf, type NoticePhase } from '../data/sample'
import { fmtAgo, fmtDayTime, relDayTimeMid } from '../lib/time'
import { goTabHelper } from './nav'
import { useApp } from '../state/store'
import { PageHeader, Screen, useLayout } from '../components/Shell'
import { Banner, EmptyState, PrimaryButton, SecondaryButton, SourceInformation, StatusIndicator } from '../components/ui'
import { Icon, type IconName } from '../components/icons'
import { AnnouncementItem, FactRow, noticeWhen, phaseChip } from '../components/items'
import { useStartReport } from './Home'

export const noticeNotifId = (a: Announcement, now: number) => `notice:${a.id}:${phaseOf(a, now)}`

export { FactRow }

export function NoticeActions({ a }: { a: Announcement }) {
  const { now } = useApp()
  const { start, dialog } = useStartReport()
  const nav = goTabHelper()
  const ended = phaseOf(a, now) === 'ended'
  return (
    <>
      {!ended && <PrimaryButton block icon="clipboard" onClick={start}>Report a problem</PrimaryButton>}
      <SecondaryButton block icon="chat" onClick={() => nav('ask')}>Ask HUTTIE about this</SecondaryButton>
      {dialog}
    </>
  )
}

export function NoticeDetail({ a, actions }: { a: Announcement; actions?: boolean }) {
  const { s, now } = useApp()
  const chip = phaseChip(a, now)
  const phase = phaseOf(a, now)
  const ended = phase === 'ended'
  const restore = ended ? `Ended ${relDayTimeMid(a.endsAt ?? a.updatedAt, now)}` : a.restoreBy ? `Work window ends ${relDayTimeMid(a.restoreBy, now)}` : 'No restoration time confirmed yet'
  const steps: { label: string; at?: string; note: string; done: boolean }[] = [
    { label: 'Notice published', at: a.publishedAt, note: SOURCE_LABEL, done: true },
    ...(a.updatedAt !== a.publishedAt ? [{ label: 'Last updated', at: a.updatedAt, note: 'Details were revised', done: true }] : []),
    { label: phase === 'upcoming' ? 'Work scheduled to start' : 'Work started', at: a.startsAt, note: a.kind === 'planned' ? 'Planned maintenance' : 'Service interruption', done: phase !== 'upcoming' },
    { label: ended ? 'Service resumed' : 'Restoration', at: a.restoreBy ?? (ended ? a.endsAt : undefined), note: ended ? 'This notice has ended' : a.restoreBy ? 'Time stated in the notice' : 'Not confirmed yet', done: ended },
  ]
  return (
    <article className="ndetail" aria-label={a.title[s.lang]}>
      <header className="nhero" data-tone={chip.tone}>
        <div className="nhero__top"><StatusIndicator tone={chip.tone} icon={chip.icon}>{chip.label}</StatusIndicator><span className="nitem__tag">{a.id}</span></div>
        <h2 className="nhero__title">{a.title[s.lang]}</h2>
        <p className="nhero__when num"><Icon name="clock" size={16} />{noticeWhen(a, now)}</p>
      </header>

      <section aria-labelledby={`aff-${a.id}`}>
        <h3 className="gtitle" id={`aff-${a.id}`}>Affected barangays</h3>
        <ul className="achips">
          {a.areas.includes('*') ? <li className="achip"><Icon name="pin" size={14} />All of Iligan City</li> : a.areas.map((p) => <li key={p} className="achip" data-mine={p === s.areaPsgc}><Icon name="pin" size={14} />{brgyName(p)}{p === s.areaPsgc ? ' · yours' : ''}</li>)}
        </ul>
      </section>

      <section aria-labelledby={`key-${a.id}`}>
        <h3 className="gtitle" id={`key-${a.id}`}>Key details</h3>
        <div className="group">
          <FactRow icon="hourglass" label="Restoration">{restore}</FactRow>
          <FactRow icon="calendar" label="Schedule"><span className="num">{noticeWhen(a, now)}</span></FactRow>
          <FactRow icon="info" label="Published by">{SOURCE_LABEL} · {fmtAgo(a.updatedAt, now)}</FactRow>
        </div>
      </section>

      <section aria-labelledby={`msg-${a.id}`}>
        <h3 className="gtitle" id={`msg-${a.id}`}>What’s happening</h3>
        <p className="nbody">{a.body[s.lang]}</p>
        {s.lang !== 'en' && <div style={{ marginTop: 'var(--s-3)' }}><Banner tone="info">Translated by HUTline. English is the reference text if wording differs.</Banner></div>}
      </section>

      <section aria-labelledby={`tl-${a.id}`}>
        <h3 className="gtitle" id={`tl-${a.id}`}>Timeline</h3>
        <ol className="timeline panelcard" aria-label="Notice timeline">
          {steps.map((st, i) => {
            const first = steps.findIndex((x) => !x.done)
            const current = first === -1 ? i === steps.length - 1 : i === first
            return (
              <li key={st.label} data-done={st.done} data-current={current}>
                <span className="timeline__dot" aria-hidden="true">{st.done && <Icon name="check" size={14} strokeWidth={2.5} />}</span>
                <div><p className="timeline__title">{st.label}{current && !st.done && <span className="meta"> · up next</span>}</p><p className="timeline__note">{st.note}{st.at && <><br /><span className="meta num">{fmtDayTime(st.at)}</span></>}</p></div>
              </li>
            )
          })}
        </ol>
      </section>

      {actions && <div className="stack-3 ndetail__actions"><NoticeActions a={a} /></div>}
    </article>
  )
}

export function NoticeScreen({ id }: { id: string }) {
  const { now, markRead } = useApp()
  const a = annById(id)
  useEffect(() => { if (a) markRead([noticeNotifId(a, now)]) }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Screen
      header={<PageHeader title="Notice details" back small icon={a?.kind === 'planned' ? 'wrench' : 'drop'} />}
      footer={a ? <NoticeActions a={a} /> : undefined}
    >
      <div className="page page--wide">{a ? <NoticeDetail a={a} /> : <EmptyState icon="info" title="Notice not found" body="This notice isn’t available any more." />}</div>
    </Screen>
  )
}

type Filter = 'all' | NoticePhase
const FILTERS: { id: Filter; label: string; tone: 'info' | 'bad' | 'warn' | 'none'; icon: IconName }[] = [
  { id: 'all', label: 'All', tone: 'info', icon: 'list' },
  { id: 'active', label: 'Active', tone: 'bad', icon: 'alert' },
  { id: 'upcoming', label: 'Upcoming', tone: 'warn', icon: 'clock' },
  { id: 'ended', label: 'Earlier', tone: 'none', icon: 'checkCircle' },
]
const GROUP_TITLE: Record<NoticePhase, { title: string; hint: string }> = {
  active: { title: 'Active now', hint: 'Happening right now' },
  upcoming: { title: 'Upcoming', hint: 'Planned work coming up' },
  ended: { title: 'Earlier', hint: 'Interruption history' },
}

export function Updates() {
  const { s, now, push, markRead } = useApp()
  const { layout } = useLayout()
  const [scope, setScope] = useState<'mine' | 'all'>(s.areaPsgc ? 'mine' : 'all')
  const [filter, setFilter] = useState<Filter>('all')
  const [sel, setSel] = useState<string>()
  const scoped = (scope === 'mine' ? noticesFor(s.areaPsgc) : ANNOUNCEMENTS).slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const byPhase = (p: NoticePhase) => scoped.filter((a) => phaseOf(a, now) === p)
  const counts: Record<Filter, number> = { all: scoped.length, active: byPhase('active').length, upcoming: byPhase('upcoming').length, ended: byPhase('ended').length }
  const phases: NoticePhase[] = filter === 'all' ? ['active', 'upcoming', 'ended'] : [filter]
  const groups = phases.map((p) => ({ p, items: byPhase(p) })).filter((g) => g.items.length)
  const visible = groups.flatMap((g) => g.items)
  const split = layout === 'expanded'
  const current = split ? annById(sel ?? '') ?? visible[0] : undefined
  const open = (a: Announcement) => { markRead([noticeNotifId(a, now)]); if (split) setSel(a.id); else push({ name: 'notice', id: a.id }) }
  const unread = (a: Announcement) => !s.readIds.includes(noticeNotifId(a, now))
  const needArea = scope === 'mine' && !s.areaPsgc

  const list = (
    <div className="stack-4 uplist">
      <div className="seg seg--sm seg--tabs seg--two" role="group" aria-label="Which notices">
        <button aria-pressed={scope === 'mine'} onClick={() => setScope('mine')}><Icon name="pin" size={16} /><span>My barangay</span></button>
        <button aria-pressed={scope === 'all'} onClick={() => setScope('all')}><Icon name="globe" size={16} /><span>All Iligan</span></button>
      </div>
      {!needArea && (
        <div className="ustats ustats--row" role="group" aria-label="Filter by status">
          {FILTERS.map((f) => (
            <button key={f.id} className="ustat" data-tone={f.tone} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              <span className="ustat__ic"><Icon name={f.icon} size={15} /></span>
              <span className="ustat__l">{f.label}</span>
              <span className="ustat__n num" aria-label={`${counts[f.id]}`}>{counts[f.id]}</span>
            </button>
          ))}
        </div>
      )}
      {needArea ? <EmptyState icon="pin" title="Choose your barangay" body="Pick a barangay to see only the notices that affect you." action={<SecondaryButton onClick={() => push({ name: 'area' })}>Choose barangay</SecondaryButton>} />
        : groups.length ? groups.map((g) => (
          <section key={g.p} aria-labelledby={`g-${g.p}`}>
            <div className="ghead" data-phase={g.p}><h2 className="ghead__t" id={`g-${g.p}`}>{GROUP_TITLE[g.p].title}</h2><span className="ghead__h">{GROUP_TITLE[g.p].hint}</span><span className="ghead__n num">{g.items.length}</span></div>
            <ul className="nlist">{g.items.map((a) => <AnnouncementItem key={a.id} a={a} lang={s.lang} now={now} unread={unread(a)} selected={split && current?.id === a.id} onOpen={() => open(a)} />)}</ul>
          </section>
        )) : <EmptyState icon="checkCircle" title={filter === 'all' ? 'No notices' : `No ${GROUP_TITLE[filter as NoticePhase].title.toLowerCase()} notices`} body="There are no notices to show right now. That does not confirm your water is normal." />}
      <SourceInformation source={SOURCE_LABEL} />
    </div>
  )
  return (
    <Screen dock header={<PageHeader title="Updates" icon="list" sub="Interruptions and planned work" />}>
      {split ? <div className="page page--wide split"><div className="split__list">{list}</div><div className="split__detail">{current ? <NoticeDetail a={current} actions /> : <EmptyState icon="info" title="Select a notice" body="Choose a notice to read it here." />}</div></div> : <div className="page page--wide">{list}</div>}
    </Screen>
  )
}
