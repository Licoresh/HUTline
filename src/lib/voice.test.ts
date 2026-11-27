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
