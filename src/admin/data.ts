import { ANNOUNCEMENTS, BARANGAYS, COMMUNITY_REPORTS, FOCUS_PSGC, SCHEDULE_OVERRIDES, SEED_REPORTS, baseSchedule, brgyName, phaseOf, isClosed, type RationRow, type Win } from '../data/sample'
import type { Announcement, Category, Lang, PublicReport, Report, ReportEvent, ReportStatus } from '../types'

/**
 * Data layer of the admin site. HUTline has no server yet: the resident app keeps its reports in this browser (localStorage key
 * hutline.v1) and its notices, schedules and community reports in src/data/sample.ts. The admin site reads the same sources and
 * writes its changes back to the same places, so a status change made here is what the resident sees on the next load.
 */
const RESIDENT_KEY = 'hutline.v1'
const ADMIN_KEY = 'hutline.admin.v1'
const SESSION_KEY = 'hutline.admin.session'

export interface AuditEntry { id: string; at: string; who: string; action: string; target: string }
interface AdminState {
  /** Notices published or edited from the admin site. A notice with the id of a built-in one replaces it. */
  notices: Announcement[]
  /** Status changes made to reports that are not in the resident's own storage (community reports). */
  overrides: Record<string, { status: ReportStatus; events: ReportEvent[] }>
  /** Supply windows and truck trips saved from the admin site, by barangay code. */
  schedules: Record<string, SavedSchedule>
  audit: AuditEntry[]
}
export interface SavedSchedule { supply: Record<number, Win[]>; ration: RationRow[]; updatedAt: string; by: string }
const EMPTY: AdminState = { notices: [], overrides: {}, schedules: {}, audit: [] }

export function loadAdmin(): AdminState {
  try {
    const raw = localStorage.getItem(ADMIN_KEY)
    return raw ? { ...EMPTY, ...(JSON.parse(raw) as Partial<AdminState>) } : { ...EMPTY }
  } catch { return { ...EMPTY } }
}
function saveAdmin(s: AdminState) { localStorage.setItem(ADMIN_KEY, JSON.stringify(s)) }
function log(s: AdminState, who: string, action: string, target: string): AdminState {
  const entry: AuditEntry = { id: Math.random().toString(36).slice(2, 10), at: new Date().toISOString(), who, action, target }
  return { ...s, audit: [entry, ...s.audit].slice(0, 300) }
}

/* ---------- access (prototype) ---------- */
export interface Session { name: string; at: string }
/** This is a prototype: there is no account server, so anyone can sign in. Replace with real server-side accounts and roles before launch. */
export function currentSession(): Session | null {
  try { const raw = sessionStorage.getItem(SESSION_KEY); return raw ? (JSON.parse(raw) as Session) : null } catch { return null }
}
export function signIn(name: string): Session {
  const s: Session = { name: name.trim() || 'Admin', at: new Date().toISOString() }
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)) } catch { /* private mode: session lives only in memory */ }
  saveAdmin(log(loadAdmin(), s.name, 'Signed in', 'Admin site'))
  return s
}
export function signOut(who: string) {
  saveAdmin(log(loadAdmin(), who, 'Signed out', 'Admin site'))
  try { sessionStorage.removeItem(SESSION_KEY) } catch { /* ignore */ }
}

/* ---------- reports ---------- */
export interface AdminReport {
  ref: string
  origin: 'resident' | 'community'
  category: Category
  status: ReportStatus
  submittedAt: string
  psgc: string
  barangay: string
  sitio?: string
  /** Only reports kept in the resident's storage carry the resident's words, place details and video. */
  full?: Report
  events: ReportEvent[]
}

function residentReports(): Report[] {
  try {
    const raw = localStorage.getItem(RESIDENT_KEY)
    const parsed = raw ? (JSON.parse(raw) as { reports?: Report[] }) : null
    return parsed?.reports ?? SEED_REPORTS
  } catch { return SEED_REPORTS }
}

