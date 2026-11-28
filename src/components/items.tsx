import type { Announcement, Lang, Report, ReportStatus } from '../types'
import { STATUS_LABEL, STATUS_ORDER, brgyName, catLabel, phaseOf } from '../data/sample'
import { fmtAgo, fmtTime, relDay, relDayTime } from '../lib/time'
import { Icon, type IconName } from './icons'
import { StatusIndicator, type Tone } from './ui'

export function areaNames(a: Announcement) {
  return a.areas.includes('*') ? 'All of Iligan City' : a.areas.map(brgyName).join(', ')
}

export function noticeWhen(a: Announcement, now: number) {
  const s = relDayTime(a.startsAt, now)
  if (!a.endsAt) return `${s} · no end time announced`
  const sameDay = relDay(a.startsAt, now) === relDay(a.endsAt, now)
  return `${s} – ${sameDay ? fmtTime(a.endsAt) : relDayTime(a.endsAt, now)}`
}

export function phaseChip(a: Announcement, now: number): { tone: Tone; icon: IconName; label: string } {
  const p = phaseOf(a, now)
  if (p === 'ended') return { tone: 'none', icon: 'checkCircle', label: 'Ended' }
  if (p === 'upcoming') return { tone: 'info', icon: 'clock', label: 'Upcoming' }
  return a.kind === 'planned' ? { tone: 'warn', icon: 'wrench', label: 'In progress' } : { tone: 'bad', icon: 'alert', label: 'Active now' }
}

/** Notice card with a fixed anatomy: status + freshness, 2-line title, where, when, id + call to action. */
export function AnnouncementItem({ a, lang, now, onOpen, unread, selected }: { a: Announcement; lang: Lang; now: number; onOpen: () => void; unread?: boolean; selected?: boolean }) {
  const chip = phaseChip(a, now)
  return (
    <li>
      <button className="ncard" data-tone={chip.tone} data-unread={!!unread} aria-current={selected ? 'true' : undefined} onClick={onOpen}>
        <span className="ncard__top">
          <StatusIndicator tone={chip.tone} icon={chip.icon}>{chip.label}</StatusIndicator>
          <span className="ncard__upd">{unread && <i className="nitem__dot nitem__dot--inline" aria-hidden="true" />}{fmtAgo(a.updatedAt, now)}</span>
        </span>
        <span className="ncard__title">{a.title[lang]}</span>
        <span className="ncard__meta"><Icon name="pin" size={15} /><span>{areaNames(a)}</span></span>
        <span className="ncard__meta num"><Icon name="clock" size={15} /><span>{noticeWhen(a, now)}</span></span>
        <span className="ncard__foot"><span className="nitem__tag">{a.id}</span><span className="ncard__go">View details<Icon name="next" size={16} /></span></span>
      </button>
    </li>
  )
}

const STATUS_UI: Record<ReportStatus, { tone: Tone; icon: IconName }> = {
  received: { tone: 'info', icon: 'clock' },
  review: { tone: 'info', icon: 'eye' },
  field: { tone: 'warn', icon: 'wrench' },
  resolved: { tone: 'ok', icon: 'checkCircle' },
  invalid: { tone: 'none', icon: 'close' },
}
export const ReportStatusChip = ({ status }: { status: ReportStatus }) => <StatusIndicator tone={STATUS_UI[status].tone} icon={STATUS_UI[status].icon}>{STATUS_LABEL[status]}</StatusIndicator>

