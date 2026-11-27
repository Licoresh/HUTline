/**
 * Microphone listener that cuts speech into utterances: it waits for someone to start talking, keeps a little audio from
 * just before (so the first syllable isn't lost), and hands over a 16 kHz mono WAV after about a second of silence.
 * Audio stays in the browser until the app sends it to the local speech server.
 */
export interface VadHandle { stop(): void; setPaused(paused: boolean): void; /** 'barge' listens for someone talking over HUTTIE, with a stricter threshold so its own voice doesn't count. */ setMode(mode: 'listen' | 'barge'): void; /** How loud HUTTIE is right now (0 to 1), so its own voice coming back into the microphone can be told apart from the person. */ setPlayback(level: number): void }
export interface VadOptions {
  onSegment: (wav: Blob) => void
  onLevel?: (level: number) => void
  onSpeechStart?: (barge: boolean) => void
  /** The microphone is open but has produced (almost) no sound for several seconds: wrong input device, muted, or blocked by the OS. */
  onNoSignal?: () => void
  /** A stretch of speech-like sound ended. `kept` is false when it was too short to be a sentence (a bark, a cough, a door). */
  onSpeechEnd?: (kept: boolean) => void
}

const FRAME = 1024 // about 21 ms a frame: talking over HUTTIE is noticed within roughly 50 ms
const SILENCE_MS = 900 // allow a short pause while the person finds the next word
const MAX_MS = 9000
const MIN_VOICED_MS = 400
const BARGE_RMS_MIN = 0.024
const BARGE_VOICED_FRAMES = 7
const BARGE_MIN_MS = 260
const BARGE_MIN_VOICED_MS = 160

export function encodeWav(chunks: Float32Array[], inRate: number, outRate = 16000): Blob {
  const total = chunks.reduce((n, c) => n + c.length, 0)
  const all = new Float32Array(total)
  let o = 0
  for (const c of chunks) { all.set(c, o); o += c.length }
  const ratio = inRate / outRate
  const n = Math.floor(total / ratio)
  const pcm = new Int16Array(n)
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * ratio), b = Math.max(a + 1, Math.floor((i + 1) * ratio))
    let sum = 0
    for (let j = a; j < b && j < total; j++) sum += all[j]
    pcm[i] = Math.max(-1, Math.min(1, sum / (b - a))) * 32767
  }
  const buf = new ArrayBuffer(44 + pcm.length * 2)
  const v = new DataView(buf)
  const str = (p: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(p + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVE'); str(12, 'fmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, outRate, true); v.setUint32(28, outRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  str(36, 'data'); v.setUint32(40, pcm.length * 2, true)
  new Int16Array(buf, 44).set(pcm)
  return new Blob([buf], { type: 'audio/wav' })
}

/**
 * How periodic a frame is (0 to 1): the strongest self-similarity at pitch lags of a human voice (75 to 300 Hz). Vowels in speech
 * score high; a breath, wind, a fan, a bark or a door score low. Used so only voiced sound can start (or interrupt) a sentence.
 */
function periodicity(x: Float32Array, rate: number): number {
  const ds = Math.max(1, Math.round(rate / 12000))
  const n = Math.floor(x.length / ds)
  const y = new Float32Array(n)
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < ds; j++) s += x[i * ds + j]; y[i] = s / ds }
  const fs = rate / ds
  const lagMin = Math.floor(fs / 300), lagMax = Math.min(n - 32, Math.floor(fs / 75))
  let best = 0
  for (let lag = lagMin; lag <= lagMax; lag++) {
    let s = 0, a = 0, b = 0
    for (let i = 0; i + lag < n; i++) { s += y[i] * y[i + lag]; a += y[i] * y[i]; b += y[i + lag] * y[i + lag] }
    const c = a > 1e-12 && b > 1e-12 ? s / Math.sqrt(a * b) : 0
    if (c > best) best = c
  }
  return best
}

