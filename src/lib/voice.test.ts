import { describe, expect, it } from 'vitest'
import { speakable, wakeCommand } from './voice'

describe('wake phrase', () => {
  it('hears "Hey HUTTIE" and returns the question after it', () => {
    expect(wakeCommand('Hey HUTTIE, is there water in Tibanga?')).toEqual({ woke: true, command: 'is there water in Tibanga?' })
    expect(wakeCommand('hey hoodie when is the next truck')).toEqual({ woke: true, command: 'when is the next truck' })
    expect(wakeCommand('okay hutty')).toEqual({ woke: true, command: '' })
    expect(wakeCommand('Oy huttie unsa ang oras sa trak').command).toBe('unsa ang oras sa trak')
  })
  it('ignores speech that is not for HUTTIE', () => {
    expect(wakeCommand('is there water in Tibanga').woke).toBe(false)
    expect(wakeCommand('hey did you see the game').woke).toBe(false)
    expect(wakeCommand('hello there').woke).toBe(false)
  })
})

describe('read aloud text', () => {
  it('turns times, puroks and codes into speakable words', () => {
    expect(speakable('Next truck 3:00 PM – 5:00 PM for Puroks 4–5.')).toBe('Next truck from 3 in the afternoon to 5 in the afternoon for Poo rocks 4 to 5.')
    expect(speakable('There is an active notice: “No water in Tibanga”. Notice WA-26-1141.')).toBe('There is an active notice: No water in Tibanga. Notice WA 2 6 1 1 4 1.')
    expect(speakable('Ask HUTTIE on HUTline\n1. Tap Report')).toMatch(/Ask Huttie on Hut line\. 1\. Tap Report/)
  })
})

describe('place names heard by sound', () => {
  it('repairs near-misses of barangay names and leaves ordinary words alone', async () => {
    const { repairPlaces } = await import('./voice')
    expect(repairPlaces('When does the truck come to Tubanga purook 5?')).toBe('When does the truck come to Tibanga purook 5?')
    expect(repairPlaces('Is there water in palao today?')).toBe('Is there water in Pala-o today?')
    expect(repairPlaces('what is the schedule for water tomorrow')).toBe('what is the schedule for water tomorrow')
  })
})

describe('purok said by speech recognisers', () => {
  it('reads "purok for/to/ate" and Filipino or Bisaya numbers as the number', async () => {
    const { lingo } = await import('./lingo')
    expect(lingo('when does the truck come to purok for')).toContain('purok 4')
    expect(lingo('what about purok to')).toContain('purok 2')
    expect(lingo('purok ate')).toContain('purok 8')
    expect(lingo('purok tatlo ug purok upat')).toContain('purok 3')
    expect(lingo('purok upat')).toContain('purok 4')
  })
  it('answers a misheard "purok for" as Purok 4', async () => {
    const { respond } = await import('./chat')
    const { NOW } = await import('../data/sample')
    const r = respond('when does the truck come to purok for', { lang: 'en', areaPsgc: '1030900037', signedIn: true, reports: [], now: NOW })
    expect(r.text).toMatch(/Purok 4/)
  })
  it('spells Purok for the English voice so it is not read as "puro"', () => {
    expect(speakable('Purok 4 and Puroks 5–6')).toBe('Poo rock 4 and Poo rocks 5 to 6')
  })
})

