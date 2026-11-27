import type { Lang } from '../types'
import { BARANGAYS } from '../data/sample'
import { distance } from './lingo'

/* Browser speech APIs have no shipped typings. */
export interface SpeechRec {
  lang: string; continuous: boolean; interimResults: boolean
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string; confidence?: number } }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void; stop(): void; abort(): void
}
type RecCtor = new () => SpeechRec
const ctor = (): RecCtor | undefined =>
  typeof window === 'undefined' ? undefined : ((window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: RecCtor }).webkitSpeechRecognition)

export const speechInSupported = () => !!ctor()
export const speechOutSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
export const newRecognizer = (): SpeechRec | undefined => { const C = ctor(); return C ? new C() : undefined }

/** Recognition languages. Browsers have no Cebuano model, so Bisaya is listened to with the Filipino one. */
export const RECOG_LANG: Record<Lang, string> = { en: 'en-PH', fil: 'fil-PH', ceb: 'fil-PH' }

/** Speech recognizers often mishear the name, so the wake phrase accepts the usual lookalikes. */
const NAME = '(?:huttie|hutty|hutti|hutie|huti|hoodie|hudi|hati|hardy|hotty|hottie|hootie|hatty|haati)'
const WAKE = new RegExp(`\\b(?:hey|hi|hello|okay|ok|oy|uy|hoy|kumusta|musta)[\\s,.!]*${NAME}\\b[\\s,.!?]*`, 'i')

/** Detects "Hey HUTTIE …" and returns what was said after it. */
export function wakeCommand(transcript: string): { woke: boolean; command: string } {
  const m = transcript.match(WAKE)
  if (!m || m.index === undefined) return { woke: false, command: '' }
  return { woke: true, command: transcript.slice(m.index + m[0].length).trim() }
}

/**
 * How the voice should say names it would otherwise get wrong ("Purok 4" came out as "Piroc IV", "Pala-o" as "Palo"). These are
 * respellings checked by listening to the result, applied to the English voice only.
 */
const SAY: [RegExp, string][] = [
  [/\bPuroks\b/g, 'Poo rocks'], [/\bPurok\b/g, 'Poo rock'], [/\bpuroks\b/g, 'poo rocks'], [/\bpurok\b/g, 'poo rock'],
  [/\bPala-o\b/g, 'Pah lah oh'], [/\bSuarez\b/g, 'Swah rez'], [/\bMahayahay\b/g, 'Mah-hah-yah-hay'],
  [/\bbarangays\b/gi, 'bah-rahn-guys'], [/\bbarangay\b/gi, 'bah-rahn-guy'],
]
const pronounce = (s: string) => SAY.reduce((t, [rx, to]) => t.replace(rx, to), s)

/** "3:00 PM" -> "3 in the afternoon", "6:30 AM" -> "6 30 in the morning": voices read bare clock digits as "3, 0 0" and often mix up AM and PM. */
function clockEn(h: string, m: string, ap: string): string {
  const hh = +h, mm = +m, pm = ap.toUpperCase() === 'PM'
  const hour = hh % 12 === 0 ? 12 : hh % 12
  const when = !pm ? (hour === 12 ? 'at night' : 'in the morning') : hour === 12 ? 'at noon' : hour < 6 ? 'in the afternoon' : hour < 9 ? 'in the evening' : 'at night'
  const mins = mm === 0 ? '' : mm < 10 ? ` oh ${mm}` : ` ${mm}`
  return `${hour}${mins} ${when}`
}

