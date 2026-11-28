import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from '../components/icons'
import { BARANGAYS, CATEGORIES, STATUS_LABEL, STATUS_ORDER, INVALID_REASONS, brgyName, catLabel, isClosed, phaseOf, type NoticePhase } from '../data/sample'
import { evidenceStore } from '../lib/video'
import type { Announcement, Category, ReportStatus } from '../types'
import { allNotices, allReports, BUILT_IN_IDS, clearActivity, loadPrefs, noticesCsv, renameSession, savePrefs, type AdminPrefs, residents, updateResident, type Resident, deleteNotice, endNotice, loadAdmin, newNoticeId, reportsCsv, resetAdminChanges, saveNotice, setReportStatus, summary, type AdminReport, type Session } from './data'
import { Badge, Btn, Confirm, Empty, ErrorBox, Field, IconBtn, PageHead, Pager, Panel, SettingRow, Tile, Toggle, useToast, Select } from './ui'
import type { IconName } from '../components/icons'

export const nav = (to: string) => { history.pushState({}, '', to); window.dispatchEvent(new PopStateEvent('popstate')) }
export const Link = ({ to, children, className, onNav, ...rest }: { to: string; children: React.ReactNode; className?: string; onNav?: () => void; 'data-s'?: string; 'aria-current'?: 'page' }) => <a href={to} className={className} {...rest} onClick={(e) => { onNav?.(); if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); nav(to) }}>{children}</a>

const when = (iso?: string) => (iso ? new Date(iso).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }) : '—')
const day = (iso: string) => new Date(iso).toLocaleDateString('en-PH', { dateStyle: 'medium' })
const STATUS_TONE: Record<ReportStatus, 'info' | 'warn' | 'ok' | 'none'> = { received: 'none', review: 'info', field: 'warn', resolved: 'ok', invalid: 'none' }
const STATUS_ICON: Record<ReportStatus, IconName> = { received: 'clock', review: 'eye', field: 'wrench', resolved: 'checkCircle', invalid: 'close' }
const ALL_STATUS: ReportStatus[] = [...STATUS_ORDER, 'invalid']
const StatusBadge = ({ s }: { s: ReportStatus }) => <Badge tone={STATUS_TONE[s]} icon={STATUS_ICON[s]}>{STATUS_LABEL[s]}</Badge>
const catIcon = (c: Category): IconName => CATEGORIES.find((x) => x.id === c)?.icon ?? 'clipboard'
const KIND_ICON = { interruption: 'alert', planned: 'wrench', info: 'info' } as const
const short = (iso?: string) => (iso ? new Date(iso).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '')
const PHASE_TONE: Record<NoticePhase, 'bad' | 'info' | 'none'> = { active: 'bad', upcoming: 'info', ended: 'none' }
const PHASE_ICON: Record<NoticePhase, IconName> = { active: 'alert', upcoming: 'clock', ended: 'check' }
const PHASE_LABEL: Record<NoticePhase, string> = { active: 'Active', upcoming: 'Upcoming', ended: 'Ended' }
const KIND_LABEL = { interruption: 'Interruption', planned: 'Planned work', info: 'Information' } as const

/* ================= Dashboard ================= */
const ago = (iso: string) => { const d = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5); return d < 1 ? 'today' : d === 1 ? '1 day' : `${d} days` }
const greeting = () => 'Good day'
const NEXT: Partial<Record<ReportStatus, ReportStatus>> = { received: 'review', review: 'field', field: 'resolved' }
const NEXT_VERB: Record<ReportStatus, string> = { received: 'Start review', review: 'Request field check', field: 'Mark resolved', resolved: 'Reopen', invalid: 'Reopen' }