describe('speech repairs for purok and numbers', () => {
  it('recognizes pro and paroch with a purok number without changing ordinary words', async () => {
    const { fixSpeech, lingo } = await import('./lingo')
    for (const text of ['pro 4', 'paroch four', 'parok upat', 'poro number 4', 'puro4', 'PRO #4', 'paroch, for']) {
      expect(fixSpeech(text), text).toBe('purok 4')
      expect(lingo(text), text).toBe('purok 4')
    }
    expect(fixSpeech('parochs 4 and 5')).toBe('puroks 4 and 5')
    expect(fixSpeech('I am a pro at repairs')).toBe('I am a pro at repairs')
    expect(fixSpeech('the process is slow')).toBe('the process is slow')
  })
  it('answers a truck question whose purok was heard as pro or paroch', async () => {
    const { respond } = await import('./chat')
    const { NOW } = await import('../data/sample')
    const c = { lang: 'en' as const, areaPsgc: '1030900037', signedIn: true, reports: [], now: NOW }
    for (const word of ['pro', 'paroch', 'parok', 'poro']) {
      expect(respond(`when does the truck come to ${word} four`, c).text, word).toMatch(/Purok 4/)
    }
  })
  it('fixes what recognisers hear for "purok six" and other numbers', async () => {
    const { fixSpeech } = await import('./lingo')
    expect(fixSpeech('for puroksis')).toBe('for purok 6')
    expect(fixSpeech('for proxies')).toBe('for purok 6')
    expect(fixSpeech('When does the truck come to puroxix?')).toBe('When does the truck come to purok 6?')
    expect(fixSpeech('poo rock seven and purook eight')).toBe('purok 7 and purok 8')
    expect(fixSpeech('at six in the morning')).toBe('at 6 in the morning')
  })
  it('answers a mangled "purok six" as Purok 6', async () => {
    const { respond } = await import('./chat')
    const { NOW } = await import('../data/sample')
    const c = { lang: 'en' as const, areaPsgc: '1030900037', signedIn: true, reports: [], now: NOW }
    expect(respond('when does the truck come to puroxix', c).text).toMatch(/Purok 6/)
    expect(respond('for proxies', { ...c, lastTopic: 'ration' }).text).toMatch(/Purok 6/)
  })
})

describe('place names by consonants', () => {
  it('recovers names whose vowels were misheard', async () => {
    const { repairPlaces } = await import('./voice')
    expect(repairPlaces('Report a leak in Siraz Purok 2')).toBe('Report a leak in Suarez Purok 2')
    expect(repairPlaces('Is there water in Tubanga today?')).toBe('Is there water in Tibanga today?')
    expect(repairPlaces('what time is the next truck')).toBe('what time is the next truck')
  })
})

describe('sounds that are not speech', () => {
  it('treats coughs, barks and hums as nothing to answer', async () => {
    const { isNoiseText } = await import('./voice')
    for (const t of ['Hmm.', 'uh', 'Woof woof'.split(' ')[0], 'Bark!', 'a', '...', '']) expect(isNoiseText(t)).toBe(true)
    for (const t of ['stop', 'wait', 'no', 'purok 5']) expect(isNoiseText(t)).toBe(false)
  })
})

describe('stop word list (used when HUTTIE is not speaking)', () => {
  it('accepts the word stop in a short phrase and nothing else', async () => {
    const { isStopCommand } = await import('./voice')
    for (const t of ['stop', 'Stop.', 'stop it', 'Huttie stop', 'stop talking please']) expect(isStopCommand(t)).toBe(true)
    for (const t of ['wait', 'hold on', 'what about tomorrow', 'I said no, so please do not stop me from asking', 'hello', '']) expect(isStopCommand(t)).toBe(false)
  })
})

describe('what counts as an interruption', () => {
  it('ignores HUTTIE\'s own voice and invented words, not real ones', async () => {
    const { isEcho, isJunkText, isNoiseText } = await import('./voice')
    const said = 'Today, Friday, trucks come from 6 AM to 9 AM and from 3 PM to 5 PM, serving Puroks 4 to 5.'
    expect(isEcho('trucks come from 6 AM to 9 AM', said)).toBe(true)
    expect(isEcho('what about tomorrow', said)).toBe(false)
    expect(isEcho('wait', said)).toBe(false)
    expect(isJunkText('Thank you.')).toBe(true)
    expect(isJunkText('purok six')).toBe(false)
    expect(isNoiseText('Hmm')).toBe(true)
  })
  it('requires a confident, voiced transcript before interrupting HUTTIE', async () => {
    const { isEcho, isReliableBrowserBarge, isReliableServerBarge } = await import('./voice')
    expect(isReliableServerBarge('create a report', -0.3, 0.08)).toBe(true)
    expect(isReliableServerBarge('create a report', -1.1, 0.08)).toBe(false)
    expect(isReliableServerBarge('create a report', -0.3, 0.8)).toBe(false)
    expect(isReliableBrowserBarge('hmm', 0.99, '')).toBe(false)
    expect(isReliableBrowserBarge('water is off', 0.85, 'The water is off until five.')).toBe(false)
    expect(isReliableBrowserBarge('report a leak', 0.85, '')).toBe(true)
    expect(isReliableBrowserBarge('report a leak', 0, '')).toBe(true)
    expect(isEcho('stop', 'Please do not stop the water service.')).toBe(true)
  })
})