/** Plain text that sounds right when read aloud. */
export function speakable(text: string): string {
  return pronounce(text
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[“”"]/g, '')
    .replace(/(\d{1,2}):(\d{2})\s*(AM|PM)\s*[–-]\s*(\d{1,2}):(\d{2})\s*(AM|PM)/gi, (_m, h1, m1, a1, h2, m2, a2) => `from ${clockEn(h1, m1, a1)} to ${clockEn(h2, m2, a2)}`)
    .replace(/(\d{1,2}):(\d{2})\s*(AM|PM)/gi, (_m, h, m, ap) => clockEn(h, m, ap))
    .replace(/Puroks?\s*(\d)\s*[–-]\s*(\d)/gi, (m, a, b) => `${/^Puroks/i.test(m) ? 'Puroks' : 'Purok'} ${a} to ${b}`)
    .replace(/\bHUTline\b/g, 'Hut line')
    .replace(/\bHUTTIE\b/g, 'Huttie')
    .replace(/\b(WA|HUT)-([A-Z0-9-]+)/g, (_m, p, rest) => `${p} ${String(rest).replace(/-/g, '').split('').join(' ')}`)
    .replace(/[·•]/g, ',')
    .replace(/\s*\n+\s*/g, '. ')
    .replace(/\s{2,}/g, ' ')
    .trim())
}

/** Best installed voice for a language; undefined when the device has none (the browser then uses its default). */
export function pickVoice(lang: Lang): SpeechSynthesisVoice | undefined {
  if (!speechOutSupported()) return undefined
  const voices = window.speechSynthesis.getVoices()
  const want = lang === 'en' ? ['en-PH', 'en-US', 'en-GB', 'en'] : ['fil-PH', 'fil', 'tl-PH', 'tl', 'en-PH']
  for (const w of want) {
    const v = voices.find((x) => x.lang.replace('_', '-').toLowerCase().startsWith(w.toLowerCase()))
    if (v) return v
  }
  return undefined
}

/* ---- text for the Bisaya and Tagalog voices ----
 * Those voices have no digits or English clock words, so times, puroks and numbers are written out the way people say them
 * in both languages (Spanish-style: "alas tres", "kwatro").
 */
const ONES = ['sero', 'uno', 'dos', 'tres', 'kwatro', 'singko', 'sais', 'siyete', 'otso', 'nuwebe']
const TEENS = ['diyes', 'onse', 'dose', 'trese', 'katorse', 'kinse', 'disisais', 'disisiyete', 'disiotso', 'disinuwebe']
const TENS = ['', '', 'bente', 'trenta', 'kuwarenta', 'singkwenta', 'sesenta', 'setenta', 'otsenta', 'nobenta']
export function numberWords(n: number): string {
  if (n < 10) return ONES[n]
  if (n < 20) return TEENS[n - 10]
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ` y ${ONES[n % 10]}` : '')
  return String(n).split('').map((d) => ONES[+d]).join(' ')
}

export function speakableLocal(text: string, lang: Lang): string {
  if (lang === 'en') return speakable(text) // the English server voice reads normal English
  const ceb = lang === 'ceb'
  const to = ceb ? 'hangtod' : 'hanggang'
  const part = (h: number, ap: string) => (ap === 'AM' ? (ceb ? 'sa buntag' : 'ng umaga') : h === 12 ? (ceb ? 'sa udto' : 'ng tanghali') : h < 6 ? (ceb ? 'sa hapon' : 'ng hapon') : (ceb ? 'sa gabii' : 'ng gabi'))
  const clock = (h: string, m: string, ap: string) => {
    const hh = +h, mm = +m
    const base = `${hh % 12 === 1 ? 'ala' : 'alas'} ${numberWords(hh % 12 === 0 ? 12 : hh % 12)}`
    return `${base}${mm === 0 ? '' : mm === 30 ? ' y medya' : ` ${numberWords(mm)}`} ${part(hh, ap.toUpperCase())}`
  }
  return text
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\b(?:WA|HUT)-[A-Z0-9-]+/g, '')
    .replace(/[“”"]/g, '')
    .replace(/(\d{1,2}):(\d{2})\s*(AM|PM)\s*[–-]\s*(\d{1,2}):(\d{2})\s*(AM|PM)/gi, (_m, h1, m1, a1, h2, m2, a2) => `${clock(h1, m1, a1)} ${to} ${clock(h2, m2, a2)}`)
    .replace(/(\d{1,2}):(\d{2})\s*(AM|PM)/gi, (_m, h, m, ap) => clock(h, m, ap))
    .replace(/(\d+)\s*[–-]\s*(\d+)/g, (_m, a, b) => `${numberWords(+a)} ${to} ${numberWords(+b)}`)
    .replace(/\d+/g, (d) => numberWords(+d))
    .replace(/\bHUTline\b/g, 'Hotlayn')
    .replace(/\bHUTTIE\b/g, 'Huti')
    .replace(/[·•]/g, ',')
    .replace(/\s*\n+\s*/g, '. ')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/** Sounds the recogniser writes for a cough, a bark or a hum: nothing to answer. */
export const isNoiseText = (text: string) => { const t = text.trim().replace(/[^\p{L}\s]/gu, '').trim(); return t.length < 2 || /^(?:h+m+|u+h+|u+m+|a+h+|o+h+|e+h+|m+|w+o+f+|b+a+r+k+|a+r+f+|r+u+f+|b+o+w ?w+o+w+|h+a+|h+u+h+)$/i.test(t) }

/**
 * True when the heard words are mostly HUTTIE's own sentence coming back through the microphone, not the person: such a sound must
 * not count as an interruption.
 */
export function isEcho(heard: string, said: string): boolean {
  const w = heard.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean)
  if (!w.length) return false
  const saidWords = said.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean)
  const bag = new Set(saidWords)
  if (w.length === 1) return bag.has(w[0])
  if (w.length === 2) return saidWords.some((word, i) => word === w[0] && saidWords[i + 1] === w[1])
  return w.filter((x) => bag.has(x)).length / w.length >= 0.75
}