export function allReports(): AdminReport[] {
  const adm = loadAdmin()
  const own = residentReports().map<AdminReport>((r) => ({ ref: r.ref, origin: 'resident', category: r.category, status: r.status, submittedAt: r.submittedAt, psgc: r.location.barangayPsgc, barangay: r.location.barangayName, sitio: r.sitio, full: r, events: r.events }))
  const ownRefs = new Set(own.map((r) => r.ref))
  const pub = COMMUNITY_REPORTS.filter((r: PublicReport) => !ownRefs.has(r.ref)).map<AdminReport>((r) => {
    const o = adm.overrides[r.ref]
    return { ref: r.ref, origin: 'community', category: r.category, status: o?.status ?? r.status, submittedAt: r.submittedAt, psgc: r.location.barangayPsgc, barangay: r.location.barangayName, sitio: r.sitio, events: o?.events ?? [{ status: r.status, at: r.submittedAt, note: 'Report received.' }] }
  })
  return [...own, ...pub].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
}

export function setReportStatus(ref: string, status: ReportStatus, note: string, who: string): void {
  const event: ReportEvent = { status, at: new Date().toISOString(), note: note.trim() }
  let adm = loadAdmin()
  const raw = (() => { try { return localStorage.getItem(RESIDENT_KEY) } catch { return null } })()
  const parsed = raw ? (JSON.parse(raw) as { reports?: Report[] } & Record<string, unknown>) : {}
  const mine = (parsed.reports ?? SEED_REPORTS).some((r) => r.ref === ref)
  if (mine) {
    const reports = (parsed.reports ?? SEED_REPORTS).map((r) => (r.ref === ref ? { ...r, status, events: [...r.events, event] } : r))
    localStorage.setItem(RESIDENT_KEY, JSON.stringify({ ...parsed, reports }))
  } else {
    const base = COMMUNITY_REPORTS.find((r) => r.ref === ref)
    const prev = adm.overrides[ref]?.events ?? (base ? [{ status: base.status, at: base.submittedAt, note: 'Report received.' }] : [])
    adm = { ...adm, overrides: { ...adm.overrides, [ref]: { status, events: [...prev, event] } } }
  }
  saveAdmin(log(adm, who, `Set status to ${status}`, ref))
}

/* ---------- notices ---------- */
/** Ids of the notices that ship with HUTline; captured before admin notices are merged in. */
export const BUILT_IN_IDS = new Set(ANNOUNCEMENTS.map((a) => a.id))

/** Merges the notices saved by the admin site into the shared list. Runs once when the app starts, in both the resident app and here. */
export function applyAdminNotices(): void {
  for (const n of loadAdmin().notices) {
    const i = ANNOUNCEMENTS.findIndex((a) => a.id === n.id)
    if (i >= 0) ANNOUNCEMENTS[i] = n
    else ANNOUNCEMENTS.push(n)
  }
}

export const allNotices = (): Announcement[] => [...ANNOUNCEMENTS].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))

function putNotice(n: Announcement, who: string, action: string) {
  const adm = loadAdmin()
  const notices = [...adm.notices.filter((x) => x.id !== n.id), n]
  saveAdmin(log({ ...adm, notices }, who, action, n.id))
  const i = ANNOUNCEMENTS.findIndex((a) => a.id === n.id)
  if (i >= 0) ANNOUNCEMENTS[i] = n; else ANNOUNCEMENTS.push(n)
}
export function newNoticeId(): string { return `WA-ADM-${Date.now().toString(36).toUpperCase().slice(-6)}` }
export function saveNotice(n: Announcement, who: string, isNew: boolean) { putNotice({ ...n, updatedAt: new Date().toISOString() }, who, isNew ? 'Published notice' : 'Edited notice') }
export function endNotice(n: Announcement, who: string) { putNotice({ ...n, endsAt: new Date().toISOString(), updatedAt: new Date().toISOString() }, who, 'Ended notice') }
/** Only notices created here can be removed; built-in notices can be ended or edited. */
export function deleteNotice(id: string, who: string) {
  const adm = loadAdmin()
  saveAdmin(log({ ...adm, notices: adm.notices.filter((x) => x.id !== id) }, who, 'Deleted notice', id))
  const i = ANNOUNCEMENTS.findIndex((a) => a.id === id)
  if (i >= 0 && !BUILT_IN_IDS.has(id)) ANNOUNCEMENTS.splice(i, 1)
}
/** Removes the notices published or edited here and the status changes made to community reports. Reports saved on this device are never touched. */
export function resetAdminChanges(who: string) {
  const adm = loadAdmin()
  saveAdmin(log({ ...EMPTY, audit: adm.audit }, who, 'Reset admin changes', 'Notices, schedules and community report status changes'))
  for (const k of Object.keys(SCHEDULE_OVERRIDES)) delete SCHEDULE_OVERRIDES[k]
}

