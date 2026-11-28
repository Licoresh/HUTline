import { useState } from 'react'
import type { Report, ReportStatus } from '../types'
import { catLabel, isClosed } from '../data/sample'
import { fmtAgo, fmtDayTime, relDay } from '../lib/time'
import { fmtClock } from '../lib/video'
import { useApp, type AppNotification } from '../state/store'
import { PageHeader, Screen, useLayout } from '../components/Shell'
import { EmptyState, NotificationItem, PrimaryButton, SecondaryButton, TertiaryButton, Banner } from '../components/ui'
import { MiniMap } from '../components/geo'
import { MediaPreview, SKIP_REASONS, evidenceMeta } from '../components/evidence'
import { ReportItem, ReportStatusChip, ReportTimeline } from '../components/items'
import { useStartReport } from './Home'
import { FactRow } from './Updates'
import { goTabHelper } from './nav'
import { Icon, type IconName } from '../components/icons'

const STEPS: { id: ReportStatus; label: string; icon: IconName }[] = [
  { id: 'received', label: 'Received', icon: 'clipboard' },
  { id: 'review', label: 'In review', icon: 'eye' },
  { id: 'field', label: 'Field check', icon: 'wrench' },
  { id: 'resolved', label: 'Resolved', icon: 'checkCircle' },
]
const TONE: Record<ReportStatus, 'info' | 'warn' | 'ok'> = { received: 'info', review: 'info', field: 'warn', resolved: 'ok', invalid: 'info' }

function Stepper({ status }: { status: ReportStatus }) {
  const cur = STEPS.findIndex((x) => x.id === status)
  return (
    <ol className="rstep" aria-label={`Progress: step ${cur + 1} of 4, ${STEPS[cur].label}`}>
      {STEPS.map((st, i) => (
        <li key={st.id} data-state={i < cur ? 'done' : i === cur ? 'current' : 'todo'}>
          <span className="rstep__node"><Icon name={i < cur ? 'check' : st.icon} size={18} strokeWidth={i < cur ? 2.4 : 1.75} /></span>
          <span className="rstep__label">{st.label}</span>
        </li>
      ))}
    </ol>
  )
}

export function ReportDetailBody({ r, actions }: { r: Report; actions?: boolean }) {
  const { advance } = useApp()
  const nav = goTabHelper()
  const [copied, setCopied] = useState(false)
  const ev = r.evidence
  const loc = r.location
  const hasVideo = !!ev && ev.kind !== 'none'
  const copy = () => { void navigator.clipboard?.writeText(r.ref).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600) }).catch(() => undefined) }
  const how = loc.method === 'gps' ? `GPS${loc.gpsAccuracyM ? `, about ${loc.gpsAccuracyM} m accuracy` : ''}` : loc.method === 'map-tap' ? 'Tapped on the map' : loc.method === 'nudge' ? 'Arrow controls' : 'Moved the map'
  return (
    <div className="ndetail">
      <header className="nhero" data-tone={TONE[r.status]}>
        <div className="nhero__top">
          <ReportStatusChip status={r.status} />
          <button className="refcopy" onClick={copy} aria-label={`Copy reference ${r.ref}`}><span className="nitem__tag">{r.ref}</span><Icon name={copied ? 'check' : 'copy'} size={16} /><span className="refcopy__t">{copied ? 'Copied' : 'Copy'}</span></button>
        </div>
        <h2 className="nhero__title">{catLabel(r.category)}</h2>
        <p className="nhero__when"><Icon name="pin" size={16} />{loc.barangayName}, Iligan City</p>
        <p className="nhero__when"><Icon name="clock" size={16} />Submitted {fmtDayTime(r.submittedAt)}</p>
        {r.status === 'invalid' ? <p className="secondary" style={{ marginTop: 'var(--s-3)' }}>A reviewer checked this report and closed it as not valid. The activity below says why.</p> : <Stepper status={r.status} />}
      </header>

      <section aria-labelledby="d-sum">
        <h3 className="gtitle" id="d-sum">At a glance</h3>
        <div className="group">
          <FactRow icon="pin" label="Location">{loc.barangayName}, Iligan City{r.landmark ? ` · ${r.landmark}` : ''}</FactRow>
          <FactRow icon="video" label="Video evidence">{hasVideo ? `Attached · ${fmtClock(ev!.durationS ?? 5)}` : ev?.kind === 'none' ? `None · ${SKIP_REASONS.find((x) => x.id === ev.skipReason)?.label ?? 'no reason given'}` : 'None attached'}</FactRow>
          <FactRow icon="lock" label="Privacy">Only you and authorized reviewers can see this report</FactRow>
        </div>
      </section>

      <section aria-labelledby="d-desc">
        <h3 className="gtitle" id="d-desc">What you reported</h3>
        <blockquote className="nquote">{r.description}</blockquote>
        {(r.street || r.sitio) && <ul className="achips" style={{ marginTop: 'var(--s-3)' }}>{r.street && <li className="achip">{r.street}</li>}{r.sitio && <li className="achip">{r.sitio}</li>}</ul>}
      </section>

      <section aria-labelledby="d-ev">
        <h3 className="gtitle" id="d-ev">Supporting evidence</h3>
        {hasVideo ? (
          <div className="evcard">
            <MediaPreview ev={ev!} />
            <div className="group evcard__facts">
              <FactRow icon="clock" label="Attached">{fmtDayTime(ev!.attachedAt)}</FactRow>
              <FactRow icon="video" label="Clip"><span className="num">{fmtClock(ev!.durationS ?? 5)}</span> · {evidenceMeta(ev!).label}{evidenceMeta(ev!).size ? ` · ${evidenceMeta(ev!).size}` : ''}</FactRow>
            </div>
          </div>
        ) : <div className="panelcard"><p className="secondary">{ev?.kind === 'none' ? `No video. Reason: ${SKIP_REASONS.find((x) => x.id === ev.skipReason)?.label ?? 'not given'}.` : 'No video attached to this report.'}</p></div>}
      </section>

      <section aria-labelledby="d-loc">
        <h3 className="gtitle" id="d-loc">Location</h3>
        <MiniMap lng={loc.lng} lat={loc.lat} />
        <div className="group" style={{ marginTop: 'var(--s-3)' }}>
          <FactRow icon="locate" label="Selected by">{how}</FactRow>
          <FactRow icon="checkCircle" label="City check">{loc.validationStatus === 'clarified' ? 'Inside Iligan City · barangay chosen by you' : 'Inside Iligan City'}</FactRow>
        </div>
        <p className="meta" style={{ marginTop: 'var(--s-2)' }}>Never shown publicly. Boundary data {loc.datasetVersion}.</p>
      </section>

      <section aria-labelledby="d-prog">
        <h3 className="gtitle" id="d-prog">Activity</h3>
        <div className="panelcard"><ReportTimeline r={r} /></div>
      </section>

      {!isClosed(r.status) && (
        <details className="lvp__tech">
          <summary>Testing tools</summary>
          <p className="meta" style={{ margin: '8px 0' }}>Moves this report to its next status so you can follow the full tracking flow.</p>
          <SecondaryButton small onClick={() => advance(r.ref)}>Advance status</SecondaryButton>
        </details>
      )}
      {actions && <div className="ndetail__actions"><SecondaryButton block icon="chat" onClick={() => nav('ask')}>Ask HUTTIE about this report</SecondaryButton></div>}
    </div>
  )
}

