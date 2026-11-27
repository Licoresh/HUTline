import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Evidence, SkipReason } from '../types'
import { nextStepFor, useApp } from '../state/store'
import { fmtDayTime } from '../lib/time'
import {
  SAMPLE_VIDEOS, VIDEO, classifyDuration, suggestedSample, demoCamera, evidenceStore, fmtClock, makeThumb, pickRecorderMime, readDuration, sampleFor, trimVideo, validateAttachment, validateVideoFile,
} from '../lib/video'
import { Icon } from './icons'
import { Screen, PageHeader } from './Shell'
import { Banner, BottomSheet, Choice, PrimaryButton, SecondaryButton, TertiaryButton } from './ui'

export const SUPPORT_TEXT = 'Make sure the water problem is clearly visible before continuing.'
export const SAFETY_TEXT = 'Stay at a safe distance. Don’t approach damaged pipes, flooding or electrical equipment, and avoid filming people or private household information.'

/* ---------------- Resolve a playable source for any evidence ---------------- */
function useEvidenceSrc(ev: Evidence) {
  const [url, setUrl] = useState<string>()
  const [missing, setMissing] = useState(false)
  useEffect(() => {
    let revoked: string | undefined
    let live = true
    setUrl(undefined); setMissing(false)
    if (ev.blobKey) {
      evidenceStore.get(ev.blobKey).then((b) => {
        if (!live) return
        if (!b) return setMissing(true)
        revoked = URL.createObjectURL(b)
        setUrl(revoked)
      })
    }
    return () => { live = false; if (revoked) URL.revokeObjectURL(revoked) }
  }, [ev.blobKey])
  const sample = ev.kind === 'sample' ? sampleFor(ev.sampleKey) : undefined
  return { sample, url, missing, poster: sample?.poster ?? ev.thumb }
}

/* ---------------- Media preview (thumbnail → real playback) ---------------- */
export function MediaPreview({ ev, children }: { ev: Evidence; children?: ReactNode }) {
  const { sample, url, missing, poster } = useEvidenceSrc(ev)
  const v = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)
  const [started, setStarted] = useState(false)
  const [ended, setEnded] = useState(false)
  const [t, setT] = useState(0)
  const dur = ev.durationS ?? 5
  const toggle = () => {
    const el = v.current
    if (!el) return
    if (el.paused) { if (ended) { el.currentTime = 0; setEnded(false) } void el.play() } else el.pause()
  }
  if (missing) return <Banner tone="warn" icon="alert">The video file is no longer on this device. The report keeps its reference and details.</Banner>
  return (
    <figure className="media">
      <div className="media__frame">
        <video
          ref={v} className="media__video" poster={poster} playsInline muted preload="metadata" aria-label="Evidence video"
          src={sample ? undefined : url}
          onPlay={() => { setPlaying(true); setStarted(true) }} onPause={() => setPlaying(false)}
          onEnded={() => { setEnded(true); setPlaying(false) }} onTimeUpdate={(e) => setT(e.currentTarget.currentTime)}
        >
          {sample?.sources.map((s) => <source key={s.src} src={s.src} type={s.type} />)}
        </video>
        {!playing && (
          <button className="media__play" onClick={toggle} aria-label={ended ? 'Replay evidence video' : 'Play evidence video'}>
            <Icon name={ended ? 'refresh' : 'play'} size={28} />
          </button>
        )}
        <span className="media__dur num">{fmtClock(dur)}</span>
        {false}
      </div>
      <div className="media__bar">
        <button className="iconbtn" onClick={toggle} aria-label={playing ? 'Pause' : ended ? 'Replay' : 'Play'}><Icon name={playing ? 'pause' : ended ? 'refresh' : 'play'} size={22} /></button>
        <div className="media__track" role="progressbar" aria-label="Playback" aria-valuemin={0} aria-valuemax={Math.round(dur)} aria-valuenow={Math.min(Math.round(t), Math.round(dur))}>
          <i style={{ width: `${Math.min(100, (t / dur) * 100)}%` }} />
        </div>
        <span className="meta num">{started ? fmtClock(t) : '0:00'} / {fmtClock(dur)}</span>
      </div>
      {children}
    </figure>
  )
}

