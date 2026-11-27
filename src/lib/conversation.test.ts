import { describe, expect, it } from 'vitest'
import { EMPTY_CONV, detectBarangay, step, type ConvState } from './chat'
import { NOW, SEED_REPORTS } from '../data/sample'

const tibanga = detectBarangay('Tibanga')!
/** Runs a conversation exactly like the app does: each turn updates the frame. */
function talk(turns: string[], env: Partial<Parameters<typeof step>[2]> = {}) {
  let state: ConvState = EMPTY_CONV
  const out = turns.map((q) => {
    const r = step(state, q, { lang: 'en', areaPsgc: tibanga, signedIn: true, reports: SEED_REPORTS, now: NOW, ...env })
    state = r.state
    return r.reply
  })
  return { out, state }
}
const voice = (r: { voice?: string; text: string }) => r.voice ?? r.text

describe('follow-up questions use the conversation', () => {
  it('truck conversation: purok, then stops, then another day, then the whole schedule', () => {
    const { out } = talk(['when does the truck come to purok 5', 'where are the stops?', 'what about tomorrow?', 'next truck?', 'full schedule'])
    expect(voice(out[0])).toMatch(/Purok 5/)
    expect(voice(out[1])).toMatch(/Purok 5 community center/)
    expect(out[1].understood).toBe('Where are the water truck stops for Purok 5 in Tibanga?')
    expect(voice(out[2])).toMatch(/Tomorrow/)
    expect(voice(out[3])).toMatch(/next truck for Purok 5|serving now|next truck comes/i)
    expect(voice(out[4])).toMatch(/Monday and Thursday/)
    expect(voice(out[4])).toMatch(/Wednesday and Saturday/)
  })
  it('asks which purok when it matters, takes a bare number as the answer, and remembers it', () => {
    const { out, state } = talk(['what time is the truck', '5', 'where are the stops?', 'and my purok tomorrow?'])
    expect(voice(out[0])).toMatch(/Which purok are you in/)
    expect(out[0].followUps).toContain('Purok 5')
    expect(voice(out[1])).toMatch(/Purok 5/)
    expect(voice(out[2])).toMatch(/Purok 5 community center/)
    expect(voice(out[3])).toMatch(/Purok 5/) // "my purok" resolved from what was said earlier
    expect(state.memory.myPurok).toBe(5)
  })
  it('"my purok is 3" is remembered and used for later questions', () => {
    const { out } = talk(['my purok is 3', 'where do I get water?', 'when is my truck?'])
    expect(voice(out[1])).toMatch(/Covered court, Purok 2|Tibanga Barangay Hall/)
    expect(voice(out[2])).toMatch(/Purok 3/)
  })
  it('answers why, how long and what to do from the notice', () => {
    const { out } = talk(['is there water in my area?', 'why?', 'how long will it last?', 'what should I do?'])
    expect(voice(out[1])).toMatch(/damaged distribution pipe/)
    expect(voice(out[2])).toMatch(/No restoration time/)
    expect(voice(out[2])).toMatch(/water trucks serve the barangay/i)
    expect(voice(out[3])).toMatch(/covered containers/)
    expect(out[0].followUps?.length).toBeGreaterThan(0)
  })
  it('resolves "the second one" in a list of notices, then asks about its area', () => {
    const { out } = talk(['any notices?', 'what about the second one?', 'which areas does it cover?'])
    expect(out[0].cards?.length).toBeGreaterThan(1)
    expect(out[1].cards?.[0]).toEqual({ type: 'notice', id: out[0].cards![1].type === 'notice' ? (out[0].cards![1] as { id: string }).id : '' })
    expect(voice(out[2])).toMatch(/applies to/)
  })
  it('answers specific questions about a report in context', () => {
    const { out } = talk(['track my report', 'when did I send it?', 'is there a video?', 'what is its status?'])
    expect(voice(out[1])).toMatch(/You submitted it/)
    expect(voice(out[2])).toMatch(/No video is attached/)
    expect(voice(out[3])).toMatch(/Its status is Under review/)
  })
  it('recalls what was asked and recaps the chat', () => {
    const { out } = talk(['when does the truck come to purok 5', 'is there water in my area?', 'what did I just ask?', 'give me a recap'])
    expect(voice(out[2])).toMatch(/is there water in my area/i)
    expect(voice(out[3])).toMatch(/So far we talked about/)
  })
  it('lets the frame expire after a few unrelated turns', () => {
    const { out } = talk(['when does the truck come to purok 5', 'thanks', 'thanks', 'thanks', 'thanks', 'thanks', 'thanks', 'what about tomorrow?'])
    expect(out[7].topic).not.toBe('ration') // the frame is gone, so "tomorrow" no longer means the truck
  })
  it('works in Bisaya and Filipino', () => {
    const ceb = talk(['unsa ang oras sa trak sa purok 5', 'asa ang hunonganan?', 'unsa ugma?'], { lang: 'ceb' })
    expect(voice(ceb.out[0])).toMatch(/Purok 5/)
    expect(voice(ceb.out[1])).toMatch(/Purok 5 community center/)
    expect(voice(ceb.out[2])).toMatch(/Ugma/)
    const fil = talk(['anong oras ang trak sa purok 2', 'saan ang mga hintuan?'], { lang: 'fil' })
    expect(voice(fil.out[1])).toMatch(/Covered court, Purok 2/)
  })
  it('answers grounded FAQs without inventing facts', () => {
    const { out } = talk(['who can see my video?', 'how long until a crew comes?', 'why do you need a video?'])
    expect(voice(out[0])).toMatch(/Only you and authorized reviewers/)
    expect(voice(out[1])).toMatch(/does not promise a repair or visit time/)
    expect(voice(out[2])).toMatch(/five-second/)
  })
})

