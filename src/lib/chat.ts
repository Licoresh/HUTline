import type { Category, ChatAction, ChatCard, Lang, Report, ReportDraft } from '../types'
import { ANNOUNCEMENTS, BARANGAYS, SAMPLE_NOTE, annById, brgyName, catLabel, hasSchedule, noticesFor, phaseOf, rationFor, serviceFor, supplyOutage } from '../data/sample'
import { fmtTime, relDayTime, relDayTimeMid } from './time'
import { detectLang, fuzzyBarangay, lingo, norm } from './lingo'
import { GREETING, SMALL, VOICE, detectKind, periodOf, pick, type Kind, type Voice } from './chitchat'
import { draftVoice, dupAnswer, dupVoice, noticesVoice, rationAnswer, reportVoice, scripts, statusVoice, supplyAnswer, type Memory } from './script'
import { isElliptical, parseSlots, type Slots } from './understand'
import { COMMUNITY_REPORTS } from '../data/sample'
import { areaDuplicate } from './dedupe'
import { chipsFor, faqAnswer, lastQuestionVoice, noticeQA, rationQA, recapVoice, reportQA, statusQA, supplyQA, type QA } from './qa'

export type Topic = 'howto' | 'report' | 'status' | 'schedule' | 'ration' | 'notices'
export interface ChatCtx { draft?: ReportDraft; panel?: 'draft' | 'show'; lang: Lang; areaPsgc?: string; signedIn: boolean; reports: Report[]; now: number; lastTopic?: Topic; lastPsgc?: string; memory?: Memory; draftActive?: boolean }
/** `voice` is the full script read aloud (the cards show the same details on screen). `command` is something the app should do. */
export interface ChatReply { draftPatch?: Partial<ReportDraft>; followUps?: string[]; understood?: string; lang?: Lang; place?: string; topic?: Topic; text: string; voice?: string; command?: 'use-location' | 'record-video' | 'stop' | 'open-map' | 'show-draft' | 'close-panel'; silent?: boolean; memory?: Memory; cards?: ChatCard[]; actions?: ChatAction[]; sources?: string[]; draft?: Partial<ReportDraft> }

export { norm }

/** Longest alias wins, so "upper hinaplanon" beats "hinaplanon". Returns a PSGC code or undefined. */
export function detectBarangay(text: string): string | undefined {
  const t = ` ${norm(text)} `
  let best: { psgc: string; len: number } | undefined
  for (const b of BARANGAYS) {
    for (const a of [b.name, ...b.aliases]) {
      const n = norm(a)
      if (n.length > (best?.len ?? 0) && t.includes(` ${n} `)) best = { psgc: b.psgc, len: n.length }
    }
  }
  return best?.psgc ?? fuzzyBarangay(text)
}

const RX = {
  ref: /\bhut [a-z0-9]{6}\b/,
  track: /\b(track|nareport ko na|nareport na|na report ko|gi ?report nako|gireport na|nakareport|my reports?|status of my|status ng report|report ko|ako(ng)? report|akong report|giunsa na ang report|asa na (ang )?(akong )?report|kumusta ang report|unsa na (ang )?(akong )?report|nasaan na ang report)\b/,
  leak: /\b(leak\w*|tagas|tulo|nagtulo|tumutulo|tinulo|burst|sabog|basag|pumutok|nabuak|buak|nag ?buak|butas|nadaot nga tubo|nag ?agas|agas|lagas|bumubuhos|nag ?bukal|bukal|pumapatak)\b/,
  detail: /\b(details?|detalye|detalyes)\b/,
  panelWord: /\b(draft|overlay|panel|pop ?up|on screen|on the screen|screen)\b/,
  panelShow: /\b(show|open|bring up|display|pull up|ablihi|ipakita|ipakit-a|buksan)\b/,
  panelClose: /\b(close|hide|dismiss|remove|isara|sirado|ipiyong|itago)\b/,
  panelRead: /\b(read|what'?s|what is|what does|what do|tell me|check|basaha|basahin|unsa|ano ang|what'?s missing|what is missing|what else|kulang)\b/,
  pin: /\b(pin ?point|pin|i-?pin|locate|ilagay|ibutang|ibutang ang pin|mark)\b/,
  dup: /\b(duplicate|duplicated|doble|already (?:reported|there|made)|someone (?:reported|already)|anyone (?:reported|else)|has anyone|did anyone|any report|same report|nag ?report na|naay nag ?report|may nag ?report|nareport na|gi ?report na|naa na bay report|may report na ba)\b/,
  report: /\b(report|ireport|i report|complain\w*|reklamo|ireklamo|ipasabot|isumbong|sumbong|ipaalam|ipahibalo|pahibalo sa problema|mag ?report)\b/,
  reportStart: /\b(?:report\s+draft|draft\s+(?:(?:a|the|my)\s+)?report|(?:make|create|start|prepare|file|submit)\s+(?:(?:me)\s+)?(?:(?:a|the)\s+)?report|(?:report|i-?report|ireport|complain|reklamo|ireklamo|isumbong|mag ?report)\s+(?:(?:a|the|my|og|sa)\s+)?(?:leak\w*|problem|issue|water problem|water issue|pipe|broken pipe|leaking pipe|no water|low pressure|dirty water|brown water|it))\b/,
  quality: /\b(dirty|brown|muddy|smell\w*|amoy|baho|mabaho|lami|duga|burak|marumi|maputik|kulay|safe to drink|inom|mainom|potable|inumin|mahugaw|hugaw|labong|daok|maulap|cloudy|kolor|may kulay|lahi ang lami)\b/,
  nowater: /\b(no water|interruption\w*|interrupted|outage|no supply|walay suplay|walang suplay|walang tubig|walay tubig|wala(ng|y)? (na |nay |ng |ang |ra |gyud |kami |mi |sa |pa |pay |pa gihapon |gihapon |pa rin |pa din )?tubig|tubig (nay |na |ay |ng )?(wala|walay|walang)|nawalan|nawala (ang )?tubig|dry tap\w*|tuyo|uga ang (gripo|tubig)|putol ang tubig|naputol|hunong ang tubig|nahunong|di lumalabas|hindi lumalabas|dili musulod|dili mogawas|ayaw mogawas|wala pay tubig|wala gyud tubig|water cut|cut off)\b/,
  status: /(?<![a-z])(^(water|tubig)( please| po| na)?$|(is there|any) water|water (in|at|here in) my|may tubig|naa(y)? ?(ba)? tubig|naa bay tubig|duna(y)? ba tubig|duna bay tubig|may water|naay water|water status|status sa tubig|kumusta ang tubig|unsa na ang tubig|ngano walay tubig|bakit walang tubig|why no water|why is there no water)(?![a-z])/,
  pressure: /\b(low pressure|mahina|hinay|huyang|pressure|gamay ra|gamay lang|dili kusog|di malakas|hindi malakas|tulo tulo|tinulo tulo|kunti lang)\b/,
  ration: /\b(ration\w*|rasyon|stops?|hunonganan|hintuan|puroks?|rotation|alternate|turno|paliton|truck|tanker|trak|bomberos|bumbero|fire truck|water truck|delivery|ihatod|mag ?igib|igib|makaigib|makaigo|kumuha ng tubig|kuha(on)? (og|ug) tubig|makakuha (og|ug|ng) tubig|saan (pwede |po )?(ako )?(kumuha|makakuha)|asa (ko )?(makakuha|makaigib|makaigo|kuhaan))\b/,
  schedule: /\b(schedule|iskedyul|oras|kanus a|kailan|when|what time|unsang oras|anong oras|supply windows?|supply time|mobalik|babalik|balik|bukas ba|abri)\b/,
  notice: /\b(announce\w*|notice|abiso|anunsyo|pahibalo|interruption|maintenance|balita|news|update|nahitabo)\b/,
  howto: /\b(how (do i|do you|to|can i|should i|would i)|paano|unsaon|giunsa|paano ba|unsaon ba)\b/,
  steps: /\b(step by step|steps|hakbang|lakang|more detail|in detail|explain|detalye|ipasabot pa|ipaliwanag)\b/,
  video: /\b(video|vid|clip)\b/,
  hello: /\b(hello|hi|hey|kumusta|maayong\w*|good morning|good afternoon|good evening|help|tabang|tulong|musta)\b/,
  repeat: /\b(repeat|say (that|it) again|read (that|it) again|again please|ulit|ulitin|ulitina|usba|usbon|balika|paki ?ulit|isa pa)\b/,
  more: /\b(more details?|tell me more|read (it|that|the full|all|everything)|full (details?|notice|text|story)|detalye pa|ipasabot pa|dugangi|pa ?detalye|ipabasa|basaha|basahin|ituloy|padayon)\b/,
  useLoc: /\b(use|gamit\w*|i ?gamit|gamita)\b[^.?!]*\b(location|lokasyon|gps|kinaadtoan|pwesto|asa ko|nasaan ako)\b|\b(dinhi ra ko|nandito (lang )?ako|here i am|i am here)\b/,
  recordNow: /\b(record|mag ?record|i ?record|irekord|start (the )?(camera|video)|open (the )?camera|ablihi ang camera|buksan ang camera|kuhaa)\b/,
  stopTalk: /^(stop|stop it|wait|hold on|enough|hunong|hunong na|undang|undang na|tama na|sandali|sandali lang|teka|teka lang|hinto|huwag na|ayaw na)$/,
  all: /\b(all|lahat|tanan|every|each)\b/,
  rationFollow: /\b(puroks? (\d|one|two|three|four|five|six|seven|uno|dos|tres|kwatro|singko|sais|siyete)|today|tomorrow|bukas|ugma|karon|ngayon|sunday|monday|tuesday|wednesday|thursday|friday|saturday|lunes|martes|miyerkules|huwebes|biyernes|sabado|domingo|priority|senior|elderly|pwd|infant|stops?|hunonganan|hintuan|asa|saan|where)\b/,
}

