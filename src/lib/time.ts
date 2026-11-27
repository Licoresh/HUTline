const L = 'en-PH'
const d = (v: Date | string | number) => new Date(v)

export const fmtTime = (v: Date | string | number) => new Intl.DateTimeFormat(L, { hour: 'numeric', minute: '2-digit' }).format(d(v))
export const fmtDayShort = (v: Date | string | number) => new Intl.DateTimeFormat(L, { weekday: 'short', day: 'numeric', month: 'short' }).format(d(v))
export const fmtDate = (v: Date | string | number) => new Intl.DateTimeFormat(L, { day: 'numeric', month: 'short', year: 'numeric' }).format(d(v))
export const fmtDayTime = (v: Date | string | number) => `${fmtDayShort(v)}, ${fmtTime(v)}`

const startOfDay = (v: Date) => new Date(v.getFullYear(), v.getMonth(), v.getDate()).getTime()
export function relDay(v: Date | string | number, now: number): string {
  const diff = Math.round((startOfDay(d(v)) - startOfDay(new Date(now))) / 86400000)
  return diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : diff === -1 ? 'Yesterday' : fmtDayShort(v)
}
/** Today / Tomorrow, otherwise a compact 'Mon 30 Nov'. */
export const relDayCompact = (v: Date | string | number, now: number) => { const r = relDay(v, now); return r === 'Today' || r === 'Tomorrow' || r === 'Yesterday' ? r : new Intl.DateTimeFormat(L, { weekday: 'short', day: 'numeric', month: 'short' }).format(d(v)).replace(',', '') }
export const relDayTime = (v: Date | string | number, now: number) => `${relDay(v, now)}, ${fmtTime(v)}`

export function fmtUpdated(v: string, now: number): string {
  const mins = Math.round((now - d(v).getTime()) / 60000)
  if (mins < 1) return 'Updated just now'
  if (mins < 60) return `Updated ${mins} min ago`
  if (mins < 60 * 24) return `Updated ${Math.round(mins / 60)} h ago`
  return `Updated ${fmtDayTime(v)}`
}

export function fmtDuration(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60000))
  const h = Math.floor(m / 60)
  const r = m % 60
  return h ? (r ? `${h} h ${r} min` : `${h} h`) : `${r} min`
}

export const minutesOfDay = (v: Date) => v.getHours() * 60 + v.getMinutes()

/** For use inside a sentence: lowercases Today/Tomorrow/Yesterday only. */
export const relDayTimeMid = (v: Date | string | number, now: number) => relDayTime(v, now).replace(/^(Today|Tomorrow|Yesterday)/, (m) => m.toLowerCase())

/** Short relative time for lists: '12 min ago', '3 h ago', 'Wed 25 Nov'. */
export function fmtAgo(v: string, now: number): string {
  const mins = Math.round((now - d(v).getTime()) / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins} min ago`
  if (mins < 60 * 24) return `${Math.round(mins / 60)} h ago`
  return new Intl.DateTimeFormat(L, { weekday: 'short', day: 'numeric', month: 'short' }).format(d(v)).replace(',', '')
}
