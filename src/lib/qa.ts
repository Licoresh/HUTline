import type { Lang, Report } from '../types'
import { ANNOUNCEMENTS, BARANGAYS, STATUS_LABEL, annById, brgyName, catLabel, noticesFor, phaseOf, rationFor, serviceFor, supplyOutage, windowsOn, type RationRow } from '../data/sample'
import { fmtDayTime, fmtDuration, fmtTime, relDayTimeMid } from './time'
import type { Attr, Slots } from './understand'
import { dayName, daysLong, listAnd, nextRationTripFor, rationAnswer, reportVoice, scripts, servesPurok, slotsText, type Memory } from './script'

/** Specific answers: they say exactly what was asked (a time, a place, which purok, yes or no, how many, why, how long, what to do). */
export interface QA { text: string; voice: string; memory: Memory; chips: string[]; topic: 'ration' | 'status' | 'notices' | 'report' | 'schedule' }

const Q = {
  en: {
    today: 'Today', tomorrow: 'Tomorrow', from: 'from', to: 'to', and: 'and',
    who: (dl: string, g: string) => `${dl}, the water trucks serve ${g}.`,
    whoNone: (dl: string) => `No water truck trips are listed for ${dl}.`,
    timeFor: (label: string, days: string, times: string) => `For ${label}, trucks come ${days}, ${times}.`,
    timeDay: (dl: string, g: string, times: string) => `${dl}, trucks come ${times}, serving ${g}.`,
    stops: (label: string, stops: string) => `For ${label}, the stops are ${stops}.`,
    next: (label: string, when: string, left: string) => `The next truck${label ? ` for ${label}` : ''} comes ${when}${left ? `, in ${left}` : ''}.`,
    yes: 'Yes.', noTruck: (label: string, dl: string) => `No, there is no truck${label ? ` for ${label}` : ''}${dl ? ` on ${dl}` : ''}.`,
    count: (dl: string, n: number, list: string) => `${dl}, there ${n === 1 ? 'is one truck trip' : `are ${n} truck trips`}: ${list}.`,
    ask: 'Which purok are you in? Tell me and I’ll narrow it down.',
    saved: (label: string) => `Got it, I’ll remember ${label} for this chat.`,
    priorityOnly: 'Seniors, people with disabilities and families with infants also have a priority lane in the first 30 minutes of every trip.',
    why: { none: 'I don’t have a published notice that explains that for your barangay.' },
    dur: { restoreNone: 'No restoration time has been announced.', latest: 'Latest update:', next: (title: string, when: string) => `Next on the schedule: ${title}, ${when}.`, trucks: 'Until then, water trucks serve the barangay on a rotation.' },
    tips: ['Bring clean, covered containers. Trucks fill containers at the stop only.', 'Arrive a little early. Trips end at the posted time even if the queue is still long.', 'Seniors, people with disabilities and families with infants have a priority lane in the first 30 minutes.', 'If the truck for your purok does not come, say report the issue and I’ll prepare a report.'],
    tipsIntro: 'Here is what you can do.',
    notice: { when: (a: string, b: string) => `It starts ${a}${b ? ` and ${b}` : ''}.`, noEnd: 'No end time has been announced.', ends: (t: string) => `it ends ${t}`, where: (names: string) => `It applies to ${names}.`, which: (n: number) => `I have ${n} notices. `, first: 'the first one', none: 'I don’t have that notice.' },
    report: { status: (s: string, next: string) => `Its status is ${s}. ${next}`, submitted: (t: string) => `You submitted it ${t}.`, latest: (note: string, t: string) => `The latest update, ${t}: ${note}`, video: (has: boolean) => (has ? 'Yes, a video is attached.' : 'No video is attached.'), none: 'I can’t find that report.', which: (n: number) => `You have ${n} reports.` },
    chips: {
      ration: ['Where are the stops?', 'What about tomorrow?', 'Next truck?', 'Full schedule'],
      status: ['Where are the trucks?', 'How long will it last?', 'What should I do?'],
      notices: ['Read the first one', 'What about the second one?'],
      report: ['What’s the latest update?', 'Is a video attached?', 'Read all my reports'],
    },
  },
  fil: {
    today: 'Ngayon', tomorrow: 'Bukas', from: 'mula', to: 'hanggang', and: 'at',
    who: (dl: string, g: string) => `${dl}, ang mga trak ng tubig ay naglilingkod sa ${g}.`,
    whoNone: (dl: string) => `Walang nakalistang biyahe ng trak ng tubig sa ${dl}.`,
    timeFor: (label: string, days: string, times: string) => `Para sa ${label}, dumarating ang trak ${days}, ${times}.`,
    timeDay: (dl: string, g: string, times: string) => `${dl}, dumarating ang trak ${times}, para sa ${g}.`,
    stops: (label: string, stops: string) => `Para sa ${label}, ang mga hintuan ay ${stops}.`,
    next: (label: string, when: string, left: string) => `Ang susunod na trak${label ? ` para sa ${label}` : ''} ay ${when}${left ? `, sa loob ng ${left}` : ''}.`,
    yes: 'Oo.', noTruck: (label: string, dl: string) => `Wala, walang trak${label ? ` para sa ${label}` : ''}${dl ? ` sa ${dl}` : ''}.`,
    count: (dl: string, n: number, list: string) => `${dl}, may ${n} biyahe ng trak: ${list}.`,
    ask: 'Anong purok ka? Sabihin mo at paliliitin ko ang sagot.',
    saved: (label: string) => `Sige, tatandaan ko ang ${label} sa usapang ito.`,
    priorityOnly: 'May priority lane din ang nakatatanda, may kapansanan at pamilyang may sanggol sa unang 30 minuto ng bawat biyahe.',
    why: { none: 'Wala akong inilathalang abiso na nagpapaliwanag niyan para sa barangay mo.' },
    dur: { restoreNone: 'Wala pang inaanunsyong oras ng pagbabalik ng tubig.', latest: 'Pinakahuling update:', next: (title: string, when: string) => `Susunod sa iskedyul: ${title}, ${when}.`, trucks: 'Hanggang noon, umiikot ang mga trak ng tubig sa barangay.' },
    tips: ['Magdala ng malinis at may takip na lalagyan. Sa hintuan lang pinupunan ng trak ang mga lalagyan.', 'Dumating nang medyo maaga. Natatapos ang biyahe sa nakasaad na oras kahit mahaba pa ang pila.', 'May priority lane ang nakatatanda, may kapansanan at pamilyang may sanggol sa unang 30 minuto.', 'Kung hindi dumating ang trak para sa purok mo, sabihin ang i-report ang problema at maghahanda ako ng ulat.'],
    tipsIntro: 'Narito ang magagawa mo.',
    notice: { when: (a: string, b: string) => `Magsisimula ito ${a}${b ? ` at ${b}` : ''}.`, noEnd: 'Wala pang inaanunsyong oras ng pagtatapos.', ends: (t: string) => `matatapos ito ${t}`, where: (names: string) => `Para ito sa ${names}.`, which: (n: number) => `May ${n} akong abiso. `, first: 'ang una', none: 'Wala akong ganoong abiso.' },
    report: { status: (s: string, next: string) => `Ang katayuan nito ay ${s}. ${next}`, submitted: (t: string) => `Isinumite mo ito ${t}.`, latest: (note: string, t: string) => `Ang pinakahuling update, ${t}: ${note}`, video: (has: boolean) => (has ? 'Oo, may nakalakip na video.' : 'Walang nakalakip na video.'), none: 'Hindi ko makita ang ulat na iyon.', which: (n: number) => `Mayroon kang ${n} ulat.` },
    chips: {
      ration: ['Saan ang mga hintuan?', 'Paano bukas?', 'Susunod na trak?', 'Buong iskedyul'],
      status: ['Nasaan ang mga trak?', 'Gaano katagal ito?', 'Ano ang gagawin ko?'],
      notices: ['Basahin ang una', 'Ano ang pangalawa?'],
      report: ['Ano ang pinakahuling update?', 'May video ba?', 'Basahin lahat ng ulat ko'],
    },
  },
  ceb: {
    today: 'Karon', tomorrow: 'Ugma', from: 'gikan', to: 'hangtod', and: 'ug',
    who: (dl: string, g: string) => `${dl}, ang mga trak sa tubig nagserbisyo sa ${g}.`,
    whoNone: (dl: string) => `Walay nakalista nga biyahe sa trak sa tubig sa ${dl}.`,
    timeFor: (label: string, days: string, times: string) => `Para sa ${label}, moabot ang trak ${days}, ${times}.`,
    timeDay: (dl: string, g: string, times: string) => `${dl}, moabot ang trak ${times}, para sa ${g}.`,
    stops: (label: string, stops: string) => `Para sa ${label}, ang mga hunonganan kay ${stops}.`,
    next: (label: string, when: string, left: string) => `Ang sunod nga trak${label ? ` para sa ${label}` : ''} kay ${when}${left ? `, human sa ${left}` : ''}.`,
    yes: 'Oo.', noTruck: (label: string, dl: string) => `Wala, walay trak${label ? ` para sa ${label}` : ''}${dl ? ` sa ${dl}` : ''}.`,
    count: (dl: string, n: number, list: string) => `${dl}, naay ${n} ka biyahe sa trak: ${list}.`,
    ask: 'Unsang purok ka? Isulti ug paliitan nako ang tubag.',
    saved: (label: string) => `Sige, hinumdoman nako ang ${label} niining panag-istorya.`,
    priorityOnly: 'Naay priority lane usab ang tigulang, PWD ug pamilya nga naay masuso sa unang 30 ka minuto sa matag biyahe.',
    why: { none: 'Wala koy gipatik nga pahibalo nga nagpasabot niana para sa imong barangay.' },
    dur: { restoreNone: 'Wala pa’y gipahibalo nga oras kung kanus-a mobalik ang tubig.', latest: 'Pinakabag-ong update:', next: (title: string, when: string) => `Sunod sa iskedyul: ${title}, ${when}.`, trucks: 'Hangtod niana, nag-ilis ang mga trak sa tubig sa barangay.' },
    tips: ['Dad-a ang limpyo ug adunay taklob nga sudlanan. Sa hunonganan ra pun-on sa trak ang mga sudlanan.', 'Mag-una og abot gamay. Mahuman ang biyahe sa gisaad nga oras bisan taas pa ang pila.', 'Naay priority lane ang tigulang, PWD ug pamilya nga naay masuso sa unang 30 ka minuto.', 'Kung dili moabot ang trak para sa imong purok, ingna ang i-report ang problema ug mag-andam ko og report.'],
    tipsIntro: 'Ania ang imong mahimo.',
    notice: { when: (a: string, b: string) => `Magsugod kini ${a}${b ? ` ug ${b}` : ''}.`, noEnd: 'Wala pa’y gipahibalo nga oras sa pagtapos.', ends: (t: string) => `mahuman kini ${t}`, where: (names: string) => `Para kini sa ${names}.`, which: (n: number) => `Naa koy ${n} ka pahibalo. `, first: 'ang una', none: 'Wala koy ingon niana nga pahibalo.' },
    report: { status: (s: string, next: string) => `Ang kahimtang niini kay ${s}. ${next}`, submitted: (t: string) => `Gisumiter nimo kini ${t}.`, latest: (note: string, t: string) => `Ang pinakabag-ong update, ${t}: ${note}`, video: (has: boolean) => (has ? 'Oo, naay gilakip nga video.' : 'Walay gilakip nga video.'), none: 'Wala nako makita kanang report.', which: (n: number) => `Naa kay ${n} ka report.` },
    chips: {
      ration: ['Asa ang mga hunonganan?', 'Unsa ugma?', 'Sunod nga trak?', 'Tibuok iskedyul'],
      status: ['Asa ang mga trak?', 'Hangtod kanus-a kini?', 'Unsay buhaton nako?'],
      notices: ['Basaha ang una', 'Unsa ang ikaduha?'],
      report: ['Unsa ang pinakabag-ong update?', 'Naay video?', 'Basaha ang tanan nakong report'],
    },
  },
} as const