export const evidenceMeta = (ev: Evidence) => ({
  label: ev.kind === 'sample' ? 'Gallery video' : ev.kind === 'uploaded' ? 'Uploaded video' : 'Recorded video',
  size: ev.sizeBytes ? `${(ev.sizeBytes / 1048576).toFixed(1)} MB` : undefined,
  when: fmtDayTime(ev.attachedAt),
})

export const SKIP_REASONS: { id: SkipReason; label: string; hint: string }[] = [
  { id: 'unsafe', label: 'It isn’t safe to record', hint: 'For example flooding, traffic, or damaged equipment nearby' },
  { id: 'no-camera', label: 'I can’t use a camera right now', hint: 'No camera, no permission, or the phone can’t record' },
  { id: 'not-suitable', label: 'Video wouldn’t show this problem', hint: 'For example a smell, taste, or a past event' },
  { id: 'other', label: 'Another reason', hint: '' },
]

/* ---------------- Actions shared by evidence step, camera, chat ---------------- */
export function useEvidenceActions() {
  const { setDraft, push, replace } = useApp()
  const attachBlob = useCallback(async (b: { blob: Blob; mime: string; durationS: number; kind: 'recorded' | 'uploaded'; demo?: boolean }, nav: 'push' | 'replace') => {
    await evidenceStore.put('draft', b.blob)
    const thumb = await makeThumb(b.blob)
    setDraft({ evidence: { kind: b.kind, blobKey: 'draft', mime: b.mime, sizeBytes: b.blob.size, durationS: Math.round(b.durationS * 10) / 10, thumb, attachedAt: new Date().toISOString(), confirmed: false, demo: b.demo } })
    ;(nav === 'push' ? push : replace)({ name: 'clip' })
  }, [setDraft, push, replace])
  const attachSample = (key: string) => {
    setDraft({ evidence: { kind: 'sample', sampleKey: key, durationS: 5, attachedAt: new Date().toISOString(), confirmed: false } })
    push({ name: 'clip' })
  }
  const remove = () => { void evidenceStore.del('draft'); setDraft({ evidence: undefined }) }
  const skip = (reason: SkipReason) => setDraft({ evidence: { kind: 'none', skipReason: reason, attachedAt: new Date().toISOString(), confirmed: true } })
  return { attachBlob, attachSample, remove, skip }
}

/* ---------------- Upload + trim to five seconds ---------------- */
export function useVideoIntake(onAttach: (b: { blob: Blob; mime: string; durationS: number; kind: 'uploaded' }) => Promise<void>) {
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState<{ file: File; duration: number; reason: 'length' | 'size' }>()
  const pick = async (file: File | undefined) => {
    setError(undefined)
    if (!file) return
    const fc = validateVideoFile(file)
    if (!fc.ok) return setError(fc.message)
    let dur: number
    try { dur = await readDuration(file) } catch { return setError('This browser can’t play that video. Try an MP4, MOV or WebM file.') }
    const cls = classifyDuration(dur)
    if (cls === 'too-short') return setError(`That video is only ${dur.toFixed(1)} seconds. Choose one that is at least five seconds long.`)
    if (cls === 'ok' && file.size <= VIDEO.maxBytes) return void (await onAttach({ blob: file, mime: file.type, durationS: dur, kind: 'uploaded' }))
    setPending({ file, duration: dur, reason: cls === 'ok' ? 'size' : 'length' })
  }
  const sheet = pending && (
    <TrimSheet
      {...pending}
      onClose={() => setPending(undefined)}
      onDone={async (b) => {
        const v = validateAttachment({ sizeBytes: b.blob.size, durationS: b.durationS })
        if (!v.ok) { setPending(undefined); return setError(v.message) }
        setPending(undefined)
        await onAttach({ ...b, kind: 'uploaded' })
      }}
    />
  )
  return { pick, error, sheet, clearError: () => setError(undefined) }
}