/** Report card: status + freshness, problem, where, 4-step progress bar, reference + video + call to action. */
export function ReportItem({ r, now, onOpen, selected }: { r: Report; now: number; onOpen: () => void; selected?: boolean }) {
  const hasVideo = r.evidence && r.evidence.kind !== 'none'
  const step = STATUS_ORDER.indexOf(r.status)
  const last = r.events[r.events.length - 1]?.at ?? r.submittedAt
  const tone = STATUS_UI[r.status].tone
  return (
    <li>
      <button className="ncard rcard" data-tone={tone === 'ok' ? 'ok' : tone === 'warn' ? 'warn' : 'info'} aria-current={selected ? 'true' : undefined} onClick={onOpen}>
        <span className="ncard__top">
          <ReportStatusChip status={r.status} />
          <span className="ncard__upd">Updated {fmtAgo(last, now)}</span>
        </span>
        <span className="ncard__title">{catLabel(r.category)}</span>
        <span className="ncard__meta"><Icon name="pin" size={15} /><span>{r.location.barangayName}, Iligan City</span></span>
        {r.status === 'invalid'
          ? <span className="rprog__t">{r.events[r.events.length - 1]?.note}</span>
          : <span className="rprog" role="img" aria-label={`Step ${step + 1} of 4: ${STATUS_LABEL[r.status]}`}>
            {STATUS_ORDER.map((st, i) => <i key={st} data-on={i <= step} data-cur={i === step} />)}
            <span className="rprog__t">{step + 1}/4 · {STATUS_LABEL[r.status]}</span>
          </span>}
        <span className="ncard__foot">
          <span className="rcard__chips"><span className="nitem__tag">{r.ref}</span>{hasVideo && <span className="rcard__vid"><Icon name="video" size={14} />Video</span>}</span>
          <span className="ncard__go">View details<Icon name="next" size={16} /></span>
        </span>
      </button>
    </li>
  )
}

export function ReportTimeline({ r }: { r: Report }) {
  const closed = r.status === 'invalid' ? r.events[r.events.length - 1] : undefined
  const cur = closed ? Math.max(0, ...r.events.map((e) => STATUS_ORDER.indexOf(e.status))) : STATUS_ORDER.indexOf(r.status)
  if (closed) return (
    <ol className="timeline" aria-label="Report progress">
      {r.events.filter((e) => e.status !== 'invalid').map((e) => (
        <li key={e.status + e.at} data-done="true"><span className="timeline__dot" aria-hidden="true"><Icon name="check" size={14} strokeWidth={2.5} /></span><div><p className="timeline__title">{STATUS_LABEL[e.status]}</p><p className="timeline__note">{e.note}<br /><span className="meta num">{relDayTime(e.at, Date.now())}</span></p></div></li>
      ))}
      <li data-done="true" data-current="true"><span className="timeline__dot" aria-hidden="true"><Icon name="close" size={14} strokeWidth={2.5} /></span><div><p className="timeline__title">{STATUS_LABEL.invalid}<span className="meta"> · current</span></p><p className="timeline__note">{closed.note}<br /><span className="meta num">{relDayTime(closed.at, Date.now())}</span></p></div></li>
    </ol>
  )
  return (
    <ol className="timeline" aria-label="Report progress">
      {STATUS_ORDER.map((st, i) => {
        const ev = r.events.find((e) => e.status === st)
        return (
          <li key={st} data-done={i <= cur} data-current={i === cur}>
            <span className="timeline__dot" aria-hidden="true">{i <= cur && <Icon name="check" size={14} strokeWidth={2.5} />}</span>
            <div>
              <p className="timeline__title">{STATUS_LABEL[st]}{i === cur && <span className="meta"> · current</span>}{i > cur && <span className="meta"> · pending</span>}</p>
              {ev ? <p className="timeline__note">{ev.note}<br /><span className="meta num">{relDayTime(ev.at, Date.now())}</span></p> : <p className="timeline__note meta">Not reached yet</p>}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

export function FactRow({ icon, label, children }: { icon: IconName; label: string; children: React.ReactNode }) {
  return (
    <div className="srow srow--fact">
      <span className="srow__icon"><Icon name={icon} size={18} /></span>
      <span className="fact"><span className="fact__label">{label}</span><span className="fact__value">{children}</span></span>
    </div>
  )
}
