import { createContext, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from 'react'
import type { BoundaryData, ChatMessageData, Lang, Report, ReportDraft, ReportStatus, Tab } from '../types'
import { ANNOUNCEMENTS, FOCUS_PSGC, SEED_REPORTS, STATUS_ORDER, catLabel, noticesFor, phaseOf } from '../data/sample'
import type { IconName } from '../components/icons'
import { loadBoundaries } from '../geo/boundaries'

export type ReportStep = 'category' | 'describe' | 'evidence' | 'review' | 'done' | 'duplicate'
export type Route =
  | { name: 'welcome' }
  | { name: 'area'; first?: boolean }
  | { name: 'tab'; tab: Tab }
  | { name: 'notifications' }
  | { name: 'notice'; id: string }
  | { name: 'report'; step: ReportStep }
  | { name: 'locate' }
  | { name: 'camera' }
  | { name: 'clip' }
  | { name: 'reports' }
  | { name: 'reportDetail'; ref: string }
  | { name: 'signin' }

/** First incomplete step of the report flow; used by chat actions and 'Continue draft'. */
export function nextStepFor(d: ReportDraft): Route {
  if (!d.category) return { name: 'report', step: 'category' }
  if (!d.description.trim()) return { name: 'report', step: 'describe' }
  if (!d.location) return { name: 'locate' }
  if (!d.evidence?.confirmed && d.evidence?.kind !== 'none') return { name: 'report', step: 'evidence' }
  return { name: 'report', step: 'review' }
}

export interface Prefs { notices: boolean; reports: boolean }
export type ThemePref = 'dark' | 'light' | 'system'
export type MotionPref = 'on' | 'reduced' | 'system'
interface Persisted { motion: MotionPref; theme: ThemePref; user: 'guest' | 'resident'; areaPsgc?: string; lang: Lang; prefs: Prefs; readIds: string[]; reports: Report[]; draft: ReportDraft; onboarded: boolean }
interface State extends Persisted { stack: Route[]; chat: ChatMessageData[] }

export const EMPTY_DRAFT: ReportDraft = { description: '', street: '', sitio: '', landmark: '' }
const KEY = 'hutline.v1'
const initial: Persisted = { motion: 'on', theme: 'light', user: 'guest', areaPsgc: FOCUS_PSGC, lang: 'en', prefs: { notices: true, reports: true }, readIds: [], reports: SEED_REPORTS, draft: EMPTY_DRAFT, onboarded: false }

function load(): Persisted {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? { ...initial, ...(JSON.parse(raw) as Partial<Persisted>) } : initial
  } catch {
    return initial
  }
}

type Action =
  | { t: 'push'; r: Route }
  | { t: 'replace'; r: Route }
  | { t: 'pop' }
  | { t: 'reset'; r: Route }
  | { t: 'patch'; p: Partial<Persisted> }
  | { t: 'draft'; p: Partial<ReportDraft> | null }
  | { t: 'chat'; m: ChatMessageData[] }
  | { t: 'chatReset' }
  | { t: 'submit'; report: Report }
  | { t: 'advance'; ref: string }

function reducer(s: State, a: Action): State {
  switch (a.t) {
    case 'push': return { ...s, stack: [...s.stack, a.r] }
    case 'replace': return { ...s, stack: [...s.stack.slice(0, -1), a.r] }
    case 'pop': return s.stack.length > 1 ? { ...s, stack: s.stack.slice(0, -1) } : s
    case 'reset': return { ...s, stack: [a.r] }
    case 'patch': return { ...s, ...a.p }
    case 'draft': return { ...s, draft: a.p ? { ...s.draft, ...a.p } : EMPTY_DRAFT }
    case 'chat': return { ...s, chat: [...s.chat, ...a.m].slice(-40) }
    case 'chatReset': return { ...s, chat: [] }
    case 'submit': return { ...s, reports: [a.report, ...s.reports], draft: EMPTY_DRAFT }
    case 'advance':
      return {
        ...s,
        reports: s.reports.map((r) => {
          if (r.ref !== a.ref) return r
          const next = STATUS_ORDER[STATUS_ORDER.indexOf(r.status) + 1] as ReportStatus | undefined
          if (!next || r.status === 'invalid') return r
          const note = { review: 'Location and category checked.', field: 'Field check requested. No visit time has been confirmed.', resolved: 'Marked resolved.' }[next as 'review' | 'field' | 'resolved']
          return { ...r, status: next, events: [...r.events, { status: next, at: new Date().toISOString(), note }] }
        }),
      }
  }
}

export interface AppNotification { id: string; kind: 'notice' | 'report'; title: string; body: string; sub?: string; tag?: string; icon: IconName; tone: 'ok' | 'warn' | 'bad' | 'info' | 'none'; at: string; to: Route }

