import type { Lang, Report } from '../types'
import { ANNOUNCEMENTS, STATUS_LABEL, annById, brgyName, catLabel, hasSchedule, nextRationTrip, noticesFor, phaseOf, rationFor, serviceFor, supplyOutage, windowsOn, type RationRow } from '../data/sample'
import { fmtDayTime, fmtTime, relDayTimeMid } from './time'
import { AREA_WIDE, openReportsIn, type Duplicate } from './dedupe'
import type { Category, PublicReport, ReportDraft } from '../types'

/**
 * Full spoken answers. A card on screen shows the details; these scripts say them out loud (HUTTIE reads on until interrupted).
 * Everything here is built from the published data, never from guesses.
 */

export interface HistoryItem { q: string; a: string; topic?: string }
/** The conversation frame: what has been talked about so far, so the next question can be understood in context. */
export interface Memory {
  purok?: number; day?: number; dayWord?: 'today' | 'tomorrow' | 'day' | 'week'; period?: 'morning' | 'afternoon' | 'evening'
  ref?: string; noticeId?: string; voice?: string
  /** the purok the person said they live in ("my purok is 5") */
  myPurok?: number
  /** a question HUTTIE just asked and is waiting for an answer to */
  expect?: 'purok'
  /** the last list shown, so "the second one" can be resolved */
  list?: { kind: 'notice' | 'report'; ids: string[] }
  /** turns since the topic was last mentioned; the frame expires after a few */
  age?: number
  history?: HistoryItem[]
}

const DAY: Record<Lang, string[]> = {
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  fil: ['Linggo', 'Lunes', 'Martes', 'Miyerkules', 'Huwebes', 'Biyernes', 'Sabado'],
  ceb: ['Domingo', 'Lunes', 'Martes', 'Miyerkules', 'Huwebes', 'Biyernes', 'Sabado'],
}
export const dayName = (lang: Lang, dow: number) => DAY[lang][dow]

const DAY_RX: RegExp[] = [/\b(sunday|domingo|sa linggo|tuwing linggo)\b/, /\b(monday|lunes)\b/, /\b(tuesday|martes)\b/, /\b(wednesday|miyerkules|miercoles)\b/, /\b(thursday|huwebes|hueves)\b/, /\b(friday|biyernes|byernes)\b/, /\b(saturday|sabado)\b/]
const NUM_WORD: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, uno: 1, dos: 2, tres: 3, kwatro: 4, cuatro: 4, singko: 5, cinco: 5, sais: 6, seis: 6, siyete: 7, siete: 7 }

export interface Ask { scope: 'today' | 'tomorrow' | 'day' | 'purok' | 'full'; day?: number; puroks?: number[]; priority?: boolean }

/** What part of the rotation the person asked about, from their words (already normalised). */
export function parseAsk(t: string, now: number, mem?: Memory): Ask {
  const dow = new Date(now).getDay()
  const num = (s: string) => (/^\d$/.test(s) ? +s : NUM_WORD[s])
  const pm = t.match(/\bpuroks? (?:no |number |numero )?(\d|one|two|three|four|five|six|seven|uno|dos|tres|kwatro|cuatro|singko|cinco|sais|seis|siyete|siete)(?: (?:to|hanggang|hangtod|and|ug|at|up to) (\d|one|two|three|four|five|six|seven|uno|dos|tres|kwatro|cuatro|singko|cinco|sais|seis|siyete|siete))?\b/)
  const priority = /\b(priority|senior|elderly|pwd|infant|baby|buntis|tigulang|nakatatanda|sanggol|masuso)\b/.test(t)
  if (pm) {
    const a = num(pm[1]), b = pm[2] ? num(pm[2]) : a
    if (a && b) return { scope: 'purok', puroks: Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => Math.min(a, b) + i), priority }
  }
  if (/\b(tomorrow|bukas|ugma)\b/.test(t)) return { scope: 'tomorrow', day: (dow + 1) % 7, priority }
  if (/\b(today|karon|ngayon|karong adlawa|ngayong araw|karong buntag|karong hapon)\b/.test(t)) return { scope: 'today', day: dow, priority }
  for (let d = 0; d < 7; d++) if (DAY_RX[d].test(t)) return { scope: 'day', day: d, priority }
  if (priority) return { scope: 'full', priority }
  if (/\b(full|whole|complete|all|every|lahat|tanan|buong|kompleto)\b/.test(t)) return { scope: 'full' }
  // a short follow-up ("what about Friday?", "and purok 6?") carries over what was being discussed
  if (mem?.purok && /\b(and|what about|how about|ug|paano|kumusta)\b/.test(t) === false) return { scope: 'purok', puroks: [mem.purok] }
  return { scope: 'full' }
}

const ABBR: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }
/** "Tue · Fri" -> "Tuesday and Friday" (in the language being spoken). */
export const daysLong = (days: string, lang: Lang) => {
  const parts = days.split(/\s*·\s*/).map((d) => (d in ABBR ? dayName(lang, ABBR[d]) : d))
  return listAnd(parts, S[lang].and)
}
export const hm = (m: number) => { const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` }
export const slotsText = (r: RationRow) => r.slots.map(([a, b]) => `${hm(a)} – ${hm(b)}`)
const purokRange = (g?: string) => { const m = g?.match(/(\d)\D+(\d)/); return m ? [+m[1], +m[2]] : null }
export const servesPurok = (r: RationRow, p: number) => { const x = purokRange(r.group); return !!x && p >= x[0] && p <= x[1] }
export const listAnd = (items: string[], and: string) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${and} ${items[items.length - 1]}`)