const T = {
  en: {
    howto: (intro: string) => `${intro}\n1. Tap Report a problem on Home.\n2. Choose the type of problem and describe it.\n3. Place the pin on the map, or tap Use my current location. HUTline detects your barangay.\n4. Add a five-second video if it is safe, or continue without one.\n5. Review your report and submit it.\n6. Keep your reference number to track the report.`,
    howIntro: 'Here’s how to report a water problem:',
    howStep: 'Sure, step by step:',
    hello: 'Hi, I’m HUTTIE. I can check water notices and supply schedules, help you prepare a problem report, and show your report status.',
    needArea: 'Tell me your barangay, or choose one, and I’ll check notices and schedules for it.',
    notice: (b: string, title: string, restore: string) => `There is an active notice for ${b}: “${title}”. ${restore}`,
    restoreNone: 'No restoration time has been announced.',
    restoreBy: (t: string) => `The notice states the work window ends ${t}.`,
    none: (b: string) => `I found no published notice for ${b} right now. That does not confirm your water is normal. Check another tap and ask a neighbour. If only your home is affected, report it.`,
    supply: (b: string, t: string) => `No interruption notice for ${b}. A scheduled supply window is open until ${t}. If your taps are dry, you can report it.`,
    next: (b: string, t: string) => `No interruption notice for ${b}. The next scheduled supply window starts ${t}.`,
    upcoming: (t: string, title: string) => `Also coming up: “${title}” starting ${t}.`,
    scheduleNone: (b: string) => `There is no published supply schedule for ${b} yet.`,
    schedule: (b: string) => `Here is the scheduled supply for ${b}.`,
    rationNone: (b: string) => `No ration rotation is published for ${b}. Supply follows the regular windows.`,
    ration: (b: string) => `Here is the rotation published for ${b}.`,
    trucks: 'Water trucks are serving every purok on a rotation until supply is restored.',
    onHold: (b: string) => `Regular supply windows for ${b} are on hold while a pipe repair is under way. Water trucks serve the barangay on a rotation instead.`,
    noticesNone: (b: string) => `I found no active or upcoming notices for ${b}.`,
    notices: (b: string) => `Notices for ${b}:`,
    quality: 'I can’t tell whether water is safe. I have no approved guidance for water quality, so I won’t guess. If the water looks, smells or tastes unusual, I can prepare a report for the water provider to review.',
    reportOffer: 'I can help prepare a report. Say “create a report” if you want me to open the draft.',
    draft: (c: string, b: string) => `I can help you report this: ${c}${b ? ` near ${b}` : ''}. Please confirm the exact location on the map, and capture a short five-second video if it is safe to do so. I won’t guess the location from text.`,
    video: 'You can attach one five-second video as supporting evidence. Only record if it is safe: stay back from damaged pipes, flooding and electrical equipment, and avoid filming people. A reviewer will see it with your report.',
    draftNoCat: 'I started a draft. Choose the type of problem, then place the pin on the map.',
    trackSignIn: 'Reports are private. Sign in to see your reports and their status.',
    trackNone: 'You have no submitted reports yet.',
    track: 'Here is the latest on your report.',
    trackRef: (r: string) => `I couldn’t find a report with reference ${r} on this account.`,
    fallback: 'I’m not sure I can answer that from published information. You can ask about water notices, supply schedules, or tracking a report, or start a problem report.',
    a: { start: 'Start a report', record: 'Record video', confirm: 'Confirm problem location', review: 'Continue draft', signIn: 'Sign in', updates: 'Open Updates', schedule: 'Open Schedule', area: 'Choose barangay' },
  },
  fil: {
    howto: (intro: string) => `${intro}\n1. I-tap ang Report a problem sa Home.\n2. Piliin ang uri ng problema at ilarawan ito.\n3. Ilagay ang pin sa mapa, o i-tap ang Use my current location. Awtomatikong makikita ng HUTline ang barangay mo.\n4. Magdagdag ng limang-segundong video kung ligtas, o magpatuloy nang wala.\n5. Suriin ang ulat at isumite.\n6. Itago ang reference number para ma-track ang ulat.`,
    howIntro: 'Ganito mag-report ng problema sa tubig:',
    howStep: 'Sige, hakbang-hakbang:',
    hello: 'Kumusta, ako si HUTTIE. Matutulungan kitang tingnan ang mga abiso at iskedyul ng tubig, maghanda ng ulat ng problema, at makita ang status ng ulat mo.',
    needArea: 'Sabihin ang barangay mo, o pumili ng isa, para masuri ko ang mga abiso at iskedyul.',
    notice: (b: string, title: string, restore: string) => `May aktibong abiso para sa ${b}: “${title}”. ${restore}`,
    restoreNone: 'Wala pang inaanunsyong oras ng pagbabalik ng tubig.',
    restoreBy: (t: string) => `Ayon sa abiso, matatapos ang trabaho ${t}.`,
    none: (b: string) => `Wala akong nakitang inilathalang abiso para sa ${b} ngayon. Hindi nito kinukumpirmang normal ang tubig mo. Subukan ang ibang gripo at magtanong sa kapitbahay. Kung bahay mo lang ang apektado, i-report ito.`,
    supply: (b: string, t: string) => `Walang abiso ng pagkaantala para sa ${b}. Bukas ang nakatakdang oras ng suplay hanggang ${t}. Kung tuyo ang gripo mo, maaari mo itong i-report.`,
    next: (b: string, t: string) => `Walang abiso ng pagkaantala para sa ${b}. Magsisimula ang susunod na nakatakdang suplay ${t}.`,
    upcoming: (t: string, title: string) => `Paparating din: “${title}” simula ${t}.`,
    scheduleNone: (b: string) => `Wala pang inilathalang iskedyul ng suplay para sa ${b}.`,
    schedule: (b: string) => `Narito ang nakatakdang suplay para sa ${b}.`,
    rationNone: (b: string) => `Walang inilathalang rotasyon ng rasyon para sa ${b}. Sumusunod ang suplay sa regular na oras.`,
    ration: (b: string) => `Narito ang inilathalang rotasyon para sa ${b}.`,
    trucks: 'Umiikot ang mga trak ng tubig sa bawat purok hanggang maibalik ang suplay.',
    onHold: (b: string) => `Naka-hold ang regular na oras ng suplay sa ${b} habang inaayos ang tubo. Umiikot ang mga trak ng tubig sa barangay bilang kapalit.`,
    noticesNone: (b: string) => `Walang aktibo o paparating na abiso para sa ${b}.`,
    notices: (b: string) => `Mga abiso para sa ${b}:`,
    quality: 'Hindi ko masasabi kung ligtas ang tubig. Wala akong aprubadong gabay tungkol sa kalidad ng tubig, kaya hindi ako manghuhula. Kung kakaiba ang itsura, amoy o lasa, makapaghahanda ako ng ulat para suriin ng water provider.',
    reportOffer: 'Matutulungan kitang gumawa ng report. Sabihin ang “gumawa ng report” kung gusto mong buksan ko ang draft.',
    draft: (c: string, b: string) => `Matutulungan kitang i-report ito: ${c}${b ? ` malapit sa ${b}` : ''}. Kumpirmahin ang eksaktong lokasyon sa mapa at kumuha ng maikling limang-segundong video kung ligtas. Hindi ko huhulaan ang lokasyon mula sa teksto.`,
    video: 'Maaari kang maglakip ng isang limang-segundong video bilang suportang ebidensya. Mag-record lang kung ligtas: lumayo sa sirang tubo, baha at kagamitang de-kuryente, at iwasang makuhanan ang mga tao. Makikita ito ng reviewer kasama ng ulat mo.',
    draftNoCat: 'Nagsimula ako ng draft. Piliin ang uri ng problema, saka ilagay ang pin sa mapa.',
    trackSignIn: 'Pribado ang mga ulat. Mag-sign in para makita ang mga ulat mo at ang status nila.',
    trackNone: 'Wala ka pang naisumiteng ulat.',
    track: 'Narito ang pinakahuli sa ulat mo.',
    trackRef: (r: string) => `Walang nakitang ulat na may reference na ${r} sa account na ito.`,
    fallback: 'Hindi ako sigurado kung masasagot ko iyan mula sa inilathalang impormasyon. Maaari kang magtanong tungkol sa abiso ng tubig, iskedyul ng suplay, o pag-track ng ulat, o magsimula ng ulat ng problema.',
    a: { start: 'Magsimula ng ulat', record: 'Mag-record ng video', confirm: 'Kumpirmahin ang lokasyon', review: 'Ituloy ang draft', signIn: 'Mag-sign in', updates: 'Buksan ang Updates', schedule: 'Buksan ang Iskedyul', area: 'Pumili ng barangay' },
  },
  ceb: {
    howto: (intro: string) => `${intro}\n1. I-tap ang Report a problem sa Home.\n2. Pagpili sa matang sa problema ug ihulagway kini.\n3. Ibutang ang pin sa mapa, o i-tap ang Use my current location. Awtomatik nga makit-an sa HUTline ang imong barangay.\n4. Mag-dugang og lima-ka-segundo nga video kung luwas, o magpadayon nga wala.\n5. Susiha ang report ug isumiter.\n6. Tipigi ang reference number aron ma-track ang report.`,
    howIntro: 'Ingon niini ang pag-report og problema sa tubig:',
    howStep: 'Sige, lakang-lakang:',
    hello: 'Kumusta, ako si HUTTIE. Makatabang ko sa pagtan-aw sa mga pahibalo ug iskedyul sa tubig, sa pag-andam og report sa problema, ug sa pagpakita sa status sa imong report.',
    needArea: 'Isulti ang imong barangay, o pagpili og usa, aron masusi nako ang mga pahibalo ug iskedyul.',
    notice: (b: string, title: string, restore: string) => `Naay aktibong pahibalo para sa ${b}: “${title}”. ${restore}`,
    restoreNone: 'Wala pa’y gipahibalo nga oras kung kanus-a mobalik ang tubig.',
    restoreBy: (t: string) => `Sumala sa pahibalo, mahuman ang trabaho ${t}.`,
    none: (b: string) => `Walay akong nakita nga gipatik nga pahibalo para sa ${b} karon. Dili kini pagkumpirma nga normal ang imong tubig. Sulayi ang lain nga gripo ug pangutana sa silingan. Kung imong balay ra ang apektado, i-report kini.`,
    supply: (b: string, t: string) => `Walay pahibalo sa paghunong para sa ${b}. Bukas ang gikatakdang oras sa suplay hangtod ${t}. Kung uga ang imong gripo, pwede nimo kining i-report.`,
    next: (b: string, t: string) => `Walay pahibalo sa paghunong para sa ${b}. Magsugod ang sunod nga gikatakdang suplay ${t}.`,
    upcoming: (t: string, title: string) => `Moabot usab: “${title}” magsugod ${t}.`,
    scheduleNone: (b: string) => `Wala pa’y gipatik nga iskedyul sa suplay para sa ${b}.`,
    schedule: (b: string) => `Ania ang gikatakdang suplay para sa ${b}.`,
    rationNone: (b: string) => `Walay gipatik nga rotasyon sa rasyon para sa ${b}. Ang suplay mosunod sa regular nga oras.`,
    ration: (b: string) => `Ania ang gipatik nga rotasyon para sa ${b}.`,
    trucks: 'Nag-ilis ang mga trak sa tubig sa matag purok hangtod mobalik ang suplay.',
    onHold: (b: string) => `Naka-hold ang regular nga oras sa suplay sa ${b} samtang giayo ang tubo. Nag-ilis ang mga trak sa tubig sa barangay puli niini.`,
    noticesNone: (b: string) => `Walay aktibo o moabot nga pahibalo para sa ${b}.`,
    notices: (b: string) => `Mga pahibalo para sa ${b}:`,
    quality: 'Dili nako masulti kung luwas ba ang tubig. Wala koy aprobadong giya bahin sa kalidad sa tubig, busa dili ko manag-an. Kung lahi ang hitsura, baho o lami sa tubig, makaandam ko og report aron susihon sa water provider.',
    reportOffer: 'Matabangan tika sa paghimo og report. Ingna ko og “himo og report” kung gusto nimo ablihan nako ang draft.',
    draft: (c: string, b: string) => `Matabangan tika sa pag-report niini: ${c}${b ? ` duol sa ${b}` : ''}. Palihug kumpirmaha ang eksaktong lokasyon sa mapa ug pagkuha og mubo nga lima-ka-segundo nga video kung luwas. Dili nako tagnaon ang lokasyon gikan sa teksto.`,
    video: 'Pwede ka mag-attach og usa ka lima-ka-segundo nga video isip dugang ebidensya. Mag-record lang kung luwas: palayo sa nadaot nga tubo, baha ug de-koryenteng gamit, ug likayi ang pagkuha sa mga tawo. Makita kini sa reviewer uban sa imong report.',
    draftNoCat: 'Nagsugod ko og draft. Pagpili sa matang sa problema, dayon ibutang ang pin sa mapa.',
    trackSignIn: 'Pribado ang mga report. Mag-sign in aron makita ang imong mga report ug ang ilang status.',
    trackNone: 'Wala pa ka’y naisumiter nga report.',
    track: 'Ania ang pinakabag-o sa imong report.',
    trackRef: (r: string) => `Walay nakitang report nga adunay reference nga ${r} niini nga account.`,
    fallback: 'Dili ko sigurado nga masabtan nako kana gikan sa gipatik nga impormasyon. Pwede ka mangutana bahin sa pahibalo sa tubig, iskedyul sa suplay, o pag-track sa report, o magsugod og report sa problema.',
    a: { start: 'Magsugod og report', record: 'Mag-record og video', confirm: 'Kumpirmaha ang lokasyon', review: 'Ipadayon ang draft', signIn: 'Mag-sign in', updates: 'Ablihi ang Updates', schedule: 'Ablihi ang Iskedyul', area: 'Pagpili og barangay' },
  },
} as const

