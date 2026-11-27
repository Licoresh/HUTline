import { BARANGAYS } from '../data/sample'

/** Lower-case, strip accents and punctuation. */
export const norm = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

/** Texting shortcuts and common misspellings in English, Filipino and Bisaya. */
const SHORT: Record<string, string> = {
  // water / no water
  tbig: 'tubig', tubg: 'tubig', tbg: 'tubig', tubi: 'tubig', tubik: 'tubig', h2o: 'water', wtr: 'water', wter: 'water', watr: 'water',
  wla: 'wala', wlaa: 'wala', wlang: 'walang', wlay: 'walay', wa: 'wala', walng: 'walang', waln: 'wala', walai: 'walay',
  nwala: 'nawala', nwalan: 'nawalan', nawlan: 'nawalan', nwlan: 'nawalan', nawalaan: 'nawalan', namatay: 'nawala',
  ngun: 'ngayon', ngayn: 'ngayon', ngyn: 'ngayon', krn: 'karon', karun: 'karon', kron: 'karon', krun: 'karon',
  // questions
  kln: 'kailan', kelan: 'kailan', kaylan: 'kailan', kilan: 'kailan', kanus: 'kanus a', kanusa: 'kanus a', kanos: 'kanus a', kanosa: 'kanus a',
  pno: 'paano', pano: 'paano', pnu: 'paano', paanu: 'paano', unsaun: 'unsaon', usaon: 'unsaon',
  bkt: 'bakit', bkit: 'bakit', nganu: 'ngano',
  // negation / particles
  dli: 'dili', dle: 'dili', dile: 'dili', ndi: 'hindi', hnd: 'hindi',
  // pressure / leak / report
  mhina: 'mahina', mahna: 'mahina', mhna: 'mahina', hnay: 'hinay', hinai: 'hinay', tlo: 'tulo', tmtlo: 'tumutulo', ntlo: 'nagtulo', ngtulo: 'nagtulo',
  sbog: 'sabog', bsag: 'basag', pmutok: 'pumutok', pumtok: 'pumutok',
  rpt: 'report', rprt: 'report', repot: 'report', ripot: 'report', ripurt: 'report', ireprt: 'ireport', irepot: 'ireport', reklmo: 'reklamo', rklamo: 'reklamo',
  trak: 'truck', bumbero: 'truck', bomberos: 'truck', firetruck: 'truck',
  // social
  tnx: 'thanks', thx: 'thanks', tysm: 'thanks', ty: 'thanks', salamt: 'salamat', slmat: 'salamat', slamat: 'salamat', dghan: 'daghang',
  pls: 'please', plz: 'please', plss: 'please', pleez: 'please', hlp: 'help', hel: 'help', tlg: 'tulong', tlng: 'tulong', tabng: 'tabang',
  hlo: 'hello', helo: 'hello', hllo: 'hello', hii: 'hi', musta: 'kumusta', kamusta: 'kumusta', kmusta: 'kumusta', kmst: 'kumusta',
  brwn: 'brown', drty: 'dirty', mddy: 'muddy', gdmorning: 'good morning', gudmorning: 'good morning', gmorning: 'good morning', gdam: 'good morning', gudam: 'good morning', gm: 'good morning', whn: 'when', wen: 'when', cmeback: 'come back',
  oy: 'hello', uy: 'hello', hoy: 'hello', bai: 'hello', dai: 'hello', dong: 'hello', beh: 'hello',
  // misc
  dto: 'dito', dtoi: 'dito', cnu: 'sino', sno: 'sino',
}

/** Multi-word shortcuts, applied before splitting into words. */
const PHRASES: [RegExp, string][] = [
  [/\b(gud|gd|good|gudd) (am|morning|mrng|mrning|mornin)\b/g, 'good morning'],
  [/\b(gud|gd|good) (pm|afternoon|aftrnoon|aftn)\b/g, 'good afternoon'],
  [/\b(gud|gd|good) (eve|evening|evng|nite|night)\b/g, 'good evening'],
  [/\bmaayong (buntag|bntag)\b/g, 'maayong buntag'],
  [/\bwa(la)? nay\b/g, 'wala nay'],
  [/\btracks? (sa|ng|ug|og|sang) (tubig|water)\b/g, 'truck $1 $2'], // a recogniser writes the English word for "trak"
  [/\bmay tubig basat\b/g, 'may tubig ba sa'],
  [/\bwa ?ng ?tubig\b/g, 'walang tubig'],
]