const S = {
  en: {
    and: 'and', to: 'to',
    intro: { full: (b: string) => `Here is the full water truck rotation for ${b}.`, today: (b: string, d: string) => `Here are today’s water truck trips for ${b}. Today is ${d}.`, tomorrow: (b: string, d: string) => `Here are tomorrow’s water truck trips for ${b}. Tomorrow is ${d}.`, day: (b: string, d: string) => `Here are the water truck trips for ${b} on ${d}.`, purok: (b: string, p: string) => `Here is when the water truck serves ${p} in ${b}.`, priority: (b: string) => `Here is the priority refill for seniors, people with disabilities and families with infants in ${b}.` },
    row: (days: string, group: string | undefined, times: string[], stops: string[] | undefined, note: string | undefined) =>
      `${days}${group ? `, ${group}` : ''}. Trucks come ${times.length > 1 ? `twice: ${listAnd(times.map((x) => `from ${x.replace(' – ', ' to ')}`), 'and')}` : `from ${times[0].replace(' – ', ' to ')}`}.${stops?.length ? ` Stops: ${listAnd(stops, 'and')}.` : ''}${note ? ` ${note}` : ''}`,
    noTrips: (b: string, d: string) => `No water truck trips are listed for ${b} on ${d}.`,
    next: (when: string, group: string | undefined, live: boolean) => (live ? `A truck is serving now${group ? `, for ${group}` : ''}.` : `The next truck is ${when}${group ? `, for ${group}` : ''}.`),
    nextFor: (when: string) => `The next trip for them is ${when}.`,
    noPurok: (b: string, p: string) => `I don’t see ${p} in the published rotation for ${b}.`,
    noRation: (b: string) => `No water truck rotation is published for ${b}.`,
    supplyToday: (b: string, wins: string[]) => (wins.length ? `Today in ${b}, water is scheduled from ${listAnd(wins.map((w) => w.replace(' – ', ' to ')), 'and')}.` : `No supply window is listed today for ${b}.`),
    supplyDay: (d: string, wins: string[]) => `${d}: ${wins.length ? wins.map((w) => w.replace(' – ', ' to ')).join(' and ') : 'none listed'}.`,
    supplyWeek: 'Here is the week.',
    noticeLine: (title: string, body: string) => `${title}. ${body}`,
    restoreNone: 'No restoration time has been announced.',
    restoreBy: (t: string) => `The notice says the work window ends ${t}.`,
    statusOutage: (b: string) => `Regular supply windows for ${b} are on hold while the pipe repair continues, so water trucks serve the barangay on a rotation.`,
    askMore: 'I can read the full rotation, today’s trips, or a specific purok or day. Just ask.',
    ifDry: 'If your tap is dry and this doesn’t explain it, say report the issue and I’ll prepare a report.',
    report: {
      head: (ref: string, cat: string, b: string) => `Report ${ref}. ${cat}, in ${b}.`,
      status: (s: string) => `Status: ${s}.`,
      when: (t: string) => `Submitted ${t}.`,
      said: (d: string) => `You wrote: ${d}`,
      last: (n: string) => `Latest update: ${n}`,
      video: (has: boolean) => (has ? 'A video is attached.' : 'No video is attached.'),
      next: { received: 'A reviewer will check it next.', review: 'A field check may be requested next. No visit time is promised.', field: 'A crew has been asked to inspect. No visit time has been confirmed.', resolved: 'This report is closed.', invalid: 'A reviewer closed it as not valid. The latest update says why.' },
      many: (n: number) => `You have ${n} reports. Here is the latest.`,
      others: (items: string[]) => `Your other reports: ${items.join(' ')}`,
      brief: (cat: string, b: string, s: string, n: number) => `${n}. ${cat} in ${b}, ${s}.`,
      none: 'You have no submitted reports yet.',
    },
    draftSaid: (cat: string, b: string) => `I’ve prepared a draft report${cat ? ` for ${cat}` : ''}${b ? ` near ${b}` : ''}, and I’m showing it on screen. You can say use my current location, or choose the spot on the map. After that, record a five-second video as proof.`,
    locOk: (b: string, acc: number | undefined) => `Your location is set to ${b}, inside Iligan City${acc ? `, accurate to about ${acc} meters` : ''}. Next, record a five-second video as proof. Say record video when you’re ready.`,
    locAsk: 'Tell me what the problem is first, for example leak or no water, and then I’ll use your current location.',
    locFail: { denied: 'I couldn’t get your location because location access is blocked. You can allow it for this site, or choose the spot on the map.', timeout: 'Your location took too long to come in. Try again, or choose the spot on the map.', unavailable: 'Your location isn’t available right now. You can choose the spot on the map.', unsupported: 'This device can’t share its location. Please choose the spot on the map.', outside_city: 'That location is outside Iligan City, so I can’t use it. Please choose a spot inside the city on the map.', clarification_required: 'You’re close to a barangay border, so please confirm the exact spot on the map.', other: 'I couldn’t use that location. Please choose the spot on the map.' },
    videoOpen: 'Opening the camera. Keep a safe distance and film the problem for five seconds.',
    again: 'Sure, here it is again.',
  },
  fil: {
    and: 'at', to: 'hanggang',
    intro: { full: (b: string) => `Narito ang buong rotasyon ng trak ng tubig para sa ${b}.`, today: (b: string, d: string) => `Narito ang mga biyahe ng trak ng tubig ngayon sa ${b}. Ngayon ay ${d}.`, tomorrow: (b: string, d: string) => `Narito ang mga biyahe ng trak ng tubig bukas sa ${b}. Bukas ay ${d}.`, day: (b: string, d: string) => `Narito ang mga biyahe ng trak ng tubig sa ${b} tuwing ${d}.`, purok: (b: string, p: string) => `Narito kung kailan dumarating ang trak ng tubig sa ${p} sa ${b}.`, priority: (b: string) => `Narito ang priority refill para sa nakatatanda, may kapansanan at pamilyang may sanggol sa ${b}.` },
    row: (days: string, group: string | undefined, times: string[], stops: string[] | undefined, note: string | undefined) =>
      `${days}${group ? `, ${group}` : ''}. Dumarating ang trak ${times.length > 1 ? `dalawang beses: ${listAnd(times.map((x) => `mula ${x.replace(' – ', ' hanggang ')}`), 'at')}` : `mula ${times[0].replace(' – ', ' hanggang ')}`}.${stops?.length ? ` Mga hintuan: ${listAnd(stops, 'at')}.` : ''}${note ? ` ${note}` : ''}`,
    noTrips: (b: string, d: string) => `Walang nakalistang biyahe ng trak ng tubig sa ${b} sa ${d}.`,
    next: (when: string, group: string | undefined, live: boolean) => (live ? `May trak na naglilingkod ngayon${group ? `, para sa ${group}` : ''}.` : `Ang susunod na trak ay ${when}${group ? `, para sa ${group}` : ''}.`),
    nextFor: (when: string) => `Ang susunod nilang biyahe ay ${when}.`,
    noPurok: (b: string, p: string) => `Hindi ko makita ang ${p} sa inilathalang rotasyon para sa ${b}.`,
    noRation: (b: string) => `Walang inilathalang rotasyon ng trak ng tubig para sa ${b}.`,
    supplyToday: (b: string, wins: string[]) => (wins.length ? `Ngayon sa ${b}, may nakatakdang tubig mula ${listAnd(wins.map((w) => w.replace(' – ', ' hanggang ')), 'at')}.` : `Walang nakalistang oras ng suplay ngayon para sa ${b}.`),
    supplyDay: (d: string, wins: string[]) => `${d}: ${wins.length ? wins.map((w) => w.replace(' – ', ' hanggang ')).join(' at ') : 'wala'}.`,
    supplyWeek: 'Narito ang buong linggo.',
    noticeLine: (title: string, body: string) => `${title}. ${body}`,
    restoreNone: 'Wala pang inaanunsyong oras ng pagbabalik ng tubig.',
    restoreBy: (t: string) => `Ayon sa abiso, matatapos ang trabaho ${t}.`,
    statusOutage: (b: string) => `Naka-hold ang regular na oras ng suplay sa ${b} habang inaayos ang tubo, kaya umiikot ang mga trak ng tubig sa barangay.`,
    askMore: 'Mababasa ko ang buong rotasyon, ang mga biyahe ngayon, o ang isang purok o araw. Sabihin mo lang.',
    ifDry: 'Kung tuyo ang gripo mo at hindi ito ipinaliliwanag nito, sabihin ang i-report ang problema at maghahanda ako ng ulat.',
    report: {
      head: (ref: string, cat: string, b: string) => `Ulat ${ref}. ${cat}, sa ${b}.`,
      status: (s: string) => `Katayuan: ${s}.`,
      when: (t: string) => `Isinumite ${t}.`,
      said: (d: string) => `Isinulat mo: ${d}`,
      last: (n: string) => `Pinakahuling update: ${n}`,
      video: (has: boolean) => (has ? 'May nakalakip na video.' : 'Walang nakalakip na video.'),
      next: { received: 'Susunod na susuriin ito ng reviewer.', review: 'Maaaring humiling ng field check. Walang ipinangakong oras ng pagbisita.', field: 'Hiniling nang masuri ng crew. Wala pang kumpirmadong oras ng pagbisita.', resolved: 'Sarado na ang ulat na ito.', invalid: 'Isinara ito ng reviewer bilang hindi wasto. Nakasaad sa pinakabagong update kung bakit.' },
      many: (n: number) => `Mayroon kang ${n} ulat. Narito ang pinakahuli.`,
      others: (items: string[]) => `Ang iba mong ulat: ${items.join(' ')}`,
      brief: (cat: string, b: string, s: string, n: number) => `${n}. ${cat} sa ${b}, ${s}.`,
      none: 'Wala ka pang naisumiteng ulat.',
    },
    draftSaid: (cat: string, b: string) => `Naghanda ako ng draft na ulat${cat ? ` para sa ${cat}` : ''}${b ? ` malapit sa ${b}` : ''}, at ipinapakita ko ito sa screen. Sabihin mo ang gamitin ang kasalukuyan kong lokasyon, o piliin ang lugar sa mapa. Pagkatapos, mag-record ng limang-segundong video bilang patunay.`,
    locOk: (b: string, acc: number | undefined) => `Naitakda ang lokasyon mo sa ${b}, sa loob ng Iligan City${acc ? `, may katumpakan na mga ${acc} metro` : ''}. Susunod, mag-record ng limang-segundong video bilang patunay. Sabihin ang mag-record ng video kapag handa ka na.`,
    locAsk: 'Sabihin muna sa akin kung ano ang problema, halimbawa tagas o walang tubig, at saka ko gagamitin ang kasalukuyan mong lokasyon.',
    locFail: { denied: 'Hindi ko makuha ang lokasyon mo dahil naka-block ang access sa lokasyon. Maaari mo itong payagan para sa site na ito, o piliin ang lugar sa mapa.', timeout: 'Natagalan ang pagdating ng lokasyon mo. Subukan muli, o piliin ang lugar sa mapa.', unavailable: 'Hindi available ang lokasyon mo ngayon. Maaari mong piliin ang lugar sa mapa.', unsupported: 'Hindi maibabahagi ng device na ito ang lokasyon. Pakipili ang lugar sa mapa.', outside_city: 'Nasa labas ng Iligan City ang lokasyong iyon, kaya hindi ko magagamit. Pumili ng lugar sa loob ng lungsod sa mapa.', clarification_required: 'Malapit ka sa hangganan ng barangay, kaya pakikumpirma ang eksaktong lugar sa mapa.', other: 'Hindi ko magamit ang lokasyong iyon. Pakipili ang lugar sa mapa.' },
    videoOpen: 'Binubuksan ang camera. Lumayo nang ligtas at i-video ang problema sa loob ng limang segundo.',
    again: 'Sige, narito ulit.',
  },
  ceb: {
    and: 'ug', to: 'hangtod',
    intro: { full: (b: string) => `Ania ang tibuok rotasyon sa trak sa tubig para sa ${b}.`, today: (b: string, d: string) => `Ania ang mga biyahe sa trak sa tubig karon sa ${b}. Karon kay ${d}.`, tomorrow: (b: string, d: string) => `Ania ang mga biyahe sa trak sa tubig ugma sa ${b}. Ugma kay ${d}.`, day: (b: string, d: string) => `Ania ang mga biyahe sa trak sa tubig sa ${b} kada ${d}.`, purok: (b: string, p: string) => `Ania kung kanus-a moabot ang trak sa tubig sa ${p} sa ${b}.`, priority: (b: string) => `Ania ang priority refill para sa tigulang, PWD ug pamilya nga naay masuso sa ${b}.` },
    row: (days: string, group: string | undefined, times: string[], stops: string[] | undefined, note: string | undefined) =>
      `${days}${group ? `, ${group}` : ''}. Moabot ang trak ${times.length > 1 ? `kaduha: ${listAnd(times.map((x) => `gikan ${x.replace(' – ', ' hangtod ')}`), 'ug')}` : `gikan ${times[0].replace(' – ', ' hangtod ')}`}.${stops?.length ? ` Mga hunonganan: ${listAnd(stops, 'ug')}.` : ''}${note ? ` ${note}` : ''}`,
    noTrips: (b: string, d: string) => `Walay nakalista nga biyahe sa trak sa tubig sa ${b} sa ${d}.`,
    next: (when: string, group: string | undefined, live: boolean) => (live ? `Naay trak nga nagserbisyo karon${group ? `, para sa ${group}` : ''}.` : `Ang sunod nga trak kay ${when}${group ? `, para sa ${group}` : ''}.`),
    nextFor: (when: string) => `Ang sunod nilang biyahe kay ${when}.`,
    noPurok: (b: string, p: string) => `Wala nako makita ang ${p} sa gipatik nga rotasyon para sa ${b}.`,
    noRation: (b: string) => `Walay gipatik nga rotasyon sa trak sa tubig para sa ${b}.`,
    supplyToday: (b: string, wins: string[]) => (wins.length ? `Karon sa ${b}, naay gikatakdang tubig gikan ${listAnd(wins.map((w) => w.replace(' – ', ' hangtod ')), 'ug')}.` : `Walay nakalista nga oras sa suplay karon para sa ${b}.`),
    supplyDay: (d: string, wins: string[]) => `${d}: ${wins.length ? wins.map((w) => w.replace(' – ', ' hangtod ')).join(' ug ') : 'wala'}.`,
    supplyWeek: 'Ania ang tibuok semana.',
    noticeLine: (title: string, body: string) => `${title}. ${body}`,
    restoreNone: 'Wala pa’y gipahibalo nga oras kung kanus-a mobalik ang tubig.',
    restoreBy: (t: string) => `Sumala sa pahibalo, mahuman ang trabaho ${t}.`,
    statusOutage: (b: string) => `Naka-hold ang regular nga oras sa suplay sa ${b} samtang giayo ang tubo, busa nag-ilis ang mga trak sa tubig sa barangay.`,
    askMore: 'Mabasa nako ang tibuok rotasyon, ang mga biyahe karon, o usa ka purok o adlaw. Pangutana lang.',
    ifDry: 'Kung uga ang imong gripo ug dili kini gipasabot niini, ingna ang i-report ang problema ug mag-andam ko og report.',
    report: {
      head: (ref: string, cat: string, b: string) => `Report ${ref}. ${cat}, sa ${b}.`,
      status: (s: string) => `Kahimtang: ${s}.`,
      when: (t: string) => `Gisumiter ${t}.`,
      said: (d: string) => `Imong gisulat: ${d}`,
      last: (n: string) => `Pinakabag-ong update: ${n}`,
      video: (has: boolean) => (has ? 'Naay gilakip nga video.' : 'Walay gilakip nga video.'),
      next: { received: 'Sunod nga susihon kini sa reviewer.', review: 'Mahimong hangyoon ang field check. Walay gisaad nga oras sa pagbisita.', field: 'Gihangyo na ang crew nga mosusi. Wala pa’y kumpirmadong oras sa pagbisita.', resolved: 'Sirado na kining report.', invalid: 'Gisirado kini sa reviewer isip dili balido. Gisulti sa pinakabag-ong update kung ngano.' },
      many: (n: number) => `Naa kay ${n} ka report. Ania ang pinakabag-o.`,
      others: (items: string[]) => `Ang imong ubang report: ${items.join(' ')}`,
      brief: (cat: string, b: string, s: string, n: number) => `${n}. ${cat} sa ${b}, ${s}.`,
      none: 'Wala pa ka’y naisumiter nga report.',
    },
    draftSaid: (cat: string, b: string) => `Nag-andam ko og draft nga report${cat ? ` para sa ${cat}` : ''}${b ? ` duol sa ${b}` : ''}, ug gipakita nako kini sa screen. Ingna ang gamita ang akong karon nga lokasyon, o pilia ang lugar sa mapa. Human niana, mag-record og lima-ka-segundo nga video isip pamatuod.`,
    locOk: (b: string, acc: number | undefined) => `Natakda na ang imong lokasyon sa ${b}, sulod sa Iligan City${acc ? `, may katukma nga mga ${acc} ka metro` : ''}. Sunod, mag-record og lima-ka-segundo nga video isip pamatuod. Ingna ang mag-record og video kung andam na ka.`,
    locAsk: 'Isulti una kung unsa ang problema, pananglitan tagas o walay tubig, dayon gamiton nako ang imong karon nga lokasyon.',
    locFail: { denied: 'Wala nako makuha ang imong lokasyon tungod kay gi-block ang access sa lokasyon. Pwede nimo kining tugotan para niining site, o pilia ang lugar sa mapa.', timeout: 'Naglangan ang pag-abot sa imong lokasyon. Sulayi pag-usab, o pilia ang lugar sa mapa.', unavailable: 'Wala pa magamit ang imong lokasyon karon. Pwede nimo pilion ang lugar sa mapa.', unsupported: 'Dili makapaambit sa lokasyon kining device. Palihug pilia ang lugar sa mapa.', outside_city: 'Naa sa gawas sa Iligan City kana nga lokasyon, busa dili nako magamit. Pilia ang lugar sulod sa siyudad sa mapa.', clarification_required: 'Duol ka sa utlanan sa barangay, busa palihug kumpirmaha ang eksaktong lugar sa mapa.', other: 'Dili nako magamit kana nga lokasyon. Palihug pilia ang lugar sa mapa.' },
    videoOpen: 'Giablihan ang camera. Palayo nga luwas ug i-video ang problema sulod sa lima ka segundo.',
    again: 'Sige, ania usab.',
  },
} as const

