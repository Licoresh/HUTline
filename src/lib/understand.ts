/**
 * Understanding a question as slots + what is being asked, so follow-ups can be resolved against the conversation.
 * The design follows frame-based dialogue (GUS; Jurafsky & Martin, Speech and Language Processing, appendix K): a frame with
 * slots is filled across turns; contexts expire after a few turns (Dialogflow-style lifespans); an elliptical question
 * ("and purok 6?") is rewritten into a complete one using the frame (CANARD / QReCC question rewriting).
 * Input here is already normalised by lingo() (lower case, shortcuts expanded, typos repaired).
 */

export type Attr = 'time' | 'where' | 'who' | 'next' | 'yesno' | 'count' | 'why' | 'duration' | 'todo' | 'status' | 'submitted' | 'latest' | 'video'
export type Period = 'morning' | 'afternoon' | 'evening'

export interface Slots {
  puroks?: number[]
  /** "my purok" / "our purok": the purok the person told us earlier */
  myPurok?: boolean
  /** "my purok is 5" */
  setPurok?: number
  day?: number
  dayWord?: 'today' | 'tomorrow' | 'day' | 'week'
  period?: Period
  ordinal?: number // 0 = first, 1 = second, -1 = last
  all?: boolean
  priority?: boolean
  attr?: Attr
  yn?: boolean
  pronoun?: boolean
  /** a bare number answer ("5") to "Which purok are you in?" */
  bare?: number
}

const NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, uno: 1, dos: 2, tres: 3, kwatro: 4, cuatro: 4, singko: 5, cinco: 5, sais: 6, seis: 6, siyete: 7, siete: 7 }
const NUMS = '(\\d|one|two|three|four|five|six|seven|uno|dos|tres|kwatro|cuatro|singko|cinco|sais|seis|siyete|siete)'
const toNum = (s: string) => (/^\d$/.test(s) ? +s : NUM[s])
const DAY_RX: RegExp[] = [/\b(sunday|domingo|sa linggo|tuwing linggo)\b/, /\b(monday|lunes)\b/, /\b(tuesday|martes)\b/, /\b(wednesday|miyerkules|miercoles)\b/, /\b(thursday|huwebes|hueves)\b/, /\b(friday|biyernes|byernes)\b/, /\b(saturday|sabado)\b/]

