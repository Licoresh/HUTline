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
    expect(speakable('Next truck 3:00 PM – 5:00 PM for Puroks 4–5.')).toBe('Next truck from 3 in the afternoon to 5 in the afternoon for Puroks 4 to 5.')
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
