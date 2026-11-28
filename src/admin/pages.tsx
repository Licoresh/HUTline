import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Icon } from '../components/icons'
import { BARANGAYS, CATEGORIES, STATUS_LABEL, STATUS_ORDER, brgyName, catLabel, phaseOf, type NoticePhase } from '../data/sample'
import { evidenceStore } from '../lib/video'
import type { Announcement, Category, ReportStatus } from '../types'
import { allNotices, allReports, BUILT_IN_IDS, deleteNotice, endNotice, loadAdmin, newNoticeId, reportsCsv, resetAdminChanges, saveNotice, setReportStatus, summary, type AdminReport, type Session } from './data'
import { Badge, Btn, Confirm, Empty, ErrorBox, Field, PageHead, Pager, Panel, useToast } from './ui'

export const nav = (to: string) => { history.pushState({}, '', to); window.dispatchEvent(new PopStateEvent('popstate')) }
export const Link = ({ to, children, className }: { to: string; children: React.ReactNode; className?: string }) => <a href={to} className={className} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); nav(to) }}>{children}</a>

const when = (iso?: string) => (iso ? new Date(iso).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' }) : '—')
const day = (iso: string) => new Date(iso).toLocaleDateString('en-PH', { dateStyle: 'medium' })
const STATUS_TONE: Record<ReportStatus, 'info' | 'warn' | 'ok' | 'none'> = { received: 'none', review: 'info', field: 'warn', resolved: 'ok' }
const StatusBadge = ({ s }: { s: ReportStatus }) => <Badge tone={STATUS_TONE[s]}>{STATUS_LABEL[s]}</Badge>
const PHASE_TONE: Record<NoticePhase, 'bad' | 'info' | 'none'> = { active: 'bad', upcoming: 'info', ended: 'none' }
const PHASE_LABEL: Record<NoticePhase, string> = { active: 'Active', upcoming: 'Upcoming', ended: 'Ended' }
const KIND_LABEL = { interruption: 'Interruption', planned: 'Planned work', info: 'Information' } as const

/* ================= Dashboard ================= */
export function Dashboard() {
  const s = useMemo(() => summary(), [])
  const cards = [
    { k: 'Open reports', v: s.open, note: `of ${s.total} received`, to: '/admin/reports?status=open' },
    { k: 'Awaiting first review', v: s.awaiting, note: 'status: Received', to: '/admin/reports?status=received' },
    { k: 'In field check', v: s.field, note: 'status: Field check', to: '/admin/reports?status=field' },
    { k: 'Resolved', v: s.resolved, note: 'closed reports', to: '/admin/reports?status=resolved' },
    { k: 'Active notices', v: s.activeNotices, note: `${s.upcomingNotices} upcoming`, to: '/admin/notices' },
  ]
  const total = Math.max(1, s.total)
  return (
    <>
      <PageHead title="Dashboard" sub="What needs attention across Iligan City's barangays right now." />
      <div className="adm-stats">
        {cards.map((c) => (
          <Link key={c.k} to={c.to} className="adm-stat"><span className="adm-stat__k">{c.k}</span><b>{c.v}</b><span className="adm-stat__n">{c.note}</span></Link>
        ))}
      </div>
      <div className="adm-grid">
        <section className="adm-card">
          <h2>Reports by status</h2>
          {s.total === 0 ? <Empty icon="clipboard" title="No reports yet" body="Reports submitted by residents appear here." /> : (
            <>
              <div className="adm-bar" role="img" aria-label={STATUS_ORDER.map((x) => `${STATUS_LABEL[x]} ${s.byStatus[x] ?? 0}`).join(', ')}>
                {STATUS_ORDER.map((x) => (s.byStatus[x] ?? 0) > 0 && <i key={x} className={`adm-bar__seg adm-bar__seg--${x}`} style={{ width: `${((s.byStatus[x] ?? 0) / total) * 100}%` }} />)}
              </div>
              <ul className="adm-legend">
                {STATUS_ORDER.map((x) => <li key={x}><i className={`adm-bar__seg adm-bar__seg--${x}`} />{STATUS_LABEL[x]}<b>{s.byStatus[x] ?? 0}</b></li>)}
              </ul>
            </>
          )}
        </section>
        <section className="adm-card">
          <h2>Open reports by problem</h2>
          {s.open === 0 ? <Empty icon="checkCircle" title="Nothing open" body="Every report is resolved." /> : (
            <ul className="adm-rows">
              {CATEGORIES.map((c) => <li key={c.id}><span>{c.label}</span><b>{(s.byCategory as Record<Category, number>)[c.id] ?? 0}</b></li>)}
            </ul>
          )}
        </section>
        <section className="adm-card">
          <h2>Barangays with open reports</h2>
          {s.byBarangay.length === 0 ? <Empty icon="pin" title="No open reports" body="No barangay has an open report." /> : (
            <ul className="adm-rows">
              {s.byBarangay.slice(0, 6).map((b) => <li key={b.psgc}><Link to={`/admin/reports?barangay=${b.psgc}&status=open`}>{b.name}</Link><b>{b.n}</b></li>)}
            </ul>
          )}
        </section>
        <section className="adm-card adm-card--wide">
          <h2>Longest open</h2>
          {s.oldestOpen.length === 0 ? <Empty icon="checkCircle" title="Nothing waiting" body="There are no open reports." /> : (
            <ul className="adm-list">
              {s.oldestOpen.map((r) => (
                <li key={r.ref}>
                  <Link to={`/admin/reports/${r.ref}`} className="adm-list__row">
                    <span><b>{r.ref}</b> · {catLabel(r.category)}</span>
                    <span className="adm-muted">{r.barangay} · since {day(r.submittedAt)}</span>
                    <StatusBadge s={r.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}

/* ================= Reports ================= */
const PER = 10
export function Reports({ detailRef, who }: { detailRef?: string; who: string }) {
  const q0 = new URLSearchParams(location.search)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState(q0.get('status') ?? 'all')
  const [cat, setCat] = useState(q0.get('category') ?? 'all')
  const [brgy, setBrgy] = useState(q0.get('barangay') ?? 'all')
  const [origin, setOrigin] = useState('all')
  const [sort, setSort] = useState<'new' | 'old' | 'status'>('new')
  const [page, setPage] = useState(1)
  const [version, setVersion] = useState(0)
  const [fOpen, setFOpen] = useState(false)
  const [err, setErr] = useState<string>()
  const list = useMemo(() => { try { setErr(undefined); return allReports() } catch (e) { setErr(String(e)); return [] } }, [version])
  const rows = useMemo(() => {
    const n = q.trim().toLowerCase()
    return list
      .filter((r) => (status === 'all' ? true : status === 'open' ? r.status !== 'resolved' : r.status === status))
      .filter((r) => (cat === 'all' ? true : r.category === cat) && (brgy === 'all' ? true : r.psgc === brgy) && (origin === 'all' ? true : r.origin === origin))
      .filter((r) => !n || `${r.ref} ${r.barangay} ${r.sitio ?? ''} ${catLabel(r.category)} ${r.full?.description ?? ''}`.toLowerCase().includes(n))
      .sort((a, b) => (sort === 'new' ? b.submittedAt.localeCompare(a.submittedAt) : sort === 'old' ? a.submittedAt.localeCompare(b.submittedAt) : STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || b.submittedAt.localeCompare(a.submittedAt)))
  }, [list, q, status, cat, brgy, origin, sort])
  const pages = Math.max(1, Math.ceil(rows.length / PER))
  const at = Math.min(page, pages)
  const view = rows.slice((at - 1) * PER, at * PER)
  const filtered = q || status !== 'all' || cat !== 'all' || brgy !== 'all' || origin !== 'all'
  const reset = () => { setQ(''); setStatus('all'); setCat('all'); setBrgy('all'); setOrigin('all'); setPage(1) }
  const detail = detailRef ? list.find((r) => r.ref === detailRef) : undefined
  const open = (r: AdminReport) => nav(`/admin/reports/${r.ref}`)
  const withBrgy = useMemo(() => BARANGAYS.filter((b) => list.some((r) => r.psgc === b.psgc)).sort((a, b) => a.name.localeCompare(b.name)), [list])

  return (
    <>
      <PageHead title="Reports" sub="Problems residents reported. Open one to read it, check the timeline and update its status." />
      {err && <ErrorBox text={err} retry={() => setVersion((v) => v + 1)} />}
      <div className="adm-filters" role="search">
        <Field label="Search">{(p) => <input {...p} type="search" value={q} placeholder="Reference, barangay or words" onChange={(e) => { setQ(e.target.value); setPage(1) }} />}</Field>
        <Btn variant="secondary" icon="tune" className="adm-filters__toggle" aria-expanded={fOpen} onClick={() => setFOpen((o) => !o)}>{fOpen ? 'Hide filters' : `Filters${[status, cat, brgy, origin].filter((x) => x !== 'all').length ? ` (${[status, cat, brgy, origin].filter((x) => x !== 'all').length})` : ''}`}</Btn>
        <div className="adm-filters__more" data-open={fOpen}>
        <Field label="Status">{(p) => <select {...p} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }}><option value="all">All statuses</option><option value="open">Open (not resolved)</option>{STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>}</Field>
        <Field label="Problem">{(p) => <select {...p} value={cat} onChange={(e) => { setCat(e.target.value); setPage(1) }}><option value="all">All problems</option>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>}</Field>
        <Field label="Barangay">{(p) => <select {...p} value={brgy} onChange={(e) => { setBrgy(e.target.value); setPage(1) }}><option value="all">All barangays</option>{withBrgy.map((b) => <option key={b.psgc} value={b.psgc}>{b.name}</option>)}</select>}</Field>
        <Field label="Source">{(p) => <select {...p} value={origin} onChange={(e) => { setOrigin(e.target.value); setPage(1) }}><option value="all">All sources</option><option value="resident">Resident reports</option><option value="community">Community reports</option></select>}</Field>
        <Field label="Sort by">{(p) => <select {...p} value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="new">Newest first</option><option value="old">Oldest first</option><option value="status">Status</option></select>}</Field>
        {filtered && <Btn variant="quiet" onClick={reset} className="adm-filters__clear">Clear filters</Btn>}
        </div>
      </div>

      {rows.length === 0 ? (
        <Empty icon="clipboard" title={filtered ? 'No reports match' : 'No reports yet'} body={filtered ? 'Try a different search or clear the filters.' : 'Reports appear here when residents submit them.'} action={filtered ? <Btn onClick={reset}>Clear filters</Btn> : undefined} />
      ) : (
        <>
          <div className="adm-tablewrap">
            <table className="adm-table">
              <thead><tr><th>Reference</th><th>Problem</th><th>Barangay</th><th>Status</th><th className="adm-hide-md">Submitted</th><th className="adm-hide-md adm-hide-lg">Source</th><th><span className="adm-sr">Open</span></th></tr></thead>
              <tbody>
                {view.map((r) => (
                  <tr key={r.ref} onClick={() => open(r)}>
                    <td><Link to={`/admin/reports/${r.ref}`} className="adm-strong">{r.ref}</Link></td>
                    <td>{catLabel(r.category)}</td>
                    <td>{r.barangay}{r.sitio ? <span className="adm-muted"> · {r.sitio}</span> : null}</td>
                    <td><StatusBadge s={r.status} /></td>
                    <td className="adm-hide-md">{day(r.submittedAt)}</td>
                    <td className="adm-hide-md adm-hide-lg">{r.origin === 'resident' ? 'Resident' : 'Community'}</td>
                    <td className="adm-chev"><Icon name="right" size={18} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="adm-cards">
            {view.map((r) => (
              <li key={r.ref}>
                <Link to={`/admin/reports/${r.ref}`} className="adm-rcard">
                  <span className="adm-rcard__top"><b>{r.ref}</b><StatusBadge s={r.status} /></span>
                  <span>{catLabel(r.category)}</span>
                  <span className="adm-muted">{r.barangay}{r.sitio ? ` · ${r.sitio}` : ''} · {day(r.submittedAt)}</span>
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
  const [next, setNext] = useState<ReportStatus>(r.status)
  const [note, setNote] = useState('')
  const [err, setErr] = useState<{ status?: string; note?: string }>({})
  const [confirm, setConfirm] = useState(false)
  const [video, setVideo] = useState<string>()
  const f = r.full
  useEffect(() => {
    let url: string | undefined
    if (f?.evidence?.blobKey) void evidenceStore.get(f.evidence.blobKey).then((b) => { if (b) { url = URL.createObjectURL(b); setVideo(url) } })
    return () => { if (url) URL.revokeObjectURL(url) }
  }, [f?.evidence?.blobKey])
  useEffect(() => { setNext(r.status); setNote('') }, [r.ref, r.status])

  const check = () => {
    const e: typeof err = {}
    if (next === r.status) e.status = 'Choose a different status from the current one.'
    if (note.trim().length < 3) e.note = 'Add a short note. The resident sees it in the timeline.'
    setErr(e)
    return !e.status && !e.note
  }
  const save = () => {
    try { setReportStatus(r.ref, next, note, who); toast('ok', `${r.ref} is now ${STATUS_LABEL[next].toLowerCase()}.`); setConfirm(false); onChanged() }
    catch { toast('bad', 'The change could not be saved. Storage may be full or blocked.') }
  }
  const submit = (e: FormEvent) => { e.preventDefault(); if (!check()) return; if (next === 'resolved') setConfirm(true); else save() }

  return (
    <Panel title={r.ref} onClose={onClose}>
      <div className="adm-detail__badges"><StatusBadge s={r.status} /><Badge tone="none">{r.origin === 'resident' ? 'Resident report' : 'Community report'}</Badge></div>
      <dl className="adm-dl">
        <div><dt>Problem</dt><dd>{catLabel(r.category)}</dd></div>
        <div><dt>Barangay</dt><dd>{r.barangay}</dd></div>
        <div><dt>Purok</dt><dd>{r.sitio || '—'}</dd></div>
        <div><dt>Submitted</dt><dd>{when(r.submittedAt)}</dd></div>
        {f?.street && <div><dt>Street</dt><dd>{f.street}</dd></div>}
        {f?.landmark && <div><dt>Landmark</dt><dd>{f.landmark}</dd></div>}
        {f && <div><dt>Location</dt><dd>{f.location.lat.toFixed(5)}, {f.location.lng.toFixed(5)}{f.location.gpsAccuracyM ? ` · GPS ±${f.location.gpsAccuracyM} m` : ''}</dd></div>}
      </dl>
      {f ? (
        <>
          <h3 className="adm-h3">What the resident wrote</h3>
          <p className="adm-quote">{f.description || 'No description.'}</p>
          <h3 className="adm-h3">Video</h3>
          {video ? <video className="adm-video" src={video} controls playsInline /> : <p className="adm-muted">{f.evidence?.kind === 'none' ? 'No video. The resident continued without one.' : f.evidence ? `A ${f.evidence.durationS ?? 5}-second video is attached to this report.` : 'No video was added.'}</p>}
        </>
      ) : <p className="adm-note"><Icon name="info" size={16} />Community reports are public records with a problem, place and status only. The resident’s words, exact spot and video are not available.</p>}
      <h3 className="adm-h3">Timeline</h3>
      <ol className="adm-timeline">
        {[...r.events].reverse().map((e, i) => <li key={i}><StatusBadge s={e.status} /><span>{e.note}</span><time>{when(e.at)}</time></li>)}
      </ol>
      <form className="adm-form" onSubmit={submit} noValidate>
        <h3 className="adm-h3">Update status</h3>
        <Field label="New status" error={err.status}>{(p) => <select {...p} value={next} onChange={(e) => setNext(e.target.value as ReportStatus)}>{STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}{s === r.status ? ' (current)' : ''}</option>)}</select>}</Field>
        <Field label="Note for the timeline" error={err.note} hint="Say what was checked or decided. Do not promise a visit time unless one is confirmed.">{(p) => <textarea {...p} rows={3} maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
        <Btn variant="primary" type="submit">Save status</Btn>
      </form>
      {confirm && <Confirm title="Mark as resolved?" confirm="Mark resolved" onClose={() => setConfirm(false)} onConfirm={save} body={<p>{r.ref} will be closed. The resident sees it as resolved with your note. You can still reopen it by choosing another status.</p>} />}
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
      <PageHead title="Notices" sub="Service notices residents see in Updates and on Home. Publish one, edit it or end it." actions={<Btn variant="primary" icon="plus" onClick={() => setEdit('new')}>New notice</Btn>} />
      <div className="adm-tabs" role="group" aria-label="Filter by state">
        {(['all', 'active', 'upcoming', 'ended'] as const).map((f) => <button key={f} aria-pressed={filter === f} onClick={() => { setFilter(f); setPage(1) }}>{f === 'all' ? 'All' : PHASE_LABEL[f]}<span>{f === 'all' ? all.length : all.filter((n) => phaseOf(n, now) === f).length}</span></button>)}
      </div>
      {rows.length === 0 ? <Empty icon="bell" title="No notices here" body={filter === 'all' ? 'Publish a notice to tell residents about an interruption or planned work.' : 'No notice is in this state.'} action={<Btn variant="primary" onClick={() => setEdit('new')}>New notice</Btn>} /> : (
        <>
          <div className="adm-tablewrap">
            <table className="adm-table adm-table--static">
              <thead><tr><th>Notice</th><th>Type</th><th>Areas</th><th className="adm-hide-md">Window</th><th>State</th><th><span className="adm-sr">Actions</span></th></tr></thead>
              <tbody>
                {view.map((n) => {
                  const p = phaseOf(n, now)
                  return (
                    <tr key={n.id}>
                      <td><b className="adm-strong">{n.title.en}</b><span className="adm-muted adm-block">{n.id}</span></td>
                      <td>{KIND_LABEL[n.kind]}</td>
                      <td>{areas(n)}</td>
                      <td className="adm-hide-md">{when(n.startsAt)}<span className="adm-muted adm-block">{n.endsAt ? `to ${when(n.endsAt)}` : 'No end time'}</span></td>
                      <td><Badge tone={PHASE_TONE[p]}>{PHASE_LABEL[p]}</Badge></td>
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
                <li key={n.id} className="adm-rcard">
                  <span className="adm-rcard__top"><b>{n.title.en}</b><Badge tone={PHASE_TONE[p]}>{PHASE_LABEL[p]}</Badge></span>
                  <span className="adm-muted">{KIND_LABEL[n.kind]} · {areas(n)}</span>
                  <span className="adm-muted">{when(n.startsAt)}{n.endsAt ? ` to ${when(n.endsAt)}` : ''}</span>
                  <NoticeActions n={n} p={p} onEdit={() => setEdit(n)} onEnd={() => setEnd(n)} onDelete={() => setDel(n)} />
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
function NoticeActions({ n, p, onEdit, onEnd, onDelete }: { n: Announcement; p: NoticePhase; onEdit: () => void; onEnd: () => void; onDelete: () => void }) {
  return (
    <span className="adm-acts">
      <Btn variant="quiet" icon="edit" onClick={onEdit} aria-label={`Edit ${n.title.en}`}>Edit</Btn>
      {p !== 'ended' && <Btn variant="quiet" icon="clock" onClick={onEnd} aria-label={`End ${n.title.en}`}>End</Btn>}
      {!BUILT_IN_IDS.has(n.id) && <Btn variant="quiet" icon="trash" onClick={onDelete} aria-label={`Delete ${n.title.en}`}>Delete</Btn>}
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
    <Panel title={initial ? 'Edit notice' : 'New notice'} onClose={onClose} footer={<><Btn variant="quiet" onClick={onClose}>Cancel</Btn><Btn variant="primary" busy={busy} type="submit" form="notice-form">{initial ? 'Save changes' : 'Publish notice'}</Btn></>}>
      <form id="notice-form" className="adm-form" onSubmit={submit} noValidate>
        {errs.form && <ErrorBox text={errs.form} />}
        <Field label="Type">{(p) => <select {...p} value={kind} onChange={(e) => setKind(e.target.value as Announcement['kind'])}><option value="interruption">Interruption: supply is cut</option><option value="planned">Planned work</option><option value="info">Information</option></select>}</Field>
        <Field label="Title" error={errs.title}>{(p) => <input {...p} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />}</Field>
        <Field label="Details" error={errs.body} hint="Plain words. Only state a restoration time if one is confirmed.">{(p) => <textarea {...p} rows={4} maxLength={600} value={body} onChange={(e) => setBody(e.target.value)} />}</Field>
        <fieldset className="adm-fieldset">
          <legend>Areas covered</legend>
          <label className="adm-check"><input type="checkbox" checked={city} onChange={(e) => setCity(e.target.checked)} />Whole city</label>
          {!city && (
            <Field label="Barangays" error={errs.areas} hint="Hold Ctrl or Cmd to choose several.">{(p) => <select {...p} multiple size={7} value={areas} onChange={(e) => setAreas([...e.target.selectedOptions].map((o) => o.value))}>{sorted.map((b) => <option key={b.psgc} value={b.psgc}>{b.name}</option>)}</select>}</Field>
          )}
        </fieldset>
        <div className="adm-form__row">
          <Field label="Starts" error={errs.starts}>{(p) => <input {...p} type="datetime-local" value={starts} onChange={(e) => setStarts(e.target.value)} />}</Field>
          <Field label="Ends (optional)" error={errs.ends}>{(p) => <input {...p} type="datetime-local" value={ends} onChange={(e) => setEnds(e.target.value)} />}</Field>
        </div>
        <Field label="Restoration time (optional)" error={errs.restore} hint="Fill in only when the service states one. Residents see it as the promised time.">{(p) => <input {...p} type="datetime-local" value={restore} onChange={(e) => setRestore(e.target.value)} />}</Field>
      </form>
    </Panel>
  )
}

/* ================= Activity ================= */
export function Activity() {
  const [page, setPage] = useState(1)
  const log = useMemo(() => loadAdmin().audit, [])
  const pages = Math.max(1, Math.ceil(log.length / 15)), at = Math.min(page, pages)
  return (
    <>
      <PageHead title="Activity" sub="Changes made from this admin site: who did what and when." />
      {log.length === 0 ? <Empty icon="list" title="No activity yet" body="Status changes, notices and sign-ins made here are recorded in this list." /> : (
        <>
          <div className="adm-tablewrap">
            <table className="adm-table adm-table--static">
              <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th></tr></thead>
              <tbody>{log.slice((at - 1) * 15, at * 15).map((a) => <tr key={a.id}><td>{when(a.at)}</td><td>{a.who}</td><td>{a.action}</td><td>{a.target}</td></tr>)}</tbody>
            </table>
          </div>
          <ul className="adm-cards">
            {log.slice((at - 1) * 15, at * 15).map((a) => <li key={a.id} className="adm-rcard"><span className="adm-rcard__top"><b>{a.action}</b></span><span>{a.target}</span><span className="adm-muted">{a.who} · {when(a.at)}</span></li>)}
          </ul>
          <Pager page={at} pages={pages} total={log.length} per={15} onPage={setPage} />
        </>
      )}
    </>
  )
}

/* ================= Settings ================= */
export function Settings({ session, onSignOut }: { session: Session; onSignOut: () => void }) {
  const toast = useToast()
  const [reset, setReset] = useState(false)
  const reports = useMemo(() => allReports(), [])
  const mine = reports.filter((r) => r.origin === 'resident').length
  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob([reportsCsv(reports)], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a'); a.href = url; a.download = `hutline-reports-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(url)
    toast('ok', `Exported ${reports.length} reports.`)
  }
  return (
    <>
      <PageHead title="Settings" sub="Your admin session and the data this site works on." />
      <div className="adm-grid adm-grid--2">
        <section className="adm-card">
          <h2>Your session</h2>
          <dl className="adm-dl adm-dl--stack"><div><dt>Signed in as</dt><dd>{session.name}</dd></div><div><dt>Since</dt><dd>{when(session.at)}</dd></div></dl>
          <Btn variant="secondary" icon="logout" onClick={onSignOut}>Sign out</Btn>
        </section>
        <section className="adm-card">
          <h2>Data</h2>
          <p className="adm-muted">HUTline has no server yet. Reports saved on this device ({mine}) and the community reports and notices that ship with the app are the records shown here. Changes you make are saved to the same storage the resident app reads.</p>
          <div className="adm-acts adm-acts--wrap">
            <Btn variant="secondary" onClick={exportCsv}>Export reports (CSV)</Btn>
            <Btn variant="danger" icon="trash" onClick={() => setReset(true)}>Reset admin changes</Btn>
          </div>
        </section>
      </div>
      {reset && <Confirm title="Reset admin changes?" confirm="Reset" danger onClose={() => setReset(false)} onConfirm={() => { resetAdminChanges(session.name); setReset(false); toast('ok', 'Admin changes reset. Reload the resident app to see the original data.') }} body={<p>Notices you published or edited here and status changes made to community reports are removed. Reports saved on this device keep their current status, and the activity list is kept.</p>} />}
    </>
  )
}
