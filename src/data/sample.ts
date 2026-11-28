import type { Announcement, Category, LocationRecord, PublicReport, Report, ReportStatus, ServiceState } from '../types'
import type { IconName } from '../components/icons'
import barangays from './barangays.json'
import seed from './seed-points.json'

export const DATASET_VERSION = 'iligan-ccc-final-2026-11-27'
export const SAMPLE_NOTE = 'Advisories published by the HUTline Service Desk'
export const SOURCE_LABEL = 'HUTline Service Desk'

export interface BarangayIndex { psgc: string; name: string; aliases: string[] }
export const BARANGAYS = barangays as BarangayIndex[]
export const brgyName = (psgc?: string) => BARANGAYS.find((b) => b.psgc === psgc)?.name ?? 'Unknown barangay'

/* ---------- Time anchor: sample notices are placed relative to "now" so the demo is always current ---------- */
export const NOW = Date.now()
const min = (m: number) => new Date(NOW + m * 60000).toISOString()
const atDay = (days: number, h: number, m = 0) => {
  const t = new Date(NOW)
  t.setDate(t.getDate() + days)
  t.setHours(h, m, 0, 0)
  return t.toISOString()
}
const P = (n: string) => BARANGAYS.find((b) => b.name === n)!.psgc

export const ANNOUNCEMENTS: Announcement[] = [
  {
    id: 'WA-26-1141', kind: 'interruption', areas: [P('Tibanga'), P('Mahayahay')],
    startsAt: min(-190), publishedAt: min(-175), updatedAt: min(-24), source: SOURCE_LABEL,
    title: {
      en: 'No water in Tibanga and Mahayahay: pipe repair in progress',
      fil: 'Walang tubig sa Tibanga at Mahayahay: inaayos ang tubo',
      ceb: 'Walay tubig sa Tibanga ug Mahayahay: giayo ang tubo',
    },
    body: {
      en: 'Repair of a damaged distribution pipe is under way. Supply to Tibanga and Mahayahay is interrupted. No restoration time has been announced yet. Check this page for updates.',
      fil: 'Inaayos ang nasirang tubo ng distribusyon. Naantala ang suplay ng tubig sa Tibanga at Mahayahay. Wala pang inaanunsyong oras kung kailan babalik ang tubig. Bumalik sa pahinang ito para sa mga update.',
      ceb: 'Giayo ang nadaot nga tubo sa distribusyon. Nahunong ang suplay sa tubig sa Tibanga ug Mahayahay. Wala pa’y gipahibalo nga oras kung kanus-a mobalik ang tubig. Balika kini nga panid para sa mga update.',
    },
  },
  {
    id: 'WA-26-1138', kind: 'planned', areas: [P('Ditucalan'), P('Hinaplanon'), P('Upper Hinaplanon')],
    startsAt: atDay(1, 9), endsAt: atDay(1, 15), restoreBy: atDay(1, 15), publishedAt: min(-60 * 20), updatedAt: min(-60 * 20), source: SOURCE_LABEL,
    title: {
      en: 'Planned maintenance in Ditucalan and Hinaplanon',
      fil: 'Nakatakdang maintenance sa Ditucalan at Hinaplanon',
      ceb: 'Giplanong maintenance sa Ditucalan ug Hinaplanon',
    },
    body: {
      en: 'Valve replacement is scheduled tomorrow from 9:00 AM to 3:00 PM. The notice gives 3:00 PM as the end of the work window. Supply may be interrupted during this period. Store water ahead of time.',
      fil: 'Nakatakda bukas ang pagpapalit ng balbula mula 9:00 AM hanggang 3:00 PM. Ayon sa abiso, 3:00 PM ang katapusan ng oras ng trabaho. Maaaring maputol ang suplay sa panahong ito. Mag-imbak ng tubig nang maaga.',
      ceb: 'Gikatakda ugma ang pagpuli sa balbula gikan 9:00 AM hangtod 3:00 PM. Sumala sa pahibalo, 3:00 PM ang katapusan sa oras sa trabaho. Mahimong maputol ang suplay niining panahona. Pagtipig og tubig daan.',
    },
  },
  {
    id: 'WA-26-1145', kind: 'planned', areas: [P('Dalipuga'), P('Bunawan'), P('Suarez')],
    startsAt: atDay(3, 8), endsAt: atDay(3, 12), publishedAt: min(-60 * 5), updatedAt: min(-60 * 5), source: SOURCE_LABEL,
    title: {
      en: 'Planned pipe works in Dalipuga, Bunawan and Suarez',
      fil: 'Nakatakdang pagawa sa tubo sa Dalipuga, Bunawan at Suarez',
      ceb: 'Giplanong buhat sa tubo sa Dalipuga, Bunawan ug Suarez',
    },
    body: {
      en: 'Pipe works are planned from 8:00 AM. The notice says work should finish around noon but does not promise when water returns. Keep a small water reserve for that morning.',
      fil: 'May nakaplanong gawain sa tubo simula 8:00 AM. Sinasabi ng abiso na matatapos ang trabaho bandang tanghali ngunit hindi nito ipinapangako kung kailan babalik ang tubig. Maghanda ng kaunting imbak na tubig sa umagang iyon.',
      ceb: 'Naay giplanong buhat sa tubo gikan 8:00 AM. Ang pahibalo nag-ingon nga mahuman ang trabaho mga udto apan wala niini gisaaran kung kanus-a mobalik ang tubig. Pagtipig og gamay nga tubig sa kana nga buntag.',
    },
  },
  {
    id: 'WA-26-1148', kind: 'planned', areas: [P('Tubod'), P('Poblacion'), P('Santiago')],
    startsAt: atDay(2, 22), endsAt: atDay(3, 4), publishedAt: min(-60 * 9), updatedAt: min(-60 * 9), source: SOURCE_LABEL,
    title: {
      en: 'Overnight reservoir cleaning: low pressure in Tubod, Poblacion and Santiago',
      fil: 'Paglilinis ng reservoir sa gabi: mahinang tubig sa Tubod, Poblacion at Santiago',
      ceb: 'Paglimpyo sa reservoir sa gabii: hinay nga tubig sa Tubod, Poblacion ug Santiago',
    },
    body: {
      en: 'The service reservoir will be cleaned from 10:00 PM to 4:00 AM. Expect low pressure or no water at higher points. The notice does not state when pressure will be back to normal. Fill containers before 10:00 PM.',
      fil: 'Lilinisin ang reservoir mula 10:00 PM hanggang 4:00 AM. Asahan ang mahina o walang tubig sa matataas na lugar. Hindi sinasabi ng abiso kung kailan babalik sa normal ang presyon. Mag-imbak ng tubig bago mag-10:00 PM.',
      ceb: 'Limpyohan ang reservoir gikan 10:00 PM hangtod 4:00 AM. Hinay o walay tubig sa mga taas nga lugar. Wala gisulti sa pahibalo kung kanus-a mobalik sa normal ang pressure. Pagtipig og tubig sa wala pa mag-10:00 PM.',
    },
  },
  {
    id: 'WA-26-1129', kind: 'interruption', areas: [P('Pala-o'), P('Del Carmen')],
    startsAt: atDay(-1, 8), endsAt: atDay(-1, 14, 30), restoreBy: atDay(-1, 14, 30), publishedAt: atDay(-1, 8, 10), updatedAt: atDay(-1, 14, 40), source: SOURCE_LABEL,
    title: {
      en: 'Pala-o and Del Carmen: interruption ended',
      fil: 'Pala-o at Del Carmen: tapos na ang pagkaantala',
      ceb: 'Pala-o ug Del Carmen: natapos na ang paghunong',
    },
    body: {
      en: 'The interruption notice for Pala-o and Del Carmen has ended. Supply returned to the regular schedule afterwards.',
      fil: 'Tapos na ang abiso ng pagkaantala sa Pala-o at Del Carmen. Bumalik sa regular na iskedyul ang suplay pagkatapos.',
      ceb: 'Natapos na ang pahibalo sa paghunong sa Pala-o ug Del Carmen. Mibalik sa regular nga iskedyul ang suplay human niana.',
    },
  },
  {
    id: 'WA-26-1124', kind: 'planned', areas: [P('Tubod'), P('Poblacion')],
    startsAt: atDay(-3, 9), endsAt: atDay(-3, 13), restoreBy: atDay(-3, 13), publishedAt: atDay(-5, 10), updatedAt: atDay(-3, 13, 20), source: SOURCE_LABEL,
    title: {
      en: 'Tubod and Poblacion: planned maintenance completed',
      fil: 'Tubod at Poblacion: natapos ang nakatakdang maintenance',
      ceb: 'Tubod ug Poblacion: nahuman ang giplanong maintenance',
    },
    body: {
      en: 'Planned maintenance has been completed. No further work is scheduled in this notice.',
      fil: 'Natapos na ang nakatakdang maintenance. Walang karagdagang gawain na nakatakda sa abisong ito.',
      ceb: 'Nahuman na ang giplanong maintenance. Wala nay dugang nga buhat nga gikatakda niini nga pahibalo.',
    },
  },
  {
    id: 'WA-26-1152', kind: 'info', areas: [P('Tibanga')],
    startsAt: min(-150), publishedAt: min(-150), updatedAt: min(-40), source: SOURCE_LABEL,
    title: {
      en: 'Water trucks now serving Tibanga on a rotation',
      fil: 'Mga trak ng tubig, umiikot na sa Tibanga',
      ceb: 'Mga trak sa tubig, nag-ilis na sa Tibanga',
    },
    body: {
      en: 'While the pipe repair continues, water trucks serve Puroks 1 to 7 on a rotation. Go to the stop for your purok and bring clean, covered containers. Open Schedule for stops and times. The rotation can change by notice.',
      fil: 'Habang tuloy ang pag-aayos ng tubo, umiikot ang mga trak ng tubig sa Purok 1 hanggang 7. Pumunta sa hintuan ng inyong purok at magdala ng malinis at may takip na lalagyan. Buksan ang Schedule para sa mga hintuan at oras. Maaaring magbago ang rotasyon sa bisa ng abiso.',
      ceb: 'Samtang gihimo pa ang pag-ayo sa tubo, nag-ilis ang mga trak sa tubig sa Purok 1 hangtod 7. Adto sa hunonganan sa inyong purok ug dad-a ang limpyo ug adunay taklob nga sudlanan. Ablihi ang Schedule para sa mga hunonganan ug oras. Mahimong mausab ang rotasyon sumala sa pahibalo.',
    },
  },
  {
    id: 'WA-26-1154', kind: 'info', areas: [P('Tibanga')],
    startsAt: min(-110), publishedAt: min(-110), updatedAt: min(-110), source: SOURCE_LABEL,
    title: {
      en: 'Priority refill for seniors, PWDs and families with infants in Tibanga',
      fil: 'Prayoridad na refill para sa nakatatanda, PWD at pamilyang may sanggol sa Tibanga',
      ceb: 'Prayoridad nga refill para sa tigulang, PWD ug pamilya nga naay masuso sa Tibanga',
    },
    body: {
      en: 'A priority lane opens at each truck stop for the first 30 minutes of every trip. A separate Sunday refill runs from 7:00 AM to 10:00 AM at the Barangay Hall and the health center. Staff may ask for a name and purok.',
      fil: 'Bukas ang priority lane sa bawat hintuan ng trak sa unang 30 minuto ng bawat biyahe. May hiwalay na refill tuwing Linggo mula 7:00 AM hanggang 10:00 AM sa Barangay Hall at health center. Maaaring hingin ng staff ang pangalan at purok.',
      ceb: 'Naay priority lane sa matag hunonganan sa trak sulod sa unang 30 ka minuto sa matag biyahe. Naay lahi nga refill kada Dominggo gikan 7:00 AM hangtod 10:00 AM sa Barangay Hall ug health center. Mahimong pangayoon sa staff ang ngalan ug purok.',
    },
  },
  {
    id: 'WA-26-1149', kind: 'info', areas: [P('Tibanga'), P('Mahayahay')],
    startsAt: min(-90), publishedAt: min(-90), updatedAt: min(-35), source: SOURCE_LABEL,
    title: {
      en: 'Tibanga repair update: damaged section uncovered',
      fil: 'Update sa pagkukumpuni sa Tibanga: nahukay na ang nasirang bahagi',
      ceb: 'Update sa pag-ayo sa Tibanga: nahukay na ang nadaot nga bahin',
    },
    body: {
      en: 'Crews have uncovered the damaged section of the distribution pipe along Andres Bonifacio Avenue and are replacing it. Pressure testing comes next. No restoration time has been announced. This page will show the next update.',
      fil: 'Nahukay na ng mga tauhan ang nasirang bahagi ng tubo ng distribusyon sa Andres Bonifacio Avenue at pinapalitan na ito. Susunod ang pressure test. Wala pang inaanunsyong oras ng pagbabalik ng tubig. Ipapakita sa pahinang ito ang susunod na update.',
      ceb: 'Nahukay na sa mga trabahante ang nadaot nga bahin sa tubo sa distribusyon sa Andres Bonifacio Avenue ug gipulihan na kini. Sunod ang pressure test. Wala pa’y gipahibalo nga oras sa pagbalik sa tubig. Ipakita niini nga panid ang sunod nga update.',
    },
  },
  {
    id: 'WA-26-1156', kind: 'info', areas: [P('Tibanga'), P('Mahayahay')],
    startsAt: min(-60), publishedAt: min(-60), updatedAt: min(-60), source: SOURCE_LABEL,
    title: {
      en: 'When water returns to Tibanga: run the tap first',
      fil: 'Pagbalik ng tubig sa Tibanga: paagusin muna ang gripo',
      ceb: 'Pagbalik sa tubig sa Tibanga: pagawasa una ang gripo',
    },
    body: {
      en: 'After repairs, water may look cloudy or slightly brown for a short time. Let the tap run until it clears before you collect water. If it stays discoloured, use Report a problem so the water provider can check.',
      fil: 'Pagkatapos ng pagkukumpuni, maaaring maulap o bahagyang kayumanggi ang tubig sa maikling panahon. Paagusin ang gripo hanggang luminaw bago mag-igib. Kung nananatiling may kulay, gamitin ang Report a problem para masuri ng water provider.',
      ceb: 'Human sa pag-ayo, mahimong labong o gamay nga brown ang tubig sulod sa mubo nga panahon. Pagawasa ang gripo hangtod mohayag una mag-igib. Kung magpabilin nga kolor-kolor, gamita ang Report a problem aron masusi sa water provider.',
    },
  },
  {
    id: 'WA-26-1151', kind: 'planned', areas: [P('Tibanga'), P('Mahayahay')],
    startsAt: atDay(1, 6), endsAt: atDay(1, 12), publishedAt: min(-30), updatedAt: min(-30), source: SOURCE_LABEL,
    title: {
      en: 'Tibanga and Mahayahay: pressure testing and line flushing',
      fil: 'Tibanga at Mahayahay: pressure test at pag-flush ng linya',
      ceb: 'Tibanga ug Mahayahay: pressure test ug pag-flush sa linya',
    },
    body: {
      en: 'After the pipe is replaced, crews will test and flush the line tomorrow from 6:00 AM to 12:00 PM. Supply may stay off or run weakly during the work. The notice does not promise when regular supply returns.',
      fil: 'Pagkatapos palitan ang tubo, susuriin at i-flush ng mga tauhan ang linya bukas mula 6:00 AM hanggang 12:00 PM. Maaaring walang tubig o mahina ito habang may gawain. Hindi nangangako ang abiso kung kailan babalik ang regular na suplay.',
      ceb: 'Human mapulihan ang tubo, susihon ug i-flush sa mga trabahante ang linya ugma gikan 6:00 AM hangtod 12:00 PM. Mahimong walay tubig o hinay kini samtang naay trabaho. Wala magsaad ang pahibalo kung kanus-a mobalik ang regular nga suplay.',
    },
  },
  {
    id: 'WA-26-1119', kind: 'planned', areas: [P('Suarez')],
    startsAt: atDay(-4, 9), endsAt: atDay(-4, 12, 30), restoreBy: atDay(-4, 12, 30), publishedAt: atDay(-6, 10), updatedAt: atDay(-4, 12, 45), source: SOURCE_LABEL,
    title: {
      en: 'Suarez: meter replacement completed',
      fil: 'Suarez: natapos ang pagpapalit ng metro',
      ceb: 'Suarez: nahuman ang pagpuli sa metro',
    },
    body: {
      en: 'Meter replacement in Suarez has been completed. Supply followed the regular schedule afterwards.',
      fil: 'Natapos na ang pagpapalit ng metro sa Suarez. Sumunod sa regular na iskedyul ang suplay pagkatapos.',
      ceb: 'Nahuman na ang pagpuli sa metro sa Suarez. Mosunod sa regular nga iskedyul ang suplay human niana.',
    },
  },
]
export const FOCUS_PSGC = P('Tibanga')
export const annById = (id: string) => ANNOUNCEMENTS.find((a) => a.id === id)

