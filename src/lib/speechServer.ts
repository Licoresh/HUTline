import type { Lang } from '../types'

/** Client for the local speech server (speech/server.py). All of this is optional: without it HUTTIE uses the browser's voices. */
export interface ServerStatus { ok: boolean; stt: boolean; tts: Lang[] }
export const SERVER_OFF: ServerStatus = { ok: false, stt: false, tts: [] }

export async function checkServer(): Promise<ServerStatus> {
  try {
    const ctl = new AbortController()
    const timer = window.setTimeout(() => ctl.abort(), 1500)
    const r = await fetch('/speech/health', { signal: ctl.signal })
    window.clearTimeout(timer)
    if (!r.ok) return SERVER_OFF
    const j = (await r.json()) as { stt?: boolean; tts?: string[] }
    return { ok: true, stt: !!j.stt, tts: (j.tts ?? []).filter((l): l is Lang => l === 'en' || l === 'ceb' || l === 'fil') }
  } catch {
    return SERVER_OFF
  }
}

export interface Transcript { text: string; confidence: number; noSpeechProbability: number }
/** Speech to text. Barge-in uses stricter no-speech filtering while HUTTIE is talking. */
export async function transcribe(wav: Blob, lang: Lang | 'auto', hint?: Lang, barge = false): Promise<Transcript> {
  const r = await fetch(`/speech/stt?lang=${lang}${hint ? `&hint=${hint}` : ''}&barge=${barge ? '1' : '0'}`, { method: 'POST', body: wav, headers: { 'Content-Type': 'application/octet-stream' } })
  if (!r.ok) throw new Error(`stt ${r.status}`)
  const j = (await r.json()) as { text?: string; confidence?: number; no_speech_probability?: number }
  return { text: (j.text ?? '').trim(), confidence: j.confidence ?? -9, noSpeechProbability: j.no_speech_probability ?? 1 }
}

export interface Playback { stop(): void; /** Turns the voice down to a whisper (true) or back up (false) without losing its place. */ duck(on: boolean): void }
/**
 * Speaks `text` with the server voice for `lang`, one sentence at a time: the first sentence starts playing as soon as it is
 * ready while the next one is prepared. onStart fires when sound begins, onEnd when it all finishes (or stops part-way);
 * onError fires only if nothing could be played, so the caller can fall back to another voice.
 */
export function playVoice(sentences: { say: string; show: string }[], lang: Lang, o: { onStart: () => void; onEnd: () => void; onError?: () => void; onLevel?: (level: number) => void; /** The sentence being spoken right now, as written on screen ('' when it ends). */ onSentence?: (show: string) => void }): Playback {
  const parts = sentences.map((s) => s.say)
  let stopped = false
  let started = false
  let current: HTMLAudioElement | undefined
  let ducked = false
  let stopMeter: (() => void) | undefined
  const part = (k: number) => fetch('/speech/tts', { method: 'POST', body: JSON.stringify({ text: parts[k], lang }), headers: { 'Content-Type': 'application/json' } })
    .then((r) => { if (!r.ok) throw new Error(`tts ${r.status}`); return r.blob() })
  let next: Promise<Blob> | undefined = parts.length ? part(0) : undefined
  void (async () => {
    try {
      for (let k = 0; k < parts.length; k++) {
        const blob = await next!
        if (stopped) return
        next = k + 1 < parts.length ? part(k + 1) : undefined // prepare the next sentence while this one plays
        const url = URL.createObjectURL(blob)
        const a = new Audio(url)
        current = a
        a.volume = ducked ? 0.08 : 1
        stopMeter?.(); stopMeter = o.onLevel ? meter(a, o.onLevel) : undefined
        await new Promise<void>((resolve, reject) => {
          a.onplay = () => { if (!started) { started = true; o.onStart() } o.onSentence?.(sentences[k].show) }
          a.onended = () => resolve()
          a.onerror = () => reject(new Error('audio'))
          a.play().catch(reject)
        }).finally(() => URL.revokeObjectURL(url))
        if (stopped) return
      }
      stopMeter?.()
      o.onSentence?.('')
      if (!stopped) { stopped = true; o.onEnd() }
    } catch {
      stopMeter?.()
      o.onSentence?.('')
      if (stopped) return
      stopped = true
      if (!started && o.onError) o.onError(); else o.onEnd()
    }
  })()
  return { duck: (on) => { ducked = on; if (current) current.volume = on ? 0.08 : 1 }, stop: () => { stopMeter?.(); if (stopped) return; stopped = true; if (current) { current.onended = null; current.onerror = null; current.pause() } } }
}

/** Loudness of what an audio element is playing (0 to 1), for lip-sync. Returns a function that stops measuring. */
function meter(a: HTMLAudioElement, onLevel: (v: number) => void): (() => void) | undefined {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ac = new Ctx()
    const src = ac.createMediaElementSource(a)
    const an = ac.createAnalyser()
    an.fftSize = 512
    src.connect(an); an.connect(ac.destination)
    const buf = new Uint8Array(an.fftSize)
    let raf = 0
    const tick = () => {
      an.getByteTimeDomainData(buf)
      let sum = 0
      for (let i = 0; i < buf.length; i++) { const x = (buf[i] - 128) / 128; sum += x * x }
      onLevel(Math.min(1, Math.sqrt(sum / buf.length) * 5))
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => { cancelAnimationFrame(raf); onLevel(0); void ac.close().catch(() => undefined) }
  } catch { return undefined }
}