describe('HUTTIE spots duplicate reports', () => {
  it('does not draft a no-water report while a notice already covers the barangay', () => {
    const { out } = talk(['report no water in Tibanga'])
    expect(out[0].draft).toBeUndefined()
    expect(voice(out[0])).toMatch(/already a notice for Tibanga/)
    expect(out[0].cards).toEqual([{ type: 'notice', id: expect.any(String) }])
  })
  it('still drafts a different problem, like a burst pipe', () => {
    const { out } = talk(['there is a burst pipe, report it'])
    expect(out[0].draft?.category).toBe('leak')
  })
  it('answers "has anyone reported a leak?" from open reports, and asks for the spot', () => {
    const { out } = talk(['has anyone reported a leak here?'])
    expect(voice(out[0])).toMatch(/open leak or burst pipe report/)
    expect(voice(out[0])).toMatch(/neighbour/)
    expect(voice(out[0])).toMatch(/same spot/)
  })
  it('says so plainly when nothing matches', () => {
    const { out } = talk(['has anyone reported low pressure in Suarez?'])
    expect(voice(out[0])).toMatch(/can’t see an open/)
  })
  it('answers in Bisaya', () => {
    const { out } = talk(['naay nag report na sa leak diri?'])
    expect(voice(out[0])).toMatch(/report/)
  })
})

describe('report draft text', () => {
  it('keeps only the problem, not the request', async () => {
    const { problemText } = await import('./chat')
    expect(problemText('Can you create a report about a water interruption here')).toBe('Water interruption')
    expect(problemText('report the issue')).toBe('')
    expect(problemText('please create me a report')).toBe('')
    expect(problemText('there is a burst pipe near the chapel, report it')).toBe('There is a burst pipe near the chapel')
    expect(problemText('Naay leaking pipe sa Tibanga')).toBe('Naay leaking pipe sa Tibanga')
  })
  it('treats an interruption as no water, so an existing notice blocks it', () => {
    const { out } = talk(['can you create a report about a water interruption here'])
    expect(out[0].draft).toBeUndefined()
    expect(voice(out[0])).toMatch(/already a notice for Tibanga/)
  })
})

describe('details are never the request', () => {
  it('leaves the details empty when no problem was named', async () => {
    const { problemText } = await import('./chat')
    expect(problemText('show me the draft')).toBe('')
    expect(problemText('create me a report')).toBe('')
    const { out } = talk(['create me a report'])
    expect(out[0].draft?.description).toBe('')
  })
})

describe('details and pinning on a draft', () => {
  it('detailText (kept for reference) uses only what follows "detail is"', async () => {
    const { detailText } = await import('./chat')
    expect(detailText('from here put a detail about water interruption and the problem is water interruption')).toBe('Water interruption')
    expect(detailText('the detail is the pipe is cracked near the chapel')).toBe('The pipe is cracked near the chapel')
    expect(detailText('for the details: no water since morning')).toBe('No water since morning')
    expect(detailText('create me a report about a leak')).toBe('')
  })
  it('opens the map at the named barangay and sets the purok, but never writes the details', () => {
    const { out } = talk(['pinpoint it in barangay Suarez purok 3 for the location'], { draftActive: true })
    expect(out[0].command).toBe('open-map')
    expect(out[0].draftPatch?.suggestedBarangay).toBeTruthy()
    expect(out[0].draftPatch?.sitio).toBe('Purok 3')
    expect(out[0].draftPatch?.description).toBeUndefined()
    const d = talk(['the detail is the pipe is cracked'], { draftActive: true }).out[0]
    expect(d.draftPatch?.description).toBeUndefined()
    expect(d.text).toMatch(/type the details yourself/)
  })
})

describe('HUTTIE knows the open draft', () => {
  const draft = { description: 'Pipe is cracked', street: '', sitio: '', landmark: '', category: 'leak' as const, from: 'chat' as const }
  const env = { draftActive: true, draft, panel: 'draft' as const }
  it('reads the draft and what is missing', () => {
    const r = talk(['read my draft'], env).out[0]
    expect(voice(r)).toMatch(/not submitted/)
    expect(voice(r)).toMatch(/leak/i)
    expect(voice(r)).toMatch(/Pipe is cracked/)
    expect(voice(r)).toMatch(/Still to do: confirm the location, add a video/)
  })
  it('reads the overlay and shows it again on request', () => {
    expect(voice(talk(['what is in the overlay'], env).out[0])).toMatch(/Here is your draft/)
    expect(talk(['show my draft'], env).out[0].command).toBe('show-draft')
  })
  it('closes the panel but keeps the draft', () => {
    expect(talk(['close the overlay'], env).out[0].command).toBe('close-panel')
  })
  it('says so when there is no draft', () => {
    expect(voice(talk(['read my draft'], { draftActive: false, draft: undefined }).out[0])).toMatch(/no draft yet/)
  })
})

describe('opening a draft never fills the details', () => {
  const suarez = detectBarangay('Suarez')!
  for (const q of ['there is a leak near the chapel, report it', 'the water looks brown and smells, report it', 'no water here, report it', 'low pressure, report it', 'create me a report']) {
    it(`"${q}"`, () => {
      const r = talk([q], { areaPsgc: suarez }).out[0]
      expect(r.draft).toBeDefined()
      expect(r.draft?.description).toBe('')
    })
  }
})