export function parseSlots(t: string, now: number): Slots {
  const s: Slots = {}
  const dow = new Date(now).getDay()

  // "my purok is 5" tells HUTTIE where the person lives; "my purok" / "our truck" refers to it later
  const set = t.match(new RegExp(`\\b(?:my|our|akong|aking|amoang|amoa|namin) (?:purok|sitio) (?:is |ay |kay |no |number )?${NUMS}\\b`)) ?? t.match(new RegExp(`\\b(?:i am|im|nasa|ania ko|naa ko) (?:in |sa )?purok ${NUMS}\\b`)) ?? t.match(new RegExp(`\\bsa purok ${NUMS} (?:ako|ko)\\b`))
  if (set) s.setPurok = toNum(set[1])
  if (/\b(my|our|akong|aking|amoang|amoa|namin)\s+(purok|truck|trak|area|sitio)\b|\bfor me\b|\bpara sa akin\b|\bpara nako\b/.test(t) && !set) s.myPurok = true

  const pm = t.match(new RegExp(`\\bpuroks? (?:no |number |numero )?${NUMS}(?: (?:to|hanggang|hangtod|and|ug|at|up to) ${NUMS})?\\b`))
  if (pm) {
    const a = toNum(pm[1]), b = pm[2] ? toNum(pm[2]) : a
    if (a && b) s.puroks = Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => Math.min(a, b) + i)
  }
  const bare = t.match(new RegExp(`^(?:purok |sa purok |no |number )?${NUMS}$`))
  if (bare) s.bare = toNum(bare[1])

  if (/\b(tomorrow|bukas|ugma)\b/.test(t)) { s.dayWord = 'tomorrow'; s.day = (dow + 1) % 7 }
  else if (/\b(today|karon|ngayon|karong adlawa|ngayong araw|karong buntag|karong hapon|tonight)\b/.test(t)) { s.dayWord = 'today'; s.day = dow }
  else if (/\b(this week|ngayong linggo|karong semana|week|semana|7 days|seven days)\b/.test(t)) s.dayWord = 'week'
  else for (let d = 0; d < 7; d++) if (DAY_RX[d].test(t)) { s.dayWord = 'day'; s.day = d; break }

  if (/\b(morning|umaga|buntag|am)\b/.test(t) && !/\b\d{1,2} (am|pm)\b/.test(t)) s.period = 'morning'
  else if (/\b(afternoon|hapon|hapun|pm)\b/.test(t) && !/\b\d{1,2} (am|pm)\b/.test(t)) s.period = 'afternoon'
  else if (/\b(evening|night|gabi|gabii)\b/.test(t)) s.period = 'evening'

  if (/\b(first|1st|una|unang|pinaka ?una|number one)\b/.test(t)) s.ordinal = 0
  else if (/\b(second|2nd|ikalawa|ikalawang|pangalawa|ikaduha|ikaduhang)\b/.test(t)) s.ordinal = 1
  else if (/\b(third|3rd|ikatlo|ikatlong|ikatulo|ikatulong)\b/.test(t)) s.ordinal = 2
  else if (/\b(last|final|latest one|pinakahuli|katapusan|katapusang)\b/.test(t)) s.ordinal = -1

  s.all = /\b(full|whole|complete|all|every|lahat|tanan|buong|kompleto)\b/.test(t)
  s.priority = /\b(priority|senior|elderly|pwd|infant|baby|buntis|tigulang|nakatatanda|sanggol|masuso)\b/.test(t)
  s.pronoun = /\b(it|that|this|those|them|iyon|iyan|ito|kana|kini|niini|niana|kanang)\b/.test(t)

  // what is being asked about the thing, most specific first
  const wh = /\b(what|when|where|which|who|why|how|anong|ano|saan|kailan|bakit|sino|aling|gaano|ilan|unsa|unsang|asa|kanus a|ngano|kinsa|pila)\b/.test(t)
  s.yn = (/^(is|are|will|does|do|can|did|has|have|may)\b/.test(t) || /\b(ba|kaha|man)\b/.test(t) || /\b(meron|mayroon|naa|adunay|duna|kasama|apil|moabot|dumating|aabot)\b/.test(t)) && !(/^(what|when|where|which|who|why|how)\b/.test(t))
  if (/\b(when did i (submit|send|report)|kailan ako nag ?report|kanus a ko (nag ?)?report|submitted)\b/.test(t)) s.attr = 'submitted'
  else if (/\b(what (should|can|do) i do|what now|what to do|ano (ang )?gagawin|unsa (ang )?buhaton|unsay buhaton|advice|tips|dapat ko|kinahanglan nako)\b/.test(t)) s.attr = 'todo'
  else if (/\b(why|bakit|ngano|cause|reason|dahilan|hinungdan|what happened|ano nangyari|unsay nahitabo)\b/.test(t)) s.attr = 'why'
  else if (/\b(how long|until when|how many (hours|days)|gaano katagal|hanggang kailan|hangtod kanus a|hangtud kanus a|pila ka oras|restore|restoration|mobalik|babalik|balik)\b/.test(t)) s.attr = 'duration'
  else if (/\b(how many|ilan|pila ka?)\b/.test(t)) s.attr = 'count'
  else if (/\b(next|susunod|sunod|following)\b/.test(t)) s.attr = 'next'
  else if (/\b(where|saan|asa|stops?|hunonganan|hintuan|pickup|kuhaan|makuha|kukuha)\b/.test(t)) s.attr = 'where'
  else if (/\b(which|what) (purok|puroks|group|groups|area|areas)\b|\b(who|sino|kinsa)\b|\b(anong|aling|unsang) (purok|grupo|lugar)\b|\bserved\b/.test(t)) s.attr = 'who'
  else if (/\b(status|fixed|resolved|done|finished|ayos na|giayo na|na ?ayos|tapos na|human na)\b/.test(t)) s.attr = 'status'
  else if (/\b(latest|update|newest|pinakahuli|pinakabag o)\b/.test(t)) s.attr = 'latest'
  else if (/\b(video|clip)\b/.test(t)) s.attr = 'video'
  else if (/\b(what time|when|anong oras|ano oras|unsang oras|kanus a|kailan|oras|schedule|iskedyul)\b/.test(t)) s.attr = 'time'
  else if (s.yn && (s.dayWord || s.puroks || s.myPurok)) s.attr = 'yesno'
  if (s.attr === 'time' && s.yn && !wh) s.attr = 'yesno'
  if (s.attr === undefined && s.yn) s.attr = 'yesno'
  return s
}

/** True when the message carries nothing but slot values / an attribute, i.e. it only makes sense inside a conversation. */
export const isElliptical = (s: Slots, words: number) => words <= 9 && !!(s.puroks || s.myPurok || s.day !== undefined || s.dayWord || s.period || s.ordinal !== undefined || s.attr || s.pronoun || s.priority || s.bare || s.all)