export const purokChips = (lang: Lang) => [1, 2, 3, 4, 5, 6, 7].map((n) => (lang === 'en' ? `Purok ${n}` : `Purok ${n}`))
const purokLabel = (p: number[]) => (p.length > 1 ? `Puroks ${p[0]} to ${p[p.length - 1]}` : `Purok ${p[0]}`)
const times = (L: (typeof Q)[Lang], r: { slots: [number, number][] }) => {
  const hm = (m: number) => { const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${String(mm).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}` }
  return listAnd(r.slots.map(([a, b]) => `${L.from} ${hm(a)} ${L.to} ${hm(b)}`), L.and)
}
const dlOf = (lang: Lang, s: Slots) => {
  const L = Q[lang]
  return s.dayWord === 'tomorrow' && s.day !== undefined ? `${L.tomorrow}, ${dayName(lang, s.day)}` : s.dayWord === 'today' && s.day !== undefined ? `${L.today}, ${dayName(lang, s.day)}` : s.day !== undefined ? dayName(lang, s.day) : ''
}

/** Water truck questions: which purok, which day, what time, where, next, yes/no, how many. Asks for the purok when it matters. */
export function rationQA(lang: Lang, psgc: string, s: Slots, now: number, mem: Memory): QA | null {
  const rows = rationFor(psgc)
  if (!rows) return null
  const L = Q[lang]
  const dow = new Date(now).getDay()
  const known = s.puroks ?? (s.setPurok ? [s.setPurok] : s.myPurok && mem.myPurok ? [mem.myPurok] : undefined)
  const chips = (hasPurok: boolean) => (hasPurok ? [...L.chips.ration] : [...purokChips(lang), L.chips.ration[3]])
  const base = { topic: 'ration' as const }
  const keepMem: Memory = { purok: known?.[0], day: s.day, dayWord: s.dayWord, period: s.period, myPurok: s.setPurok ?? mem.myPurok }
  const saved = s.setPurok ? ` ${L.saved(purokLabel([s.setPurok]))}` : ''

  // "my purok" but we were never told it: ask
  if (s.myPurok && !known) return { ...base, text: L.ask, voice: L.ask, memory: { ...keepMem, expect: 'purok' }, chips: chips(false) }
  // the whole rotation: asked for outright, or no purok, day or specific question was given
  if (!known && s.day === undefined && !s.priority && (s.all || !s.attr || s.dayWord === 'week')) {
    const full = rationAnswer(lang, psgc, 'full', now)
    return full ? { ...base, text: full.text, voice: full.voice, memory: { ...keepMem, voice: full.voice }, chips: chips(false) } : null
  }
  const attr: Attr = s.attr ?? (known || s.day !== undefined ? 'time' : 'time')
  // day to talk about when none was given
  const day = s.day ?? (known ? undefined : dow)
  const dl = day !== undefined ? (s.day !== undefined ? dlOf(lang, s) : `${L.today}, ${dayName(lang, dow)}`) : ''
  let pick = s.priority ? rows.filter((r) => r.group === 'Priority refill') : rows
  if (known) pick = pick.filter((r) => known.some((p) => servesPurok(r, p)))
  if (day !== undefined) pick = pick.filter((r) => r.dow.includes(day))
  const keep = (a: number) => !s.period || (s.period === 'morning' ? a < 720 : s.period === 'afternoon' ? a >= 720 && a < 1080 : a >= 1080)
  const withSlots = pick.map((r) => ({ ...r, slots: r.slots.filter(([a]) => keep(a)) })).filter((r) => r.slots.length)
  const label = known ? purokLabel(known) : ''
  const trip = nextRationTripFor(psgc, now, known ? rows.filter((r) => known.some((p) => servesPurok(r, p))) : rows)
  const nextWhen = trip && !trip.live ? relDayTimeMid(trip.start, now) : ''
  const nextSentence = trip ? (trip.live ? (lang === 'en' ? 'A truck is serving now.' : lang === 'fil' ? 'May trak na naglilingkod ngayon.' : 'Naay trak nga nagserbisyo karon.') : L.next(label, nextWhen, fmtDuration(trip.start.getTime() - now))) : ''
  let ans = ''
  let askPurok = false

  if (attr === 'next') {
    ans = nextSentence
    askPurok = !known
  } else if (!withSlots.length) {
    ans = [L.noTruck(label, dl), nextSentence].filter(Boolean).join(' ')
    askPurok = !known && attr !== 'who'
  } else if (attr === 'who') {
    ans = L.who(dl || L.today, listAnd(withSlots.map((r) => r.group ?? r.days), L.and))
  } else if (attr === 'where') {
    const withStops = withSlots.filter((r) => r.stops?.length)
    ans = withStops.length ? withStops.map((r) => L.stops(label || r.group || '', listAnd([...(r.stops ?? [])], L.and))).join(' ') : L.whoNone(dl || L.today)
    askPurok = !known && withStops.length > 0
  } else if (attr === 'count') {
    const n = withSlots.reduce((c, r) => c + r.slots.length, 0)
    ans = L.count(dl || L.today, n, withSlots.map((r) => `${r.group ?? ''} ${times(L, r)}`.trim()).join('; '))
    askPurok = !known
  } else if (attr === 'yesno') {
    askPurok = !known
    ans = `${L.yes} ${known ? L.timeFor(label, daysLong(withSlots[0].days, lang), times(L, withSlots[0])) : L.timeDay(dl || L.today, listAnd(withSlots.map((r) => r.group ?? r.days), L.and), times(L, withSlots[0]))}`
  } else {
    // time
    ans = known
      ? withSlots.map((r) => L.timeFor(label, daysLong(r.days, lang), times(L, r))).join(' ')
      : withSlots.map((r) => L.timeDay(dl || L.today, r.group ?? r.days, times(L, r))).join(' ')
    askPurok = !known
  }
  if (s.priority && withSlots.length) ans += ` ${L.priorityOnly}`
  const voice = [ans, nextSentence && attr !== 'next' && withSlots.length ? nextSentence : '', askPurok ? L.ask : '', saved.trim()].filter(Boolean).join(' ')
  const text = [ans, saved.trim()].filter(Boolean).join(' ')
  return { ...base, text, voice, memory: { ...keepMem, expect: askPurok ? 'purok' : undefined, voice }, chips: chips(!!known) }
}

/** Why / how long / what to do, for a barangay with an active notice. */
export function statusQA(lang: Lang, psgc: string, attr: Attr | undefined, now: number): QA | null {
  const L = Q[lang]
  const sc = scripts(lang)
  const s = serviceFor(psgc, now)
  const chips = [...L.chips.status]
  const info = noticesFor(psgc).filter((a) => a.kind === 'info' && phaseOf(a, now) !== 'ended' && a.id !== s.notice?.id).sort((x, y) => y.updatedAt.localeCompare(x.updatedAt))
  if (!s.notice) return attr === 'why' ? { topic: 'status', text: L.why.none, voice: L.why.none, memory: {}, chips: [] } : null
  const n = s.notice
  const repair = info.find((a) => /update|pag-?ayo|pagkukumpuni|repair/i.test(a.title[lang]) || a.id === 'WA-26-1149')
  const outage = !!supplyOutage(psgc)
  let voice = ''
  if (attr === 'why') voice = [sc.noticeLine(n.title[lang], n.body[lang]), repair ? sc.noticeLine(repair.title[lang], repair.body[lang]) : ''].filter(Boolean).join(' ')
  else if (attr === 'duration') {
    const up = s.upcoming
    voice = [n.restoreBy ? sc.restoreBy(relDayTimeMid(n.restoreBy, now)) : L.dur.restoreNone, repair ? `${L.dur.latest} ${repair.body[lang]}` : '', up ? L.dur.next(up.title[lang], relDayTimeMid(up.startsAt, now)) : '', outage ? L.dur.trucks : ''].filter(Boolean).join(' ')
  } else {
    const t = outage ? rationAnswer(lang, psgc, 'today', now) : null
    const today = t ? t.voice.replace(sc.askMore, '').trim() : ''
    voice = [L.tipsIntro, ...L.tips, today].filter(Boolean).join(' ')
  }
  return { topic: 'status', text: voice.split('. ')[0] + '.', voice, memory: { noticeId: n.id, voice }, chips }
}

/** Questions about a notice (or the one picked from a list): when, where, why. */
export function noticeQA(lang: Lang, ids: string[], s: Slots, mem: Memory, now: number): QA | null {
  const L = Q[lang]
  const sc = scripts(lang)
  const idx = s.ordinal === undefined ? (mem.noticeId ? ids.indexOf(mem.noticeId) : 0) : s.ordinal < 0 ? ids.length - 1 : s.ordinal
  const a = annById(ids[idx] ?? '')
  if (!a) return { topic: 'notices', text: L.notice.none, voice: L.notice.none, memory: {}, chips: [] }
  const start = relDayTimeMid(a.startsAt, now)
  const end = a.endsAt ? relDayTimeMid(a.endsAt, now) : ''
  let voice: string
  if (s.attr === 'time' || s.attr === 'duration' || s.attr === 'next') voice = `${a.title[lang]}. ${L.notice.when(start, end ? L.notice.ends(end) : L.notice.noEnd)}`
  else if (s.attr === 'where' || s.attr === 'who') voice = `${a.title[lang]}. ${L.notice.where(listAnd(a.areas.map((p) => brgyName(p)), L.and))}`
  else voice = sc.noticeLine(a.title[lang], a.body[lang])
  return { topic: 'notices', text: a.title[lang], voice, memory: { noticeId: a.id, voice, list: { kind: 'notice', ids } }, chips: [...L.chips.notices] }
}

/** Questions about a report: status, when it was sent, the latest update, the video. */
export function reportQA(lang: Lang, reports: Report[], s: Slots, mem: Memory, now: number): QA | null {
  const L = Q[lang]
  const sorted = [...reports].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
  if (!sorted.length) return null
  const r = (s.ordinal !== undefined ? sorted[s.ordinal < 0 ? sorted.length - 1 : s.ordinal] : sorted.find((x) => x.ref === mem.ref)) ?? sorted[0]
  const sc = scripts(lang)
  const last = r.events[r.events.length - 1]
  const hasVideo = !!r.evidence && r.evidence.kind !== 'none'
  const head = `${catLabel(r.category)}, ${r.location.barangayName}.`
  let voice: string
  if (s.attr === 'status') voice = `${head} ${L.report.status(STATUS_LABEL[r.status], sc.report.next[r.status])}`
  else if (s.attr === 'submitted' || s.attr === 'time') voice = `${head} ${L.report.submitted(fmtDayTime(r.submittedAt))}`
  else if (s.attr === 'latest') voice = `${head} ${L.report.latest(last?.note ?? '', fmtDayTime(last?.at ?? r.submittedAt))}`
  else if (s.attr === 'video') voice = `${head} ${L.report.video(hasVideo)}`
  else voice = reportVoice(lang, r, now, s.all ? sorted.filter((x) => x.ref !== r.ref) : [])
  return { topic: 'report', text: head, voice, memory: { ref: r.ref, voice, list: { kind: 'report', ids: sorted.map((x) => x.ref) } }, chips: [...L.chips.report] }
}

/** Regular supply windows (barangays that have them) for a given day or part of the day. */
export function supplyQA(lang: Lang, psgc: string, s: Slots, now: number): QA | null {
  const sc = scripts(lang)
  if (s.day === undefined && !s.period) return null
  const L = Q[lang]
  const d = new Date(now + (((s.day ?? new Date(now).getDay()) - new Date(now).getDay() + 7) % 7) * 86400000)
  const keep = (a: Date) => !s.period || (s.period === 'morning' ? a.getHours() < 12 : s.period === 'afternoon' ? a.getHours() >= 12 && a.getHours() < 18 : a.getHours() >= 18)
  const wins = windowsOn(psgc, d).filter(([a]) => keep(a)).map(([a, b]) => `${fmtTime(a)} – ${fmtTime(b)}`)
  const dl = dlOf(lang, { ...s, day: s.day ?? d.getDay() }) || dayName(lang, d.getDay())
  const voice = wins.length ? `${dl}: ${wins.map((w) => w.replace(' – ', ` ${L.to} `)).join(` ${L.and} `)}.` : sc.supplyDay(dl, [])
  return { topic: 'schedule', text: voice, voice, memory: { day: d.getDay(), dayWord: s.dayWord, voice }, chips: [] }
}

/* ---- grounded FAQ: answers from what HUTline actually publishes or does, nothing invented ---- */
interface Faq { rx: RegExp; a: Record<Lang, string> }
const FAQS: Faq[] = [
  { rx: /\b(who can see|sino ang (makakakita|nakakakita)|kinsa ang (makakita|nakakita)|is (my )?(video|report|location) (private|safe|public)|private ba|privacy)\b/, a: {
    en: 'Only you and authorized reviewers can see your report, its location and its video. They are never shown publicly. HUTline does not analyse the video or decide the cause.',
    fil: 'Ikaw lang at ang mga awtorisadong reviewer ang makakakita ng ulat, lokasyon at video mo. Hindi ito ipinapakita sa publiko. Hindi sinusuri ng HUTline ang video o tinutukoy ang sanhi.',
    ceb: 'Ikaw ra ug ang mga awtorisadong reviewer ang makakita sa imong report, lokasyon ug video. Dili kini ipakita sa publiko. Dili susihon sa HUTline ang video o mohukom sa hinungdan.' } },
  { rx: /\b(how long (until|before|will) (they|a crew|someone)|when will (they|a crew|someone) (come|visit|fix)|gaano katagal bago|kailan sila (darating|pupunta)|kanus a sila (moabot|moadto)|repair time|visit time)\b/, a: {
    en: 'HUTline does not promise a repair or visit time. Every status change appears in Notifications, and a field check may be requested after review.',
    fil: 'Hindi nangangako ang HUTline ng oras ng pagkukumpuni o pagbisita. Lalabas sa Notifications ang bawat pagbabago ng status, at maaaring humiling ng field check pagkatapos ng review.',
    ceb: 'Dili mosaad ang HUTline og oras sa pag-ayo o pagbisita. Makita sa Notifications ang matag kausaban sa kahimtang, ug mahimong hangyoon ang field check human sa review.' } },
  { rx: /\b(why (a |the )?(5|five)[ -]?second video|why video|bakit (may )?video|ngano (naay )?video|why do you need a video)\b/, a: {
    en: 'A short five-second clip helps a reviewer see what you see. If you cannot record safely, you can continue without a video and give a reason.',
    fil: 'Nakakatulong ang maikling limang-segundong video para makita ng reviewer ang nakikita mo. Kung hindi ligtas mag-record, maaari kang magpatuloy nang walang video at magbigay ng dahilan.',
    ceb: 'Makatabang ang mubo nga lima-ka-segundo nga video aron makita sa reviewer ang imong nakita. Kung dili luwas mag-record, mahimo kang magpadayon nga walay video ug maghatag og rason.' } },
  { rx: /\b(without (a )?(location|gps|pin)|no location|walang lokasyon|walay lokasyon|can i (skip|report without) (the )?(location|pin))\b/, a: {
    en: 'A location is required: either use your current location or place the pin on the map inside Iligan City. HUTline never guesses it from text.',
    fil: 'Kailangan ang lokasyon: gamitin ang kasalukuyan mong lokasyon o ilagay ang pin sa mapa sa loob ng Iligan City. Hindi ito huhulaan ng HUTline mula sa teksto.',
    ceb: 'Kinahanglan ang lokasyon: gamita ang imong karon nga lokasyon o ibutang ang pin sa mapa sulod sa Iligan City. Dili kini tagnaon sa HUTline gikan sa teksto.' } },
  { rx: /\b(change|switch|palitan|usbon|ilipat|ibahin)\b[^.?!]*\b(barangay)\b/, a: {
    en: 'Tap the barangay at the top of Home, or open Me and choose My barangay. Notices, schedules and the truck rotation follow your choice.',
    fil: 'I-tap ang barangay sa itaas ng Home, o buksan ang Me at piliin ang My barangay. Susunod sa pinili mo ang mga abiso, iskedyul at rotasyon ng trak.',
    ceb: 'I-tap ang barangay sa taas sa Home, o ablihi ang Me ug pilia ang My barangay. Mosunod sa imong pilion ang mga pahibalo, iskedyul ug rotasyon sa trak.' } },
  { rx: /\b(what languages|which languages|anong wika|unsang pinulongan|do you (speak|understand) (tagalog|bisaya|cebuano|filipino)|nagsasalita ka ba|nakasabot ka ba)\b/, a: {
    en: 'I understand English, Filipino and Bisaya, typed or spoken, and I answer in the language you use.',
    fil: 'Nauunawaan ko ang English, Filipino at Bisaya, nakasulat man o sinasabi, at sumasagot ako sa wikang gamit mo.',
    ceb: 'Makasabot ko sa English, Filipino ug Bisaya, gisulat man o gisulti, ug motubag ko sa pinulongan nga imong gamit.' } },
  { rx: /\b(emergency|danger|electrocut\w*|live wire|baha ng|flood(ing)? near|delikado|peligro|kuryente|bulak)\b/, a: {
    en: 'If there is immediate danger, such as flooding near wires or a damaged pipe in the road, stay back and contact your barangay or emergency services. HUTline is not an emergency line.',
    fil: 'Kung may agarang panganib, tulad ng baha malapit sa kable o sirang tubo sa kalsada, lumayo at makipag-ugnayan sa barangay o emergency services. Hindi emergency line ang HUTline.',
    ceb: 'Kung naay dinalian nga peligro, sama sa baha duol sa kable o nadaot nga tubo sa dalan, palayo ug kontaka ang barangay o emergency services. Dili emergency line ang HUTline.' } },
  { rx: /\b(what is (a )?(ration|rotation)|ano ang rasyon|unsa ang rasyon|what do you mean by (ration|rotation)|ano ang rotasyon|unsa ang rotasyon)\b/, a: {
    en: 'A ration rotation means water trucks take turns serving different puroks on set days and times while the regular supply is on hold.',
    fil: 'Ang rotasyon ng rasyon ay ang pagsasalitan ng mga trak ng tubig sa iba’t ibang purok sa takdang araw at oras habang naka-hold ang regular na suplay.',
    ceb: 'Ang rotasyon sa rasyon kay ang pag-ilis sa mga trak sa tubig sa lain-laing purok sa gitakdang adlaw ug oras samtang naka-hold ang regular nga suplay.' } },
]
export const faqAnswer = (t: string, lang: Lang): string | null => FAQS.find((f) => f.rx.test(t))?.a[lang] ?? null

/** Recap of what was covered in this chat, from the history kept in the frame. */
export function recapVoice(lang: Lang, mem: Memory): string | null {
  const h = (mem.history ?? []).filter((x) => x.topic)
  if (!h.length) return null
  const head = lang === 'en' ? 'So far we talked about:' : lang === 'fil' ? 'Sa ngayon, napag-usapan natin:' : 'Hangtod karon, among gihisgutan:'
  return `${head} ${h.slice(-4).map((x) => `${x.q.replace(/[?.!]+$/, '')}. ${x.a.split('. ')[0]}.`).join(' ')}`
}
export function lastQuestionVoice(lang: Lang, mem: Memory): string | null {
  const h = mem.history ?? []
  const q = h[h.length - 1]?.q
  if (!q) return null
  return lang === 'en' ? `You just asked: ${q}` : lang === 'fil' ? `Ang huli mong tinanong: ${q}` : `Ang imong gipangutana: ${q}`
}
export const knownBarangays = BARANGAYS.length
void ANNOUNCEMENTS; void slotsText
export type { RationRow }

export type ChipKind = 'ration' | 'status' | 'notices' | 'report'
/** Suggested next questions shown under an answer. They are phrased so that asking them back works. */
export const chipsFor = (lang: Lang, kind: ChipKind, purokKnown = false): string[] =>
  kind === 'ration' ? (purokKnown ? [...Q[lang].chips.ration] : [...purokChips(lang), Q[lang].chips.ration[3]]) : [...Q[lang].chips[kind]]