function TrimSheet({ file, duration, reason, onClose, onDone }: { file: File; duration: number; reason: 'length' | 'size'; onClose: () => void; onDone: (b: { blob: Blob; mime: string; durationS: number }) => Promise<void> }) {
  const [start, setStart] = useState(0)
  const [url, setUrl] = useState<string>()
  const [busy, setBusy] = useState<number>()
  const [err, setErr] = useState<string>()
  const vid = useRef<HTMLVideoElement>(null)
  const ctl = useRef<AbortController | undefined>(undefined)
  const max = Math.max(0, duration - VIDEO.targetMs / 1000)
  useEffect(() => { const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u) }, [file])
  useEffect(() => () => ctl.current?.abort(), [])
  const seek = (s: number) => { setStart(s); if (vid.current) vid.current.currentTime = s }
  const preview = () => {
    const el = vid.current
    if (!el) return
    el.currentTime = start
    void el.play()
    const stop = () => { if (el.currentTime >= start + 5) { el.pause(); el.removeEventListener('timeupdate', stop) } }
    el.addEventListener('timeupdate', stop)
  }
  const go = async () => {
    setErr(undefined); setBusy(0)
    ctl.current = new AbortController()
    try { await onDone(await trimVideo(file, reason === 'size' ? 0 : start, setBusy, ctl.current.signal)) }
    catch (e) { if ((e as Error).message !== 'aborted') setErr(pickRecorderMime() ? 'Trimming failed. Try another video.' : 'This browser can’t trim videos. Record the video instead.'); setBusy(undefined) }
  }
  return (
    <BottomSheet title={reason === 'size' ? 'Make the video smaller' : 'Choose your five seconds'} onClose={() => { ctl.current?.abort(); onClose() }}>
      <div className="stack-3">
        <p className="secondary">{reason === 'size' ? 'This video is large. HUTline will re-save the first five seconds at a smaller size.' : `Your video is ${duration.toFixed(1)} seconds. HUTline keeps five seconds: pick where they start.`}</p>
        <video ref={vid} className="trim__video" src={url} playsInline muted preload="metadata" aria-label="Video being trimmed" />
        {reason === 'length' && (
          <div className="field">
            <label className="field__label" htmlFor="trim-start">Start at {fmtClock(start)} · clip runs {fmtClock(start)} to {fmtClock(start + 5)}</label>
            <input id="trim-start" type="range" min={0} max={max} step={0.1} value={start} disabled={busy !== undefined} onChange={(e) => seek(Number(e.target.value))} />
          </div>
        )}
        {busy !== undefined && <div className="media__track" role="progressbar" aria-label="Trimming" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(busy * 100)}><i style={{ width: `${busy * 100}%` }} /></div>}
        {err && <Banner tone="bad" icon="alert" role="alert">{err}</Banner>}
        <div className="row">
          {reason === 'length' && <SecondaryButton icon="play" onClick={preview} disabled={busy !== undefined}>Preview</SecondaryButton>}
          <PrimaryButton className="grow" onClick={go} disabled={busy !== undefined}>{busy !== undefined ? `Trimming… ${Math.ceil(5 - busy * 5)} s` : 'Trim and use'}</PrimaryButton>
        </div>
      </div>
    </BottomSheet>
  )
}

/* ---------------- Camera screen ---------------- */
type Phase = 'starting' | 'ready' | 'recording' | 'processing' | 'denied' | 'nodevice' | 'unsupported' | 'error'
const RING = 2 * Math.PI * 44