/* ---------- dashboard numbers (all from the records above) ---------- */
export function summary(now = Date.now()) {
  const reports = allReports()
  const open = reports.filter((r) => !isClosed(r.status))
  const count = <K extends string>(list: AdminReport[], key: (r: AdminReport) => K) => list.reduce<Record<string, number>>((m, r) => { m[key(r)] = (m[key(r)] ?? 0) + 1; return m }, {})
  const notices = allNotices()
  return {
    total: reports.length,
    open: open.length,
    awaiting: reports.filter((r) => r.status === 'received').length,
    field: reports.filter((r) => r.status === 'field').length,
    resolved: reports.filter((r) => r.status === 'resolved').length,
    invalid: reports.filter((r) => r.status === 'invalid').length,
    byStatus: count(reports, (r) => r.status) as Record<ReportStatus, number>,
    byCategory: count(open, (r) => r.category) as Record<Category, number>,
    byBarangay: Object.entries(count(open, (r) => r.psgc)).map(([psgc, n]) => ({ psgc, name: brgyName(psgc), n })).sort((a, b) => b.n - a.n),
    oldestOpen: [...open].sort((a, b) => a.submittedAt.localeCompare(b.submittedAt)).slice(0, 5),
    activeNotices: notices.filter((a) => phaseOf(a, now) === 'active').length,
    upcomingNotices: notices.filter((a) => phaseOf(a, now) === 'upcoming').length,
    barangays: BARANGAYS.length,
  }
}

export function reportsCsv(list: AdminReport[]): string {
  const q = (v: string) => `"${v.replace(/"/g, '""')}"`
  const rows = [['Reference', 'Origin', 'Problem', 'Status', 'Barangay', 'Purok', 'Submitted', 'Description'].map(q).join(',')]
  for (const r of list) rows.push([r.ref, r.origin, r.category, r.status, r.barangay, r.sitio ?? '', r.submittedAt, r.full?.description ?? ''].map((v) => q(String(v))).join(','))
  return rows.join('\n')
}

/* ---------- residents ---------- */
/**
 * HUTline has one resident account today: the profile the resident app signs in with (the same name and e-mail the Profile screen shows).
 * Its settings live in the resident app's own storage, so everything below is read from and written to that storage.
 */
export const RESIDENT_ACCOUNT = { id: 'alex-santos', name: 'Alex Santos', email: 'alex.santos@hutline.test' }
export interface Resident {
  id: string
  name: string
  email: string
  signedIn: boolean
  psgc: string
  barangay: string
  lang: Lang
  notices: boolean
  reportUpdates: boolean
  reports: Report[]
}
function residentState(): Record<string, unknown> {
  try { const raw = localStorage.getItem(RESIDENT_KEY); return raw ? (JSON.parse(raw) as Record<string, unknown>) : {} } catch { return {} }
}
export function residents(): Resident[] {
  const s = residentState() as { user?: string; areaPsgc?: string; lang?: Lang; prefs?: { notices?: boolean; reports?: boolean }; reports?: Report[] }
  const psgc = s.areaPsgc ?? FOCUS_PSGC
  return [{
    ...RESIDENT_ACCOUNT, signedIn: s.user === 'resident', psgc, barangay: brgyName(psgc), lang: s.lang ?? 'en',
    notices: s.prefs?.notices ?? true, reportUpdates: s.prefs?.reports ?? true, reports: (s.reports ?? SEED_REPORTS).slice().sort((a, b) => b.submittedAt.localeCompare(a.submittedAt)),
  }]
}
/** Changes a resident's settings in the resident app's storage. The resident sees the change the next time the app loads. */
export function updateResident(id: string, patch: { user?: 'guest' | 'resident'; areaPsgc?: string; lang?: Lang; prefs?: { notices: boolean; reports: boolean } }, who: string, action: string) {
  const s = residentState()
  localStorage.setItem(RESIDENT_KEY, JSON.stringify({ ...s, ...patch }))
  saveAdmin(log(loadAdmin(), who, action, `${RESIDENT_ACCOUNT.name} (${id})`))
}

