import type { Category } from '../types'

/** All limits live here so they can be tuned (or overridden with VITE_MAX_VIDEO_MB) without touching UI code. */
export const VIDEO = {
  targetMs: 5000,
  toleranceMs: 500, // accepted 4.5–5.5 s
  maxBytes: (Number((import.meta as { env?: Record<string, string> }).env?.VITE_MAX_VIDEO_MB) || 8) * 1024 * 1024,
  maxSourceBytes: 200 * 1024 * 1024, // raw upload before trimming
  bitsPerSecond: 1_000_000,
}

const MIME_CANDIDATES = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4;codecs=avc1', 'video/mp4']
type SupportFn = (t: string) => boolean
const defaultSupport: SupportFn = (t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)

/** Detects a recordable container/codec before recording starts. */
export const pickRecorderMime = (isSupported: SupportFn = defaultSupport): string | undefined => MIME_CANDIDATES.find((m) => isSupported(m))

export type FileCheck = { ok: true } | { ok: false; code: 'type' | 'size'; message: string }
export function validateVideoFile(f: { type: string; size: number }, maxBytes = VIDEO.maxSourceBytes): FileCheck {
  if (!f.type.startsWith('video/')) return { ok: false, code: 'type', message: 'That file is not a video. Choose an MP4, MOV or WebM video.' }
  if (f.size > maxBytes) return { ok: false, code: 'size', message: `That video is larger than ${Math.round(maxBytes / 1048576)} MB. Choose a shorter clip.` }
  return { ok: true }
}

export type DurationClass = 'ok' | 'too-short' | 'needs-trim'
export function classifyDuration(sec: number, toleranceMs = VIDEO.toleranceMs): DurationClass {
  const ms = sec * 1000
  if (!Number.isFinite(ms) || ms < VIDEO.targetMs - toleranceMs) return 'too-short'
  return ms > VIDEO.targetMs + toleranceMs ? 'needs-trim' : 'ok'
}
export function validateAttachment(a: { sizeBytes: number; durationS: number }, maxBytes = VIDEO.maxBytes): FileCheck | { ok: false; code: 'duration'; message: string } {
  if (a.sizeBytes > maxBytes) return { ok: false, code: 'size', message: `The video is ${(a.sizeBytes / 1048576).toFixed(1)} MB. The limit is ${Math.round(maxBytes / 1048576)} MB.` }
  if (classifyDuration(a.durationS) !== 'ok') return { ok: false, code: 'duration', message: 'The video must be about five seconds long.' }
  return { ok: true }
}

/* ---------- Sample clips (static files = stand-in for backend storage) ---------- */
const base = (typeof import.meta !== 'undefined' && (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL) || '/'
export interface SampleVideo { key: string; label: string; category: Category; poster: string; sources: { src: string; type: string }[] }
const sv = (key: string, label: string, category: Category): SampleVideo => ({
  key, label, category, poster: `${base}sample-videos/${key}.jpg`,
  sources: [{ src: `${base}sample-videos/${key}.webm`, type: 'video/webm' }, { src: `${base}sample-videos/${key}.mp4`, type: 'video/mp4' }],
})
export const SAMPLE_VIDEOS: SampleVideo[] = [sv('no-water', 'Faucet with no water', 'no-water'), sv('low-pressure', 'Faucet with low pressure', 'low-pressure'), sv('leak', 'Visible water leak', 'leak')]
export const sampleFor = (key?: string) => SAMPLE_VIDEOS.find((s) => s.key === key)
export const suggestedSample = (c?: Category) => SAMPLE_VIDEOS.find((s) => s.category === c) ?? SAMPLE_VIDEOS[2]

/* ---------- Evidence blob storage (IndexedDB, in-memory fallback) ---------- */
const DB = 'hutline-evidence'
const STORE = 'blobs'
const mem = new Map<string, Blob>()
function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(STORE)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch { resolve(null) }
  })
}
const tx = <T,>(db: IDBDatabase, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>) =>
  new Promise<T>((res, rej) => { const r = run(db.transaction(STORE, mode).objectStore(STORE)); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) })
export const evidenceStore = {
  async put(key: string, blob: Blob) { const db = await open(); if (!db) return void mem.set(key, blob); try { await tx(db, 'readwrite', (s) => s.put(blob, key)) } catch { mem.set(key, blob) } },
  async get(key: string): Promise<Blob | undefined> { const db = await open(); if (!db) return mem.get(key); try { return (await tx<Blob | undefined>(db, 'readonly', (s) => s.get(key))) ?? mem.get(key) } catch { return mem.get(key) } },
  async del(key: string) { mem.delete(key); const db = await open(); if (db) try { await tx(db, 'readwrite', (s) => s.delete(key)) } catch { /* ignore */ } },
  async move(from: string, to: string) { const b = await this.get(from); if (!b) return false; await this.put(to, b); await this.del(from); return true },
}

