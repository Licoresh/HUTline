import type { Lang } from '../types'

/**
 * Conversational layer for HUTTIE. Everything here is deterministic: it recognises what a message is about
 * (small talk, everyday topics that touch water, or something clearly unrelated) and answers in a friendly
 * voice that steers back to water. It never states facts about water quality, bills or accounts.
 */
export type Kind =
  | 'thanks' | 'bye' | 'praise' | 'how' | 'who' | 'can' | 'joke' | 'laugh' | 'ok' | 'frustrated'
  | 'rain' | 'heat' | 'bill' | 'conserve' | 'storage' | 'daily' | 'family' | 'work' | 'far'

/** Small talk can be answered on its own; the rest are everyday topics that get a water angle. */
export const SMALL: ReadonlySet<Kind> = new Set<Kind>(['thanks', 'bye', 'praise', 'how', 'who', 'can', 'joke', 'laugh', 'ok', 'frustrated'])

const KINDS: [Kind, RegExp][] = [
  ['thanks', /\b(thanks?|thank you|thank u|thx|tnx|ty|salamat|daghang salamat|daghan salamat|salamat kaayo|salamat po|maraming salamat|salamat ha)\b/],
  ['bye', /\b(bye|goodbye|see you|see ya|paalam|babay|ingat ka|ingat|hangtod sa sunod|sige na|sige una|una na ko|una na ako|kita ta)\b/],
  ['praise', /\b(good job|great job|well done|awesome|amazing|nice one|galing|ang galing|maayo kaayo|pasidungog|you re (great|good|helpful)|helpful)\b/],
  ['how', /\b(how are you|how r u|hows it going|how s it going|kumusta ka|kamusta ka|musta ka|kumusta na|kamusta na|unsa na man|kumusta ka na)\b/],
  ['who', /\b(who are you|what are you|your name|sino ka|ikaw si sino|unsa ka|are you (a )?(bot|ai|robot|human|real|person)|ano ka)\b/],
  ['can', /\b(what can you do|what do you do|what else|anything else|can you help|ano kaya mo|ano ang kaya mo|unsa imong mahimo|unsay mahimo nimo|unsa pa)\b/],
  ['joke', /\b(joke|funny|patawa|pagpatawa|biro)\b/],
  ['laugh', /^(ha( ?ha)+|hehe+|haha\w*|lol|lmao|hmm+|hm+|oh|ah|wow|aw|ay)$/],
  ['ok', /^(yes|yeah|yep|yup|sure|ok|okay|k|oo|sige|opo|ya|yes please|please|go ahead|sige lang|ge)$/],
  ['frustrated', /\b(frustrat\w*|annoy\w*|tired of|sick of|fed up|so tired|sawa na|nakakainis|naunsa na|gikapoy|nakapoy|pagod na|inip na|nasuko)\b/],
  ['far', /\b(bitcoin|crypto|stocks?|election|president|politic\w*|basketball|nba|football|soccer|movie|netflix|song|lyrics|recipe|python|javascript|homework|math problem|equation|translate|horoscope|dating|girlfriend|boyfriend|religion|covid|vaccine|diagnos\w*|lawsuit|legal advice|tax|loan|invest\w*|gaming|minecraft|anime|celebrity)\b/],
  ['rain', /\b(rain\w*|ulan|uran|typhoon|bagyo|storm|flood\w*|baha|pagbaha|weather|forecast|panahon)\b/],
  ['heat', /\b(hot|init|mainit|heat|summer|dry spell|drought|el nino|kainit|tag init|tag-init)\b/],
  ['bill', /\b(bill\w*|payment|pay|paying|meter reading|babayran|bayad|bayranan|utang|disconnect\w*|reconnect\w*|new connection|application|account number)\b/],
  ['conserve', /\b(save water|saving water|conserv\w*|tipid|tipirin|tipid tubig|waste water|wasting water)\b/],
  ['storage', /\b(tank|pump|drum|balde|bucket|container|containers|igib|mag igib|maig ib|store water|storage|imbak|tipig|reservoir|timba|water tank)\b/],
  ['daily', /\b(bath|shower|ligo|maligo|laundry|labada|maglaba|cook\w*|luto|magluto|dishes|hugas|wash\w*|clean\w*|limpyo|toilet|flush|garden|tanom|plants?|halaman|pets?|dog|cat)\b/],
  ['family', /\b(kids?|children|bata|anak|baby|infant|masuso|sanggol|lola|lolo|senior|elderly|tigulang|buntis|pregnant|sick|hospital|ospital|may sakit)\b/],
  ['work', /\b(school|work|office|store|shop|restaurant|business|eskwela|trabaho|negosyo|tindahan|karenderya)\b/],
]