export async function startVad(opt: VadOptions): Promise<VadHandle> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  const ctx = new Ctx()
  await ctx.resume().catch(() => undefined)
  const src = ctx.createMediaStreamSource(stream)
  const proc = ctx.createScriptProcessor(FRAME, 1, 1)
  const mute = ctx.createGain()
  mute.gain.value = 0
  src.connect(proc); proc.connect(mute); mute.connect(ctx.destination)
  const rate = ctx.sampleRate
  const frameMs = (FRAME / rate) * 1000

  let paused = false
  let mode: 'listen' | 'barge' = 'listen'
  let noise = 0.004
  let echo = 0.012 // how loud HUTTIE's own voice comes back into the microphone while it speaks
  let play = 0 // HUTTIE's current output level
  let grace = 0 // ms after HUTTIE starts a sentence in which the microphone only learns the echo and never interrupts
  let coupling = 0.3 // microphone level per unit of output level when only HUTTIE is speaking
  let heardMs = 0
  let peak = 0
  let warned = false
  let loud = 0
  let voiced = 0 // frames in the current loud stretch that sounded like a voice
  let voicedSpeechMs = 0 // time in the current sentence that sounded like a voice
  let silent = 0
  let voicedMs = 0
  let seg: Float32Array[] | null = null
  let fromBarge = false // the sentence being recorded began while HUTTIE was speaking: it is probably just "stop", so it ends and counts sooner
  let pre: Float32Array[] = []

  const finish = () => {
    const frames = seg
    seg = null; pre = []; loud = 0; voiced = 0; silent = 0
    const sentenceMs = voicedMs; voicedMs = 0
    const kept = !!frames && sentenceMs >= (fromBarge ? BARGE_MIN_MS : MIN_VOICED_MS) && voicedSpeechMs >= (fromBarge ? BARGE_MIN_VOICED_MS : 140) // a breath, whisper or bark must not interrupt
    voicedSpeechMs = 0
    fromBarge = false
    if (kept) opt.onSegment(encodeWav(frames!, rate))
    if (frames) opt.onSpeechEnd?.(kept)
  }

  proc.onaudioprocess = (e) => {
    if (paused) return
    const x = new Float32Array(e.inputBuffer.getChannelData(0))
    let sum = 0
    for (let i = 0; i < x.length; i++) sum += x[i] * x[i]
    const rms = Math.sqrt(sum / x.length)
    opt.onLevel?.(Math.min(1, rms * 14))
    peak = Math.max(peak, rms)
    heardMs += frameMs
    if (!warned && heardMs > 6000 && peak < 0.003) { warned = true; opt.onNoSignal?.() }
    const barge = mode === 'barge'
    // Background level: follows the quiet parts quickly and creeps up slowly, so a fan or a noisy room is learned and never counts as speech.
    if (!barge) noise = rms < noise * 1.6 ? noise * 0.9 + rms * 0.1 : noise * 1.003
    // Speech starts above `on` and only counts as continuing above the lower `off` (hysteresis), so the end of a sentence is found.
    // While HUTTIE speaks, what the microphone should hear from the speaker is coupling x output level; the person is something louder than that.
    const expected = coupling * play
    const on = barge ? Math.max(BARGE_RMS_MIN, expected * 1.8 + 0.012, play < 0.03 ? echo * 2.4 : 0) : Math.max(0.012, noise * 3.5)
    const thr = seg ? (barge ? on * 0.6 : Math.max(0.008, noise * 2.2)) : on
    const needFrames = barge ? 3 : 2
    ;(window as unknown as { __vad?: unknown }).__vad = { mode, rms: +rms.toFixed(4), thr: +thr.toFixed(4), play: +play.toFixed(3), coupling: +coupling.toFixed(3), grace: Math.round(grace), seg: !!seg } // live readout for tuning
    if (!seg) {
      pre.push(x)
      if (pre.length > 20) pre.shift()
      if (barge && grace > 0) grace -= frameMs
      if (rms > thr && !(barge && grace > 0)) {
        loud++
        if (periodicity(x, rate) >= (barge ? 0.5 : 0.4)) voiced++
        // breath, wind and bangs are loud enough but not voiced: they never start a sentence, and never interrupt HUTTIE
        if (loud >= needFrames && voiced >= (barge ? BARGE_VOICED_FRAMES : 1)) { voicedSpeechMs = voiced * frameMs; seg = [...pre]; silent = 0; voicedMs = frameMs * needFrames; fromBarge = barge; opt.onSpeechStart?.(barge) }
      } else {
        loud = 0; voiced = 0
        if (barge) {
          echo = echo * 0.95 + rms * 0.05
          if (play > 0.05) { const r = rms / play; coupling = r < coupling ? coupling * 0.8 + r * 0.2 : coupling * 0.995 + r * 0.005 } // follows the echo down fast, up slowly
        }
      }
      return
    }
    seg.push(x)
    if (rms > thr) { silent = 0; voicedMs += frameMs; if (periodicity(x, rate) >= (fromBarge ? 0.5 : 0.35)) voicedSpeechMs += frameMs } else silent += frameMs
    if (silent >= (fromBarge ? 380 : SILENCE_MS) || seg.length * frameMs >= (fromBarge ? 3500 : MAX_MS)) finish()
  }

  return {
    // Switching from interrupting to listening keeps the sentence already being said, so its first words are not lost.
    setPlayback: (l) => { if (l > 0.05 && play <= 0.05) grace = 250; play = l },
    setMode: (m) => { if (m === 'barge' && mode !== 'barge') grace = 450; if (m === 'listen' && mode === 'barge' && seg) { mode = m; silent = 0; return } mode = m; seg = null; pre = []; loud = 0; silent = 0; voicedMs = 0 },
    setPaused: (p) => { paused = p; if (p) { seg = null; pre = []; loud = 0; silent = 0; voicedMs = 0; opt.onLevel?.(0) } },
    stop: () => {
      paused = true
      proc.onaudioprocess = null
      try { proc.disconnect(); src.disconnect(); mute.disconnect() } catch { /* already disconnected */ }
      stream.getTracks().forEach((t) => t.stop())
      void ctx.close().catch(() => undefined)
    },
  }
}