export function CameraScreen() {
  const { back } = useApp()
  const { attachBlob, attachSample } = useEvidenceActions()
  const [phase, setPhase] = useState<Phase>('starting')
  const [facing, setFacing] = useState<'environment' | 'user'>('environment')
  const [demo, setDemo] = useState(false)
  const [canFlip, setCanFlip] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [visible, setVisible] = useState(!document.hidden)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [errMsg, setErrMsg] = useState<string>()
  const [attempt, setAttempt] = useState(0)
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | undefined>(undefined)
  const rec = useRef<MediaRecorder | undefined>(undefined)
  const dispose = useRef<(() => void) | undefined>(undefined)
  const raf = useRef(0)
  const stopTimer = useRef(0)
  const cancelled = useRef(false)
  const file = useRef<HTMLInputElement>(null)
  const intake = useVideoIntake((b) => attachBlob(b, 'replace'))

  const release = useCallback(() => {
    cancelAnimationFrame(raf.current)
    clearTimeout(stopTimer.current)
    if (rec.current && rec.current.state !== 'inactive') { cancelled.current = true; try { rec.current.stop() } catch { /* ignore */ } }
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = undefined
    dispose.current?.(); dispose.current = undefined
    if (video.current) video.current.srcObject = null
  }, [])

  useEffect(() => {
    const f = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', f)
    return () => document.removeEventListener('visibilitychange', f)
  }, [])

  // Camera is requested here, only because the resident tapped "Record video". Everything is released on leave/hide.
  useEffect(() => {
    if (!visible) { release(); return }
    let live = true
    setPhase('starting')
    ;(async () => {
      if (typeof MediaRecorder === 'undefined' || !pickRecorderMime() || (!demo && !navigator.mediaDevices?.getUserMedia)) return setPhase('unsupported')
      try {
        let s: MediaStream
        if (demo) { const d = demoCamera(); dispose.current = d.dispose; s = d.stream }
        else s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 720 }, height: { ideal: 1280 } }, audio: false })
        if (!live) { s.getTracks().forEach((t) => t.stop()); return }
        stream.current = s
        if (video.current) { video.current.srcObject = s; await video.current.play().catch(() => undefined) }
        setPhase('ready')
        if (!demo) navigator.mediaDevices.enumerateDevices().then((d) => live && setCanFlip(d.filter((x) => x.kind === 'videoinput').length > 1)).catch(() => undefined)
      } catch (e) {
        const n = (e as DOMException).name
        setPhase(n === 'NotAllowedError' || n === 'SecurityError' ? 'denied' : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'nodevice' : 'error')
      }
    })()
    return () => { live = false; release() }
  }, [facing, demo, visible, release, attempt])

  const record = () => {
    const s = stream.current
    const mime = pickRecorderMime()
    if (!s || !mime || phase !== 'ready') return
    cancelled.current = false
    const chunks: BlobPart[] = []
    const r = new MediaRecorder(s, { mimeType: mime, videoBitsPerSecond: VIDEO.bitsPerSecond })
    rec.current = r
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data)
    const t0 = performance.now()
    let measured = VIDEO.targetMs
    r.onstop = async () => {
      if (cancelled.current) return
      cancelAnimationFrame(raf.current)
      setElapsed(VIDEO.targetMs)
      setPhase('processing')
      const blob = new Blob(chunks, { type: mime.split(';')[0] })
      const ok = validateAttachment({ sizeBytes: blob.size, durationS: measured / 1000 })
      if (!ok.ok) { setErrMsg(`${ok.message} (${(blob.size / 1024).toFixed(0)} KB, ${(measured / 1000).toFixed(2)} s)`); return setPhase('error') }
      release()
      await attachBlob({ blob, mime: blob.type, durationS: measured / 1000, kind: 'recorded', demo }, 'replace')
    }
    r.start(250)
    setPhase('recording'); setElapsed(0)
    // Timer is the authority for stopping (animation frames are throttled when the page is hidden); rAF only draws the ring.
    const stop = () => { if (r.state !== 'inactive') { measured = performance.now() - t0; r.stop() } }
    stopTimer.current = window.setTimeout(stop, VIDEO.targetMs)
    const tick = () => {
      setElapsed(Math.min(performance.now() - t0, VIDEO.targetMs))
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
  }

  const leave = () => { release(); back() }
  const recording = phase === 'recording'
  const left = Math.max(0, VIDEO.targetMs - elapsed) / 1000
  const blocked = phase === 'denied' || phase === 'nodevice' || phase === 'unsupported' || phase === 'error'
  const msg = {
    denied: ['Camera access was blocked', 'HUTline only asks for the camera when you tap Record video. You can allow it in your browser settings, upload a video, or continue without one.'],
    nodevice: ['No camera found', 'This device has no usable camera. You can upload a video, use the demo camera, or continue without one.'],
    unsupported: ['Recording isn’t supported here', 'This browser can’t record video inside HUTline. Use your phone’s camera app instead, or upload a video.'],
    error: ['Couldn’t finish the recording', errMsg ?? 'Something went wrong while saving the video. Try again.'],
  }[phase as 'denied'] ?? ['', '']

  return (
    <Screen variant="dark" scroll={false}>
      <div className="cam" data-phase={phase}>
        <video ref={video} className="cam__video" muted playsInline aria-hidden="true" />
        <div className="cam__veil" aria-hidden="true" />
        <div className="cam__guides" aria-hidden="true"><i /><i /><i /><i /></div>

        <div className="cam__top">
          <button className="camBtn" onClick={leave} aria-label={recording ? 'Cancel recording' : 'Back'}><Icon name={recording ? 'close' : 'back'} size={24} /></button>
          <p className="cam__pill" role="status">
            {recording ? <><span className="cam__rec" aria-hidden="true" /> Recording · <span className="num">{fmtClock(Math.ceil(left))}</span> left</> : blocked ? 'Camera unavailable' : 'Show the problem · 5 seconds'}
          </p>
          <span style={{ width: 48 }} />
        </div>

        {blocked ? (
          <div className="cam__state" role="alert">
            <Icon name="camera" size={32} />
            <h2 className="cam__h">{msg[0]}</h2>
            <p>{msg[1]}</p>
            <div className="cam__actions">
              {phase === 'error' ? <PrimaryButton onClick={() => { setErrMsg(undefined); setAttempt((a) => a + 1) }}>Try again</PrimaryButton> : (
                <>
                  <PrimaryButton icon="upload" onClick={() => file.current?.click()}>{phase === 'unsupported' ? 'Open camera app or choose video' : 'Upload a video'}</PrimaryButton>
                  <SecondaryButton onClick={() => setDemo(true)}>Use test camera</SecondaryButton>
                </>
              )}
              <TertiaryButton className="cam__link" onClick={() => setPickerOpen(true)}>Choose from gallery</TertiaryButton>
              <TertiaryButton className="cam__link" onClick={leave}>Continue without video</TertiaryButton>
            </div>
            {intake.error && <p className="cam__err" role="alert">{intake.error}</p>}
          </div>
        ) : (
          <div className="cam__bottom">
            <p className="cam__tip">{recording ? 'Hold steady. Recording stops by itself.' : 'Stay at a safe distance. Avoid filming people.'}</p>
            <div className="cam__controls">
              <button className="camBtn" onClick={() => file.current?.click()} aria-label="Upload a video instead" disabled={recording}><Icon name="upload" size={24} /></button>
              <button className="rec" onClick={record} disabled={phase !== 'ready'} aria-label={recording ? `Recording, ${Math.ceil(left)} seconds left` : 'Start 5-second recording'} data-on={recording}>
                <svg viewBox="0 0 100 100" aria-hidden="true">
                  <circle cx="50" cy="50" r="44" className="rec__track" />
                  <circle cx="50" cy="50" r="44" className="rec__prog" strokeDasharray={RING} strokeDashoffset={RING * (1 - elapsed / VIDEO.targetMs)} />
                </svg>
                <span className="rec__core" />
              </button>
              <button className="camBtn" onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))} aria-label="Switch camera" disabled={recording || !canFlip} style={{ visibility: canFlip ? 'visible' : 'hidden' }}><Icon name="flip" size={24} /></button>
            </div>
            {demo && <p className="cam__tip">Test camera active.</p>}
            {intake.error && <p className="cam__err" role="alert">{intake.error}</p>}
          </div>
        )}
        <span className="sr-only" aria-live="assertive">{recording ? 'Recording started' : phase === 'processing' ? 'Recording finished' : ''}</span>
      </div>
      <input ref={file} type="file" accept="video/*" hidden onChange={(e) => { void intake.pick(e.target.files?.[0]); e.target.value = '' }} />
      {intake.sheet}
      {pickerOpen && <SamplePicker onClose={() => setPickerOpen(false)} onPick={(k) => { setPickerOpen(false); attachSample(k) }} />}
    </Screen>
  )
}