export type Scripts = (typeof S)['en']
export const scripts = (lang: Lang): Scripts => S[lang] as unknown as Scripts

export interface RationOut { text: string; voice: string; memory: Memory }

/** Water truck answer for a barangay: today's trips, a day, a purok, the priority refill, or the whole rotation. */
export function rationAnswer(lang: Lang, psgc: string, t: string, now: number, mem?: Memory): RationOut | null {
  const rows = rationFor(psgc)
  const b = brgyName(psgc)
  const L = scripts(lang)
  if (!rows) return null
  const ask = parseAsk(t, now, mem)
  const dow = new Date(now).getDay()
  let pick: RationRow[] = rows
  let intro = L.intro.full(b)
  let missing = ''
  if (ask.priority && rows.some((r) => r.group === 'Priority refill')) { pick = rows.filter((r) => r.group === 'Priority refill'); intro = L.intro.priority(b) }
  else if (ask.scope === 'purok' && ask.puroks) {
    const label = (lang === 'en' ? 'Purok ' : 'Purok ') + (ask.puroks.length > 1 ? `${ask.puroks[0]} ${L.to} ${ask.puroks[ask.puroks.length - 1]}` : ask.puroks[0])
    pick = rows.filter((r) => ask.puroks!.some((p) => servesPurok(r, p)))
    intro = L.intro.purok(b, label)
    if (!pick.length) missing = L.noPurok(b, label)
  } else if (ask.scope === 'today' || ask.scope === 'tomorrow' || ask.scope === 'day') {
    const d = ask.day ?? dow
    pick = rows.filter((r) => r.dow.includes(d))
    const dn = dayName(lang, d)
    intro = ask.scope === 'today' ? L.intro.today(b, dn) : ask.scope === 'tomorrow' ? L.intro.tomorrow(b, dn) : L.intro.day(b, dn)
    if (!pick.length) missing = L.noTrips(b, dn)
  }
  const trip = nextRationTrip(psgc, now)
  const nextLine = (rowsForNext: RationRow[]) => {
    const mine = rowsForNext.length ? nextRationTripFor(psgc, now, rowsForNext) : trip
    return mine ? (mine.live ? L.next('', mine.row.group, true) : L.next(relDayTimeMid(mine.start, now).replace(/^Today, /, 'today at ').replace(/^Tomorrow, /, 'tomorrow at '), mine.row.group, false)) : ''
  }
  const body = missing || pick.map((r) => L.row(daysLong(r.days, lang), r.group, slotsText(r), r.stops ? [...r.stops] : undefined, r.note)).join(' ')
  const voice = [intro, body, missing ? nextLine([]) : nextLine(pick), L.askMore].filter(Boolean).join(' ')
  const text = missing ? missing : intro
  return { text, voice, memory: { purok: ask.puroks?.[0], day: ask.day, voice } }
}