/** Keywords the intent patterns rely on. Typos are repaired towards these. */
const VOCAB = [
  'tubig', 'water', 'walang', 'walay', 'wala', 'nawalan', 'nawala', 'tagas', 'tulo', 'tumutulo', 'nagtulo', 'sabog', 'basag', 'pumutok', 'buak', 'butas',
  'leak', 'leaking', 'burst', 'report', 'ireport', 'reklamo', 'complain', 'complaint', 'mahina', 'hinay', 'huyang', 'pressure', 'rasyon', 'ration', 'rotation',
  'schedule', 'iskedyul', 'kailan', 'oras', 'notice', 'abiso', 'pahibalo', 'anunsyo', 'announcement', 'interruption', 'maintenance', 'paano', 'unsaon', 'giunsa',
  'video', 'track', 'status', 'hello', 'kumusta', 'salamat', 'thanks', 'morning', 'afternoon', 'evening', 'supply', 'window', 'barangay', 'tulong', 'tabang',
  'please', 'help', 'brown', 'dirty', 'muddy', 'smell', 'mabaho', 'marumi', 'maputik', 'hugaw', 'labong', 'tubo', 'pipe', 'meter', 'truck', 'tanker',
  'ulan', 'uran', 'bagyo', 'baha', 'init', 'mainit', 'tipid', 'igib', 'balde', 'bucket', 'ligo', 'labada', 'luto', 'hugas', 'trabaho', 'negosyo', 'bayad', 'singil',
  'karon', 'ngayon', 'tomorrow', 'ugma', 'bukas', 'today', 'purok', 'problem', 'problema', 'problem', 'repair', 'ayuhon', 'giayo', 'inaayos', 'restore', 'balik', 'mobalik', 'babalik',
  'lokasyon', 'location', 'gamita', 'gamitin', 'kasalukuyang', 'camera', 'record',
  'when', 'where', 'what', 'there', 'electricity', 'drinking', 'inom', 'mainom', 'luwas', 'ligtas', 'safe',
]
const VOCAB_SET = new Set(VOCAB)
const STOP = new Set(['there', 'their', 'where', 'which', 'these', 'those', 'about', 'would', 'could', 'should', 'again', 'after', 'before', 'other', 'still', 'while', 'every', 'first', 'right', 'thing', 'think', 'great', 'house', 'those', 'daily', 'later', 'never', 'world', 'water', 'hours', 'night', 'light'])

/** Tokens that belong to barangay names; they are never "corrected" into keywords. */
const BRGY_TOKENS = new Set(BARANGAYS.flatMap((b) => [b.name, ...b.aliases].flatMap((n) => norm(n).split(' '))))

/** Edit distance with an early exit once it exceeds `max`. */
export function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let lo = cur[0]
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      cur[j] = v
      if (v < lo) lo = v
    }
    if (lo > max) return max + 1
    prev = cur
  }
  return prev[b.length]
}

function repair(token: string): string {
  if (token.length < 6 || /\d/.test(token) || VOCAB_SET.has(token) || STOP.has(token) || BRGY_TOKENS.has(token)) return token
  const max = token.length >= 8 ? 2 : 1
  let best: { w: string; d: number } | undefined
  let tie = false
  for (const w of VOCAB) {
    if (w[0] !== token[0] || w.length < 4) continue
    const d = distance(token, w, max)
    if (d > max) continue
    if (!best || d < best.d) { best = { w, d }; tie = false } else if (d === best.d && w !== best.w) tie = true
  }
  return best && !tie ? best.w : token
}

/**
 * Number words after "purok", as speech recognisers write them: "purok for" is Purok 4, "purok to" is Purok 2, "purok ate" is 8, and
 * the Filipino and Bisaya numbers (apat, upat, tatlo, tulo, ...).
 */
const PUROK_NUM: Record<string, number> = {
  one: 1, won: 1, uno: 1, isa: 1, usa: 1, two: 2, to: 2, too: 2, dos: 2, dalawa: 2, duha: 2, three: 3, tree: 3, tres: 3, tatlo: 3, tulo: 3,
  four: 4, for: 4, fore: 4, kwatro: 4, cuatro: 4, apat: 4, upat: 4, five: 5, fife: 5, singko: 5, cinco: 5, lima: 5, six: 6, sics: 6, sais: 6, anim: 6, unom: 6,
  seven: 7, siete: 7, pito: 7, eight: 8, ate: 8, walo: 8, nine: 9, siyam: 9, ten: 10, sampu: 10, napulo: 10,
}
/**
 * Repairs what speech recognisers make of "purok" and the numbers said after it: "puroxix", "puroksis" and "proxies" are Purok 6,
 * "purook", "poo rock" and "pulok" are purok, and number words become digits ("six" -> 6). Used on every spoken sentence.
 */