export type NoticePhase = 'active' | 'upcoming' | 'ended'
export function phaseOf(a: Announcement, now: number): NoticePhase {
  const s = new Date(a.startsAt).getTime()
  const e = a.endsAt ? new Date(a.endsAt).getTime() : Infinity
  return now < s ? 'upcoming' : now <= e ? 'active' : 'ended'
}
export const noticesFor = (psgc: string | undefined, list = ANNOUNCEMENTS) => list.filter((a) => a.areas.includes('*') || (psgc && a.areas.includes(psgc)))

/* ---------- Supply and ration schedules (sample) ---------- */
export type Win = [number, number] // minutes from midnight
const GROUP_A: Record<number, Win[]> = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((i) => [i, [[300, 540], [1020, 1260]] as Win[]]))
const GROUP_B: Record<number, Win[]> = { 0: [[240, 600]], 1: [[240, 600]], 2: [[960, 1320]], 3: [[240, 600]], 4: [[960, 1320]], 5: [[240, 600]], 6: [[960, 1320]] }
const A_NAMES = ['Poblacion', 'Mahayahay', 'Tambacan', 'Santiago', 'Tubod', 'Santo Rosario', 'San Miguel', 'Saray', 'Bagong Silang', 'San Roque', 'Villa Verde', 'Suarez']
const B_NAMES = ['Ditucalan', 'Hinaplanon', 'Upper Hinaplanon', 'Pala-o', 'Del Carmen', 'Luinab', 'Ubaldo Laya', 'Hindang', 'Mandulog']
const groupOf = (psgc?: string) => {
  const n = brgyName(psgc)
  return A_NAMES.includes(n) ? GROUP_A : B_NAMES.includes(n) ? GROUP_B : null
}
/** Schedules saved from the admin site, by barangay. They replace the sample schedule for that barangay. Filled once at start-up. */
export const SCHEDULE_OVERRIDES: Record<string, { supply?: Record<number, Win[]>; ration?: RationRow[] }> = {}
const supplyOf = (psgc?: string) => (psgc && SCHEDULE_OVERRIDES[psgc]?.supply) || groupOf(psgc)
export const hasSchedule = (psgc?: string) => {
  const s = supplyOf(psgc)
  return !!s && Object.values(s).some((w) => w.length > 0)
}
/** The sample schedule for a barangay as plain data, for the admin editor to start from. */
export function baseSchedule(psgc?: string): { supply: Record<number, Win[]> | null; ration: RationRow[] | null } {
  const supply = groupOf(psgc)
  const n = brgyName(psgc)
  const ration = n === 'Tibanga' ? TIBANGA_ROTATION : supply === GROUP_B ? GROUP_B_ROTATION : null
  const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T
  return { supply: supply ? copy(supply) : null, ration: ration ? copy(ration) : null }
}

