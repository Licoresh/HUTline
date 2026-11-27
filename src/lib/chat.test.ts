import { describe, expect, it } from 'vitest'
import { detectBarangay, respond } from './chat'
import { ANNOUNCEMENTS, NOW, SEED_REPORTS, brgyName } from '../data/sample'

const base = { lang: 'en' as const, signedIn: false, reports: [], now: NOW }

describe('HUTTIE grounding', () => {
  it('does not open a draft just because someone mentions a leak', () => {
    const r = respond('Naay leaking pipe diri dapit sa Tibanga.', base)
    expect(r.draft).toBeUndefined()
    expect(r.cards).toBeUndefined()
    expect(r.actions).toBeUndefined()
    expect(r.text).toMatch(/draft/i)
  })
  it('opens a report draft only for a clear create or report command', () => {
    for (const q of ['report draft', 'draft a report', 'make a report', 'create a report', 'report a leak']) {
      expect(respond(q, base).draft, q).toBeDefined()
    }
    for (const q of ['Can I report this?', 'there is a leak near my house']) {
      const r = respond(q, base)
      expect(r.draft, q).toBeUndefined()
      expect(r.cards, q).toBeUndefined()
    }
  })
  it('answers an active notice with its own restoration statement only', () => {
    const r = respond('No water in Tibanga', base)
    expect(r.sources?.some((s) => s.includes('WA-26-1141'))).toBe(true)
    expect(r.text).toContain('No restoration time has been announced')
    expect(r.text).not.toMatch(/\b(will return|expected at|back by)\b/i)
    expect(r.draft).toBeUndefined()
    expect(r.actions).toBeUndefined()
  })
  it('works in Cebuano and Filipino', () => {
    expect(respond('walay tubig sa Tibanga', { ...base, lang: 'ceb' }).text).toContain('Wala pa’y gipahibalo')
    expect(respond('walang tubig sa Tibanga', { ...base, lang: 'fil' }).text).toContain('Wala pang inaanunsyong')
  })
  it('does not confirm normal supply when nothing is published', () => {
    const abuno = detectBarangay('Abuno')!
    const r = respond('walay tubig', { ...base, areaPsgc: abuno })
    expect(r.text).toMatch(/Walay akong nakita nga gipatik nga pahibalo/)
    expect(r.text).toMatch(/Dili kini pagkumpirma/)
    const en = respond('is there water', { ...base, areaPsgc: abuno })
    expect(en.text).toMatch(/no published notice/i)
    expect(en.text).toMatch(/does not confirm/i)
  })
  it('asks for a barangay when none is known', () => {
    expect(respond('schedule please', base).text).toMatch(/barangay/i)
  })
  it('never claims water is safe', () => {
    const r = respond('brown water, is it safe to drink?', base)
    expect(r.text).not.toMatch(/is safe to drink|potable|it is safe/i)
    expect(r.text).toMatch(/can’t tell/)
    expect(r.draft).toBeUndefined()
    expect(r.actions).toBeUndefined()
  })
  it('keeps report lookup behind sign-in', () => {
    const g = respond('track my report', base)
    expect(g.actions?.[0].id).toBe('sign-in')
    expect(g.cards).toBeUndefined()
    const s = respond('track HUT-4K7Q2M', { ...base, signedIn: true, reports: SEED_REPORTS })
    expect(s.cards).toEqual([{ type: 'report', ref: 'HUT-4K7Q2M' }])
    expect(respond('track HUT-ZZZZZZ', { ...base, signedIn: true, reports: SEED_REPORTS }).cards).toBeUndefined()
  })
  it('prefers the longest barangay match', () => {
    expect(brgyName(detectBarangay('leak in Upper Hinaplanon'))).toBe('Upper Hinaplanon')
    expect(brgyName(detectBarangay('Palao'))).toBe('Pala-o')
  })
  it('never claims to have analyzed a video', () => {
    const r = respond('how do I attach a video?', base)
    expect(r.text).toMatch(/reviewer will see it/)
    expect(r.actions?.[0].id).toBe('record-video')
    expect(respond('i recorded a video of the leak', base).text).not.toMatch(/analy[sz]ed|i (saw|watched|verified)/i)
  })
  it('answers the suggested chip "Is there water in my area?" from the selected barangay', () => {
    const r = respond('Is there water in my area?', { ...base, areaPsgc: detectBarangay('Tibanga')! })
    expect(r.cards?.[0]).toEqual({ type: 'status', psgc: detectBarangay('Tibanga') })
    expect(r.sources?.some((x) => x.includes('WA-26-1141'))).toBe(true)
  })
  it('explains how to report and remembers the topic for a step-by-step follow-up', () => {
    const a = respond('how to report', base)
    expect(a.topic).toBe('howto')
    expect(a.text).toMatch(/1\. Tap Report a problem/)
    expect(a.actions?.[0].label).toBe('Start a report')
    const b = respond('can you provide step by step', { ...base, lastTopic: a.topic })
    expect(b.text).toMatch(/^Sure, step by step:/)
    expect(b.text).toMatch(/6\. Keep your reference number/)
    expect(respond('can you provide step by step', base).sources?.[0]).toMatch(/No published source/)
  })
  it('keeps the barangay and topic of the conversation until reset', () => {
    const ditucalan = detectBarangay('Ditucalan')!
    const poblacion = detectBarangay('Poblacion')!
    const first = respond('schedule in Ditucalan', base)
    expect(first.topic).toBe('schedule')
    expect(first.place).toBe(ditucalan)
    const follow = respond('how about Poblacion?', { ...base, lastTopic: first.topic, lastPsgc: first.place })
    expect(follow.topic).toBe('schedule')
    expect(follow.cards?.[0]).toEqual({ type: 'supply', psgc: poblacion })
    const again = respond('and the ration?', { ...base, lastPsgc: poblacion })
    expect(again.cards?.[0]?.type === 'ration' || again.text.includes('ration')).toBe(true)
    expect(respond('schedule', { ...base, lastPsgc: ditucalan }).cards?.[0]).toEqual({ type: 'supply', psgc: ditucalan })
  })
  it('answers Tibanga with the water truck rotation while supply windows are on hold', () => {
    const tibanga = detectBarangay('Tibanga')!
    const sched = respond('when is my next supply window?', { ...base, areaPsgc: tibanga })
    expect(sched.text).toMatch(/on hold/)
    expect(sched.cards?.[0]).toEqual({ type: 'ration', psgc: tibanga })
    const status = respond('is there water in my area?', { ...base, areaPsgc: tibanga })
    expect(status.text).toMatch(/Water trucks/)
    expect(status.cards?.some((c) => c.type === 'ration')).toBe(true)
  })
  it('falls back honestly', () => {
    expect(respond('what is the meaning of life', base).sources?.[0]).toMatch(/No published source/)
  })
  it('lists only non-ended notices for an area', () => {
    const r = respond('any announcements?', { ...base, areaPsgc: ANNOUNCEMENTS[1].areas[0] })
    expect(r.cards?.length).toBeGreaterThan(0)
  })
  it('is conversational: small talk, everyday topics and unrelated questions all come back to water', () => {
    const tibanga = detectBarangay('Tibanga')!
    const c = { ...base, areaPsgc: tibanga }
    expect(respond('thanks!', c).text).toMatch(/welcome|anytime|glad/i)
    expect(respond('who are you?', c).text).toMatch(/HUTTIE/)
    const hot = respond('it is so hot today', c)
    expect(hot.text).toMatch(/Hot days/)
    expect(hot.text).toMatch(/Tibanga/)
    expect(hot.cards?.[0]).toEqual({ type: 'ration', psgc: tibanga })
    expect(respond('when is my water bill due', c).text).toMatch(/water provider/)
    expect(respond('who won the nba game last night', c).text).toMatch(/outside what I can help|leave that to someone/)
    const odd = respond('i like pizza', c)
    expect(odd.text).toMatch(/Tibanga/)
    expect(odd.sources?.[0]).toMatch(/No published source/)
    expect(respond('good morning', c).text).toMatch(/^Good morning!/)
    expect(respond('thanks, when is the next supply window?', c).text).toMatch(/on hold/)
  })
  it('understands Bisaya, Tagalog, misspellings and texting shortcuts', () => {
    const tibanga = detectBarangay('Tibanga')!
    const c = { ...base, areaPsgc: undefined as string | undefined, signedIn: true }
    // typos and shortcuts for "no water" keep the barangay and reach the notice
    for (const q of ['wla tubig sa tibnga', 'nwalan kmi tubig sa tibanga', 'walang tubg sa tibangaa', 'wla gyud tubig sa tibanga', 'naa bay tubig sa tibanga']) {
      const r = respond(q, c)
      expect(r.place, q).toBe(tibanga)
      expect(r.topic, q).toBe('status')
    }
    // schedule / ration / how-to in shortcuts
    expect(respond('kelan balik tubig', { ...c, areaPsgc: tibanga }).text).toMatch(/Naka-hold/) // Tagalog reply
    expect(respond('asa ang trak sa tibnga', c).cards?.[0]).toEqual({ type: 'ration', psgc: tibanga })
    expect(respond('unsaon pag report', c).topic).toBe('howto')
    expect(respond('pno mag report', c).topic).toBe('howto')
    expect(respond('paano ireprt', c).topic).toBe('howto')
    // Leak mentions alone do not create a draft.
    const leak = respond('naay buak nga tubo sa tibnga', c)
    expect(leak.topic).toBe('report')
    expect(leak.draft).toBeUndefined()
    expect(respond('mhina ang tubig sa poblasyon', c).draft).toBeUndefined()
    // social shortcuts
    expect(respond('tnx po', c).text).toMatch(/Walang anuman|Sige lang/)
    expect(respond('gud am', c).text).toMatch(/^Good morning!/)
    expect(respond('salamt kaayo', { ...c, lang: 'ceb' }).text).toMatch(/Walay sapayan|Sige ra/)
  })
  it('does not mistake common words for barangays', () => {
    expect(detectBarangay('walang tubig')).toBeUndefined()
    expect(detectBarangay('no water since morning')).toBeUndefined()
    expect(detectBarangay('is there water')).toBeUndefined()
    expect(detectBarangay('tubod')).toBe(detectBarangay('Tubod'))
  })
  it('copes with how a speech recogniser writes Bisaya and Tagalog', () => {
    const tibanga = detectBarangay('Tibanga')!
    const c = { ...base, areaPsgc: tibanga, signedIn: true }
    expect(respond('kanus amu balik ang tubig sa tibanga.', c).text).toMatch(/hold/) // heard "kanus-a mobalik"
    expect(respond('Asa ang track sa tubig.', c).cards?.[0]).toEqual({ type: 'ration', psgc: tibanga }) // heard "trak"
    expect(respond('May tubig basat ibang ngayon.', c).topic).toBe('status')
    expect(respond('naay, tubig ba sa Tibanga Kalun.', c).topic).toBe('status')
  })
  it('understands "use my current location" even when the listener mangles it', () => {
    const c = { ...base, areaPsgc: detectBarangay('Tibanga')!, draftActive: true }
    for (const q of ['use my current location', 'gamita ang akong lokasyon', 'Ganita ang akong lukasyon.', 'gamitin ang aking lokasyon']) expect(respond(q, c).command, q).toBe('use-location')
    expect(respond('use my current location', { ...c, draftActive: false }).command).toBeUndefined()
  })
  it('answers specific truck questions and keeps the thread for follow-ups', () => {
    const tibanga = detectBarangay('Tibanga')!
    const c = { ...base, areaPsgc: tibanga }
    const purok = respond('when does the truck come to purok 5', c)
    expect(purok.voice).toMatch(/Tuesday and Friday/) // answers what was asked: the days and times
    expect(purok.memory?.purok).toBe(5)
    expect(respond('where are the stops for purok 5', c).voice).toMatch(/Purok 5 community center/)
    const monday = respond('what about monday', { ...c, lastTopic: 'ration', lastPsgc: tibanga })
    expect(monday.voice).toMatch(/Monday, trucks come/)
    expect(monday.voice).toMatch(/Puroks 1(–| to )3/)
    const full = respond('read me the full ration schedule', c)
    for (const d of ['Monday and Thursday', 'Tuesday and Friday', 'Wednesday and Saturday', 'Sunday']) expect(full.voice).toContain(d)
    expect(respond('repeat that', { ...c, memory: { voice: 'Earlier answer.' } }).voice).toBe('Earlier answer.')
  })
  it('reads report details and prepares a draft for "report the issue"', () => {
    const tibanga = detectBarangay('Tibanga')!
    const c = { ...base, areaPsgc: tibanga, signedIn: true, reports: SEED_REPORTS }
    const rep = respond('read my report details', c)
    expect(rep.voice).toMatch(/Status: Under review/)
    expect(rep.voice).toMatch(/You wrote: No water since early morning/)
    expect(rep.memory?.ref).toBe('HUT-9R3TXD')
    const d = respond('report a leak and use my current location', c)
    expect(d.draft?.category).toBe('leak')
    expect(d.command).toBe('use-location')
    expect(d.voice).toMatch(/draft report/)
  })
})