/* ---------------- Sample picker (prototype demonstration mode) ---------------- */
export function SamplePicker({ onClose, onPick, category }: { onClose: () => void; onPick: (key: string) => void; category?: Parameters<typeof suggestedSample>[0] }) {
  const sug = suggestedSample(category).key
  return (
    <BottomSheet title="Choose from gallery" onClose={onClose}>
      <div className="stack-3">
        <p className="secondary">Pick a five-second clip to attach to your report.</p>
        <ul className="choices">
          {SAMPLE_VIDEOS.map((s) => (
            <li key={s.key}>
              <button className="choice" onClick={() => onPick(s.key)}>
                <img src={s.poster} alt="" className="choice__thumb" width={48} height={64} />
                <span className="choice__text"><span className="choice__label">{s.label}</span><span className="choice__hint"><br />5 seconds{s.key === sug ? ' · matches your category' : ''}</span></span>
                <Icon name="next" size={20} />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </BottomSheet>
  )
}

export function SkipSheet({ onClose, onConfirm }: { onClose: () => void; onConfirm: (r: SkipReason) => void }) {
  const [r, setR] = useState<SkipReason>()
  return (
    <BottomSheet title="Continue without a video" onClose={onClose}>
      <div className="stack-3">
        <p className="secondary">Your report can still be submitted. Tell us why so the reviewer knows.</p>
        <div className="choices" role="radiogroup" aria-label="Reason">
          {SKIP_REASONS.map((x) => <Choice key={x.id} checked={r === x.id} onSelect={() => setR(x.id)} label={x.label} hint={x.hint || undefined} />)}
        </div>
        <PrimaryButton block disabled={!r} onClick={() => r && onConfirm(r)}>Continue without video</PrimaryButton>
      </div>
    </BottomSheet>
  )
}

/* ---------------- Clip review screen ---------------- */
export function ClipScreen() {
  const { s, setDraft, replace, back } = useApp()
  const ev = s.draft.evidence
  const { remove } = useEvidenceActions()
  if (!ev || ev.kind === 'none') return <Screen header={<PageHeader title="Review your video" back />}><div className="page"><Banner tone="warn">No video to review.</Banner></div></Screen>
  const m = evidenceMeta(ev)
  return (
    <Screen
      header={<PageHeader title="Review your video" icon="video" back={() => { remove(); back() }} small />}
      footer={
        <>
          <PrimaryButton block icon="check" onClick={() => { setDraft({ evidence: { ...ev, confirmed: true } }); replace(nextStepFor({ ...s.draft, evidence: { ...ev, confirmed: true } })) }}>Use this video</PrimaryButton>
          <SecondaryButton block icon="camera" onClick={() => { remove(); replace({ name: 'camera' }) }}>Retake video</SecondaryButton>
        </>
      }
    >
      <div className="page stack-5">
        <div className="tip"><span className="tip__ic"><Icon name="eye" size={20} /></span><p>{SUPPORT_TEXT}</p></div>
        <div className="evcard">
          <MediaPreview ev={ev} />
        </div>
        <div className="group">
          <div className="srow srow--fact"><span className="srow__icon"><Icon name="clock" size={18} /></span><span className="fact"><span className="fact__label">Length</span><span className="fact__value num">{fmtClock(ev.durationS ?? 5)} · about 5 seconds</span></span></div>
          <div className="srow srow--fact"><span className="srow__icon"><Icon name="video" size={18} /></span><span className="fact"><span className="fact__label">Type</span><span className="fact__value">{m.label}{m.size ? ` · ${m.size}` : ''}</span></span></div>
        </div>
        <p className="meta row" style={{ gap: 6 }}><Icon name="lock" size={14} />Private. HUTline doesn’t analyze the video or verify the cause or severity.</p>
      </div>
    </Screen>
  )
}