export function nextRationTripFor(psgc: string, now: number, rows: RationRow[]) {
  const all = nextRationTrip(psgc, now)
  if (all && rows.includes(all.row)) return all
  let best: { row: RationRow; start: Date; end: Date; live: boolean } | null = null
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

/** Regular supply windows (barangays that have them): today, or the whole week. */
export function supplyAnswer(lang: Lang, psgc: string, t: string, now: number): { text: string; voice: string } | null {
  if (!hasSchedule(psgc)) return null
  const L = scripts(lang)
  const b = brgyName(psgc)
  const fmt = (d: Date) => windowsOn(psgc, d).map(([a, z]) => `${fmtTime(a)} – ${fmtTime(z)}`)
  const week = /\b(week|semana|linggo|7 days|seven days|full|whole|complete|lahat|tanan|buong)\b/.test(t)
  const s = serviceFor(psgc, now)
  const today = L.supplyToday(b, fmt(new Date(now)))
  const nextW = s.state === 'next' && s.next ? ` ${lang === 'en' ? `The next supply window starts ${relDayTimeMid(s.next[0], now)}.` : lang === 'fil' ? `Magsisimula ang susunod na oras ng suplay ${relDayTimeMid(s.next[0], now)}.` : `Magsugod ang sunod nga oras sa suplay ${relDayTimeMid(s.next[0], now)}.`}` : ''
  const days = week ? Array.from({ length: 7 }, (_, i) => { const d = new Date(now + i * 86400000); return L.supplyDay(dayName(lang, d.getDay()), fmt(d)) }).join(' ') : ''
  return { text: week ? L.supplyWeek : today, voice: [today, nextW.trim(), week ? `${L.supplyWeek} ${days}` : ''].filter(Boolean).join(' ') }
}

/** Notices for a barangay, read out: the first two in full, the rest by title. */
export function noticesVoice(lang: Lang, ids: string[]): string {
  const L = scripts(lang)
  const parts = ids.map((id, i) => {
    const a = annById(id)
    if (!a) return ''
    return i < 2 ? L.noticeLine(a.title[lang], a.body[lang]) : `${a.title[lang]}.`
  })
  return parts.filter(Boolean).join(' ')
}

/** Status of a barangay in one spoken answer: the active notice in full, restoration, the trucks and what to do. */
export function statusVoice(lang: Lang, psgc: string, now: number, t = 'today'): string {
  const L = scripts(lang)
  const b = brgyName(psgc)
  const s = serviceFor(psgc, now)
  if (!s.notice) return ''
  const n = s.notice
  const restore = n.restoreBy ? L.restoreBy(relDayTimeMid(n.restoreBy, now)) : L.restoreNone
  const trucks = supplyOutage(psgc) ? rationAnswer(lang, psgc, /\bpuroks?\b/.test(t) ? t : 'today', now) : null
  const todays = trucks ? trucks.voice.replace(L.askMore, '').trim() : ''
  // newer information first: the latest notice for the barangay that explains the situation
  const extra = noticesFor(psgc, ANNOUNCEMENTS).filter((a) => a.kind === 'info' && a.id !== n.id && phaseOf(a, now) !== 'ended').sort((x, y) => y.updatedAt.localeCompare(x.updatedAt))[0]
  return [L.noticeLine(n.title[lang], n.body[lang]), restore, supplyOutage(psgc) ? L.statusOutage(b) : '', todays, extra ? L.noticeLine(extra.title[lang], extra.body[lang]) : '', L.ifDry].filter(Boolean).join(' ')
}

const refWords = (ref: string) => ref.replace('HUT-', 'HUT ').split('').join(' ')
/** One report in full, with the others in brief when asked for all. */
export function reportVoice(lang: Lang, r: Report, now: number, others: Report[] = []): string {
  const L = scripts(lang)
  const last = r.events[r.events.length - 1]
  const hasVideo = !!r.evidence && r.evidence.kind !== 'none'
  const lines = [
    others.length ? L.report.many(others.length + 1) : '',
    L.report.head(refWords(r.ref), catLabel(r.category), r.location.barangayName),
    L.report.status(STATUS_LABEL[r.status]),
    L.report.when(fmtDayTime(r.submittedAt)),
    L.report.said(r.description),
    last?.note ? L.report.last(last.note) : '',
    L.report.video(hasVideo),
    L.report.next[r.status],
  ]
  if (others.length) lines.push(L.report.others(others.map((o, i) => L.report.brief(catLabel(o.category), o.location.barangayName, STATUS_LABEL[o.status], i + 2))))
  return lines.filter(Boolean).join(' ')
}

const DUP = {
  en: {
    notice: (b: string, title: string, body: string) => `There’s already a notice for ${b}: ${title}. ${body} A new report wouldn’t add anything, so I won’t create one. If your problem is different, like a burst pipe or dirty water, tell me and I’ll prepare that instead.`,
    mine: (ref: string, status: string) => `You already have an open report for this: ${ref}, status ${status}. I won’t create a duplicate. If it’s a different spot, tell me and choose the new location.`,
    community: (b: string, status: string) => `A neighbour in ${b} already reported the same problem nearby, and it is still open, status ${status}. I won’t create a duplicate. If yours is at a different spot, choose the new location.`,
  },
  fil: {
    notice: (b: string, title: string, body: string) => `May abiso na para sa ${b}: ${title}. ${body} Walang idadagdag ang bagong ulat, kaya hindi ako gagawa. Kung iba ang problema mo, tulad ng sumabog na tubo o maruming tubig, sabihin mo at iyon ang ihahanda ko.`,
    mine: (ref: string, status: string) => `Mayroon ka nang bukas na ulat para dito: ${ref}, katayuan ${status}. Hindi ako gagawa ng doble. Kung ibang lugar ito, sabihin mo at piliin ang bagong lokasyon.`,
    community: (b: string, status: string) => `May kapitbahay sa ${b} na nag-ulat na ng parehong problema sa malapit, at bukas pa ito, katayuan ${status}. Hindi ako gagawa ng doble. Kung nasa ibang lugar ang sa iyo, piliin ang bagong lokasyon.`,
  },
  ceb: {
    notice: (b: string, title: string, body: string) => `Naay pahibalo na para sa ${b}: ${title}. ${body} Walay madugang ang bag-ong report, busa dili ko maghimo. Kung lahi ang imong problema, sama sa buak nga tubo o hugaw nga tubig, isulti ug kana ang andamon nako.`,
    mine: (ref: string, status: string) => `Naa na kay bukas nga report bahin dinhi: ${ref}, kahimtang ${status}. Dili ko maghimo og doble. Kung lahi nga lugar kini, isulti ug pilia ang bag-ong lokasyon.`,
    community: (b: string, status: string) => `Naay silingan sa ${b} nga nag-report na sa parehas nga problema duol, ug bukas pa kini, kahimtang ${status}. Dili ko maghimo og doble. Kung lahi ang lugar sa imo, pilia ang bag-ong lokasyon.`,
  },
} as const
const DRAFTV = {
  en: {
    none: 'You have no draft yet. Say “create me a report” and tell me the problem, and I’ll start one.',
    head: 'Here is your draft. It is not submitted.',
    problem: (c: string) => `The problem is ${c}.`, noProblem: 'The problem type is not chosen yet.',
    detail: (d: string) => `The details say: ${d}.`, noDetail: 'There are no details yet.',
    loc: (b: string, gps: boolean) => `The location is confirmed in ${b}${gps ? ' by GPS' : ''}.`, sugg: (b: string) => `The location is not confirmed yet; the map will open at ${b}.`, noLoc: 'The location is not set yet.',
    vid: { yes: 'A video is attached.', skip: 'You are continuing without a video.', no: 'No video is added yet.' },
    todo: (x: string[]) => `Still to do: ${x.join(', ')}.`, done: 'Everything needed is filled in. You can review and submit.',
    steps: { problem: 'choose the type of problem', detail: 'add details', loc: 'confirm the location', vid: 'add a video or say why not' },
  },
  fil: {
    none: 'Wala ka pang draft. Sabihin mong “gumawa ka ng ulat” at ang problema, at sisimulan ko.',
    head: 'Narito ang draft mo. Hindi pa ito naisusumite.',
    problem: (c: string) => `Ang problema ay ${c}.`, noProblem: 'Wala pang napiling uri ng problema.',
    detail: (d: string) => `Ang mga detalye: ${d}.`, noDetail: 'Wala pang detalye.',
    loc: (b: string, gps: boolean) => `Kumpirmado ang lokasyon sa ${b}${gps ? ' gamit ang GPS' : ''}.`, sugg: (b: string) => `Hindi pa kumpirmado ang lokasyon; bubuksan ang mapa sa ${b}.`, noLoc: 'Wala pang lokasyon.',
    vid: { yes: 'May nakalakip na video.', skip: 'Magpapatuloy ka nang walang video.', no: 'Wala pang video.' },
    todo: (x: string[]) => `Kulang pa: ${x.join(', ')}.`, done: 'Kumpleto na ang kailangan. Maaari mo nang suriin at isumite.',
    steps: { problem: 'pumili ng uri ng problema', detail: 'magdagdag ng detalye', loc: 'kumpirmahin ang lokasyon', vid: 'magdagdag ng video o sabihin kung bakit wala' },
  },
  ceb: {
    none: 'Wala pa kay draft. Isulti ang “himoi ko og report” ug ang problema, ug sugdan nako.',
    head: 'Ania ang imong draft. Wala pa kini gisumiter.',
    problem: (c: string) => `Ang problema kay ${c}.`, noProblem: 'Wala pa napili ang matang sa problema.',
    detail: (d: string) => `Ang mga detalye: ${d}.`, noDetail: 'Wala pay detalye.',
    loc: (b: string, gps: boolean) => `Kumpirmado ang lokasyon sa ${b}${gps ? ' gamit ang GPS' : ''}.`, sugg: (b: string) => `Wala pa makumpirma ang lokasyon; ablihan ang mapa sa ${b}.`, noLoc: 'Wala pay lokasyon.',
    vid: { yes: 'Naay gilakip nga video.', skip: 'Magpadayon ka nga walay video.', no: 'Wala pay video.' },
    todo: (x: string[]) => `Kulang pa: ${x.join(', ')}.`, done: 'Kompleto na ang gikinahanglan. Pwede na nimo susihon ug isumiter.',
    steps: { problem: 'pilia ang matang sa problema', detail: 'dugangi og detalye', loc: 'kumpirmaha ang lokasyon', vid: 'dugangi og video o isulti kung nganong wala' },
  },
} as const
/** Reads the open report draft aloud: what is filled in and what is still missing. */
export function draftVoice(lang: Lang, d: ReportDraft | undefined): string {
  const L = DRAFTV[lang]
  if (!d || !(d.category || d.description || d.location || d.suggestedBarangay || d.evidence || d.from === 'chat')) return L.none
  const todo: string[] = []
  const parts: string[] = [L.head]
  parts.push(d.category ? L.problem(catLabel(d.category)) : L.noProblem); if (!d.category) todo.push(L.steps.problem)
  parts.push(d.description.trim() ? L.detail(d.description.trim()) : L.noDetail); if (!d.description.trim()) todo.push(L.steps.detail)
  if (d.location) parts.push(L.loc(d.location.barangayName, d.location.method === 'gps'))
  else { parts.push(d.suggestedBarangay ? L.sugg(brgyName(d.suggestedBarangay)) : L.noLoc); todo.push(L.steps.loc) }
  const ev = d.evidence
  if (ev?.confirmed) parts.push(ev.kind === 'none' ? L.vid.skip : L.vid.yes)
  else { parts.push(L.vid.no); todo.push(L.steps.vid) }
  parts.push(todo.length ? L.todo(todo) : L.done)
  return parts.join(' ')
}

const DUPQ = {
  en: {
    none: (b: string, c: string) => `I can’t see an open ${c} report or a notice for ${b} that matches. If you’re affected, go ahead and report it.`,
    mine: (n: number, c: string, ref: string, st: string) => `You already have ${n === 1 ? 'an open' : n + ' open'} ${c} report: ${ref}, status ${st}.`,
    comm: (n: number, c: string, b: string) => `${n === 1 ? 'A neighbour has' : n + ' neighbours have'} reported ${c} in ${b} that ${n === 1 ? 'is' : 'are'} still open.`,
    spot: 'If yours is at the same spot, it would count as a duplicate. Pin the exact place and I’ll check it for you.',
    area: 'A new report for the same area would be a duplicate.',
  },
  fil: {
    none: (b: string, c: string) => `Wala akong nakikitang bukas na ulat na ${c} o abiso para sa ${b} na tugma. Kung apektado ka, maaari kang mag-ulat.`,
    mine: (n: number, c: string, ref: string, st: string) => `Mayroon ka nang ${n === 1 ? 'bukas na' : n + ' bukas na'} ulat na ${c}: ${ref}, katayuan ${st}.`,
    comm: (n: number, c: string, b: string) => `May ${n === 1 ? 'kapitbahay' : n + ' kapitbahay'} na nag-ulat ng ${c} sa ${b} na bukas pa.`,
    spot: 'Kung nasa parehong lugar ang sa iyo, doble ito. I-pin ang eksaktong lugar at susuriin ko.',
    area: 'Magiging doble ang bagong ulat para sa parehong lugar.',
  },
  ceb: {
    none: (b: string, c: string) => `Wala koy makita nga bukas nga report nga ${c} o pahibalo para sa ${b} nga motakdo. Kung apektado ka, pwede ka mag-report.`,
    mine: (n: number, c: string, ref: string, st: string) => `Naa na kay ${n === 1 ? 'bukas nga' : n + ' ka bukas nga'} report nga ${c}: ${ref}, kahimtang ${st}.`,
    comm: (n: number, c: string, b: string) => `Naay ${n === 1 ? 'silingan' : n + ' ka silingan'} nga nag-report og ${c} sa ${b} nga bukas pa.`,
    spot: 'Kung parehas ang lugar sa imo, doble kini. I-pin ang eksaktong lugar ug susihon nako.',
    area: 'Doble ang bag-ong report para sa parehas nga lugar.',
  },
} as const
/** "Has anyone reported this?": notices, your own open reports and neighbours' open reports for one barangay. */
export function dupAnswer(lang: Lang, psgc: string, category: Category | undefined, o: { mine: Report[]; community: PublicReport[]; now: number }, areaDup: Duplicate | null): string {
  const b = brgyName(psgc), L = DUPQ[lang], c = category ? catLabel(category).toLowerCase() : ''
  if (areaDup?.kind === 'notice') return dupVoice(lang, areaDup, b)
  const open = openReportsIn(psgc, category, o)
  const parts: string[] = []
  if (open.mine.length) { const r = open.mine[0]; parts.push(L.mine(open.mine.length, c || catLabel(r.category).toLowerCase(), r.ref.replace('HUT-', 'HUT '), STATUS_LABEL[r.status])) }
  if (open.community.length) parts.push(L.comm(open.community.length, c || (open.community.length === 1 ? catLabel(open.community[0].category).toLowerCase() : 'problems'), b))
  if (!parts.length) return L.none(b, c || (lang === 'en' ? 'water' : 'tubig'))
  parts.push(category && AREA_WIDE.has(category) ? L.area : L.spot)
  return parts.join(' ')
}

/** What HUTTIE says when a report would only repeat a notice or an open report. */
export function dupVoice(lang: Lang, d: Duplicate, barangay: string): string {
  const L = DUP[lang]
  return d.kind === 'notice' ? L.notice(barangay, d.notice.title[lang], d.notice.body[lang])
    : d.kind === 'mine' ? L.mine(d.report.ref.replace('HUT-', 'HUT '), STATUS_LABEL[d.report.status])
    : L.community(barangay, STATUS_LABEL[d.report.status])
}