const NUM_WORD: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 }
export function fixSpeech(input: string): string {
  return input
    // Ambiguous words such as "pro" mean purok only when followed by a purok number.
    .replace(/\b(pro|poro|puro|paroch|parok|porok|puroch|poorock)(s?)[\s,.-]*(?:(?:number|no\.?|numero|num|#)\s*)?(\d{1,2}|[a-z]+)\b/gi, (match, _word, plural, number) => {
      const value = /^\d+$/.test(number) ? Number(number) : PUROK_NUM[number.toLowerCase()] ?? NUM_WORD[number.toLowerCase()]
      return value ? `purok${plural} ${value}` : match
    })
    // "Purok 6" said as one mangled word
    .replace(/\b(?:puroks?|purook|purock|purox|puroc|purog|pulok|prox|proxi|proxy)?(?:ix|is|ies|ics|iks|ex|ksis|ksix|xix|xis|six|sis|sics|siks|sex)\b/gi, (m) => (/^(?:puro|purook|purock|purox|puroc|purog|pulok|prox|proxi|proxy)/i.test(m) && /(?:six|sis|sics|siks|sex|xix|xis|ksis|ksix|ies|ix)$/i.test(m) ? 'purok 6' : m))
    .replace(/\b(?:poo|pu|poor|pur|puh)\s?rock(s?)\b/gi, (_m, s) => `purok${s}`)
    .replace(/\b(?:purook|purock|puroc|purog|purox|pulok|purroc|pooroc|puruk|perok|pirok)(s?)\b/gi, (_m, s) => `purok${s}`)
    .replace(/\bproxies\b|\bproxis\b/gi, 'purok 6')
    .replace(/\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/gi, (w) => String(NUM_WORD[w.toLowerCase()]))
}

const purokNumbers = (s: string) => s.replace(/\b(puroks?)\s+([a-z]+)\b/g, (m, p, w) => (PUROK_NUM[w] ? `${p} ${PUROK_NUM[w]}` : m))

/** Everything the intent matcher sees: lower-case, shortcuts expanded, letters stretched back, typos repaired. */
export function lingo(input: string): string {
  let s = purokNumbers(norm(fixSpeech(input)).replace(/(.)\1{2,}/g, '$1$1')) // "tubiiig" -> "tubiig"; "purok for" -> "purok 4"
  for (const [rx, to] of PHRASES) s = s.replace(rx, to)
  return s
    .split(' ')
    .map((w) => SHORT[w] ?? w)
    .join(' ')
    .split(' ')
    .map(repair)
    .join(' ')
}

/** Barangay detection that survives misspellings ("tibnga", "poblasyon", "pala o"). Exact matches are handled by the caller. */
export function fuzzyBarangay(text: string): string | undefined {
  const words = norm(text).split(' ').filter(Boolean)
  let best: { psgc: string; d: number; len: number } | undefined
  for (const b of BARANGAYS) {
    for (const a of [b.name, ...b.aliases]) {
      const n = norm(a)
      const parts = n.split(' ').length
      if (n.length < 5) continue
      const max = n.length >= 9 ? 2 : 1
      for (let i = 0; i + parts <= words.length; i++) {
        const win = words.slice(i, i + parts)
        if (win.some((w) => VOCAB_SET.has(w) || STOP.has(w))) continue
        const joined = win.join(' ')
        if (joined[0] !== n[0] || joined === n) continue
        const d = distance(joined, n, max)
        if (d <= max && (!best || d < best.d || (d === best.d && n.length > best.len))) best = { psgc: b.psgc, d, len: n.length }
      }
    }
  }
  return best?.psgc
}

const CEB = new Set(['naa', 'naay', 'walay', 'unsa', 'unsay', 'asa', 'karon', 'dili', 'mobalik', 'ngano', 'nganong', 'kaayo', 'gyud', 'akong', 'imong', 'atong', 'adto', 'diri', 'dri', 'balay', 'gamay', 'hugaw', 'giayo', 'nahitabo', 'palihug', 'ug', 'og', 'pila', 'kanus', 'nimo', 'nako', 'amoa', 'inyo', 'ilang', 'niini', 'kana', 'kini', 'mahimo', 'unsaon', 'giunsa', 'nawad', 'sige', 'ra'])
const TGL = new Set(['ngayon', 'kailan', 'paano', 'bakit', 'saan', 'pwede', 'po', 'yung', 'ung', 'naman', 'hindi', 'ako', 'namin', 'nila', 'gripo', 'inaayos', 'pakiusap', 'nang', 'ng', 'dumadating', 'kumuha', 'bumalik', 'babalik', 'mayroon', 'walang', 'nasaan', 'ano', 'anong', 'sino', 'kanto', 'tumutulo', 'ayos', 'kasi', 'pa'])

/** Language of a message when it is clearly Bisaya or Tagalog, so replies can match; otherwise undefined (keep the app language). */
export function detectLang(text: string): 'ceb' | 'fil' | undefined {
  let c = 0, f = 0
  for (const w of norm(text).split(' ')) { if (CEB.has(w)) c++; if (TGL.has(w)) f++ }
  if (c > f) return 'ceb'
  if (f > c) return 'fil'
  return undefined
}