/* ---------- admin preferences (kept in this browser) ---------- */
export interface AdminPrefs { pageSize: 10 | 25 | 50; sort: 'status' | 'new' | 'old'; rail: boolean }
const PREFS_KEY = 'hutline.admin.prefs'
const DEFAULT_PREFS: AdminPrefs = { pageSize: 10, sort: 'status', rail: false }
export function loadPrefs(): AdminPrefs {
  try { return { ...DEFAULT_PREFS, ...(JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<AdminPrefs>) } } catch { return { ...DEFAULT_PREFS } }
}
export function savePrefs(p: Partial<AdminPrefs>): AdminPrefs {
  const next = { ...loadPrefs(), ...p }
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(next)) } catch { /* private mode: applies for this visit only */ }
  return next
}
export function renameSession(name: string): Session | null {
  const s = currentSession()
  if (!s) return null
  const next = { ...s, name: name.trim() }
  try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(next)) } catch { /* ignore */ }
  saveAdmin(log(loadAdmin(), next.name, 'Changed display name', s.name))
  return next
}
export function clearActivity(who: string) {
  const adm = loadAdmin()
  saveAdmin({ ...adm, audit: [{ id: Math.random().toString(36).slice(2, 10), at: new Date().toISOString(), who, action: 'Cleared the activity list', target: `${adm.audit.length} entries` }] })
}
export function noticesCsv(list: Announcement[]): string {
  const q = (v: string) => `"${v.replace(/"/g, '""')}"`
  const rows = [['Id', 'Type', 'Title', 'Areas', 'Starts', 'Ends', 'Restoration time', 'Published', 'Updated'].map(q).join(',')]
  for (const n of list) rows.push([n.id, n.kind, n.title.en, n.areas.includes('*') ? 'Whole city' : n.areas.map(brgyName).join('; '), n.startsAt, n.endsAt ?? '', n.restoreBy ?? '', n.publishedAt, n.updatedAt].map((v) => q(String(v))).join(','))
  return rows.join('\n')
}

/* ---------- notifications: reports still open that this admin has not opened yet ---------- */
const SEEN_KEY = 'hutline.admin.seen'
export function seenRefs(): string[] { try { return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as string[] } catch { return [] } }
export function markSeen(refs: string[]) { try { localStorage.setItem(SEEN_KEY, JSON.stringify([...new Set([...seenRefs(), ...refs])])) } catch { /* ignore */ } }
export function notifications(): { report: AdminReport; unread: boolean }[] {
  const seen = new Set(seenRefs())
  return allReports().filter((r) => !isClosed(r.status)).map((report) => ({ report, unread: !seen.has(report.ref) }))
}

/* ---------- supply and truck schedules ---------- */
/** Puts the schedules saved from the admin site in front of the sample ones. Runs once when the app starts, in the resident app and here. */
export function applyAdminSchedules(): void {
  for (const [psgc, s] of Object.entries(loadAdmin().schedules)) SCHEDULE_OVERRIDES[psgc] = { supply: s.supply, ration: s.ration }
}
export const savedSchedule = (psgc: string): SavedSchedule | undefined => loadAdmin().schedules[psgc]
/** What the editor starts from: the saved schedule, otherwise the sample one, otherwise an empty week. */
export function scheduleFor(psgc: string): { supply: Record<number, Win[]>; ration: RationRow[]; edited: boolean; fromSample: boolean } {
  const s = savedSchedule(psgc)
  if (s) return { supply: JSON.parse(JSON.stringify(s.supply)), ration: JSON.parse(JSON.stringify(s.ration)), edited: true, fromSample: true }
  const b = baseSchedule(psgc)
  return { supply: b.supply ?? Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, [] as Win[]])), ration: b.ration ?? [], edited: false, fromSample: !!(b.supply || b.ration) }
}
export function saveSchedule(psgc: string, supply: Record<number, Win[]>, ration: RationRow[], who: string) {
  const adm = loadAdmin()
  const saved: SavedSchedule = { supply, ration, updatedAt: new Date().toISOString(), by: who }
  saveAdmin(log({ ...adm, schedules: { ...adm.schedules, [psgc]: saved } }, who, 'Saved schedule', brgyName(psgc)))
  SCHEDULE_OVERRIDES[psgc] = { supply, ration }
}
/** Goes back to the sample schedule for one barangay. */
export function resetSchedule(psgc: string, who: string) {
  const adm = loadAdmin()
  const { [psgc]: _gone, ...rest } = adm.schedules
  saveAdmin(log({ ...adm, schedules: rest }, who, 'Reset schedule', brgyName(psgc)))
  delete SCHEDULE_OVERRIDES[psgc]
}