export function Dashboard({ name }: { name: string }) {
  const s = useMemo(() => summary(), [])
  const queue = useMemo(() => allReports().filter((r) => !isClosed(r.status)).sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || a.submittedAt.localeCompare(b.submittedAt)).slice(0, 6), [])
  const cards = [
    { k: 'Open reports', v: s.open, note: `of ${s.total} in total`, to: '/admin/reports?status=open', icon: 'clipboard' as const, tone: 'review' },
    { k: 'Awaiting first review', v: s.awaiting, note: s.awaiting ? 'Nobody has looked at these yet' : 'All reports have been looked at', to: '/admin/reports?status=received', icon: 'clock' as const, hot: s.awaiting > 0, tone: 'received' },
    { k: 'In field check', v: s.field, note: 'A crew visit was requested', to: '/admin/reports?status=field', icon: 'wrench' as const, tone: 'field' },
    { k: 'Active notices', v: s.activeNotices, note: `${s.upcomingNotices} upcoming`, to: '/admin/notices', icon: 'bell' as const, tone: 'active' },
  ]
  const total = Math.max(1, s.total)
  return (
    <>
      <section className="pulse pulse--info adm-hero" aria-label="Summary">
        <i className="adm-hero__drop" aria-hidden="true" />
        <i className="adm-hero__wave" aria-hidden="true" />
        <p className="pulse__area">Iligan City · all barangays</p>
        <h1 className="pulse__status">{`${greeting()}, ${name.split(' ')[0]}`}</h1>
        <p className="pulse__detail">{s.open === 0 ? 'Every report is resolved.' : `${s.open} ${s.open === 1 ? 'report is' : 'reports are'} open${s.awaiting ? `, ${s.awaiting} waiting for a first review` : ''}.`} {s.activeNotices} {s.activeNotices === 1 ? 'notice is' : 'notices are'} active for residents.</p>
        <div className="adm-hero__chips">
          {s.awaiting > 0 && <Badge tone="warn" icon="clock">{s.awaiting} to review</Badge>}
          <Badge tone="info" icon="clipboard">{s.open} open</Badge>
          <Badge tone="ok" icon="checkCircle">{s.resolved} resolved</Badge>
        </div>
      </section>
      <div className="adm-stats">
        {cards.map((c) => (
          <Link key={c.k} to={c.to} className={`adm-stat${c.hot ? ' adm-stat--hot' : ''}`} data-s={c.tone}><span className="adm-stat__top"><Tile icon={c.icon} size="sm" />{c.k}</span><b>{c.v}</b><span className="adm-stat__n">{c.note}</span></Link>
        ))}
      </div>
      <div className="adm-dash">
        <section className="adm-card adm-dash__main">
          <div className="adm-card__head"><h2><Tile icon="hourglass" size="sm" />Needs attention</h2><Link to="/admin/reports?status=open" className="adm-more">All open reports<Icon name="right" size={16} /></Link></div>
          {queue.length === 0 ? <Empty icon="checkCircle" title="Nothing waiting" body="Every report has been resolved." /> : (
            <ul className="adm-list">
              {queue.map((r) => (
                <li key={r.ref}>
                  <Link to={`/admin/reports/${r.ref}`} className="adm-list__row">
                    <Tile icon={catIcon(r.category)} />
                    <span className="adm-list__main"><b>{catLabel(r.category)}</b><span className="adm-muted">{r.ref} · {r.barangay}{r.sitio ? ` · ${r.sitio}` : ''}</span></span>
                    <span className="adm-muted adm-list__age">Waiting {ago(r.submittedAt)}</span>
                    <StatusBadge s={r.status} />
                    <Icon name="right" size={18} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <div className="adm-dash__side">
          <section className="adm-card">
            <div className="adm-card__head"><h2><Tile icon="layers" size="sm" />Reports by status</h2></div>
            {s.total === 0 ? <Empty icon="clipboard" title="No reports yet" body="Reports submitted by residents appear here." /> : (
              <>
                <div className="adm-bar" role="img" aria-label={ALL_STATUS.map((x) => `${STATUS_LABEL[x]} ${s.byStatus[x] ?? 0}`).join(', ')}>
                  {ALL_STATUS.map((x) => (s.byStatus[x] ?? 0) > 0 && <i key={x} className={`adm-bar__seg adm-bar__seg--${x}`} style={{ width: `${((s.byStatus[x] ?? 0) / total) * 100}%` }} />)}
                </div>
                <ul className="adm-legend">
                  {ALL_STATUS.map((x) => <li key={x}><i className={`adm-bar__seg adm-bar__seg--${x}`} />{STATUS_LABEL[x]}<b>{s.byStatus[x] ?? 0}</b></li>)}
                </ul>
              </>
            )}
          </section>
          <section className="adm-card">
            <div className="adm-card__head"><h2><Tile icon="drop" size="sm" />Open reports by problem</h2></div>
            {s.open === 0 ? <p className="adm-muted">No open reports.</p> : (
              <ul className="adm-brk">
                {(() => { const rows = CATEGORIES.map((c) => ({ c, n: (s.byCategory as Record<Category, number>)[c.id] ?? 0 })).filter((x) => x.n > 0).sort((x, y) => y.n - x.n); const top = rows[0]?.n ?? 1
                  return rows.map(({ c, n }) => <li key={c.id}><Link to={`/admin/reports?category=${c.id}&status=open`} className="adm-brk__row"><Tile icon={c.icon} size="sm" /><span className="adm-brk__name">{c.label}</span><b className="adm-brk__n">{n}</b><i className="adm-brk__bar"><i style={{ width: `${(n / top) * 100}%` }} /></i></Link></li>) })()}
              </ul>
            )}
          </section>
          <section className="adm-card">
            <div className="adm-card__head"><h2><Tile icon="pin" size="sm" />Barangays with open reports</h2></div>
            {s.byBarangay.length === 0 ? <p className="adm-muted">No open reports.</p> : (
              <ul className="adm-brk">
                {s.byBarangay.slice(0, 6).map((b, i) => <li key={b.psgc}><Link to={`/admin/reports?barangay=${b.psgc}&status=open`} className="adm-brk__row"><span className="adm-brk__rank">{i + 1}</span><span className="adm-brk__name">{b.name}</span><b className="adm-brk__n">{b.n}</b><i className="adm-brk__bar"><i style={{ width: `${(b.n / s.byBarangay[0].n) * 100}%` }} /></i></Link></li>)}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  )
}

/* ================= Reports ================= */
const PER = loadPrefs().pageSize
const TYPE_LABEL = { resident: 'Full report', community: 'Public record' } as const
export function Reports({ detailRef, who }: { detailRef?: string; who: string }) {
  const q0 = new URLSearchParams(location.search)
  const [q, setQ] = useState(q0.get('q') ?? '')
  const [status, setStatus] = useState(q0.get('status') ?? 'all')
  const [cat, setCat] = useState(q0.get('category') ?? 'all')
  const [brgy, setBrgy] = useState(q0.get('barangay') ?? 'all')
  const [type, setType] = useState('all')
  const [sort, setSort] = useState<'new' | 'old' | 'status'>(loadPrefs().sort)
  const [page, setPage] = useState(1)
  const [version, setVersion] = useState(0)
  const [fOpen, setFOpen] = useState(false)
  const [err, setErr] = useState<string>()
  const list = useMemo(() => { try { setErr(undefined); return allReports() } catch (e) { setErr(String(e)); return [] } }, [version])
  const base = useMemo(() => {
    const n = q.trim().toLowerCase()
    return list
      .filter((r) => (cat === 'all' ? true : r.category === cat) && (brgy === 'all' ? true : r.psgc === brgy) && (type === 'all' ? true : r.origin === type))
      .filter((r) => !n || `${r.ref} ${r.barangay} ${r.sitio ?? ''} ${catLabel(r.category)} ${r.full?.description ?? ''}`.toLowerCase().includes(n))
  }, [list, q, cat, brgy, type])
  const count = (f: (r: AdminReport) => boolean) => base.filter(f).length
  const tabs: { id: string; label: string; n: number }[] = [
    { id: 'all', label: 'All', n: base.length }, { id: 'open', label: 'Open', n: count((r) => !isClosed(r.status)) },
    ...ALL_STATUS.map((s) => ({ id: s, label: s === 'invalid' ? 'Not valid' : STATUS_LABEL[s], n: count((r) => r.status === s) })),
  ]
  const rows = useMemo(() => base
    .filter((r) => (status === 'all' ? true : status === 'open' ? !isClosed(r.status) : r.status === status))
    .sort((a, b) => (sort === 'new' ? b.submittedAt.localeCompare(a.submittedAt) : sort === 'old' ? a.submittedAt.localeCompare(b.submittedAt) : STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || a.submittedAt.localeCompare(b.submittedAt))), [base, status, sort])
  const pages = Math.max(1, Math.ceil(rows.length / PER))
  const at = Math.min(page, pages)
  const view = rows.slice((at - 1) * PER, at * PER)
  const filtered = !!q || status !== 'all' || cat !== 'all' || brgy !== 'all' || type !== 'all'
  const reset = () => { setQ(''); setStatus('all'); setCat('all'); setBrgy('all'); setType('all'); setPage(1) }
  const detail = detailRef ? list.find((r) => r.ref === detailRef) : undefined
  const withBrgy = useMemo(() => BARANGAYS.filter((b) => list.some((r) => r.psgc === b.psgc)).sort((a, b) => a.name.localeCompare(b.name)), [list])
  const extra = [cat, brgy, type].filter((x) => x !== 'all').length

  return (
    <>
      <PageHead icon="clipboard" title="Reports" sub="Problems residents reported, most urgent first. Open one to read it and move it to the next step." />
      {err && <ErrorBox text={err} retry={() => setVersion((v) => v + 1)} />}
      <div className="adm-toolbar">
        <div className="adm-tabs" role="group" aria-label="Filter by status">
          {tabs.map((tb) => <button key={tb.id} aria-pressed={status === tb.id} onClick={() => { setStatus(tb.id); setPage(1) }}>{tb.label}<span>{tb.n}</span></button>)}
        </div>
        <div className="adm-filters" role="search">
          <Field label="Search" icon="search">{(p) => <input {...p} type="search" value={q} placeholder="Reference, barangay or words" onChange={(e) => { setQ(e.target.value); setPage(1) }} />}</Field>
          <Btn variant="secondary" icon="tune" className="adm-filters__toggle" aria-expanded={fOpen} onClick={() => setFOpen((o) => !o)}>{fOpen ? 'Hide filters' : `More filters${extra ? ` (${extra})` : ''}`}</Btn>
          <div className="adm-filters__more" data-open={fOpen}>
            <Field label="Problem" icon="drop">{(p) => <Select {...p} value={cat} onChange={(e) => { setCat(e.target.value); setPage(1) }}><option value="all">All problems</option>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select>}</Field>
            <Field label="Barangay" icon="pin">{(p) => <Select {...p} value={brgy} onChange={(e) => { setBrgy(e.target.value); setPage(1) }}><option value="all">All barangays</option>{withBrgy.map((b) => <option key={b.psgc} value={b.psgc}>{b.name}</option>)}</Select>}</Field>
            <Field label="Record type" icon="clipboard" hint={undefined}>{(p) => <Select {...p} value={type} onChange={(e) => { setType(e.target.value); setPage(1) }}><option value="all">All records</option><option value="resident">Full reports</option><option value="community">Public records</option></Select>}</Field>
            <Field label="Sort by" icon="list">{(p) => <Select {...p} value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="status">Urgent first</option><option value="new">Newest first</option><option value="old">Oldest first</option></Select>}</Field>
          </div>
          {filtered && <Btn variant="secondary" onClick={reset} className="adm-filters__clear">Clear all</Btn>}
        </div>
      </div>

      {rows.length === 0 ? (
        <Empty icon="clipboard" title={filtered ? 'No reports match' : 'No reports yet'} body={filtered ? 'Try a different search, or clear the filters.' : 'Reports appear here when residents submit them.'} action={filtered ? <Btn onClick={reset}>Clear filters</Btn> : undefined} />
      ) : (
        <>
          <div className="adm-tablewrap">
            <table className="adm-table">
              <thead><tr><th>Report</th><th>Barangay</th><th>Status</th><th className="adm-hide-md">Reported</th><th><span className="adm-sr">Open</span></th></tr></thead>
              <tbody>
                {view.map((r) => (
                  <tr key={r.ref} onClick={() => nav(`/admin/reports/${r.ref}`)}>
                    <td><div className="adm-cell"><Tile icon={catIcon(r.category)} /><div><Link to={`/admin/reports/${r.ref}`} className="adm-strong">{catLabel(r.category)}</Link><span className="adm-muted adm-block adm-tiny">{r.ref}{r.origin === 'community' ? ' · Public record' : ''}</span></div></div></td>
                    <td>{r.barangay}{r.sitio ? <span className="adm-muted adm-block adm-tiny">{r.sitio}</span> : null}</td>
                    <td><StatusBadge s={r.status} /></td>
                    <td className="adm-hide-md adm-nowrap">{day(r.submittedAt)}<span className="adm-muted adm-block adm-tiny">{isClosed(r.status) ? 'Closed' : `Waiting ${ago(r.submittedAt)}`}</span></td>
                    <td className="adm-chev"><Icon name="right" size={18} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="adm-cards">
            {view.map((r) => (
              <li key={r.ref}>
                <Link to={`/admin/reports/${r.ref}`} className="adm-rcard" data-s={r.status}>
                  <Tile icon={catIcon(r.category)} />
                  <span className="adm-rcard__top"><span>{catLabel(r.category)}</span><StatusBadge s={r.status} /></span>
                  <span className="adm-muted adm-tiny">{r.ref}{r.origin === 'community' ? ' · Public record' : ''}</span>
                  <span className="adm-muted">{r.barangay}{r.sitio ? ` · ${r.sitio}` : ''} · {isClosed(r.status) ? day(r.submittedAt) : `waiting ${ago(r.submittedAt)}`}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Pager page={at} pages={pages} total={rows.length} per={PER} onPage={setPage} />
        </>
      )}
      {detailRef && (detail ? <ReportDetail r={detail} who={who} onClose={() => nav('/admin/reports')} onChanged={() => setVersion((v) => v + 1)} /> : (
        <Panel title="Report not found" onClose={() => nav('/admin/reports')}><Empty icon="alert" title={`No report ${detailRef}`} body="It may have been reset. Go back to the list." /></Panel>
      ))}
    </>
  )
}

function ReportDetail({ r, who, onClose, onChanged }: { r: AdminReport; who: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast()
  const next = NEXT[r.status]
  const [editing, setEditing] = useState(false)
  const [to, setTo] = useState<ReportStatus>(next ?? 'review')
  const [note, setNote] = useState('')
  const [reason, setReason] = useState(INVALID_REASONS[0])
  const [err, setErr] = useState<{ status?: string; note?: string }>({})
  const [confirm, setConfirm] = useState(false)
  const [video, setVideo] = useState<string>()
  const f = r.full
  useEffect(() => {
    let url: string | undefined
    if (f?.evidence?.blobKey) void evidenceStore.get(f.evidence.blobKey).then((b) => { if (b) { url = URL.createObjectURL(b); setVideo(url) } })
    return () => { if (url) URL.revokeObjectURL(url) }
  }, [f?.evidence?.blobKey])
  useEffect(() => { setEditing(false); setTo(NEXT[r.status] ?? 'review'); setNote(''); setReason(INVALID_REASONS[0]); setErr({}) }, [r.ref, r.status])

  const check = () => {
    const e: typeof err = {}
    if (to === r.status) e.status = 'Choose a different status from the current one.'
    if (note.trim().length < 3) e.note = 'Add a short note. The resident sees it in the timeline.'
    setErr(e)
    return !e.status && !e.note
  }
  const save = () => {
    try { setReportStatus(r.ref, to, to === 'invalid' ? `Closed as not valid: ${reason.toLowerCase()}. ${note.trim()}` : note, who); toast('ok', `${r.ref} is now ${STATUS_LABEL[to].toLowerCase()}.`); setConfirm(false); onChanged() }
    catch { toast('bad', 'The change could not be saved. Storage may be full or blocked.') }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); if (!check()) return; if (to === 'resolved' || to === 'invalid') setConfirm(true); else save() }

  return (
    <Panel title={r.ref} onClose={onClose}>
      <div className="adm-detail__head">
        <Tile icon={catIcon(r.category)} size="lg" />
        <div><h3>{catLabel(r.category)}</h3><p className="adm-muted">{r.barangay}{r.sitio ? ` · ${r.sitio}` : ''}</p></div>
        <div className="adm-detail__badges"><StatusBadge s={r.status} /><Badge tone="none">{TYPE_LABEL[r.origin]}</Badge></div>
      </div>

      <section className="adm-action" aria-label="Update status">
        {!editing ? (
          <>
            <div><b>Where this report stands</b><p className="adm-muted">{r.status === 'invalid' ? 'Closed as not valid. You can reopen it if new information comes in.' : r.status === 'resolved' ? 'Closed. You can reopen it if the problem comes back.' : r.status === 'field' ? 'Next step: resolved, or not valid if the field check found no problem.' : `Next step: ${STATUS_LABEL[NEXT[r.status]!].toLowerCase()}.`}</p></div>
            <div className="adm-action__btns"><Btn variant="primary" onClick={() => { setEditing(true); setTo(NEXT[r.status] ?? 'review') }}>{NEXT_VERB[r.status]}</Btn>{r.status === 'field' && <Btn variant="secondary" icon="close" onClick={() => { setEditing(true); setTo('invalid') }}>Not valid</Btn>}</div>
          </>
        ) : (
          <form className="adm-form" onSubmit={submit} noValidate>
            <Field label="Move to" icon="tune" error={err.status}>{(p) => <Select {...p} value={to} onChange={(e) => setTo(e.target.value as ReportStatus)}>{ALL_STATUS.filter((s) => s !== 'invalid' || r.status === 'field' || r.status === 'invalid').map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}{s === r.status ? ' (current)' : ''}</option>)}</Select>}</Field>
            {to === 'invalid' && <Field label="Why is it not valid?" icon="alert" hint="The resident sees this reason.">{(p) => <Select {...p} value={reason} onChange={(e) => setReason(e.target.value)}>{INVALID_REASONS.map((x) => <option key={x} value={x}>{x}</option>)}</Select>}</Field>}
            <Field label="Note for the timeline" icon="edit" error={err.note} hint="Say what was checked or decided. Do not promise a visit time unless one is confirmed.">{(p) => <textarea {...p} rows={3} maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />}</Field>
            <div className="adm-form__acts"><Btn variant="secondary" type="button" onClick={() => setEditing(false)}>Cancel</Btn><Btn variant="primary" type="submit">Save status</Btn></div>
          </form>
        )}
      </section>

      <section><h4 className="adm-sec">Details</h4>
        <dl className="adm-dl">
          <div><dt>Reported</dt><dd>{when(r.submittedAt)}</dd></div>
          <div><dt>Waiting</dt><dd>{isClosed(r.status) ? 'Closed' : ago(r.submittedAt)}</dd></div>
          {f?.street && <div><dt>Street</dt><dd>{f.street}</dd></div>}
          {f?.landmark && <div><dt>Landmark</dt><dd>{f.landmark}</dd></div>}
          {f && <div className="adm-dl__wide"><dt>Location</dt><dd>{f.location.lat.toFixed(5)}, {f.location.lng.toFixed(5)}{f.location.gpsAccuracyM ? ` · GPS ±${f.location.gpsAccuracyM} m` : ''}</dd></div>}
        </dl>
      </section>
      {f ? (
        <>
          <section><h4 className="adm-sec">What the resident wrote</h4><p className="adm-quote">{f.description || 'No description.'}</p></section>
          <section><h4 className="adm-sec">Video</h4>
            {video ? <video className="adm-video" src={video} controls playsInline /> : (
              <div className="adm-evidence"><Tile icon={f.evidence && f.evidence.kind !== 'none' ? 'video' : 'camera'} size="lg" /><div><b>{f.evidence?.kind === 'none' ? 'No video' : f.evidence ? `${f.evidence.durationS ?? 5}-second video attached` : 'No video added'}</b><p className="adm-muted">{f.evidence?.kind === 'none' ? 'The resident continued without one.' : f.evidence ? 'Attached to this report by the resident.' : 'The resident did not add one.'}</p></div></div>
            )}
          </section>
        </>
      ) : <p className="adm-note"><Icon name="info" size={16} />This is a public record: only the problem, the place and the status are known. The resident’s words, exact spot and video are not available.</p>}
      <section><h4 className="adm-sec">Timeline</h4>
        <ol className="adm-timeline">
          {[...r.events].reverse().map((e, i) => <li key={i}><span className="adm-timeline__top"><StatusBadge s={e.status} /><time>{when(e.at)}</time></span><span>{e.note}</span></li>)}
        </ol>
      </section>
      {confirm && (to === 'invalid'
        ? <Confirm title="Close as not valid?" confirm="Close report" danger onClose={() => setConfirm(false)} onConfirm={save} body={<p>{r.ref} will be closed as not valid ({reason.toLowerCase()}). The resident sees the reason and your note. It no longer counts as open. You can reopen it later by choosing another status.</p>} />
        : <Confirm title="Mark as resolved?" confirm="Mark resolved" onClose={() => setConfirm(false)} onConfirm={save} body={<p>{r.ref} will be closed. The resident sees it as resolved with your note. You can reopen it later by choosing another status.</p>} />)}
    </Panel>
  )
}

/* ================= Notices ================= */
export function Notices({ who }: { who: string }) {
  const toast = useToast()
  const [version, setVersion] = useState(0)
  const [edit, setEdit] = useState<Announcement | 'new' | null>(null)
  const [end, setEnd] = useState<Announcement | null>(null)
  const [del, setDel] = useState<Announcement | null>(null)
  const [filter, setFilter] = useState<'all' | NoticePhase>('all')
  const [page, setPage] = useState(1)
  const now = Date.now()
  const all = useMemo(() => allNotices(), [version])
  const rows = all.filter((n) => filter === 'all' || phaseOf(n, now) === filter)
  const pages = Math.max(1, Math.ceil(rows.length / PER)), at = Math.min(page, pages)
  const view = rows.slice((at - 1) * PER, at * PER)
  const areas = (n: Announcement) => (n.areas.includes('*') ? 'Whole city' : n.areas.length > 2 ? `${n.areas.slice(0, 2).map(brgyName).join(', ')} +${n.areas.length - 2}` : n.areas.map(brgyName).join(', '))
  const refresh = () => setVersion((v) => v + 1)

  return (
    <>
      <PageHead icon="bell" title="Notices" sub="Service notices residents see in Updates and on Home. Publish one, edit it or end it." actions={<Btn variant="primary" icon="plus" onClick={() => setEdit('new')}>New notice</Btn>} />
      <div className="adm-tabs" role="group" aria-label="Filter by state">
        {(['all', 'active', 'upcoming', 'ended'] as const).map((f) => <button key={f} aria-pressed={filter === f} onClick={() => { setFilter(f); setPage(1) }}>{f === 'all' ? 'All' : PHASE_LABEL[f]}<span>{f === 'all' ? all.length : all.filter((n) => phaseOf(n, now) === f).length}</span></button>)}
      </div>
      {rows.length === 0 ? <Empty icon="bell" title="No notices here" body={filter === 'all' ? 'Publish a notice to tell residents about an interruption or planned work.' : 'No notice is in this state.'} action={<Btn variant="primary" onClick={() => setEdit('new')}>New notice</Btn>} /> : (
        <>
          <div className="adm-tablewrap">
            <table className="adm-table adm-table--static">
              <thead><tr><th>Notice</th><th>Areas</th><th>When</th><th>State</th><th><span className="adm-sr">Actions</span></th></tr></thead>
              <tbody>
                {view.map((n) => {
                  const p = phaseOf(n, now)
                  return (
                    <tr key={n.id}>
                      <td><div className="adm-cell"><Tile icon={KIND_ICON[n.kind]} /><div><b className="adm-strong">{n.title.en}</b><span className="adm-muted adm-block adm-tiny">{KIND_LABEL[n.kind]} · {n.id}</span></div></div></td>
                      <td className="adm-areacell"><AreaList n={n} /></td>
                      <td className="adm-nowrap">{short(n.startsAt)}<span className="adm-muted adm-block adm-tiny">{n.endsAt ? `until ${short(n.endsAt)}` : 'No end time'}</span></td>
                      <td><Badge tone={PHASE_TONE[p]} icon={PHASE_ICON[p]}>{PHASE_LABEL[p]}</Badge></td>
                      <td><NoticeActions n={n} p={p} onEdit={() => setEdit(n)} onEnd={() => setEnd(n)} onDelete={() => setDel(n)} /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <ul className="adm-cards">
            {view.map((n) => {
              const p = phaseOf(n, now)
              return (
                <li key={n.id} className="adm-rcard" data-s={p}>
                  <Tile icon={KIND_ICON[n.kind]} />
                  <span className="adm-rcard__top"><span>{n.title.en}</span><Badge tone={PHASE_TONE[p]} icon={PHASE_ICON[p]}>{PHASE_LABEL[p]}</Badge></span>
                  <span className="adm-muted adm-tiny">{KIND_LABEL[n.kind]} · {n.id}</span>
                  <span className="adm-muted"><AreaList n={n} /> · {short(n.startsAt)}{n.endsAt ? ` to ${short(n.endsAt)}` : ''}</span>
                  <div className="adm-rcard__acts"><NoticeActions n={n} p={p} onEdit={() => setEdit(n)} onEnd={() => setEnd(n)} onDelete={() => setDel(n)} labels /></div>
                </li>
              )
            })}
          </ul>
          <Pager page={at} pages={pages} total={rows.length} per={PER} onPage={setPage} />
        </>
      )}
      {edit && <NoticeForm initial={edit === 'new' ? null : edit} who={who} onClose={() => setEdit(null)} onSaved={(isNew) => { setEdit(null); refresh(); toast('ok', isNew ? 'Notice published. Residents see it the next time they open the app.' : 'Notice updated.') }} />}
      {end && <Confirm title="End this notice now?" confirm="End notice" danger onClose={() => setEnd(null)} onConfirm={() => { endNotice(end, who); setEnd(null); refresh(); toast('ok', 'Notice ended.') }} body={<p>“{end.title.en}” stops being active now. Residents will see it as ended.</p>} />}
      {del && <Confirm title="Delete this notice?" confirm="Delete notice" danger onClose={() => setDel(null)} onConfirm={() => { deleteNotice(del.id, who); setDel(null); refresh(); toast('ok', 'Notice deleted.') }} body={<p>“{del.title.en}” will be removed. This cannot be undone.</p>} />}
    </>
  )
}
/** Two barangay names, then a "+N" chip. Hovering or focusing the chip lists every barangay. */
function AreaList({ n }: { n: Announcement }) {
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null)
  if (n.areas.includes('*')) return <>Whole city</>
  const names = n.areas.map(brgyName)
  if (names.length <= 2) return <>{names.join(', ')}</>
  const show = (e: React.SyntheticEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); setTip({ x: Math.min(r.left, window.innerWidth - 260), y: r.bottom + 8 }) }
  return (
    <>
      {names.slice(0, 2).join(', ')}{' '}
      <span className="adm-morechip" tabIndex={0} aria-label={`All areas: ${names.join(', ')}`} onMouseEnter={show} onMouseLeave={() => setTip(null)} onFocus={show} onBlur={() => setTip(null)}>+{names.length - 2}</span>
      {tip && createPortal(<span role="tooltip" className="adm-tip" style={{ left: tip.x, top: tip.y }}><b>{names.length} barangays</b>{names.map((x) => <span key={x}>{x}</span>)}</span>, document.body)}
    </>
  )
}

function NoticeActions({ n, p, onEdit, onEnd, onDelete, labels }: { n: Announcement; p: NoticePhase; onEdit: () => void; onEnd: () => void; onDelete: () => void; labels?: boolean }) {
  // Icon buttons in the table, labelled buttons on cards, in the same order everywhere: edit, end, delete.
  return (
    <span className="adm-acts">
      {labels ? <Btn variant="secondary" icon="edit" onClick={onEdit} aria-label={`Edit ${n.title.en}`}>Edit</Btn> : <IconBtn icon="edit" label={`Edit ${n.title.en}`} onClick={onEdit} />}
      {p !== 'ended' && (labels ? <Btn variant="secondary" icon="clock" onClick={onEnd} aria-label={`End ${n.title.en}`}>End</Btn> : <IconBtn icon="clock" label={`End ${n.title.en}`} onClick={onEnd} />)}
      {!BUILT_IN_IDS.has(n.id) && (labels ? <Btn variant="secondary" icon="trash" onClick={onDelete} aria-label={`Delete ${n.title.en}`}>Delete</Btn> : <IconBtn danger icon="trash" label={`Delete ${n.title.en}`} onClick={onDelete} />)}
    </span>
  )
}

const toLocal = (iso?: string) => { if (!iso) return ''; const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16) }
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : undefined)

function NoticeForm({ initial, who, onClose, onSaved }: { initial: Announcement | null; who: string; onClose: () => void; onSaved: (isNew: boolean) => void }) {
  const [kind, setKind] = useState<Announcement['kind']>(initial?.kind ?? 'interruption')
  const [title, setTitle] = useState(initial?.title.en ?? '')
  const [body, setBody] = useState(initial?.body.en ?? '')
  const [city, setCity] = useState(initial ? initial.areas.includes('*') : false)
  const [areas, setAreas] = useState<string[]>(initial && !initial.areas.includes('*') ? initial.areas : [])
  const [starts, setStarts] = useState(toLocal(initial?.startsAt ?? new Date().toISOString()))
  const [ends, setEnds] = useState(toLocal(initial?.endsAt))
  const [restore, setRestore] = useState(toLocal(initial?.restoreBy))
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [bq, setBq] = useState('')
  const sorted = useMemo(() => [...BARANGAYS].sort((a, b) => a.name.localeCompare(b.name)), [])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const x: Record<string, string> = {}
    if (title.trim().length < 5) x.title = 'Write a clear title of at least 5 characters.'
    if (body.trim().length < 10) x.body = 'Say what residents should know, in at least 10 characters.'
    if (!city && areas.length === 0) x.areas = 'Choose the whole city or at least one barangay.'
    if (!starts) x.starts = 'Choose when the notice starts.'
    if (starts && ends && new Date(ends) <= new Date(starts)) x.ends = 'The end must be after the start.'
    if (starts && restore && new Date(restore) < new Date(starts)) x.restore = 'A restoration time cannot be before the start.'
    setErrs(x)
    if (Object.keys(x).length) return
    setBusy(true)
    const now = new Date().toISOString()
    const t = title.trim(), b = body.trim()
    const n: Announcement = {
      id: initial?.id ?? newNoticeId(), kind, areas: city ? ['*'] : areas, startsAt: fromLocal(starts)!, endsAt: fromLocal(ends), restoreBy: fromLocal(restore),
      publishedAt: initial?.publishedAt ?? now, updatedAt: now, source: initial?.source ?? 'HUTline Service Desk',
      // Filipino and Bisaya keep what the notice already had; a new notice shows the English text until translated
      title: { en: t, fil: initial && initial.title.en === t ? initial.title.fil : t, ceb: initial && initial.title.en === t ? initial.title.ceb : t },
      body: { en: b, fil: initial && initial.body.en === b ? initial.body.fil : b, ceb: initial && initial.body.en === b ? initial.body.ceb : b },
    }
    try { saveNotice(n, who, !initial); onSaved(!initial) } catch { setErrs({ form: 'The notice could not be saved. Storage may be full or blocked.' }); setBusy(false) }
  }

  return (
    <Panel title={initial ? 'Edit notice' : 'New notice'} onClose={onClose} footer={<><Btn variant="secondary" onClick={onClose}>Cancel</Btn><Btn variant="primary" busy={busy} type="submit" form="notice-form">{initial ? 'Save changes' : 'Publish notice'}</Btn></>}>
      <form id="notice-form" className="adm-form" onSubmit={submit} noValidate>
        {errs.form && <ErrorBox text={errs.form} />}
        <Field label="Type" icon="bell">{(p) => <Select {...p} value={kind} onChange={(e) => setKind(e.target.value as Announcement['kind'])}><option value="interruption">Interruption: supply is cut</option><option value="planned">Planned work</option><option value="info">Information</option></Select>}</Field>
        <Field label="Title" icon="edit" error={errs.title}>{(p) => <input {...p} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />}</Field>
        <Field label="Details" icon="chat" error={errs.body} hint="Plain words. Only state a restoration time if one is confirmed.">{(p) => <textarea {...p} rows={4} maxLength={600} value={body} onChange={(e) => setBody(e.target.value)} />}</Field>
        <fieldset className="adm-fieldset">
          <legend className="adm-field__label"><Icon name="pin" size={18} />Areas covered</legend>
          <label className={`adm-areaopt${city ? ' is-on' : ''}`}><input type="checkbox" checked={city} onChange={(e) => setCity(e.target.checked)} /><span className="adm-areaopt__box" aria-hidden="true"><Icon name="check" size={14} /></span><span><b>Whole city</b><small>Every barangay sees this notice</small></span></label>
          {!city && (
            <>
              <div className="adm-searchbox"><Icon name="search" size={20} /><input className="adm-areasearch" type="search" value={bq} onChange={(e) => setBq(e.target.value)} placeholder="Search barangay" aria-label="Search barangay" /></div>
              <div className="adm-chips" role="group" aria-label="Barangays">
                {sorted.filter((b) => b.name.toLowerCase().includes(bq.trim().toLowerCase())).map((b) => { const on = areas.includes(b.psgc); return <label key={b.psgc} className={`adm-chip${on ? ' is-on' : ''}`}><input type="checkbox" checked={on} onChange={() => setAreas(on ? areas.filter((x) => x !== b.psgc) : [...areas, b.psgc])} />{b.name}</label> })}
              </div>
              {bq && !sorted.some((b) => b.name.toLowerCase().includes(bq.trim().toLowerCase())) && <p className="adm-field__hint">No barangay matches “{bq}”.</p>}
              <p className={errs.areas ? 'adm-field__err' : 'adm-field__hint'} role={errs.areas ? 'alert' : undefined}>{errs.areas ?? `${areas.length} chosen. Tap a barangay to add or remove it.`}</p>
            </>
          )}
        </fieldset>
        <div className="adm-form__row">
          <Field label="Starts" icon="calendar" error={errs.starts}>{(p) => <input {...p} type="datetime-local" value={starts} onChange={(e) => setStarts(e.target.value)} />}</Field>
          <Field label="Ends (optional)" icon="calendar" error={errs.ends}>{(p) => <input {...p} type="datetime-local" value={ends} onChange={(e) => setEnds(e.target.value)} />}</Field>
        </div>
        <Field label="Restoration time (optional)" icon="clock" error={errs.restore} hint="Fill in only when the service states one. Residents see it as the promised time.">{(p) => <input {...p} type="datetime-local" value={restore} onChange={(e) => setRestore(e.target.value)} />}</Field>
      </form>
    </Panel>
  )
}

/* ================= Residents ================= */
const LANG_NAME: Record<string, string> = { en: 'English', fil: 'Filipino', ceb: 'Bisaya' }
const initials = (n: string) => n.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
export function Residents({ detailId, who }: { detailId?: string; who: string }) {
  const [version, setVersion] = useState(0)
  const [q, setQ] = useState('')
  const [brgy, setBrgy] = useState('all')
  const all = useMemo(() => residents(), [version])
  const rows = all.filter((r) => (brgy === 'all' || r.psgc === brgy) && (!q.trim() || `${r.name} ${r.email} ${r.barangay}`.toLowerCase().includes(q.trim().toLowerCase())))
  const detail = detailId ? all.find((r) => r.id === detailId) : undefined
  const sent = all.reduce((n, r) => n + r.reports.length, 0)
  const open = all.reduce((n, r) => n + r.reports.filter((x) => !isClosed(x.status)).length, 0)
  const stats: { k: string; v: number; n: string; icon: IconName }[] = [
    { k: 'Resident accounts', v: all.length, n: 'with a HUTline profile', icon: 'user' },
    { k: 'Signed in', v: all.filter((r) => r.signedIn).length, n: 'on this device now', icon: 'checkCircle' },
    { k: 'Reports sent', v: sent, n: `${open} still open`, icon: 'clipboard' },
    { k: 'Notices on', v: all.filter((r) => r.notices).length, n: 'get water notices', icon: 'bell' },
  ]
  return (
    <>
      <PageHead icon="user" title="Residents" sub="The people who use the resident app: their barangay, language and notifications, and the reports they sent." />
      <div className="adm-stats">
        {stats.map((c) => <div key={c.k} className="adm-stat"><span className="adm-stat__top"><Tile icon={c.icon} size="sm" />{c.k}</span><b>{c.v}</b><span className="adm-stat__n">{c.n}</span></div>)}
      </div>
      <div className="adm-toolbar">
        <div className="adm-filters adm-filters--two" role="search"><Field label="Search" icon="search">{(f) => <input {...f} type="search" value={q} placeholder="Name or e-mail" onChange={(e) => setQ(e.target.value)} />}</Field><Field label="Barangay" icon="pin">{(f) => <Select {...f} value={brgy} onChange={(e) => setBrgy(e.target.value)}><option value="all">All barangays</option>{[...BARANGAYS].sort((x, y) => x.name.localeCompare(y.name)).map((b) => <option key={b.psgc} value={b.psgc}>{b.name}</option>)}</Select>}</Field></div>
      </div>
      {rows.length === 0 ? <Empty icon="user" title="No residents match" body="Try a different search or filter." action={<Btn onClick={() => { setQ(''); setBrgy('all') }}>Clear</Btn>} /> : (
        <>
          <div className="adm-tablewrap">
            <table className="adm-table">
              <thead><tr><th>Resident</th><th>Barangay</th><th>Language</th><th>Reports</th><th>Status</th><th><span className="adm-sr">Open</span></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} onClick={() => nav(`/admin/residents/${r.id}`)}>
                    <td><div className="adm-cell"><span className="adm-avatar">{initials(r.name)}</span><div><Link to={`/admin/residents/${r.id}`} className="adm-strong">{r.name}</Link><span className="adm-muted adm-block adm-tiny">{r.email}</span></div></div></td>
                    <td>{r.barangay}</td><td>{LANG_NAME[r.lang]}</td>
                    <td className="adm-nowrap">{r.reports.length}</td>
                    <td><Badge tone={r.signedIn ? 'ok' : 'none'} icon={r.signedIn ? 'checkCircle' : 'lock'}>{r.signedIn ? 'Signed in' : 'Signed out'}</Badge></td>
                    <td className="adm-chev"><Icon name="right" size={18} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="adm-cards">
            {rows.map((r) => (
              <li key={r.id}>
                <Link to={`/admin/residents/${r.id}`} className="adm-rcard" data-s={r.signedIn ? 'resolved' : 'received'}>
                  <span className="adm-avatar">{initials(r.name)}</span>
                  <span className="adm-rcard__top"><span>{r.name}</span><Badge tone={r.signedIn ? 'ok' : 'none'} icon={r.signedIn ? 'checkCircle' : 'lock'}>{r.signedIn ? 'Signed in' : 'Signed out'}</Badge></span>
                  <span className="adm-muted adm-tiny">{r.email}</span>
                  <span className="adm-muted">{r.barangay} · {LANG_NAME[r.lang]} · {r.reports.length} {r.reports.length === 1 ? 'report' : 'reports'}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="adm-note adm-note--foot"><Icon name="info" size={16} />There is no accounts server yet, so this list is the resident profile saved by the resident app on this device. Changes made here are written to that profile.</p>
      {detailId && (detail ? <ResidentDetail r={detail} who={who} onClose={() => nav('/admin/residents')} onChanged={() => setVersion((v) => v + 1)} /> : <Panel title="Resident not found" onClose={() => nav('/admin/residents')}><Empty icon="alert" title="No such resident" body="Go back to the list." /></Panel>)}
    </>
  )
}

function ResidentDetail({ r, who, onClose, onChanged }: { r: Resident; who: string; onClose: () => void; onChanged: () => void }) {
  const toast = useToast()
  const [confirm, setConfirm] = useState<'out' | 'prefs' | null>(null)
  const [psgc, setPsgc] = useState(r.psgc)
  const sorted = useMemo(() => [...BARANGAYS].sort((a, b) => a.name.localeCompare(b.name)), [])
  const done = (m: string) => { setConfirm(null); onChanged(); toast('ok', m) }
  return (
    <Panel title="Resident" onClose={onClose}>
      <div className="adm-detail__head">
        <span className="adm-avatar adm-avatar--lg">{initials(r.name)}</span>
        <div><h3>{r.name}</h3><p className="adm-muted">{r.email}</p></div>
        <div className="adm-detail__badges"><Badge tone={r.signedIn ? 'ok' : 'none'} icon={r.signedIn ? 'checkCircle' : 'lock'}>{r.signedIn ? 'Signed in' : 'Signed out'}</Badge></div>
      </div>
      <section><h4 className="adm-sec">Profile</h4>
        <dl className="adm-dl">
          <div><dt>Barangay</dt><dd>{r.barangay}</dd></div><div><dt>Language</dt><dd>{LANG_NAME[r.lang]}</dd></div>
          <div><dt>Water notices</dt><dd>{r.notices ? 'On' : 'Off'}</dd></div><div><dt>Report updates</dt><dd>{r.reportUpdates ? 'On' : 'Off'}</dd></div>
        </dl>
      </section>
      <section className="adm-action" aria-label="Manage resident">
        <form className="adm-form" onSubmit={(e) => { e.preventDefault(); if (psgc === r.psgc) return; updateResident(r.id, { areaPsgc: psgc }, who, `Changed barangay to ${brgyName(psgc)}`); done(`Barangay changed to ${brgyName(psgc)}.`) }}>
          <Field label="Barangay" icon="pin" hint="Notices and schedules in the resident app follow this.">{(f) => <Select {...f} value={psgc} onChange={(e) => setPsgc(e.target.value)}>{sorted.map((b) => <option key={b.psgc} value={b.psgc}>{b.name}</option>)}</Select>}</Field>
          <div className="adm-form__acts"><Btn variant="primary" type="submit" disabled={psgc === r.psgc}>Save barangay</Btn></div>
        </form>
        <div className="adm-acts adm-acts--wrap">
          <Btn variant="secondary" icon="refresh" onClick={() => setConfirm('prefs')}>Reset notifications</Btn>
          <Btn variant="danger" icon="logout" disabled={!r.signedIn} onClick={() => setConfirm('out')}>Sign out of the app</Btn>
        </div>
      </section>
      <section><h4 className="adm-sec">Reports sent ({r.reports.length})</h4>
        {r.reports.length === 0 ? <p className="adm-muted">This resident has not sent a report.</p> : (
          <ul className="adm-list">
            {r.reports.map((x) => (
              <li key={x.ref}><Link to={`/admin/reports/${x.ref}`} className="adm-list__row adm-list__row--sm"><Tile icon={catIcon(x.category)} size="sm" /><span className="adm-list__main"><span>{catLabel(x.category)}</span><span className="adm-muted">{x.ref} · {day(x.submittedAt)}</span></span><StatusBadge s={x.status} /><Icon name="right" size={18} /></Link></li>
            ))}
          </ul>
        )}
      </section>
      {confirm === 'out' && <Confirm title="Sign this resident out?" confirm="Sign out" danger onClose={() => setConfirm(null)} onConfirm={() => { updateResident(r.id, { user: 'guest' }, who, 'Signed the resident out'); done('Signed out. They continue as a guest.') }} body={<p>{r.name} is signed out of the resident app. They can still read notices and schedules as a guest, and sign back in.</p>} />}
      {confirm === 'prefs' && <Confirm title="Reset notifications?" confirm="Reset" onClose={() => setConfirm(null)} onConfirm={() => { updateResident(r.id, { prefs: { notices: true, reports: true } }, who, 'Reset notification settings'); done('Notifications turned back on.') }} body={<p>Water notices and report updates are turned on again for {r.name}.</p>} />}
    </Panel>
  )
}

/* ================= Activity ================= */
const actIcon = (action: string): IconName => (/notice/i.test(action) ? 'bell' : /status/i.test(action) ? 'clipboard' : /sign/i.test(action) ? 'lock' : /barangay|notification|resident|name/i.test(action) ? 'user' : /export|reset|clear/i.test(action) ? 'refresh' : 'list')
export function Activity() {
  const [page, setPage] = useState(1)
  const log = useMemo(() => loadAdmin().audit, [])
  const pages = Math.max(1, Math.ceil(log.length / 15)), at = Math.min(page, pages)
  return (
    <>
      <PageHead icon="list" title="Activity" sub="Changes made from this admin site: who did what and when." />
      {log.length === 0 ? <Empty icon="list" title="No activity yet" body="Status changes, notices and sign-ins made here are recorded in this list." /> : (
        <>
          <div className="adm-tablewrap">
            <table className="adm-table adm-table--static">
              <thead><tr><th>Action</th><th>Record</th><th>Who</th><th>When</th></tr></thead>
              <tbody>{log.slice((at - 1) * 15, at * 15).map((a) => <tr key={a.id}><td><div className="adm-cell"><Tile icon={actIcon(a.action)} /><b className="adm-strong">{a.action}</b></div></td><td>{a.target}</td><td>{a.who}</td><td className="adm-nowrap">{when(a.at)}</td></tr>)}</tbody>
            </table>
          </div>
          <ul className="adm-cards">
            {log.slice((at - 1) * 15, at * 15).map((a) => <li key={a.id} className="adm-rcard"><Tile icon={actIcon(a.action)} /><span className="adm-rcard__top"><span>{a.action}</span></span><span>{a.target}</span><span className="adm-muted adm-tiny">{a.who} · {when(a.at)}</span></li>)}
          </ul>
          <Pager page={at} pages={pages} total={log.length} per={15} onPage={setPage} />
        </>
      )}
    </>
  )
}

/* ================= Settings ================= */
const SECTIONS: { id: string; label: string; desc: string; icon: IconName }[] = [
  { id: 'account', label: 'Account', desc: 'Who you are on this site', icon: 'user' },
  { id: 'preferences', label: 'Preferences', desc: 'How this site looks and lists', icon: 'tune' },
  { id: 'data', label: 'Data', desc: 'Records, exports and resets', icon: 'layers' },
  { id: 'access', label: 'Access', desc: 'How sign-in works', icon: 'lock' },
  { id: 'about', label: 'About', desc: 'Version, links and shortcuts', icon: 'info' },
]
const download = (name: string, text: string) => {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url)
}
export function Settings({ section, session, rail, onRail, onSession, onSignOut }: { section: string; session: Session; rail: boolean; onRail: (v: boolean) => void; onSession: (s: Session) => void; onSignOut: () => void }) {
  const toast = useToast()
  const [prefs, setPrefs] = useState<AdminPrefs>(() => loadPrefs())
  const [name, setName] = useState(session.name)
  const [nameErr, setNameErr] = useState<string>()
  const [confirm, setConfirm] = useState<'reset' | 'activity' | null>(null)
  const [version, setVersion] = useState(0)
  const current = SECTIONS.find((s) => s.id === section) ?? SECTIONS[0]
  // on narrow screens the section menu scrolls sideways: keep the open section in view
  useEffect(() => { document.querySelector('.adm-snav__item[aria-current]')?.scrollIntoView({ inline: 'center', block: 'nearest' }) }, [section])
  const reports = useMemo(() => allReports(), [version])
  const notices = useMemo(() => allNotices(), [version])
  const adm = useMemo(() => loadAdmin(), [version])
  const setPref = (p: Partial<AdminPrefs>, msg: string) => { setPrefs(savePrefs(p)); toast('ok', msg) }

  const body = (() => {
    switch (current.id) {
      case 'account': return (
        <>
          <section className="adm-sset">
            <header><h2>Profile</h2><p>The name shown on changes you make.</p></header>
            <div className="adm-sset__who"><span className="adm-avatar adm-avatar--lg">{initials(session.name)}</span><div><b>{session.name}</b><p className="adm-muted">Admin · signed in {when(session.at)}</p></div></div>
            <form className="adm-form" onSubmit={(e) => { e.preventDefault(); if (name.trim().length < 2) return setNameErr('Enter at least 2 characters.'); setNameErr(undefined); const s = renameSession(name); if (s) { onSession(s); toast('ok', 'Display name saved.') } }} noValidate>
              <Field label="Display name" icon="user" error={nameErr} hint="Used in the activity list and on report status changes.">{(f) => <input {...f} value={name} maxLength={60} autoComplete="name" onChange={(e) => setName(e.target.value)} />}</Field>
              <div className="adm-form__acts"><Btn variant="primary" type="submit" disabled={name.trim() === session.name}>Save name</Btn></div>
            </form>
          </section>
          <section className="adm-sset">
            <header><h2>Session</h2><p>You are signed in on this browser only.</p></header>
            <SettingRow title="Sign out" desc="Ends this session. You can sign straight back in."><Btn variant="secondary" icon="logout" onClick={onSignOut}>Sign out</Btn></SettingRow>
          </section>
        </>
      )
      case 'preferences': return (
        <section className="adm-sset">
          <header><h2>Preferences</h2><p>Saved in this browser. They change how this site looks and lists, not what residents see.</p></header>
          <SettingRow title="Sidebar" desc="Show the navigation as icons only, to give pages more room."><Toggle on={rail} label="Collapse the sidebar" onChange={(v) => { onRail(v); toast('ok', v ? 'Sidebar collapsed.' : 'Sidebar expanded.') }} /></SettingRow>
          <SettingRow title="Rows per page" desc="How many records lists show before paging. Applies the next time you open a list.">
            <Select aria-label="Rows per page" className="adm-select" value={prefs.pageSize} onChange={(e) => setPref({ pageSize: Number(e.target.value) as AdminPrefs['pageSize'] }, 'Rows per page saved.')}><option value={10}>10</option><option value={25}>25</option><option value={50}>50</option></Select>
          </SettingRow>
          <SettingRow title="Reports order" desc="How the Reports list is sorted when you open it.">
            <Select aria-label="Reports order" className="adm-select" value={prefs.sort} onChange={(e) => setPref({ sort: e.target.value as AdminPrefs['sort'] }, 'Reports order saved.')}><option value="status">Urgent first</option><option value="new">Newest first</option><option value="old">Oldest first</option></Select>
          </SettingRow>
          <SettingRow title="Appearance" desc="The admin site is always light. It uses the same colours, icons and type as the resident app."><Badge tone="none" icon="sun">Light only</Badge></SettingRow>
        </section>
      )
      case 'data': return (
        <>
          <section className="adm-sset">
            <header><h2>Records</h2><p>What this site works on right now.</p></header>
            <dl className="adm-counts">
              <div><dt>Reports</dt><dd>{reports.length}</dd></div><div><dt>Public records</dt><dd>{reports.filter((r) => r.origin === 'community').length}</dd></div>
              <div><dt>Notices</dt><dd>{notices.length}</dd></div><div><dt>Published here</dt><dd>{adm.notices.length}</dd></div><div><dt>Activity entries</dt><dd>{adm.audit.length}</dd></div>
            </dl>
            <p className="adm-note"><Icon name="info" size={16} />HUTline has no server yet. These records come from the resident app’s storage on this device and the data that ships with the app.</p>
          </section>
          <section className="adm-sset">
            <header><h2>Export</h2><p>Download a copy as a spreadsheet file (CSV).</p></header>
            <SettingRow title="Reports" desc={`${reports.length} reports with status, barangay and the resident’s description.`}><Btn variant="secondary" onClick={() => { download(`hutline-reports-${new Date().toISOString().slice(0, 10)}.csv`, reportsCsv(reports)); toast('ok', `Exported ${reports.length} reports.`) }}>Export reports</Btn></SettingRow>
            <SettingRow title="Notices" desc={`${notices.length} notices with type, areas and times.`}><Btn variant="secondary" onClick={() => { download(`hutline-notices-${new Date().toISOString().slice(0, 10)}.csv`, noticesCsv(notices)); toast('ok', `Exported ${notices.length} notices.`) }}>Export notices</Btn></SettingRow>
          </section>
          <section className="adm-sset adm-sset--danger">
            <header><h2>Danger zone</h2><p>These cannot be undone.</p></header>
            <SettingRow danger title="Reset admin changes" desc="Removes notices published or edited here and status changes made to public records. Reports saved on this device keep their status."><Btn variant="danger" icon="trash" onClick={() => setConfirm('reset')}>Reset changes</Btn></SettingRow>
            <SettingRow danger title="Clear the activity list" desc="Deletes the list of changes made from this site."><Btn variant="danger" icon="trash" onClick={() => setConfirm('activity')}>Clear activity</Btn></SettingRow>
          </section>
        </>
      )
      case 'access': return (
        <section className="adm-sset">
          <header><h2>How access works</h2><p>What the sign-in does today.</p></header>
          <SettingRow title="Sign-in" desc="This is a prototype, so any name and any password signs you in. The password is not checked."><Badge tone="warn" icon="alert">Open</Badge></SettingRow>
          <SettingRow title="Session" desc="Your session lasts until you sign out or close this tab. Nothing is remembered on the device afterwards."><Badge tone="info" icon="clock">This tab</Badge></SettingRow>
          <SettingRow title="Roles" desc="Everyone who signs in has full access. There are no separate roles yet."><Badge tone="none" icon="user">One role</Badge></SettingRow>
          <p className="adm-note"><Icon name="alert" size={16} />Before launch, replace this with real server-side accounts, roles and a password, so only HUTline staff can reach the admin site.</p>
        </section>
      )
      default: return (
        <>
          <section className="adm-sset">
            <header><h2>HUTline Admin</h2><p>The service desk side of the HUTline resident app.</p></header>
            <SettingRow title="Version" desc="Matches the resident app."><Badge tone="none">v1.0</Badge></SettingRow>
            <SettingRow title="Resident app" desc="Open the resident app in its phone and tablet preview."><a className="adm-btn adm-btn--secondary" href="/?view=device"><Icon name="globe" size={18} />Open resident app</a></SettingRow>
          </section>
          <section className="adm-sset">
            <header><h2>Keyboard shortcuts</h2><p>Work faster without the mouse.</p></header>
            <dl className="adm-keys">
              <div><dt><kbd>/</kbd></dt><dd>Jump to the search box</dd></div>
              <div><dt><kbd>Esc</kbd></dt><dd>Close a panel or dialog</dd></div>
              <div><dt><kbd>Tab</kbd></dt><dd>Move between fields and buttons</dd></div>
            </dl>
          </section>
        </>
      )
    }
  })()

  return (
    <>
      <PageHead icon="tune" title="Settings" sub="Your account, how this site behaves, and the data it works on." />
      <div className="adm-settings">
        <nav className="adm-snav" aria-label="Settings sections">
          {SECTIONS.map((s) => (
            <Link key={s.id} to={`/admin/settings/${s.id}`} className="adm-snav__item" aria-current={s.id === current.id ? 'page' : undefined}>
              <Tile icon={s.icon} size="sm" /><span><b>{s.label}</b><small>{s.desc}</small></span>
            </Link>
          ))}
        </nav>
        <div className="adm-settings__body">{body}</div>
      </div>
      {confirm === 'reset' && <Confirm title="Reset admin changes?" confirm="Reset" danger onClose={() => setConfirm(null)} onConfirm={() => { resetAdminChanges(session.name); setConfirm(null); setVersion((v) => v + 1); toast('ok', 'Admin changes reset. Reload the resident app to see the original data.') }} body={<p>Notices you published or edited here and status changes made to public records are removed. Reports saved on this device keep their status, and the activity list is kept.</p>} />}
      {confirm === 'activity' && <Confirm title="Clear the activity list?" confirm="Clear" danger onClose={() => setConfirm(null)} onConfirm={() => { clearActivity(session.name); setConfirm(null); setVersion((v) => v + 1); toast('ok', 'Activity list cleared.') }} body={<p>The list of changes made from this site is deleted. This cannot be undone.</p>} />}
    </>
  )
}
