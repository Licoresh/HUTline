import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useVoice } from './useVoice'
import { SERVER_OFF } from './speechServer'

// Exercise the microphone lifecycle without requiring a real microphone or speech service.
vi.mock('react', () => ({
  useState: (value: unknown) => [value, vi.fn()],
  useRef: (current: unknown) => ({ current }),
  useCallback: (fn: unknown) => fn,
  useEffect: vi.fn(),
}))
vi.mock('./speechServer', async (original) => ({
  ...await original<typeof import('./speechServer')>(),
  checkServer: async () => ({ ok: false, stt: false, tts: [] }),
}))

class Recognizer {
  static instances: Recognizer[] = []
  onresult?: (event: unknown) => void
  onend?: () => void
  start = vi.fn()
  abort = vi.fn()
  constructor() { Recognizer.instances.push(this) }
  hear(text: string, confidence = 0.9) {
    this.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: text, confidence } }] })
  }
}

describe('voice interruption during replies', () => {
  const cancel = vi.fn()
  beforeEach(() => {
    Recognizer.instances = []
    vi.clearAllMocks()
    vi.stubGlobal('window', {
      SpeechRecognition: Recognizer,
      clearTimeout, setTimeout,
      speechSynthesis: { cancel, getVoices: () => [], speak: vi.fn() },
    })
    vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} })
  })

  it('pauses recognition for a reply and reopens it when Interrupt is pressed', async () => {
    const onUtterance = vi.fn()
    const voice = useVoice({ lang: 'en', server: SERVER_OFF, onUtterance, onWake: vi.fn() })
    await voice.startLive()
    Recognizer.instances[0].hear('when is the next truck')
    voice.speak('The next truck comes tomorrow.', 'en')
    expect(Recognizer.instances).toHaveLength(1)
    expect(Recognizer.instances[0].abort).toHaveBeenCalled()
    onUtterance.mockClear()
    const before = cancel.mock.calls.length
    Recognizer.instances[0].hear('what about pro four')
    expect(cancel).toHaveBeenCalledTimes(before)
    expect(onUtterance).not.toHaveBeenCalled()
    voice.interrupt()
    expect(cancel.mock.calls.length).toBeGreaterThan(before)
    expect(Recognizer.instances[1].start).toHaveBeenCalled()
    Recognizer.instances[1].hear('what about pro four')
    expect(onUtterance).toHaveBeenCalledWith('what about purok 4')
  })

  it('keeps playback running for noise and its own recognized echo', async () => {
    const onUtterance = vi.fn()
    const voice = useVoice({ lang: 'en', server: SERVER_OFF, onUtterance, onWake: vi.fn() })
    await voice.startLive()
    const staleResult = Recognizer.instances[0].onresult
    voice.speak('The next truck comes tomorrow.', 'en')
    const before = cancel.mock.calls.length
    const rec = Recognizer.instances.at(-1)!
    rec.hear('hmm')
    rec.hear('The next truck comes tomorrow.')
    rec.hear('stop')
    staleResult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'stop', confidence: 0.99 } }] })
    expect(cancel).toHaveBeenCalledTimes(before)
    expect(onUtterance).not.toHaveBeenCalled()
    expect(Recognizer.instances).toHaveLength(1)
  })
})