/* ---------- Media helpers ---------- */
const once = (el: EventTarget, ok: string, bad = 'error') =>
  new Promise<void>((res, rej) => { el.addEventListener(ok, () => res(), { once: true }); el.addEventListener(bad, () => rej(new Error('media-error')), { once: true }) })

function videoEl(url: string): HTMLVideoElement {
  const v = document.createElement('video')
  v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url
  return v
}

export async function readDuration(blob: Blob): Promise<number> {
  const url = URL.createObjectURL(blob)
  try {
    const v = videoEl(url)
    await once(v, 'loadedmetadata')
    if (v.duration === Infinity) { v.currentTime = 1e6; await once(v, 'timeupdate') } // webm without duration metadata
    return v.duration
  } finally { URL.revokeObjectURL(url) }
}

export async function makeThumb(blob: Blob): Promise<string | undefined> {
  const url = URL.createObjectURL(blob)
  try {
    const v = videoEl(url)
    await once(v, 'loadeddata')
    if (v.readyState < 2) await once(v, 'canplay')
    const w = 240, h = Math.round((w * v.videoHeight) / v.videoWidth) || 426
    const c = document.createElement('canvas'); c.width = w; c.height = h
    c.getContext('2d')!.drawImage(v, 0, 0, w, h)
    return c.toDataURL('image/jpeg', 0.7)
  } catch { return undefined } finally { URL.revokeObjectURL(url) }
}

export interface Trimmed { blob: Blob; mime: string; durationS: number }
/** Re-records [start, start+5 s] of a longer clip in real time through a canvas, dropping audio and re-encoding small. */
export async function trimVideo(source: Blob, startS: number, onProgress?: (p: number) => void, signal?: AbortSignal): Promise<Trimmed> {
  const mime = pickRecorderMime()
  if (!mime || typeof MediaRecorder === 'undefined') throw new Error('unsupported')
  const url = URL.createObjectURL(source)
  try {
    const v = videoEl(url)
    await once(v, 'loadedmetadata')
    v.currentTime = startS
    await once(v, 'seeked')
    const k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight))
    const c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k)
    const ctx = c.getContext('2d')!
    ctx.drawImage(v, 0, 0, c.width, c.height)
    const rec = new MediaRecorder(c.captureStream(30), { mimeType: mime, videoBitsPerSecond: VIDEO.bitsPerSecond })
    const chunks: BlobPart[] = []
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
    const done = new Promise<void>((res) => { rec.onstop = () => res() })
    rec.start(250)
    await v.play()
    const t0 = performance.now()
    let raf = 0
    const tick = () => {
      ctx.drawImage(v, 0, 0, c.width, c.height)
      const el = performance.now() - t0
      onProgress?.(Math.min(1, el / VIDEO.targetMs))
      if (el < VIDEO.targetMs && !signal?.aborted) raf = requestAnimationFrame(tick)
    }
    tick()
    await new Promise<void>((res) => { const t = setTimeout(res, VIDEO.targetMs); signal?.addEventListener('abort', () => { clearTimeout(t); res() }, { once: true }) })
    cancelAnimationFrame(raf); v.pause(); rec.stop(); await done
    if (signal?.aborted) throw new Error('aborted')
    return { blob: new Blob(chunks, { type: mime.split(';')[0] }), mime: mime.split(';')[0], durationS: (performance.now() - t0) / 1000 }
  } finally { URL.revokeObjectURL(url) }
}

/** Animated test-pattern camera for desktops without a webcam. Records through the same MediaRecorder path as a real camera. */
export function demoCamera(): { stream: MediaStream; dispose: () => void } {
  const c = document.createElement('canvas'); c.width = 360; c.height = 640
  const ctx = c.getContext('2d')!
  const t0 = performance.now()
  const draw = () => {
    const t = (performance.now() - t0) / 1000
    const g = ctx.createLinearGradient(0, 0, 0, 640); g.addColorStop(0, '#0b3a47'); g.addColorStop(1, '#0f6f78')
    ctx.fillStyle = g; ctx.fillRect(0, 0, 360, 640)
    ctx.strokeStyle = 'rgba(95,208,212,.55)'; ctx.lineWidth = 3
    for (let i = 0; i < 4; i++) { const r = ((t * 60 + i * 70) % 280) + 10; ctx.beginPath(); ctx.arc(180, 330, r, 0, Math.PI * 2); ctx.stroke() }
    ctx.fillStyle = '#fff'; ctx.font = '700 15px sans-serif'; ctx.textAlign = 'center'
    ctx.fillText('CAMERA PREVIEW', 180, 150)
    ctx.font = '600 44px monospace'; ctx.fillText(t.toFixed(1) + ' s', 180, 345)
  }
  draw()
  const id = setInterval(draw, 33)
  return { stream: c.captureStream(30), dispose: () => clearInterval(id) }
}

export const fmtClock = (s: number) => `0:${String(Math.max(0, Math.round(s))).padStart(2, '0')}`