export function windowsOn(psgc: string | undefined, day: Date): [Date, Date][] {
  const g = supplyOf(psgc)
  if (!g) return []
  return (g[day.getDay()] ?? []).map(([a, b]) => {
    const s = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, a)
    const e = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, b)
    return [s, e] as [Date, Date]
  })
}
export function windowState(psgc: string | undefined, now: number): { current?: [Date, Date]; next?: [Date, Date] } {
  for (let i = 0; i < 8; i++) {
    const day = new Date(now + i * 86400000)
    for (const w of windowsOn(psgc, day)) {
      if (w[0].getTime() <= now && now < w[1].getTime()) return { current: w, next: undefined }
      if (w[0].getTime() > now) return { next: w }
    }
  }
  return {}
}

export interface RationRow {
  days: string
  time: string
  dow: number[] // 0 = Sunday
  slots: Win[]
  group?: string // who the trip is for
  stops?: string[]
  note?: string
}
export const hm = (m: number) => {
  const h = Math.floor(m / 60), mm = m % 60
  return `${h % 12 || 12}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
const slotText = (s: Win[]) => s.map(([a, b]) => `${hm(a)} – ${hm(b)}`).join('  ·  ')
const row = (days: string, dow: number[], slots: Win[], extra: Partial<RationRow> = {}): RationRow => ({ days, dow, slots, time: slotText(slots), ...extra })
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
/** Builds a trip row the way the sample rows are written, from the days, times and details chosen in the admin editor. */
export function makeRationRow(dow: number[], slots: Win[], extra: Partial<RationRow> = {}): RationRow {
  const d = [...dow].sort((a, b) => a - b)
  return row(d.length === 1 ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d[0]] : d.map((x) => DAY_SHORT[x]).join(' · '), d, [...slots].sort((a, b) => a[0] - b[0]), extra)
}

const TIBANGA_ROTATION: RationRow[] = [
  row('Mon · Thu', [1, 4], [[360, 540], [900, 1020]], { group: 'Puroks 1–3', stops: ['Tibanga Barangay Hall', 'Covered court, Purok 2', 'Tibanga Elementary School gate'] }),
  row('Tue · Fri', [2, 5], [[360, 540], [900, 1020]], { group: 'Puroks 4–5', stops: ['Chapel grounds, Purok 4', 'Andres Bonifacio Avenue junction', 'Purok 5 community center'] }),
  row('Wed · Sat', [3, 6], [[360, 540], [900, 1020]], { group: 'Puroks 6–7', stops: ['Purok 6 waiting shed', 'Beside the health center', 'End of Purok 7 road'] }),
  row('Sunday', [0], [[420, 600]], { group: 'Priority refill', stops: ['Tibanga Barangay Hall', 'Tibanga health center'], note: 'Seniors, PWDs and households with infants. Staff may ask for a name and purok.' }),
]
const GROUP_B_ROTATION: RationRow[] = [
  row('Sun · Mon · Wed · Fri', [0, 1, 3, 5], [[240, 600]]),
  row('Tue · Thu · Sat', [2, 4, 6], [[960, 1320]]),
]
export function rationFor(psgc?: string): RationRow[] | null {
  const o = psgc ? SCHEDULE_OVERRIDES[psgc]?.ration : undefined
  if (o) return o.length ? o : null
  const n = brgyName(psgc)
  return n === 'Tibanga' ? TIBANGA_ROTATION : groupOf(psgc) === GROUP_B ? GROUP_B_ROTATION : null
}

export interface RationTrip { row: RationRow; start: Date; end: Date; live: boolean }
/** The truck trip in progress, or the next one coming up. */
export function nextRationTrip(psgc: string | undefined, now: number): RationTrip | null {
  const rows = rationFor(psgc)
  if (!rows) return null
  let best: RationTrip | null = null
  for (let i = 0; i < 8; i++) {
    const day = new Date(now + i * 86400000)
    for (const r of rows) {
      if (!r.dow.includes(day.getDay())) continue
      for (const [a, b] of r.slots) {
        const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, a)
        const end = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, b)
        if (end.getTime() <= now) continue
        if (!best || start.getTime() < best.start.getTime()) best = { row: r, start, end, live: start.getTime() <= now }
      }
    }
    if (best) return best
  }
  return best
}

/** Barangays whose regular supply windows are suspended by an active interruption; they are served by trucks instead. */
export interface SupplyOutage { title: string; reason: string; since: string; noticeId: string }
export const supplyOutage = (psgc?: string): SupplyOutage | null =>
  brgyName(psgc) === 'Tibanga'
    ? { title: 'Regular supply windows are on hold', reason: 'A damaged distribution pipe is being replaced. Until supply is restored, water trucks serve every purok on a rotation.', since: min(-190), noticeId: 'WA-26-1141' }
    : null

/* ---------- Service snapshot used by Water Pulse, Home and Ask HUT ---------- */
export interface ServiceSnapshot {
  state: ServiceState
  notice?: Announcement // active interruption/maintenance
  upcoming?: Announcement // next planned notice
  current?: [Date, Date]
  next?: [Date, Date]
}
export function serviceFor(psgc: string | undefined, now: number, list = ANNOUNCEMENTS): ServiceSnapshot {
  const ns = noticesFor(psgc, list).filter((a) => a.kind !== 'info')
  const active = ns.find((a) => phaseOf(a, now) === 'active')
  const upcoming = ns.filter((a) => phaseOf(a, now) === 'upcoming').sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0]
  const w = windowState(psgc, now)
  if (active) return { state: active.kind === 'planned' ? 'planned' : 'interruption', notice: active, upcoming, ...w }
  if (w.current) return { state: 'supply', upcoming, ...w }
  if (w.next) return { state: 'next', upcoming, ...w }
  return { state: 'none', upcoming }
}

/* ---------- Reports ---------- */
export const CATEGORIES: { id: Category; label: string; hint: string; icon: IconName }[] = [
  { id: 'leak', label: 'Leak or burst pipe', hint: 'Water escaping from a pipe, meter or valve', icon: 'drop' },
  { id: 'no-water', label: 'No water', hint: 'Taps are dry and neighbours are affected too', icon: 'alert' },
  { id: 'low-pressure', label: 'Low pressure', hint: 'Water comes out weakly or slowly', icon: 'tune' },
  { id: 'quality', label: 'Water quality', hint: 'Unusual colour, smell or taste', icon: 'eye' },
  { id: 'other', label: 'Something else', hint: 'Another water-service concern', icon: 'info' },
]
export const catLabel = (c: Category) => CATEGORIES.find((x) => x.id === c)?.label ?? c

export const STATUS_LABEL: Record<ReportStatus, string> = { received: 'Received', review: 'Under review', field: 'Field check', resolved: 'Resolved', invalid: 'Closed: not valid' }
export const STATUS_ORDER: ReportStatus[] = ['received', 'review', 'field', 'resolved']
/** A report that needs no more work: fixed, or reviewed and closed as not valid. */
export const isClosed = (s: ReportStatus) => s === 'resolved' || s === 'invalid'
export const INVALID_REASONS = ['Duplicate of another report', 'No problem found at the place', 'Test or spam report', 'Wrong place or not a water problem']

const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export function makeRef(): string {
  let s = 'HUT-'
  for (let i = 0; i < 6; i++) s += ALPHA[Math.floor(Math.random() * ALPHA.length)]
  return s
}

const rec = (p: { lng: number; lat: number; psgc: string }, name: string): LocationRecord => ({
  lng: p.lng, lat: p.lat, barangayPsgc: p.psgc, barangayName: name, city: 'Iligan City', method: 'map-pan',
  datasetVersion: DATASET_VERSION, validationStatus: 'valid', validatedAt: atDay(-2, 10, 5),
})
export const SEED_REPORTS: Report[] = [
  {
    ref: 'HUT-4K7Q2M', evidence: { kind: 'sample', sampleKey: 'leak', durationS: 5, attachedAt: atDay(-2, 10, 11), confirmed: true }, category: 'leak', description: 'Water is flowing from a cracked pipe beside the road and pooling in the drainage.',
    location: rec(seed.Ditucalan, 'Ditucalan'), landmark: 'Near the covered court', sitio: 'Purok 3', submittedAt: atDay(-2, 10, 12), status: 'field',
    events: [
      { status: 'received', at: atDay(-2, 10, 12), note: 'Report received and reference number issued.' },
      { status: 'review', at: atDay(-2, 11, 40), note: 'Location and category checked.' },
      { status: 'field', at: atDay(-1, 8, 15), note: 'Field check requested. No visit time has been confirmed.' },
    ],
  },
  {
    ref: 'HUT-9R3TXD', category: 'no-water', description: 'No water since early morning. Neighbours on the same street are also dry.',
    location: rec(seed.Tibanga, 'Tibanga'), street: 'Along the main road', sitio: 'Purok 4', submittedAt: min(-130), status: 'review',
    events: [
      { status: 'received', at: min(-130), note: 'Report received and reference number issued.' },
      { status: 'review', at: min(-95), note: 'Location and category checked. This matches an active notice for Tibanga.' },
    ],
  },
  {
    ref: 'HUT-6W2NPE', evidence: { kind: 'sample', sampleKey: 'leak', durationS: 5, attachedAt: atDay(-1, 16, 38), confirmed: true }, category: 'leak',
    description: 'Water is spraying from a joint on the pipe beside the road near the school gate. The road is wet and getting muddy.',
    location: rec(seed.Tibanga, 'Tibanga'), street: 'Andres Bonifacio Avenue', landmark: 'Beside Tibanga Elementary School gate', sitio: 'Purok 3', submittedAt: atDay(-1, 16, 40), status: 'field',
    events: [
      { status: 'received', at: atDay(-1, 16, 40), note: 'Report received and reference number issued.' },
      { status: 'review', at: atDay(-1, 17, 25), note: 'Location, category and video checked.' },
      { status: 'field', at: min(-210), note: 'Field check requested. No visit time has been confirmed.' },
    ],
  },
  {
    ref: 'HUT-3B8VKC', category: 'quality', description: 'Water came out brownish for about an hour after the pipe works near our street.',
    location: rec(seed.Tibanga, 'Tibanga'), sitio: 'Purok 6', submittedAt: atDay(-6, 7, 25), status: 'resolved',
    events: [
      { status: 'received', at: atDay(-6, 7, 25), note: 'Report received and reference number issued.' },
      { status: 'review', at: atDay(-6, 9, 10), note: 'Location and category checked.' },
      { status: 'field', at: atDay(-6, 13, 30), note: 'Field check requested. No visit time has been confirmed.' },
      { status: 'resolved', at: atDay(-5, 10, 0), note: 'The crew flushed the line. The report is closed.' },
    ],
  },
  {
    ref: 'HUT-5M4DHA', category: 'low-pressure', description: 'Water only trickles out in the evening and does not reach the second floor.',
    location: rec(seed.Tibanga, 'Tibanga'), street: 'Near the Purok 5 community center', sitio: 'Purok 5', submittedAt: atDay(-10, 18, 5), status: 'resolved',
    events: [
      { status: 'received', at: atDay(-10, 18, 5), note: 'Report received and reference number issued.' },
      { status: 'review', at: atDay(-9, 8, 40), note: 'Location and category checked.' },
      { status: 'field', at: atDay(-9, 14, 0), note: 'Field check requested. No visit time has been confirmed.' },
      { status: 'resolved', at: atDay(-7, 11, 20), note: 'A valve was adjusted. The report is closed.' },
    ],
  },
]

/** Other residents' open reports, as everyone sees them (no text, no video). Used to avoid duplicate reports. */
const pub = (ref: string, category: Category, status: ReportStatus, submittedAt: string, name: string, p: { lng: number; lat: number; psgc: string }, sitio?: string): PublicReport => ({
  ref, category, status, submittedAt, sitio, location: { lng: p.lng, lat: p.lat, barangayPsgc: p.psgc, barangayName: name },
})
export const COMMUNITY_REPORTS: PublicReport[] = [
  // a leak about 330 m from the one already on this account: same problem, different spot
  pub('HUT-7C4KQD', 'leak', 'field', atDay(-1, 9, 20), 'Tibanga', { lng: seed.Tibanga.lng + 0.003, lat: seed.Tibanga.lat + 0.0004, psgc: seed.Tibanga.psgc }, 'Purok 6'),
  pub('HUT-2N8MHR', 'leak', 'received', min(-180), 'Poblacion', seed.Poblacion),
  pub('HUT-8D5WVA', 'low-pressure', 'review', min(-300), 'Tubod', seed.Tubod),
  pub('HUT-3F9RXE', 'no-water', 'review', min(-120), 'Pala-o', seed['Pala-o'], 'Purok 2'),
]