export function detectKind(t: string): Kind | undefined {
  for (const [k, rx] of KINDS) if (rx.test(t)) return k
  return undefined
}

/** Stable pick so the same message gets the same wording but different messages vary. */
export const pick = <T,>(items: readonly T[], seed: string): T => {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return items[h % items.length]
}

type Fn = (s: { b: string; lens: string }) => string
type Line = string | Fn
export interface Voice {
  /** One line about the resident's barangay right now. */
  lens: {
    notice: (b: string, title: string) => string
    trucks: string
    open: (b: string, until: string) => string
    next: (b: string, when: string) => string
    none: (b: string) => string
    pickArea: string
  }
  say: Record<Kind, Line[]> & { relate: Line[]; greet: (period: 'morning' | 'afternoon' | 'evening') => string; closer: string }
}

const f = (fn: Fn): Fn => fn

export const VOICE: Record<Lang, Voice> = {
  en: {
    lens: {
      notice: (b, title) => `${b} has an active notice right now: “${title}”.`,
      trucks: 'Water trucks are serving the barangay on a rotation.',
      open: (b, until) => `Water is scheduled in ${b} until ${until}.`,
      next: (b, when) => `The next supply window in ${b} starts ${when}.`,
      none: (b) => `I have no published notice for ${b} right now.`,
      pickArea: 'Tell me your barangay and I’ll check it for you.',
    },
    say: {
      thanks: ['You’re welcome. I’m here whenever water gets in the way.', 'Anytime. Ask me about notices, schedules or a problem report whenever you need.', 'Glad to help. Anything else about your water?'],
      bye: ['Take care. If your water acts up, I’m a tap away.', 'See you. Come back anytime to check notices or track a report.'],
      praise: ['Thank you, that’s kind. Glad it’s useful. Anything else about your water?', 'Appreciate it. I’ll keep watching the notices for you.'],
      how: [f(({ lens }) => `Doing well, thanks for asking. I’ve been keeping an eye on water notices. ${lens} How is the water at your end?`)],
      who: ['I’m HUTTIE, the water assistant in HUTline. I read the notices and schedules published for Iligan, help you prepare problem reports, and show your report status. I’m an assistant, not a person, and I only go by what HUTline has published.'],
      can: [f(({ lens }) => `I can check whether there’s a notice for your barangay, show supply windows or the truck rotation, walk you through reporting a problem, and track your reports. ${lens}`)],
      joke: [f(({ b }) => `Why don’t pipes ever gossip? They can’t stand leaks. Now, want me to check on ${b || 'your barangay'}?`), 'A plumber’s favourite song? Anything by the Drip-lets. Okay, back to business: need a notice or schedule checked?'],
      laugh: ['Glad that landed. Anything about your water I can check?', 'Ha. Let me know if you want notices or a schedule checked.'],
      ok: [f(({ b }) => `Alright. Anything else I can check for ${b || 'you'}? Notices, schedules or your reports are all fair game.`)],
      frustrated: [f(({ lens }) => `That sounds frustrating, especially when water is part of the day. ${lens} If the problem is at your home, I can help you report it.`)],
      rain: [f(({ lens }) => `Heavy rain doesn’t always mean steady water. It can slow pipe repairs, and tap water sometimes looks cloudy afterwards. I don’t have a weather feed, but here’s what’s published: ${lens} If floodwater is near wires or damaged pipes, stay back and don’t film it.`)],
      heat: [f(({ lens }) => `Hot days make everyone use more water, so supply can feel tighter. ${lens} Filling clean, covered containers while water is available is a practical habit.`)],
      bill: [f(({ b }) => `Bills, payments and new connections are handled by your water provider, and HUTline can’t see your account. What I can do for ${b || 'your barangay'} is notices, schedules and problem reports.`)],
      conserve: [f(({ lens }) => `Small habits add up: fix drips early (report leaks so a crew can look), turn the tap off while scrubbing or brushing, and reuse rinse water for plants or cleaning. ${lens}`)],
      storage: [f(({ lens }) => `Use clean, covered containers and fill them while supply is available. ${lens} I can open the schedule so you can plan around it.`)],
      daily: [f(({ lens }) => `Good to plan around supply. ${lens} Doing water-heavy chores like laundry, bathing and cooking prep while water is available makes the day easier.`)],
      family: [f(({ lens }) => `If someone at home depends on water for health reasons, it’s worth planning ahead. ${lens} If it’s urgent, contact your barangay or emergency services.`)],
      work: [f(({ lens }) => `Water gaps hit work and business hours too. ${lens} Tell me if it’s a different barangay and I’ll check that one.`)],
      far: ['That one is outside what I can help with, since I’m built around water in Iligan: notices, schedules, trucks and problem reports. If anything about your water is bothering you, tell me and I’ll take it from there.', 'I’ll leave that to someone better placed. I’m here for water in Iligan City. Want me to check a notice, a schedule or a report?'],
      relate: [
        f(({ lens }) => `I can’t answer that from what’s published, but let me tie it back to water. ${lens} Ask me about notices, schedules, trucks or a problem report.`),
        f(({ lens }) => `Interesting. I mostly know about water, so here’s the closest thing I can offer: ${lens} Want me to look deeper at notices or schedules?`),
        f(({ lens }) => `I’m not sure about that one. Water is my thing, though. ${lens} I can also help you report a problem.`),
      ],
      greet: (p) => `Good ${p}!`,
      closer: 'What would you like to check?',
    },
  },
  fil: {
    lens: {
      notice: (b, title) => `May aktibong abiso ngayon sa ${b}: “${title}”.`,
      trucks: 'Umiikot ang mga trak ng tubig sa barangay.',
      open: (b, until) => `May nakatakdang tubig sa ${b} hanggang ${until}.`,
      next: (b, when) => `Magsisimula ang susunod na oras ng suplay sa ${b} ${when}.`,
      none: (b) => `Wala akong inilathalang abiso para sa ${b} ngayon.`,
      pickArea: 'Sabihin ang barangay mo at titingnan ko.',
    },
    say: {
      thanks: ['Walang anuman. Nandito ako kapag may problema sa tubig.', 'Sige lang. Magtanong ka tungkol sa abiso, iskedyul o ulat anumang oras.'],
      bye: ['Ingat. Kapag may problema sa tubig, nandito lang ako.', 'Sige, balik ka anumang oras para sa abiso o ulat.'],
      praise: ['Salamat, nakakatuwa. Ano pa ang matutulong ko sa tubig mo?', 'Salamat. Patuloy kong babantayan ang mga abiso para sa iyo.'],
      how: [f(({ lens }) => `Mabuti naman, salamat. Binabantayan ko ang mga abiso ng tubig. ${lens} Kumusta ang tubig sa inyo?`)],
      who: ['Ako si HUTTIE, ang water assistant sa HUTline. Binabasa ko ang mga abiso at iskedyul para sa Iligan, tumutulong maghanda ng ulat ng problema, at ipinapakita ang status ng ulat mo. Assistant ako, hindi tao, at sa inilathalang impormasyon lang ako sumusunod.'],
      can: [f(({ lens }) => `Matutulungan kitang tingnan kung may abiso sa barangay mo, ipakita ang oras ng suplay o rotasyon ng trak, gabayan sa pag-report ng problema, at i-track ang mga ulat. ${lens}`)],
      joke: [f(({ b }) => `Bakit hindi nagtsitsismis ang mga tubo? Ayaw nila ng tagas. Gusto mo bang tingnan ko ang ${b || 'barangay mo'}?`)],
      laugh: ['Buti napangiti ka. May gusto ka bang tingnan sa tubig mo?'],
      ok: [f(({ b }) => `Sige. May iba pa ba akong titingnan para sa ${b || 'iyo'}? Abiso, iskedyul o mga ulat.`)],
      frustrated: [f(({ lens }) => `Nakakainis nga, lalo na kung tubig ang usapan. ${lens} Kung sa bahay mo ang problema, matutulungan kitang i-report ito.`)],
      rain: [f(({ lens }) => `Hindi laging tuloy-tuloy ang tubig kahit maulan. Maaari nitong maantala ang pagkukumpuni, at minsan maulap ang tubig pagkatapos. Wala akong weather feed, pero ito ang inilathala: ${lens} Kung may baha malapit sa kable o sirang tubo, lumayo at huwag mag-video.`)],
      heat: [f(({ lens }) => `Kapag mainit, mas maraming tubig ang nagagamit kaya mas humihigpit ang suplay. ${lens} Makakatulong ang pag-iimbak sa malinis at may takip na lalagyan habang may tubig.`)],
      bill: [f(({ b }) => `Ang singil, bayad at bagong koneksyon ay hawak ng water provider mo, at hindi nakikita ng HUTline ang account mo. Sa ${b || 'barangay mo'}, kaya kong tulungan sa abiso, iskedyul at ulat ng problema.`)],
      conserve: [f(({ lens }) => `Malaki ang naiaambag ng maliliit na gawi: ayusin agad ang tumutulo (i-report ang tagas), patayin ang gripo habang nagkukuskos o nagsisipilyo, at gamitin muli ang banlaw sa halaman o paglilinis. ${lens}`)],
      storage: [f(({ lens }) => `Gumamit ng malinis at may takip na lalagyan at punuin habang may suplay. ${lens} Mabubuksan ko ang iskedyul para makapagplano ka.`)],
      daily: [f(({ lens }) => `Mabuting magplano ayon sa suplay. ${lens} Mas magaan ang araw kung gagawin ang labada, ligo at paghahanda ng luto habang may tubig.`)],
      family: [f(({ lens }) => `Kung may umaasa sa tubig sa bahay dahil sa kalusugan, mabuting maghanda nang maaga. ${lens} Kung agaran, makipag-ugnayan sa barangay o emergency services.`)],
      work: [f(({ lens }) => `Naaapektuhan din ng kawalan ng tubig ang trabaho at negosyo. ${lens} Sabihin kung ibang barangay at titingnan ko.`)],
      far: ['Labas na iyan sa kaya kong tulungan, dahil nakatuon ako sa tubig sa Iligan: abiso, iskedyul, trak at ulat ng problema. Kung may bumabagabag sa tubig mo, sabihin mo lang.'],
      relate: [f(({ lens }) => `Hindi ko iyan masasagot mula sa inilathalang impormasyon, pero ibabalik ko sa tubig. ${lens} Magtanong tungkol sa abiso, iskedyul, trak o ulat ng problema.`)],
      greet: (p) => (p === 'morning' ? 'Magandang umaga!' : p === 'afternoon' ? 'Magandang hapon!' : 'Magandang gabi!'),
      closer: 'Ano ang gusto mong tingnan?',
    },
  },
  ceb: {
    lens: {
      notice: (b, title) => `Naay aktibong pahibalo karon sa ${b}: “${title}”.`,
      trucks: 'Nag-ilis ang mga trak sa tubig sa barangay.',
      open: (b, until) => `Naay gikatakdang tubig sa ${b} hangtod ${until}.`,
      next: (b, when) => `Magsugod ang sunod nga oras sa suplay sa ${b} ${when}.`,
      none: (b) => `Walay akong gipatik nga pahibalo para sa ${b} karon.`,
      pickArea: 'Isulti ang imong barangay ug susihon nako.',
    },
    say: {
      thanks: ['Walay sapayan. Ania ra ko kung naay problema sa tubig.', 'Sige ra. Pangutana bahin sa pahibalo, iskedyul o report bisan kanus-a.'],
      bye: ['Ingat. Kung naay problema sa tubig, ania ra ko.', 'Sige, balik ra bisan kanus-a para sa pahibalo o report.'],
      praise: ['Salamat, nindot kaayo. Unsa pa ang matabang nako sa imong tubig?', 'Salamat. Padayon nakong bantayan ang mga pahibalo para nimo.'],
      how: [f(({ lens }) => `Maayo ra, salamat. Gibantayan nako ang mga pahibalo sa tubig. ${lens} Kumusta ang tubig sa inyo?`)],
      who: ['Ako si HUTTIE, ang water assistant sa HUTline. Basahon nako ang mga pahibalo ug iskedyul para sa Iligan, motabang mag-andam og report sa problema, ug ipakita ang status sa imong report. Assistant ko, dili tawo, ug sa gipatik ra nga impormasyon ko mosunod.'],
      can: [f(({ lens }) => `Makatabang ko sa pagtan-aw kung naay pahibalo sa imong barangay, pagpakita sa oras sa suplay o rotasyon sa trak, paggiya sa pag-report og problema, ug pag-track sa mga report. ${lens}`)],
      joke: [f(({ b }) => `Nganong dili mag-chismis ang mga tubo? Dili sila ganahan og tagas. Gusto ka nga susihon nako ang ${b || 'imong barangay'}?`)],
      laugh: ['Maayo nga nakangiti ka. Naa kay gusto nga susihon sa imong tubig?'],
      ok: [f(({ b }) => `Sige. Naa pa bay lain nga susihon nako para sa ${b || 'nimo'}? Pahibalo, iskedyul o mga report.`)],
      frustrated: [f(({ lens }) => `Makauwaw gyud, labi na kung tubig ang hisgutan. ${lens} Kung sa balay nimo ang problema, matabangan tika sa pag-report niini.`)],
      rain: [f(({ lens }) => `Dili kanunay padayon ang tubig bisan ulan. Maantala ang pag-ayo, ug usahay labong ang tubig human niana. Wala koy weather feed, pero kini ang gipatik: ${lens} Kung naay baha duol sa kable o nadaot nga tubo, palayo ug ayaw pag-video.`)],
      heat: [f(({ lens }) => `Kung init, mas daghan ang magamit nga tubig busa mas higpit ang suplay. ${lens} Makatabang ang pagtipig sa limpyo ug adunay taklob nga sudlanan samtang naay tubig.`)],
      bill: [f(({ b }) => `Ang bayronon, bayad ug bag-ong koneksyon gimaneho sa imong water provider, ug dili makita sa HUTline ang imong account. Sa ${b || 'imong barangay'}, makatabang ko sa pahibalo, iskedyul ug report sa problema.`)],
      conserve: [f(({ lens }) => `Dako ang ikatabang sa gagmay nga batasan: ayoha dayon ang nagtulo (i-report ang tagas), sirhi ang gripo samtang nagkiskis o nagsipilyo, ug gamita pag-usab ang banlaw sa tanom o paglimpyo. ${lens}`)],
      storage: [f(({ lens }) => `Gamita ang limpyo ug adunay taklob nga sudlanan ug pun-a samtang naay suplay. ${lens} Maablihan nako ang iskedyul aron makaplano ka.`)],
      daily: [f(({ lens }) => `Maayo ang pagplano pinasubay sa suplay. ${lens} Mas sayon ang adlaw kung buhaton ang labada, ligo ug andam sa luto samtang naay tubig.`)],
      family: [f(({ lens }) => `Kung naay nagsalig sa tubig sa balay tungod sa panglawas, maayo nga mag-andam daan. ${lens} Kung dinalian, kontaka ang barangay o emergency services.`)],
      work: [f(({ lens }) => `Naapektuhan usab ang trabaho ug negosyo kung walay tubig. ${lens} Isulti kung lahi nga barangay ug susihon nako.`)],
      far: ['Gawas na kana sa makatabang nako, kay nagpunting ko sa tubig sa Iligan: pahibalo, iskedyul, trak ug report sa problema. Kung naay nakasamok sa imong tubig, isulti lang.'],
      relate: [f(({ lens }) => `Dili nako kana masabtan gikan sa gipatik nga impormasyon, pero ibalik nako sa tubig. ${lens} Pangutana bahin sa pahibalo, iskedyul, trak o report sa problema.`)],
      greet: (p) => (p === 'morning' ? 'Maayong buntag!' : p === 'afternoon' ? 'Maayong hapon!' : 'Maayong gabii!'),
      closer: 'Unsa ang gusto nimo susihon?',
    },
  },
}

export const GREETING = /\b(good (morning|afternoon|evening)|magandang (umaga|hapon|gabi)|maayong (buntag|hapon|gabii))\b/
export function periodOf(t: string, hour: number): 'morning' | 'afternoon' | 'evening' {
  if (/morning|umaga|buntag/.test(t)) return 'morning'
  if (/afternoon|hapon/.test(t)) return 'afternoon'
  if (/evening|gabi|gabii/.test(t)) return 'evening'
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
}