type RFilter = 'all' | 'open' | 'done'
export function Reports() {
  const { s, now, push, visibleReports } = useApp()
  const { layout } = useLayout()
  const { start, dialog } = useStartReport()
  const [sel, setSel] = useState<string>()
  const [filter, setFilter] = useState<RFilter>('all')
  const split = layout === 'expanded'
  const guest = s.user !== 'resident'
  const sorted = visibleReports.slice().sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
  const open = sorted.filter((r) => !isClosed(r.status))
  const done = sorted.filter((r) => isClosed(r.status))
  const shown = filter === 'open' ? open : filter === 'done' ? done : sorted
  const current = split ? shown.find((r) => r.ref === sel) ?? shown[0] : undefined
  const withVideo = sorted.filter((r) => r.evidence && r.evidence.kind !== 'none').length
  const tiles: { id: RFilter; label: string; n: number; icon: IconName; tone: 'info' | 'warn' | 'none' }[] = [
    { id: 'all', label: 'All', n: sorted.length, icon: 'list', tone: 'info' },
    { id: 'open', label: 'In progress', n: open.length, icon: 'clock', tone: 'warn' },
    { id: 'done', label: 'Closed', n: done.length, icon: 'checkCircle', tone: 'none' },
  ]
  const list = (
    <div className="stack-4">
      <div className="ustats ustats--3" role="group" aria-label="Filter reports">
        {tiles.map((x) => (
          <button key={x.id} className="ustat" data-tone={x.tone} aria-pressed={filter === x.id} onClick={() => setFilter(x.id)}>
            <span className="ustat__row"><span className="ustat__ic"><Icon name={x.icon} size={15} /></span><span className="ustat__n num">{x.n}</span></span>
            <span className="ustat__l">{x.label}</span>
          </button>
        ))}
      </div>
      {shown.length ? <ul className="nlist">{shown.map((r) => <ReportItem key={r.ref} r={r} now={now} selected={current?.ref === r.ref} onOpen={() => (split ? setSel(r.ref) : push({ name: 'reportDetail', ref: r.ref }))} />)}</ul>
        : <EmptyState icon={filter === 'done' ? 'checkCircle' : 'clipboard'} title={filter === 'done' ? 'Nothing resolved yet' : 'Nothing in progress'} body="Reports you submit appear here and move through review, field check and resolved." />}
      <p className="meta row" style={{ gap: 6 }}><Icon name="lock" size={14} />Private to your account · {withVideo} with video</p>
    </div>
  )
  const newBtn = <PrimaryButton block icon="clipboard" onClick={start}>Report a problem</PrimaryButton>
  return (
    <Screen header={<PageHeader title="My reports" sub="Private to your account" icon="clipboard" back />} footer={!guest && sorted.length && !split ? newBtn : undefined}>
      {guest ? (
        <div className="page"><EmptyState icon="user" title="Sign in to see your reports" body="Reports include a private location and video, so they’re only shown to a signed-in resident." action={<PrimaryButton onClick={() => push({ name: 'signin' })}>Sign in</PrimaryButton>} /></div>
      ) : !sorted.length ? (
        <div className="page"><EmptyState icon="clipboard" title="No reports yet" body="When you report a water problem, you can follow it here." action={<PrimaryButton onClick={start}>Report a problem</PrimaryButton>} />{dialog}</div>
      ) : split ? (
        <div className="page page--wide split"><div className="split__list">{list}<div style={{ marginTop: 'var(--s-4)' }}>{newBtn}</div></div><div className="split__detail">{current && <ReportDetailBody r={current} actions />}</div>{dialog}</div>
      ) : (
        <div className="page page--wide">{list}{dialog}</div>
      )}
    </Screen>
  )
}