/** Sounds Whisper invents out of background noise or silence. */
export const isJunkText = (text: string) => /^(?:thanks? you(?: for watching)?|thank you\.?|bye(?: bye)?|you|okay|ok|so|yeah|the)[.!? ]*$/i.test(text.trim())

/** Talking over HUTTIE only interrupts it when the word "stop" is said ("stop", "stop it", "stop talking", "Huttie stop"). */
export const isStopCommand = (text: string) => { const w = text.toLowerCase().replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).filter(Boolean); return w.length > 0 && w.length <= 4 && w.includes('stop') }

/** "stop", "wait", "hunong"… said on its own while HUTTIE talks: it only stops speaking, it is not a question. */
export const isStopWord = (text: string) => /^(stop|stop it|wait|hold on|enough|ok stop|okay stop|hunong|hunong na|undang|undang na|tama na|sandali|sandali lang|teka|teka lang|hinto|huwag na|ayaw na)[.!? ]*$/i.test(text.trim())

/** Keep a spoken interruption only when the recognizer reports clear speech rather than noise. */
export function isReliableServerBarge(text: string, confidence: number, noSpeechProbability: number): boolean {
  return !!text.trim() && confidence >= -0.75 && noSpeechProbability <= 0.45
}

/** Browser speech recognition has no separate VAD, so require a confident phrase and reject HUTTIE's playback. */
export function isReliableBrowserBarge(text: string, confidence: number | undefined, said: string): boolean {
  const t = text.trim()
  if (!t || isNoiseText(t) || isEcho(t, said)) return false
  if (confidence !== undefined && confidence > 0) return confidence >= 0.72
  return t.split(/\s+/).length >= 2 || isStopWord(t)
}

/** The consonants of a word: recognisers keep these and change the vowels ("Siraz" for Suarez, "Tubanga" for Tibanga). */
const skeleton = (w: string) => w.replace(/[aeiouy]/g, '').replace(/(.)+/g, '$1')
const ONE_WORD = BARANGAYS.map((b) => ({ name: b.name, key: b.name.toLowerCase().replace(/[^a-z]/g, '') })).filter((b) => !/\s/.test(b.name))
/**
 * Speech recognisers spell Iligan place names by sound ("Tubanga", "Palo"). Words that are one or two letters away from a
 * one-word barangay name become that name, so the chat engine recognises them.
 */
export function repairPlaces(text: string): string {
  return text.replace(/[A-Za-z]{4,}/g, (w) => {
    const k = w.toLowerCase()
    let best: { name: string; d: number } | undefined
    for (const b of ONE_WORD) {
      if (k === b.key) return b.name
      if (k[0] === b.key[0] && skeleton(k).length >= 3 && skeleton(k) === skeleton(b.key) && Math.abs(k.length - b.key.length) <= 2 && !/^(?:dialog|trust|trick)$/.test(k)) return b.name
      if (k[0] !== b.key[0] || Math.abs(k.length - b.key.length) > 1) continue
      const max = b.key.length >= 8 ? 2 : 1
      const d = distance(k, b.key, max)
      if (d <= max && (!best || d < best.d)) best = { name: b.name, d }
    }
    return best ? best.name : w
  })
}