/**
 * The text the person dictated as the report detail: only what follows "detail is", "the detail", "for the detail",
 * "detalye" and so on, cut off before the next field ("and the problem is …", "and the location …").
 */
export function detailText(input: string): string {
  const m = input.match(/\b(?:details?|detalye|detalyes)\b\s*(?:is|are|ay|kay|nga|na|:|-|=|about|tungkol sa|bahin sa|regarding|that|should be)?\s*(.+)$/i)
  if (!m) return ''
  let s = m[1].split(/[\s,.]*\b(?:and|then|also|tapos|ug|at)\s+(?:the\s+|ang\s+)?(?:problem|location|video|issue|type)\b/i)[0]
  s = s.replace(/^[\s,.:;-]+|[\s,.]+$/g, '')
  return s.length < 2 ? '' : s.charAt(0).toUpperCase() + s.slice(1)
}

/**
 * The problem as the person said it, without the request around it:
 * "can you create a report about a water interruption here" -> "Water interruption"; "report the issue" -> "".
 */
export function problemText(input: string): string {
  let s = input.trim()
  s = s.replace(/^(?:(?:hey|hi|hello|ok(?:ay)?|please|pls|huttie|hutti)[\s,]+)*(?:(?:can|could|would|will)\s+(?:you|u)\s+|i\s+(?:want|need|would like)\s+to\s+|i'd like to\s+|help me\s+|let'?s\s+)?(?:please\s+)?(?:(?:create|make|prepare|file|start|draft|write|submit|send|open|show|see|view|read|check|continue|i-?report)\s+)?(?:me\s+|us\s+)?(?:(?:a|an|the|my)\s+)?(?:new\s+)?(?:report|reklamo|complaint)?(?:\s+draft)?\s*(?:about|for|of|on|regarding|that|:|-)?\s*/i, '')
  s = s.replace(/[\s,.]*(?:and\s+)?(?:please\s+)?(?:report|i-?report|create|make)(?:\s+(?:it|this|that))?(?:\s+for me)?[\s.!]*$/i, '')
  s = s.replace(/[\s,.]*\b(?:here|now|right now|today|please|pls)\b[\s.!]*$/i, '')
  s = s.replace(/^(?:a|an|the)\s+/i, '').replace(/^[\s,.:;-]+|[\s,.]+$/g, '')
  if (s.length < 3 || /^(?:(?:the|this|that|my|an?|it)\s+)?(?:issue|problem|concern|thing|one|it|this|that|draft|report|form)$/i.test(s)) return ''
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function inferCategory(t: string): Category | undefined {
  if (RX.leak.test(t)) return 'leak'
  if (RX.quality.test(t)) return 'quality'
  if (RX.nowater.test(t)) return 'no-water'
  if (RX.pressure.test(t)) return 'low-pressure'
  return undefined
}


/** One line about the resident's barangay right now, so small talk can still be useful. */
function lensFor(psgc: string | undefined, ctx: ChatCtx, v: Voice): string {
  if (!psgc) return v.lens.pickArea
  const b = brgyName(psgc)
  const s = serviceFor(psgc, ctx.now)
  if (s.notice) return v.lens.notice(b, s.notice.title[ctx.lang]) + (supplyOutage(psgc) ? ` ${v.lens.trucks}` : '')
  if (s.state === 'supply' && s.current) return v.lens.open(b, fmtTime(s.current[1]))
  if (s.state === 'next' && s.next) return v.lens.next(b, relDayTimeMid(s.next[0], ctx.now))
  return v.lens.none(b)
}

/** Friendly reply for small talk and everyday topics, always steering back to water. */
function converse(kind: Kind, input: string, ctx: ChatCtx, psgc: string | undefined, tr: (typeof T)[Lang]): ChatReply {
  const v = VOICE[ctx.lang]
  const b = psgc ? brgyName(psgc) : ''
  const lens = lensFor(psgc, ctx, v)
  const line = pick(v.say[kind], norm(input))
  const text = typeof line === 'string' ? line : line({ b, lens })
  const src = kind === 'far' ? ['No published source matches this question'] : ['HUTTIE conversation (no data source)']
  const planning = (['rain', 'heat', 'storage', 'daily', 'family', 'work', 'conserve'] as Kind[]).includes(kind)
  if (planning && psgc) {
    const out = !!supplyOutage(psgc)
    const card: ChatCard | undefined = out ? { type: 'ration', psgc } : hasSchedule(psgc) ? { type: 'supply', psgc } : undefined
    return { topic: out ? 'ration' : hasSchedule(psgc) ? 'schedule' : undefined, text, cards: card ? [card] : undefined, actions: [{ id: 'open-schedule', label: tr.a.schedule }], sources: src }
  }
  if (kind === 'frustrated') return { text, actions: [{ id: 'review-report', label: tr.a.start }], sources: src }
  return { text, sources: src }
}

/** A specific answer becomes a chat reply with its cards and suggested next questions. */
function fromQA(qa: QA, psgc?: string): ChatReply {
  const cards: ChatCard[] = qa.topic === 'ration' && psgc ? [{ type: 'ration', psgc }] : qa.topic === 'status' && qa.memory.noticeId ? [{ type: 'notice', id: qa.memory.noticeId }] : qa.topic === 'notices' && qa.memory.noticeId ? [{ type: 'notice', id: qa.memory.noticeId }] : qa.topic === 'report' && qa.memory.ref ? [{ type: 'report', ref: qa.memory.ref }] : []
  return { topic: qa.topic === 'schedule' ? 'schedule' : qa.topic, text: qa.text, voice: qa.voice, memory: qa.memory, followUps: qa.chips.length ? qa.chips : undefined, cards: cards.length ? cards : undefined }
}

/** The question rewritten as a complete one (conversational question rewriting), shown to the person as "Understood as". */
function rewrite(topic: Topic | undefined, s: Slots, place: string, mem: Memory): string {
  const where = place ? ` in ${brgyName(place)}` : ''
  const day = s.dayWord === 'tomorrow' ? ' tomorrow' : s.dayWord === 'today' ? ' today' : s.day !== undefined ? ` on ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][s.day]}` : ''
  const period = s.period ? ` in the ${s.period}` : ''
  const purok = s.puroks?.length ? ` for ${s.puroks.length > 1 ? `Puroks ${s.puroks[0]} to ${s.puroks[s.puroks.length - 1]}` : `Purok ${s.puroks[0]}`}` : s.myPurok && mem.myPurok ? ` for Purok ${mem.myPurok}` : ''
  if (topic === 'ration' || topic === 'status') {
    const lead = s.attr === 'where' ? 'Where are the water truck stops' : s.attr === 'who' ? 'Which puroks does the water truck serve' : s.attr === 'next' ? 'When is the next water truck' : s.attr === 'count' ? 'How many water truck trips are there' : s.attr === 'yesno' ? 'Is there a water truck' : s.attr === 'why' ? 'Why is there no water' : s.attr === 'duration' ? 'How long will the interruption last' : s.attr === 'todo' ? 'What should I do about the interruption' : 'What time does the water truck come'
    return `${lead}${purok}${day}${period}${where}?`
  }
  if (topic === 'notices') return `${s.ordinal === 0 ? 'The first notice' : s.ordinal === 1 ? 'The second notice' : s.ordinal === -1 ? 'The last notice' : 'That notice'}${s.attr === 'where' ? ': which areas does it cover' : s.attr === 'time' || s.attr === 'duration' ? ': when does it start and end' : ': what does it say'}?`
  if (topic === 'report') return `${mem.ref ? `Report ${mem.ref}` : 'My report'}${s.attr === 'status' ? ': what is its status' : s.attr === 'latest' ? ': what is the latest update' : s.attr === 'submitted' || s.attr === 'time' ? ': when did I send it' : s.attr === 'video' ? ': is a video attached' : ': what are the details'}?`
  return ''
}

function core(input: string, ctx: ChatCtx): ChatReply {
  const t = lingo(input)
  const tr = T[ctx.lang]
  const mentioned = detectBarangay(input)
  const psgc = mentioned ?? ctx.lastPsgc ?? ctx.areaPsgc // conversation context beats the saved barangay
  const name = psgc ? brgyName(psgc) : ''
  const needArea = (): ChatReply => ({ text: tr.needArea })
  const sample = [SAMPLE_NOTE]

  // 0. Conversation: small talk and clearly unrelated questions, unless the message also asks for something concrete.
  const concrete = [RX.track, RX.leak, RX.report, RX.quality, RX.nowater, RX.status, RX.pressure, RX.ration, RX.schedule, RX.notice, RX.howto, RX.video].some((r) => r.test(t)) || /HUT-[A-Z0-9]{6}/.test(input.toUpperCase())
  const kind = detectKind(t)
  if (kind && !concrete && (SMALL.has(kind) || kind === 'far')) return converse(kind, input, ctx, psgc, tr)

  // 0a. Commands for the report in progress (said or typed), and "stop"
  const sc = scripts(ctx.lang)
  if (RX.stopTalk.test(t)) return { text: '', silent: true, command: 'stop' }
  const wantsLoc = RX.useLoc.test(t)
  if (wantsLoc && !(RX.leak.test(t) || RX.report.test(t) || RX.nowater.test(t) || RX.pressure.test(t) || RX.quality.test(t))) {
    return ctx.draftActive ? { text: '', silent: true, command: 'use-location' } : { text: sc.locAsk, voice: sc.locAsk, sources: ['HUTline reporting guide'] }
  }
  if (ctx.draftActive && RX.recordNow.test(t) && !RX.report.test(t)) return { text: sc.videoOpen, voice: sc.videoOpen, command: 'record-video', sources: ['HUTline evidence guidance'] }

  // 1. Tracking
  const ref = input.toUpperCase().match(/HUT-[A-Z0-9]{6}/)?.[0]
  if (ref || RX.track.test(t)) {
    if (!ctx.signedIn) return { text: tr.trackSignIn, actions: [{ id: 'sign-in', label: tr.a.signIn }] }
    if (ref) {
      const r = ctx.reports.find((x) => x.ref === ref)
      return r ? { topic: 'report', text: tr.track, voice: reportVoice(ctx.lang, r, ctx.now), memory: { ref: r.ref }, cards: [{ type: 'report', ref: r.ref }], sources: [`Report ${r.ref}`] } : { text: tr.trackRef(ref), sources: ['No matching report on this account'] }
    }
    if (!ctx.reports.length) return { text: tr.trackNone, voice: sc.report.none }
    const sorted = [...ctx.reports].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
    const latest = sorted[0]
    const others = RX.all.test(t) ? sorted.slice(1) : []
    return { topic: 'report', text: tr.track, voice: reportVoice(ctx.lang, latest, ctx.now, others), memory: { ref: latest.ref, list: { kind: 'report', ids: sorted.map((x) => x.ref) } }, followUps: chipsFor(ctx.lang, 'report'), cards: [{ type: 'report', ref: latest.ref }], sources: [`Report ${latest.ref}`] }
  }

  // 1a. How-to and step-by-step follow-ups (uses the previous topic)
  const asksHow = RX.howto.test(t) && (RX.report.test(t) || RX.leak.test(t) || /(problem|reklamo|complain)/.test(t))
  const followSteps = RX.steps.test(t) && (ctx.lastTopic === 'howto' || ctx.lastTopic === 'report')
  if (asksHow || followSteps) {
    return { topic: 'howto', text: tr.howto(followSteps && !asksHow ? tr.howStep : tr.howIntro), actions: [{ id: 'review-report', label: tr.a.start }], sources: ['HUTline reporting guide'] }
  }

  // 1b. Questions about attaching video (only when not already describing a problem)
  if (RX.video.test(t) && !RX.leak.test(t) && !RX.report.test(t)) {
    return { text: tr.video, actions: [{ id: 'record-video', label: tr.a.record }], sources: ['HUTline evidence guidance'] }
  }

  // 1b1. The open draft and the panel over the call: read it, show it again, close it
  if (RX.panelWord.test(t) && !RX.leak.test(t) && !RX.nowater.test(t) && !RX.pressure.test(t)) {
    const isDraft = /\b(draft|report)\b/.test(t) || ctx.panel === 'draft'
    if (RX.panelClose.test(t) && (ctx.panel || /\b(overlay|panel|pop ?up|draft)\b/.test(t))) {
      const m = ctx.lang === 'en' ? 'Closed. Your draft is kept; say “show my draft” to open it again.' : ctx.lang === 'fil' ? 'Isinara ko. Nakatago pa rin ang draft mo; sabihin ang “ipakita ang draft ko” para buksan ulit.' : 'Gisirado nako. Naa gihapon ang imong draft; isulti ang “ipakita ang draft nako” aron ablihan balik.'
      return { text: m, voice: m, command: 'close-panel' }
    }
    if (RX.panelShow.test(t) && isDraft) {
      const v = draftVoice(ctx.lang, ctx.draft)
      return { topic: 'report', text: v, voice: v, command: ctx.draft && ctx.draftActive ? 'show-draft' : undefined, cards: ctx.draftActive ? [{ type: 'draft' }] : undefined, sources: ['Your draft (not submitted)'] }
    }
    if (RX.panelRead.test(t) && isDraft) {
      const v = draftVoice(ctx.lang, ctx.draft)
      return { topic: 'report', text: v, voice: v, command: ctx.draftActive ? 'show-draft' : undefined, sources: ['Your draft (not submitted)'] }
    }
  }

  // 1b2. Working on a draft that is already open: "the detail is …", "pin it in Suarez"
  if (ctx.draftActive && !RX.leak.test(t) && !RX.nowater.test(t) && !RX.pressure.test(t)) {
    const asksDetail = RX.detail.test(t)
    const wantsPin = RX.pin.test(t) && /\b(location|lokasyon|map|mapa|barangay|purok|pin)\b/.test(t)
    const purok = t.match(/\bpurok\s*(\d{1,2})\b/)?.[1]
    if (asksDetail || wantsPin) {
      const where = mentioned ? brgyName(mentioned) : ''
      const pk = purok ? `Purok ${purok}` : ''
      const L = ctx.lang
      const say = [
        // HUTTIE never writes the details: they are the person's own words, typed in the box
        asksDetail ? (L === 'en' ? 'Please type the details yourself in the Details box on the draft.' : L === 'fil' ? 'Pakilagay mo mismo ang mga detalye sa kahon ng Mga detalye sa draft.' : 'Palihug isulat nimo ang mga detalye sa Details nga kahon sa draft.') : '',
        pk ? (L === 'en' ? `I set the purok to ${pk}.` : L === 'fil' ? `Itinakda ko ang purok sa ${pk}.` : `Gibutang nako ang purok sa ${pk}.`) : '',
        wantsPin ? (L === 'en' ? `${where ? `I’ll open the map at ${where}` : 'I’ll open the map'}. Move the pin onto the exact spot and confirm it.` : L === 'fil' ? `${where ? `Bubuksan ko ang mapa sa ${where}` : 'Bubuksan ko ang mapa'}. Ilagay ang pin sa eksaktong lugar at kumpirmahin.` : `${where ? `Ablihan nako ang mapa sa ${where}` : 'Ablihan nako ang mapa'}. Ibutang ang pin sa eksaktong lugar ug kumpirmaha.`) : '',
      ].filter(Boolean).join(' ')
      return { topic: 'report', text: say, voice: say, place: mentioned, command: wantsPin ? 'open-map' : undefined, draftPatch: { ...(pk ? { sitio: pk } : {}), ...(mentioned ? { suggestedBarangay: mentioned } : {}) }, sources: ['Your message (draft only, nothing submitted)'] }
    }
  }

  // 1c. Duplicate awareness: "has anyone reported this?" and "is this report a duplicate?"
  if (RX.dup.test(t)) {
    if (!psgc) return needArea()
    const category = inferCategory(t)
    const o = { mine: ctx.reports, community: COMMUNITY_REPORTS, now: ctx.now }
    const dup = category ? areaDuplicate(category, psgc, o) : null
    const text = dupAnswer(ctx.lang, psgc, category, o, dup)
    return { topic: 'report', text, voice: text, place: psgc, cards: dup?.kind === 'notice' ? [{ type: 'notice', id: dup.notice.id }] : undefined, sources: ['Active notices and open reports'] }
  }

  // 2. Start a draft only after a clear request to create or file one.
  if (RX.reportStart.test(t)) {
    const category = inferCategory(t)
    // No water or low pressure already covered by a notice or an open report: say so now instead of drafting a duplicate.
    const dupArea = mentioned ?? psgc
    const early = category && dupArea ? areaDuplicate(category, dupArea, { mine: ctx.reports, community: COMMUNITY_REPORTS, now: ctx.now }) : null
    if (early) {
      const msg = dupVoice(ctx.lang, early, brgyName(dupArea!))
      return { topic: 'report', text: msg, voice: msg, place: dupArea, cards: early.kind === 'notice' ? [{ type: 'notice', id: early.notice.id }] : undefined, sources: ['Active notices and open reports'] }
    }
    const draft: Partial<ReportDraft> = { category, description: '', suggestedBarangay: mentioned, from: 'chat' } // HUTTIE never writes the details; the person types them
    return {
      topic: 'report',
      voice: category ? sc.draftSaid(catLabel(category), mentioned ? brgyName(mentioned) : '') : tr.draftNoCat,
      command: wantsLoc ? 'use-location' : undefined,
      text: category ? tr.draft(catLabel(category), mentioned ? brgyName(mentioned) : '') : tr.draftNoCat,
      cards: [{ type: 'draft' }],
      actions: category ? [{ id: 'confirm-location', label: tr.a.confirm }, { id: 'record-video', label: tr.a.record }, { id: 'review-report', label: tr.a.review }] : [{ id: 'review-report', label: tr.a.review }],
      draft,
      sources: ['Your message (draft only, nothing submitted)'],
    }
  }

  // 3. Water quality: never claim safety
  if (RX.quality.test(t)) {
    return {
      text: tr.quality,
      sources: ['No approved water-quality guidance is published'],
    }
  }

  // 4. Service status
  if (RX.nowater.test(t) || RX.pressure.test(t) || RX.status.test(t)) {
    if (!psgc) return needArea()
    const s = serviceFor(psgc, ctx.now)
    const cards: ChatCard[] = [{ type: 'status', psgc }]
    if (s.notice) {
      const restore = s.notice.restoreBy ? tr.restoreBy(relDayTimeMid(s.notice.restoreBy, ctx.now)) : tr.restoreNone
      cards.push({ type: 'notice', id: s.notice.id })
      const trucks = supplyOutage(psgc) ? ` ${tr.trucks}` : ''
      if (trucks) cards.push({ type: 'ration', psgc })
      return { topic: 'status', text: tr.notice(name, s.notice.title[ctx.lang], restore) + trucks, voice: statusVoice(ctx.lang, psgc, ctx.now, t), memory: { noticeId: s.notice.id }, followUps: supplyOutage(psgc) ? chipsFor(ctx.lang, 'status') : undefined, cards, sources: [`Notice ${s.notice.id}`, ...sample] }
    }
    let text = s.state === 'supply' && s.current ? tr.supply(name, fmtTime(s.current[1])) : s.state === 'next' && s.next ? tr.next(name, relDayTimeMid(s.next[0], ctx.now)) : tr.none(name)
    if (s.upcoming) text += ` ${tr.upcoming(relDayTimeMid(s.upcoming.startsAt, ctx.now), s.upcoming.title[ctx.lang])}`
    return { topic: 'status', text, cards, sources: [s.state === 'none' ? `No published notice or schedule for ${name}` : `Supply schedule for ${name}`, ...sample] }
  }

  // Mentioning a leak or report is not permission to open a report draft.
  if (RX.leak.test(t) || RX.report.test(t)) return { topic: 'report', text: tr.reportOffer, voice: tr.reportOffer, sources: ['HUTline reporting guide'] }

  // 4b. Everyday topics with a water angle (rain, heat, bills, saving, storing, chores, family, work)
  if (kind && !SMALL.has(kind) && kind !== 'far') return converse(kind, input, ctx, psgc, tr)

  // 5. Ration / schedule
  if (RX.ration.test(t)) {
    if (!psgc) return needArea()
    const qa = rationQA(ctx.lang, psgc, parseSlots(t, ctx.now), ctx.now, ctx.memory ?? {})
    return qa
      ? { ...fromQA(qa, psgc), actions: [{ id: 'open-schedule', label: tr.a.schedule }], sources: sample }
      : { text: tr.rationNone(name), sources: [`No ration rotation published for ${name}`] }
  }
  if (RX.schedule.test(t)) {
    if (!psgc) return needArea()
    if (supplyOutage(psgc)) {
      const sl = parseSlots(t, ctx.now)
      const qa = sl.attr === 'duration' ? statusQA(ctx.lang, psgc, 'duration', ctx.now) : rationQA(ctx.lang, psgc, sl, ctx.now, ctx.memory ?? {})
      return { ...(qa ? fromQA(qa, psgc) : { topic: 'ration' as const }), text: tr.onHold(name), voice: qa ? `${tr.onHold(name)} ${qa.voice}` : tr.onHold(name), cards: [{ type: 'ration', psgc }], actions: [{ id: 'open-schedule', label: tr.a.schedule }], sources: sample }
    }
    const sa = supplyAnswer(ctx.lang, psgc, t, ctx.now)
    return hasSchedule(psgc)
      ? { topic: 'schedule', text: tr.schedule(name), voice: sa?.voice, memory: sa ? { voice: sa.voice } : undefined, cards: [{ type: 'supply', psgc }], actions: [{ id: 'open-schedule', label: tr.a.schedule }], sources: sample }
      : { text: tr.scheduleNone(name), sources: [`No supply schedule published for ${name}`] }
  }

  // 6. Notices
  if (RX.notice.test(t)) {
    if (!psgc) return needArea()
    const list = noticesFor(psgc, ANNOUNCEMENTS).filter((a) => phaseOf(a, ctx.now) !== 'ended')
    return list.length
      ? { topic: 'notices', text: tr.notices(name), voice: `${tr.notices(name)} ${noticesVoice(ctx.lang, list.map((a) => a.id))}`, memory: { noticeId: list[0].id, list: { kind: 'notice', ids: list.map((a) => a.id) } }, followUps: list.length > 1 ? chipsFor(ctx.lang, 'notices') : undefined, cards: list.map((a) => ({ type: 'notice' as const, id: a.id })), actions: [{ id: 'open-updates', label: tr.a.updates }], sources: [...list.map((a) => `Notice ${a.id}`), ...sample] }
      : { text: tr.noticesNone(name), sources: [`No active notices for ${name}`] }
  }

  if (GREETING.test(t) || RX.hello.test(t)) {
    const v = VOICE[ctx.lang]
    const hi = GREETING.test(t) ? `${v.say.greet(periodOf(t, new Date(ctx.now).getHours()))} ` : ''
    return { text: `${hi}${tr.hello}${psgc ? ` ${lensFor(psgc, ctx, v)}` : ''}` }
  }
  // Not a water question and not clearly unrelated: acknowledge it, then bring it back to water.
  const v = VOICE[ctx.lang]
  const line = pick(v.say.relate, t)
  return { text: typeof line === 'string' ? line : line({ b: name, lens: lensFor(psgc, ctx, v) }), sources: ['No published source matches this question'] }
}

export const NOTICE_FOR_CARD = annById

const TOPIC_WORD: Record<Topic, string> = { status: 'no water', schedule: 'schedule', ration: 'ration', notices: 'notice', report: '', howto: '' }

/** Public entry: remembers the barangay and topic of this conversation so follow-ups work until the chat is reset. */
export function respond(input: string, ctxIn: ChatCtx): ChatReply {
  const t = lingo(input)
  // Answer in the language the person wrote in (Bisaya or Tagalog), even if the app is set to English.
  const ctx: ChatCtx = { ...ctxIn, lang: detectLang(t) ?? ctxIn.lang }
  const place = detectBarangay(input)
  const hasIntent = [RX.track, RX.howto, RX.leak, RX.report, RX.quality, RX.nowater, RX.pressure, RX.status, RX.ration, RX.schedule, RX.notice, RX.video, RX.hello].some((r) => r.test(t))
  const mem: Memory = ctx.memory ?? {}
  const words = t.split(' ').length
  const L = ctx.lang
  const slots = parseSlots(t, ctx.now)
  const psgcNow = place ?? ctx.lastPsgc ?? ctx.areaPsgc
  /** The frame is only alive for a few turns after the topic was last mentioned (like a Dialogflow context lifespan). */
  const live = !!ctx.lastTopic && (mem.age ?? 0) <= 5
  const done = (r: ChatReply): ChatReply => ({ ...r, ...(place ? { place } : {}), lang: ctx.lang })
  // working on the open draft (pin the map at a barangay or purok, ask for the details box) goes straight to the draft handler
  if (ctx.draftActive && !RX.leak.test(t) && !RX.nowater.test(t) && !RX.pressure.test(t) && (RX.detail.test(t) || (RX.pin.test(t) && /\b(location|lokasyon|map|mapa|barangay|purok|pin)\b/.test(t)))) return done(core(input, ctx))
  // "repeat that" says the last answer again
  if (RX.repeat.test(t) && mem.voice && words <= 7) return done({ text: scripts(L).again, voice: mem.voice, memory: mem })
  // "what did I just ask?" / "recap"
  if (/\b(what did i (just )?ask|ano (ang )?tinanong ko|unsa (ang )?(akong )?gipangutana)\b/.test(t)) { const v = lastQuestionVoice(L, mem); if (v) return done({ text: v, voice: v }) }
  if (/\b(recap|summar(y|ise|ize)|what have we (talked|discussed)|buod|katingbanan)\b/.test(t)) { const v = recapVoice(L, mem); if (v) return done({ text: v, voice: v }) }
  // "more details" / "read it all": the full version of whatever was just discussed
  if (RX.more.test(t) && !place && words <= 9 && ctx.lastTopic) {
    const psgc = psgcNow
    if (ctx.lastTopic === 'ration' && psgc) { const ra = rationAnswer(L, psgc, 'full', ctx.now); if (ra) return done({ topic: 'ration', text: ra.text, voice: ra.voice, memory: ra.memory, cards: [{ type: 'ration', psgc }] }) }
    if ((ctx.lastTopic === 'status' || ctx.lastTopic === 'notices') && mem.noticeId) { const v = noticesVoice(L, [mem.noticeId]); return done({ topic: ctx.lastTopic, text: scripts(L).again, voice: v, memory: { ...mem, voice: v }, cards: [{ type: 'notice', id: mem.noticeId }] }) }
    if (ctx.lastTopic === 'report' && mem.ref) { const r = ctx.reports.find((x) => x.ref === mem.ref); if (r) { const v = reportVoice(L, r, ctx.now, ctx.reports.filter((x) => x.ref !== r.ref)); return done({ topic: 'report', text: scripts(L).again, voice: v, memory: { ...mem, voice: v }, cards: [{ type: 'report', ref: r.ref }] }) } }
  }
  // grounded FAQ (privacy, repair times, why a video, location, languages, emergencies, what a rotation is)
  const faq = faqAnswer(t, L)
  if (faq && !/\b(report|reklamo)\b.*\b(leak|tagas)\b/.test(t)) return done({ text: faq, voice: faq, sources: ['HUTline help'] })

  // a topic word of its own ('schedule', 'notices') starts that topic; it is not a follow-up about the previous one
  const topicCue = [RX.ration, RX.status, RX.nowater, RX.track, RX.leak, RX.report, RX.quality, RX.pressure, /\b(schedule|iskedyul|skedyul|supply windows?)\b/, /\b(notices?|announce\w*|abiso|anunsyo|pahibalo)\b/].some((r) => r.test(t))
  // the frame carried into this turn: purok / day / period survive until the person changes them
  const carry = (): Slots => {
    const fresh = !!slots.all || slots.dayWord === 'week' || slots.attr === 'next'
    return {
      ...slots,
      puroks: slots.puroks ?? (slots.bare && mem.expect === 'purok' ? [slots.bare] : slots.setPurok || fresh ? undefined : mem.purok ? [mem.purok] : undefined),
      day: slots.day ?? (fresh ? undefined : mem.day),
      dayWord: slots.dayWord ?? (fresh ? undefined : mem.dayWord),
      period: slots.period ?? (fresh ? undefined : mem.period),
    }
  }
  const outageHere = !!psgcNow && !!rationFor(psgcNow)
  const asQA = (qa: QA | null, merged: Slots): ChatReply | null =>
    qa ? done({ ...fromQA(qa, psgcNow), understood: (isElliptical(slots, words) || (merged.puroks && !slots.puroks) || (merged.day !== undefined && slots.day === undefined)) && live ? rewrite(qa.topic, merged, psgcNow ?? '', { ...mem, ...qa.memory }) : undefined, actions: qa.topic === 'ration' ? [{ id: 'open-schedule', label: T[L].a.schedule }] : undefined }) : null

  // "my purok is 5": remember it, and answer about it if a truck question was open
  if (slots.setPurok && !topicCue && outageHere && psgcNow) {
    const merged = { ...carry(), puroks: [slots.setPurok], attr: slots.attr ?? 'time' as const }
    const r = asQA(rationQA(L, psgcNow, merged, ctx.now, mem), merged)
    if (r) return { ...r, memory: { ...r.memory, myPurok: slots.setPurok, purok: slots.setPurok } }
  }
  // answering "Which purok are you in?" with just a number
  if (mem.expect === 'purok' && slots.bare && psgcNow && outageHere) {
    const merged = { ...carry(), setPurok: slots.bare }
    const r = asQA(rationQA(L, psgcNow, merged, ctx.now, mem), merged)
    if (r) return { ...r, memory: { ...r.memory, myPurok: slots.bare, purok: slots.bare } }
  }
  // explicit truck words inside an ongoing conversation ("next truck?", "and purok 6?")
  if (RX.ration.test(t) && !place && live && outageHere && psgcNow && (ctx.lastTopic === 'ration' || ctx.lastTopic === 'status')) {
    const merged = carry()
    const r = asQA(rationQA(L, psgcNow, merged, ctx.now, mem), merged)
    if (r) return r
  }
  // short follow-ups with no topic of their own ("what about tomorrow?", "where are the stops?", "the second one", "is it fixed?")
  if (live && !topicCue && !place && isElliptical(slots, words)) {
    const merged = carry()
    if ((ctx.lastTopic === 'ration' || ctx.lastTopic === 'status') && psgcNow) {
      const why = slots.attr === 'why' || slots.attr === 'duration' || slots.attr === 'todo'
      const qa = why ? statusQA(L, psgcNow, slots.attr, ctx.now) : outageHere ? rationQA(L, psgcNow, merged, ctx.now, mem) : null
      const r = asQA(qa, merged)
      if (r) return r
    }
    if (ctx.lastTopic === 'notices' && psgcNow) {
      const ids = mem.list?.kind === 'notice' ? mem.list.ids : noticesFor(psgcNow, ANNOUNCEMENTS).filter((a) => phaseOf(a, ctx.now) !== 'ended').map((a) => a.id)
      const r = asQA(noticeQA(L, ids, slots, mem, ctx.now), merged)
      if (r) return r
    }
    if (ctx.lastTopic === 'report' && ctx.signedIn) {
      const r = asQA(reportQA(L, ctx.reports, slots, mem, ctx.now), merged)
      if (r) return r
    }
    if (ctx.lastTopic === 'schedule' && psgcNow) {
      const r = asQA(supplyQA(L, psgcNow, merged, ctx.now), merged)
      if (r) return r
    }
  }
  // "How about Tibanga?" right after a status/schedule/ration/notices answer repeats that topic for the new barangay.
  if (place && !hasIntent && ctx.lastTopic && TOPIC_WORD[ctx.lastTopic]) {
    return { ...core(`${TOPIC_WORD[ctx.lastTopic]} ${input}`, { ...ctx, lastTopic: undefined }), place, lang: ctx.lang }
  }
  const r = core(input, ctx)
  return place ? { ...r, place, lang: ctx.lang } : { ...r, lang: ctx.lang }
}

/** Everything HUTTIE remembers about the current chat. */
export interface ConvState { lastTopic?: Topic; lastPsgc?: string; memory: Memory }
export const EMPTY_CONV: ConvState = { memory: {} }
const mergeMem = (a: Memory, b?: Memory): Memory => {
  const out: Memory = { ...a }
  for (const [k, v] of Object.entries(b ?? {})) if (v !== undefined) (out as Record<string, unknown>)[k] = v
  return out
}

/**
 * One turn: answer, then update the frame. The frame keeps purok, day, report, notice and the last thing said; it counts turns
 * since the topic was last touched so it can expire, and keeps a short history for "what did I ask" and recaps.
 */
export function step(state: ConvState, input: string, env: Omit<ChatCtx, 'lastTopic' | 'lastPsgc' | 'memory'>): { reply: ChatReply; state: ConvState } {
  const reply = respond(input, { ...env, lastTopic: state.lastTopic, lastPsgc: state.lastPsgc, memory: state.memory })
  // asking something new clears an old question we were waiting on, and a stale frame forgets its day, purok and period
  const prior = { ...state.memory, expect: undefined as Memory['expect'] }
  const expired = (state.memory.age ?? 0) > 5 && !reply.topic
  const base: Memory = expired ? { myPurok: state.memory.myPurok, history: state.memory.history } : prior
  let mem = mergeMem(base, reply.memory)
  if (reply.memory && 'purok' in reply.memory === false && reply.topic === 'ration') mem = { ...mem, purok: undefined }
  const voice = reply.silent ? state.memory.voice : (reply.voice ?? reply.text)
  const history = [...(state.memory.history ?? []), { q: input.trim().slice(0, 120), a: (reply.voice ?? reply.text).slice(0, 200), topic: reply.topic }].slice(-10)
  const topic = reply.topic ?? (expired ? undefined : state.lastTopic)
  mem = { ...mem, voice, history, age: reply.topic ? 0 : (state.memory.age ?? 0) + 1, expect: reply.memory?.expect }
  return { reply, state: { lastTopic: topic, lastPsgc: reply.place ?? state.lastPsgc, memory: mem } }
}