interface Api {
  s: State
  now: number
  visibleReports: Report[]
  notifications: AppNotification[]
  unread: number
  push: (r: Route) => void
  replace: (r: Route) => void
  back: () => void
  goTab: (t: Tab) => void
  goHome: () => void
  patch: (p: Partial<Persisted>) => void
  setDraft: (p: Partial<ReportDraft> | null) => void
  addChat: (m: ChatMessageData[]) => void
  resetChat: () => void
  submit: (r: Report) => void
  advance: (ref: string) => void
  markRead: (ids: string[]) => void
  boundaries: { status: 'loading' | 'ready' | 'error'; data: BoundaryData | null; error?: string; retry: () => void }
  online: boolean
  theme: 'dark' | 'light'
}
const Ctx = createContext<Api | null>(null)
export const useApp = () => {
  const v = useContext(Ctx)
  if (!v) throw new Error('useApp outside provider')
  return v
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [s, d] = useReducer(reducer, undefined, () => {
    const p = load()
    return { ...p, stack: [p.onboarded ? ({ name: 'tab', tab: 'home' } as Route) : ({ name: 'welcome' } as Route)], chat: [] }
  })
  const [now, setNow] = useState(() => Date.now())
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine)
  const [bd, setBd] = useState<Api['boundaries']>({ status: 'loading', data: null, retry: () => {} })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 30000)
    const on = () => setOnline(true), off = () => setOnline(false)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    return () => { clearInterval(i); window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])

  useEffect(() => {
    let live = true
    setBd((b) => ({ ...b, status: 'loading', error: undefined }))
    loadBoundaries().then(
      (data) => live && setBd({ status: 'ready', data, retry: () => {} }),
      (e: Error) => live && setBd({ status: 'error', data: null, error: e.message, retry: () => {} }),
    )
    return () => { live = false }
  }, [attempt])

  useEffect(() => {
    try {
      const { motion, theme, user, areaPsgc, lang, prefs, readIds, reports, draft, onboarded } = s
      localStorage.setItem(KEY, JSON.stringify({ motion, theme, user, areaPsgc, lang, prefs, readIds, reports, draft, onboarded }))
    } catch { /* storage unavailable: app still works for the session */ }
  }, [s.motion, s.theme, s.user, s.areaPsgc, s.lang, s.prefs, s.readIds, s.reports, s.draft, s.onboarded]) // eslint-disable-line react-hooks/exhaustive-deps

  const [sysDark, setSysDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const f = () => setSysDark(mq.matches)
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [])
  const [sysReduce, setSysReduce] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const f = () => setSysReduce(mq.matches)
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [])
  const motion = s.motion === 'system' ? (sysReduce ? 'reduced' : 'on') : s.motion
  useEffect(() => { document.documentElement.dataset.motion = motion }, [motion])
  const theme: 'dark' | 'light' = s.theme === 'system' ? (sysDark ? 'dark' : 'light') : s.theme
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme === 'dark' ? '#050f1d' : '#dfe7ee')
  }, [theme])

  const api = useMemo<Api>(() => {
    const visibleReports = s.user === 'resident' ? s.reports : []
    const notifications: AppNotification[] = []
    if (s.prefs.notices) {
      for (const a of noticesFor(s.areaPsgc, ANNOUNCEMENTS)) {
        if (new Date(a.publishedAt).getTime() > now) continue
        const ph = phaseOf(a, now)
        notifications.push({ id: `notice:${a.id}:${ph}`, kind: 'notice', title: a.title[s.lang], body: ph === 'ended' ? 'This notice has ended.' : ph === 'active' ? 'Active now. Tap to read the full notice.' : 'Upcoming. Tap for details.', tag: 'Water notice', icon: a.kind === 'planned' ? 'wrench' : 'drop', tone: ph === 'ended' ? 'none' : ph === 'upcoming' ? 'info' : a.kind === 'planned' ? 'warn' : 'bad', at: a.updatedAt, to: { name: 'notice', id: a.id } })
      }
    }
    if (s.prefs.reports) {
      for (const r of visibleReports) for (const e of r.events) {
        notifications.push({
          id: `report:${r.ref}:${e.status}`, kind: 'report',
          title: { received: 'Report received', review: 'Report under review', field: 'Field check requested', resolved: 'Report resolved', invalid: 'Report closed' }[e.status],
          body: e.note, sub: r.location.barangayName, tag: r.ref,
          icon: { received: 'clipboard', review: 'eye', field: 'wrench', resolved: 'checkCircle', invalid: 'close' }[e.status] as IconName,
          tone: { received: 'info', review: 'info', field: 'warn', resolved: 'ok', invalid: 'info' }[e.status] as 'info' | 'warn' | 'ok',
          at: e.at, to: { name: 'reportDetail', ref: r.ref },
        })
      }
    }
    notifications.sort((x, y) => y.at.localeCompare(x.at))
    return {
      s, now, visibleReports, notifications, unread: notifications.filter((n) => !s.readIds.includes(n.id)).length,
      push: (r) => d({ t: 'push', r }), replace: (r) => d({ t: 'replace', r }), back: () => d({ t: 'pop' }),
      goTab: (tab) => d({ t: 'reset', r: { name: 'tab', tab } }), goHome: () => d({ t: 'reset', r: { name: 'tab', tab: 'home' } }),
      patch: (p) => d({ t: 'patch', p }), setDraft: (p) => d({ t: 'draft', p }),
      addChat: (m) => d({ t: 'chat', m }), resetChat: () => d({ t: 'chatReset' }),
      submit: (report) => d({ t: 'submit', report }), advance: (ref) => d({ t: 'advance', ref }),
      markRead: (ids) => d({ t: 'patch', p: { readIds: Array.from(new Set([...s.readIds, ...ids])) } }),
      boundaries: { ...bd, retry: () => setAttempt((n) => n + 1) }, online, theme,
    }
  }, [s, now, bd, online, theme])

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}