function AskAboutReport() {
  const nav = goTabHelper()
  return <SecondaryButton block icon="chat" onClick={() => nav('ask')}>Ask HUTTIE about this report</SecondaryButton>
}

export function ReportDetail({ id }: { id: string }) {
  const { visibleReports, markRead, notifications } = useApp()
  const r = visibleReports.find((x) => x.ref === id)
  return (
    <Screen header={<PageHeader title="Report details" back small icon="clipboard" />} footer={r ? <AskAboutReport /> : undefined}>
      <div className="page page--wide">
        {r ? <ReportDetailBody r={r} /> : <Banner tone="warn">This report isn’t available. Sign in with the account that submitted it.</Banner>}
        <span hidden onClick={() => markRead(notifications.map((n) => n.id))} />
      </div>
    </Screen>
  )
}

export function Notifications() {
  const { s, notifications, markRead, push, now } = useApp()
  const [filter, setFilter] = useState<'all' | 'notice' | 'report'>('all')
  const open = (n: AppNotification) => { markRead([n.id]); push(n.to) }
  const list = notifications.filter((n) => filter === 'all' || n.kind === filter)
  const dayOf = (iso: string) => relDay(iso, now)
  const groups = [
    { title: 'Today', items: list.filter((n) => dayOf(n.at) === 'Today') },
    { title: 'Yesterday', items: list.filter((n) => dayOf(n.at) === 'Yesterday') },
    { title: 'Earlier', items: list.filter((n) => !['Today', 'Yesterday'].includes(dayOf(n.at))) },
  ].filter((g) => g.items.length)
  const unreadCount = notifications.filter((n) => !s.readIds.includes(n.id)).length
  const count = (k: 'notice' | 'report') => notifications.filter((n) => n.kind === k).length
  return (
    <Screen
      header={<PageHeader title="Notifications" sub={unreadCount ? `${unreadCount} unread` : 'You’re all caught up'} icon="bell" back small actions={unreadCount ? <TertiaryButton onClick={() => markRead(notifications.map((n) => n.id))}>Mark all read</TertiaryButton> : undefined} />}
    >
      <div className="page page--wide stack-4">
        <div className="seg seg--tabs" role="group" aria-label="Filter notifications">
          {([['all', 'All', 'list', notifications.length], ['notice', 'Notices', 'drop', count('notice')], ['report', 'Reports', 'clipboard', count('report')]] as const).map(([id, label, icon, n]) => (
            <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)} aria-label={`${label}, ${n}`}>
              <Icon name={icon} size={16} /><span>{label}</span><sup className="seg__count" aria-hidden="true">{n}</sup>
            </button>
          ))}
        </div>
        {groups.length ? groups.map((g) => (
          <section key={g.title} aria-label={g.title}>
            <h2 className="gtitle">{g.title}</h2>
            <ul className="nlist">{g.items.map((n) => <NotificationItem key={n.id} icon={n.icon} tone={n.tone} title={n.title} body={n.body} sub={n.sub} tag={n.tag} time={fmtAgo(n.at, now)} unread={!s.readIds.includes(n.id)} onClick={() => open(n)} />)}</ul>
          </section>
        )) : <EmptyState icon="bell" title={filter === 'all' ? 'Nothing new' : `No ${filter === 'notice' ? 'notices' : 'report updates'}`} body="Notices for your barangay and updates on your reports appear here. You can change what you receive in Profile." />}
      </div>
    </Screen>
  )
}
