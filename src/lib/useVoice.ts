import { useCallback, useEffect, useRef, useState } from 'react'
import type { Lang } from '../types'
import { RECOG_LANG, isEcho, isNoiseText, isReliableBrowserBarge, isReliableServerBarge, isStopWord, newRecognizer, repairPlaces, pickVoice, speakable, speakableLocal, speechInSupported, speechOutSupported, wakeCommand, type SpeechRec } from './voice'
import { fixSpeech } from './lingo'
import { checkServer, playVoice, transcribe, type Playback, type ServerStatus } from './speechServer'
import { startVad, type VadHandle } from './vad'

export type VoiceState = 'idle' | 'armed' | 'listening' | 'thinking' | 'speaking' | 'paused'

/**
 * Voice for HUTTIE.
 *  - Voice mode (startLive): a full spoken conversation. HUTTIE listens, thinks, answers aloud, then listens again.
 *  - "Hey HUTTIE" (armWake): while the HUTTIE screen is open, the wake phrase opens voice mode.
 * Two engines: the local speech server (Bisaya, Tagalog and English listening; Bisaya and Tagalog voices) when it is running,
 * otherwise the browser's own speech recognition and voices. The microphone and speaker only run after the person turns them
 * on, and stop when they leave the screen.
 */
export function useVoice({ lang, onUtterance, onWake, server, onServer }: { lang: Lang; onUtterance: (text: string) => void; onWake: (command: string) => void; server: ServerStatus; onServer?: (s: ServerStatus) => void }) {
  const [state, setState] = useState<VoiceState>('idle')
  const [interim, setInterim] = useState('')
  const [error, setError] = useState<string>()
  const [live, setLive] = useState(false)
  const [wakeArmed, setWakeArmed] = useState(false)
  const [level, setLevel] = useState(0)
  /** The sentence HUTTIE is reading right now (for the live subtitle); '' when it is not speaking. */
  const [reading, setReading] = useState('')
  /** How open HUTTIE's mouth is (0 to 1) while speaking; -1 when the voice can't be measured (the mouth then moves on its own). */
  const [mouth, setMouth] = useState(0)
  const rec = useRef<SpeechRec | null>(null)
  const vad = useRef<VadHandle | null>(null)
  const vadTok = useRef(0)
  const play = useRef<Playback | null>(null)
  const mode = useRef<'off' | 'wake' | 'live'>('off')
  const speaking = useRef(false)
  const paused = useRef(false)
  const tok = useRef(0) // identifies the utterance currently allowed to resume listening
  const serverBroken = useRef(false)
  /** HUTTIE is turned down because someone started talking over it; it stops only if that turns out to be speech. */
  const ducked = useRef(false)
  const spoken = useRef('') // what HUTTIE is saying now, to tell its echo from the person
  const tryLang = useRef(RECOG_LANG[lang])
  const restartTimer = useRef(0)
  const onUtt = useRef(onUtterance); onUtt.current = onUtterance
  const onWk = useRef(onWake); onWk.current = onWake
  const langRef = useRef(lang); langRef.current = lang
  const serverRef = useRef(server); serverRef.current = server
  const beginRef = useRef<(m: 'wake' | 'live') => void>(() => undefined)
  /** Ask the speech server again right before the microphone opens, so a server that started late is still used. */
  const refreshServer = useCallback(async () => { const st = await checkServer(); serverRef.current = st; onServer?.(st); return st }, [onServer])
  const useServerStt = () => serverRef.current.stt && !serverBroken.current

  const stopBrowserRec = useCallback(() => {
    window.clearTimeout(restartTimer.current)
    const r = rec.current
    rec.current = null
    if (r) { r.onresult = null; r.onerror = null; r.onend = null; try { r.abort() } catch { /* already stopped */ } }
  }, [])
  const stopVad = useCallback(() => { vadTok.current++; vad.current?.stop(); vad.current = null; setLevel(0) }, [])
  /** Stops listening completely (both engines). */
  const stopRec = useCallback(() => { stopBrowserRec(); stopVad() }, [stopBrowserRec, stopVad])
  /** Pauses listening while HUTTIE talks or thinks; the server microphone stays open so resuming is instant. */
  const pauseListening = useCallback(() => { stopBrowserRec(); vad.current?.setPaused(true) }, [stopBrowserRec])

  const duck = useCallback((on: boolean) => {
    ducked.current = on
    play.current?.duck(on)
    if (speechOutSupported() && window.speechSynthesis.speaking) { if (on) window.speechSynthesis.pause(); else window.speechSynthesis.resume() }
  }, [])

  const stopSpeech = useCallback(() => {
    ducked.current = false
    setReading('')
    speaking.current = false; tok.current++
    play.current?.stop(); play.current = null
    setMouth(0)
    if (speechOutSupported()) window.speechSynthesis.cancel()
  }, [])

  const resume = useCallback(() => {
    if (mode.current === 'live' && !paused.current) beginRef.current('live')
    else if (mode.current === 'wake') beginRef.current('wake')
    else setState(paused.current ? 'paused' : 'idle')
  }, [])

  const speak = useCallback((text: string, l: Lang) => {
    if (!text.trim()) { resume(); return }
    stopSpeech()
    spoken.current = text
    const id = ++tok.current
    const done = () => { if (id !== tok.current) return; speaking.current = false; play.current = null; setReading(''); finishMouth(); resume() }
    const sentences = text.replace(/\s*\n+\s*/g, '. ').split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean)
    const onStart = () => { if (id === tok.current) { speaking.current = true; setState('speaking') } }
    const finishMouth = () => setMouth(0)
    const browserSpeak = () => {
      if (!speechOutSupported()) { done(); return }
      const v = pickVoice(l)
      // one utterance a sentence, so the subtitle can follow what is being read
      sentences.forEach((show, k) => {
        const u = new SpeechSynthesisUtterance(speakable(show))
        if (v) { u.voice = v; u.lang = v.lang } else u.lang = RECOG_LANG[l]
        u.rate = 1; u.pitch = 1.05
        u.onstart = () => { if (id === tok.current) { spoken.current = show; setReading(show) } if (k === 0) { onStart(); setMouth(-1) } }
        if (k === sentences.length - 1) { u.onend = done; u.onerror = done } else u.onerror = done
        window.speechSynthesis.speak(u)
      })
    }
    speaking.current = true
    // Keep one interruption listener active during speech: VAD with the local engine, browser recognition otherwise.
    if (vad.current && mode.current === 'live' && useServerStt()) { stopBrowserRec(); vad.current.setMode('barge'); vad.current.setPaused(false) }
    else if (mode.current === 'live' && !paused.current) beginRef.current('live')
    else pauseListening()
    setState('speaking')
    if (serverRef.current.tts.includes(l)) {
      play.current = playVoice(sentences.map((show) => ({ show, say: speakableLocal(show, l) })).filter((x) => x.say.trim()), l, { onStart, onEnd: done, onSentence: (show) => { if (id === tok.current) { spoken.current = show; setReading(show) } }, onLevel: (l) => { setMouth(l); vad.current?.setPlayback(l) }, onError: () => { play.current = null; browserSpeak() } })
    } else browserSpeak()
  }, [pauseListening, resume, stopBrowserRec, stopSpeech])

  const micError = useCallback((e: unknown) => {
    const name = (e as { name?: string })?.name
    stopRec(); mode.current = 'off'; setLive(false); setWakeArmed(false); setState('idle')
    setError(name === 'NotAllowedError' || name === 'SecurityError' ? 'Microphone is blocked. Allow microphone access for this site, or type your question.'
      : name === 'NotFoundError' ? 'No microphone was found.' : 'The microphone could not be started.')
  }, [stopRec])

  /** One spoken utterance heard by the local server engine. */
  const handleSegment = useCallback(async (wav: Blob) => {
    const m = mode.current
    const barge = ducked.current
    if (m === 'off' || (speaking.current && !barge)) return
    vad.current?.setPaused(true)
    if (m === 'live') setState('thinking')
    let transcript = { text: '', confidence: -9, noSpeechProbability: 1 }
    try {
      transcript = await transcribe(wav, 'auto', langRef.current, barge)
    } catch {
      if (ducked.current) duck(false)
      serverBroken.current = true
      setError('The local speech server stopped responding, so HUTTIE switched to the browser’s voice.')
      stopVad()
      if (mode.current !== 'off') beginRef.current(mode.current)
      return
    }
    const text = fixSpeech(repairPlaces(transcript.text))
    setInterim('')
    if (mode.current !== m) return
    if (barge) {
      // Only stop playback when the VAD and Whisper both agree this was clear, voiced speech.
      if (!isReliableServerBarge(text, transcript.confidence, transcript.noSpeechProbability) || isNoiseText(text) || isEcho(text, spoken.current)) { duck(false); vad.current?.setMode('barge'); vad.current?.setPaused(false); setState('speaking'); return }
      stopSpeech()
    }
    if (!text || (m === 'live' && isStopWord(text))) { vad.current?.setPaused(false); setState(m === 'live' ? 'listening' : 'armed'); return }
    if (m === 'live') { onUtt.current(text); return }
    const w = wakeCommand(text)
    // The person turned the microphone on and spoke: open the call even if the wake phrase was misheard.
    if (w.woke) onWk.current(w.command)
    else if (text.split(/\s+/).length >= 2) onWk.current(text)
    else vad.current?.setPaused(false)
  }, [duck, stopSpeech, stopVad])

  const beginServer = useCallback((m: 'wake' | 'live') => {
    stopBrowserRec()
    mode.current = m
    setError(undefined)
    if (!speaking.current) setState(m === 'live' ? 'listening' : 'armed')
    if (vad.current) { vad.current.setMode(speaking.current ? 'barge' : 'listen'); vad.current.setPaused(false); return }
    const tk = ++vadTok.current
    startVad({
      onLevel: (v) => setLevel(v),
      onSpeechStart: (barge) => {
        if (barge) { duck(true); vad.current?.setMode('listen'); setState('listening') } // talking over HUTTIE turns it down at once; it stops if that was speech
      },
      onSegment: (wav) => { void handleSegment(wav) },
      onSpeechEnd: (kept) => { if (!kept && ducked.current) { duck(false); vad.current?.setMode('barge'); setState('speaking') } },
      onNoSignal: () => setError('I can’t hear any sound from your microphone. Check that the right input is chosen in Chrome (lock icon, Site settings, Microphone) and that it isn’t muted.'),
    }).then((h) => {
      if (tk !== vadTok.current) h.stop()
      else { vad.current = h; h.setMode(speaking.current ? 'barge' : 'listen'); h.setPaused(paused.current) }
    }).catch(micError)
  }, [duck, handleSegment, micError, stopBrowserRec, stopSpeech])

  const beginBrowser = useCallback((m: 'wake' | 'live') => {
    stopBrowserRec()
    const r = newRecognizer()
    if (!r) { setError('Voice input isn’t available in this browser. Try Chrome or Edge, or type your question.'); return }
    mode.current = m
    r.lang = tryLang.current
    r.continuous = true
    r.interimResults = true
    r.onresult = (e) => {
      let fin = '', part = '', confidence: number | undefined
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i]
        if (result.isFinal) {
          fin += ` ${result[0].transcript}`
          if (typeof result[0].confidence === 'number') confidence = Math.min(confidence ?? 1, result[0].confidence)
        } else part += ` ${result[0].transcript}`
      }
      setInterim((part || fin).trim())
      const text = fixSpeech(repairPlaces(fin.trim()))
      if (!text) return
      if (speaking.current) {
        if (m === 'live' && isReliableBrowserBarge(text, confidence, spoken.current)) {
          stopBrowserRec(); setInterim(''); stopSpeech()
          if (isStopWord(text)) { beginRef.current('live'); return }
          setState('thinking'); onUtt.current(text)
        }
        return
      }
      if (isNoiseText(text)) return
      if (m === 'live') { if (isStopWord(text)) return; stopBrowserRec(); setInterim(''); setState('thinking'); onUtt.current(text); return }
      const w = wakeCommand(text)
      if (w.woke) { setInterim(''); onWk.current(w.command) }
      else if (text.split(/\s+/).length >= 2) { setInterim(''); onWk.current(text) }
    }
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') micError({ name: 'NotAllowedError' })
      else if (e.error === 'language-not-supported' && tryLang.current !== 'en-US') tryLang.current = 'en-US'
      else if (e.error === 'network') setError('Voice input needs an internet connection in this browser. You can still type.')
      else if (e.error === 'audio-capture') micError({ name: 'NotFoundError' })
    }
    r.onend = () => {
      if (rec.current !== r) return
      rec.current = null
      if (!paused.current && (mode.current === 'live' || mode.current === 'wake')) restartTimer.current = window.setTimeout(() => beginRef.current(mode.current as 'wake' | 'live'), 250)
    }
    rec.current = r
    setError(undefined)
    if (!speaking.current) setState(m === 'live' ? 'listening' : 'armed')
    try { r.start() } catch { /* start() throws if already running */ }
  }, [micError, stopBrowserRec, stopSpeech])

  const begin = useCallback((m: 'wake' | 'live') => { if (useServerStt()) beginServer(m); else beginBrowser(m) }, [beginBrowser, beginServer])
  beginRef.current = begin

  /** Open a spoken conversation. `thinking` is used when a question was already heard (wake phrase with a question). */
  const startLive = useCallback(async (opts?: { thinking?: boolean }) => {
    stopSpeech()
    paused.current = false
    mode.current = 'live'
    setLive(true)
    setError(undefined)
    if (opts?.thinking) { pauseListening(); setState('thinking'); return }
    setState('listening')
    await refreshServer()
    if (mode.current === 'live') begin('live')
  }, [begin, pauseListening, refreshServer, stopSpeech])

  const endLive = useCallback(() => {
    stopSpeech(); paused.current = false; setLive(false); setInterim('')
    if (wakeArmed) { mode.current = 'wake'; begin('wake') } else { stopRec(); mode.current = 'off'; setState('idle') }
  }, [begin, stopRec, stopSpeech, wakeArmed])

  /** Mic on/off inside voice mode. */
  const toggleMute = useCallback(() => {
    if (paused.current) { paused.current = false; begin('live'); return }
    paused.current = true; stopSpeech(); pauseListening(); setInterim(''); setState('paused')
  }, [begin, pauseListening, stopSpeech])

  /** Tap while HUTTIE is talking: stop and listen. */
  const interrupt = useCallback(() => {
    if (!live) return
    stopSpeech(); paused.current = false; begin('live')
  }, [begin, live, stopSpeech])

  const armWake = useCallback(async (on: boolean) => {
    if (on && !serverRef.current.stt && !speechInSupported()) { setError('Voice input isn’t available in this browser. Try Chrome or Edge, or type your question.'); return }
    setWakeArmed(on)
    if (live) return
    if (on) { stopSpeech(); setState('armed'); mode.current = 'wake'; await refreshServer(); if (mode.current === 'wake') begin('wake') } else { mode.current = 'off'; stopRec(); setState('idle'); setInterim('') }
  }, [begin, live, refreshServer, stopRec, stopSpeech])

  const stopAll = useCallback(() => { mode.current = 'off'; paused.current = false; stopRec(); stopSpeech(); setState('idle'); setInterim(''); setLive(false); setWakeArmed(false) }, [stopRec, stopSpeech])

  // leaving HUTTIE turns the microphone and speaker off
  useEffect(() => () => {
    mode.current = 'off'
    window.clearTimeout(restartTimer.current)
    const r = rec.current; rec.current = null
    if (r) { r.onresult = null; r.onerror = null; r.onend = null; try { r.abort() } catch { /* ignore */ } }
    vadTok.current++; vad.current?.stop(); vad.current = null
    play.current?.stop()
    if (speechOutSupported()) window.speechSynthesis.cancel()
  }, [])
  useEffect(() => { tryLang.current = RECOG_LANG[lang] }, [lang])

  return {
    state, interim, error, live, wakeArmed, level, mouth, reading, muted: state === 'paused',
    engine: server.stt && !serverBroken.current ? ('local' as const) : ('browser' as const),
    supportedIn: server.stt || speechInSupported(),
    supportedOut: server.tts.length > 0 || speechOutSupported(),
    startLive, endLive, toggleMute, interrupt, armWake, speak, stopAll, clearError: () => setError(undefined),
  }
}
