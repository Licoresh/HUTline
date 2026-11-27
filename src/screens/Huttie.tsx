import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChatAction, ChatCard, ChatMessageData, Lang } from '../types'
import { EMPTY_CONV, respond, step, type ConvState } from '../lib/chat'
import { dupVoice, scripts } from '../lib/script'
import { useDuplicateCheck } from './useDuplicate'
import { useVoice } from '../lib/useVoice'
import { SERVER_OFF, checkServer, type ServerStatus } from '../lib/speechServer'
import { requestPosition } from '../geo/gps'
import { buildLocationRecord } from '../geo/validate'
import { brgyName } from '../data/sample'
import { nextStepFor, useApp } from '../state/store'
import { HuttieHero, HuttieOrb, ChatComposer, ChatMessage, ContextualChatResponse } from '../components/chat'
import { Screen, useLayout } from '../components/Shell'
import { IconButton } from '../components/ui'
import { VoiceMode } from '../components/voicemode'
import { WaterPulse } from '../components/water'

const uid = () => Math.random().toString(36).slice(2, 9)
const suggestionsFor = (area?: string) => ['Is there water in my area?', 'When is my next supply window?', area ? `Naay leaking pipe sa ${brgyName(area)}` : 'Naay leaking pipe sa amoa', 'Track my report']

export function Huttie() {
  const { s, now, addChat, resetChat, setDraft, push, goTab, visibleReports, boundaries } = useApp()
  const checkDuplicate = useDuplicateCheck()
  const { layout } = useLayout()
  const [busy, setBusy] = useState(false)
  const [awake, setAwake] = useState(false)
  const sleepTimer = useRef(0)
  /** What this conversation has covered (purok, day, notice, report, last thing said), so follow-up questions make sense. */
  const conv = useRef<ConvState>(EMPTY_CONV)
  const end = useRef<HTMLDivElement>(null)
  const alive = useRef(true)
  // Fresh conversation every visit: keeps the thread short and responses fast.
  useEffect(() => { alive.current = true; return () => { alive.current = false; window.clearTimeout(sleepTimer.current); resetChat() } }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const draftActive = !!(s.draft.category || s.draft.description || s.draft.from === 'chat')
  // Cards shown over the call, back to front: 'draft' and the ids of replies with notices or schedules. The last one is in front.
  const [stack, setStack] = useState<string[]>([])
  /** Opens a card, or brings an open one to the front. An open card is only moved forward when the person asked for it. */
  const openPanel = (id: string, called = true) => setStack((p) => (p.includes(id) ? (called ? [...p.filter((x) => x !== id), id] : p) : [...p, id].slice(-4)))
  const kindOf = (cards?: ChatCard[]) => cards?.find((x) => x.type !== 'draft')?.type
  /** A new answer with the same kind of card as one already open refreshes that card where it is instead of opening a second one. */
  const showReply = (replyId: string, cards: ChatCard[] | undefined, called: boolean) => {
    const kind = kindOf(cards)
    if (!kind) return
    setStack((p) => {
      const same = p.find((x) => x !== 'draft' && kindOf(s.chat.find((m) => m.id === x)?.cards) === kind)
      if (!same) return [...p, replyId].slice(-4)
      const swapped = p.map((x) => (x === same ? replyId : x))
      return called ? [...swapped.filter((x) => x !== replyId), replyId] : swapped
    })
  }
  const closePanel = (id: string) => setStack((p) => p.filter((x) => x !== id))
  const draftOpen = stack.includes('draft')
  const showcaseId = stack.filter((x) => x !== 'draft').pop()
  const env = () => ({ draft: s.draft, panel: stack[stack.length - 1] === 'draft' && draftActive ? ('draft' as const) : stack.length ? ('show' as const) : undefined, draftActive, lang: s.lang, areaPsgc: s.areaPsgc, signedIn: s.user === 'resident', reports: visibleReports, now: Date.now() })
  const ctx = () => ({ ...env(), lastTopic: conv.current.lastTopic, lastPsgc: conv.current.lastPsgc, memory: conv.current.memory })
  const remember = (v: string) => { conv.current = { ...conv.current, memory: { ...conv.current.memory, voice: v } } }
  const greeting = useMemo<ChatMessageData>(() => ({ id: 'hello', role: 'hut', text: respond('hello', ctx()).text, at: new Date().toISOString() }), [s.lang]) // eslint-disable-line react-hooks/exhaustive-deps
  const msgs = [greeting, ...s.chat]
  // A new HUTTIE reply opens at its first line (so long answers are read from the top); your own message and the typing dots stay at the bottom.
  useEffect(() => {
    const box = end.current?.parentElement
    if (!box) return
    if (!busy && s.chat[s.chat.length - 1]?.role === 'hut') { const m = box.querySelectorAll(':scope > .msg'); m[m.length - 1]?.scrollIntoView({ block: 'start' }) }
    else end.current?.scrollIntoView({ block: 'end' })
  }, [s.chat.length, busy]) // eslint-disable-line react-hooks/exhaustive-deps

  const fromVoice = useRef(false)
  const [voiceOpen, setVoiceOpen] = useState(false)
  const [locating, setLocating] = useState(false)
  const [replyLang, setReplyLang] = useState<Lang>(s.lang)
  // The local speech server (Bisaya and Tagalog voices) is optional; without it the browser's own voices are used.
  const [server, setServer] = useState<ServerStatus>(SERVER_OFF)
  useEffect(() => { let on = true; void checkServer().then((st) => { if (on) setServer(st) }); return () => { on = false } }, [])
  const sendRef = useRef<(t: string) => void>(() => undefined)
  const voiceRef = useRef<ReturnType<typeof useVoice> | null>(null)
  const voice = useVoice({
    lang: s.lang,
    server, onServer: setServer,
    onUtterance: (t) => { fromVoice.current = true; sendRef.current(t) },
    // "Hey HUTTIE …" opens the voice conversation; a question said with it is answered straight away
    onWake: (command) => {
      const v = voiceRef.current
      if (!v) return
      setVoiceOpen(true)
      if (command) { v.startLive({ thinking: true }); fromVoice.current = true; sendRef.current(command) }
      else { v.startLive(); v.speak(s.lang === 'en' ? 'Yes? I’m listening.' : s.lang === 'fil' ? 'Oo, nakikinig ako.' : 'Oo, naminaw ko.', s.lang) }
    },
  })
  voiceRef.current = voice
  const openVoice = () => { setVoiceOpen(true); if (draftActive) openPanel('draft', false); void voice.startLive() } // a saved draft shows over the call straight away
  const closeVoice = () => { voice.endLive(); setVoiceOpen(false); setStack([]) }
  const panelTitle = (m: ChatMessageData) => { const c = m.cards?.find((x) => x.type !== 'draft')?.type; return c === 'notice' ? 'Notices' : c === 'ration' ? 'Water trucks' : c === 'supply' ? 'Supply schedule' : c === 'status' ? 'Water status' : c === 'report' ? 'Report' : 'On screen' }
  const showcases = Object.fromEntries(stack.filter((id) => id !== 'draft').flatMap((id) => { const m = s.chat.find((x) => x.id === id); return m ? [[id, { title: panelTitle(m), node: <ContextualChatResponse m={m} onAction={(a) => { if (a.id.startsWith('open-')) closeVoice(); act(a) }} /> }]] : [] }))
  const dupNow = s.draft.location ? checkDuplicate() : null
  const dupInfo = dupNow ? { title: dupNow.kind === 'notice' ? 'Already announced' : dupNow.kind === 'mine' ? 'You already reported this' : 'A neighbour already reported this', text: dupNow.kind === 'notice' ? dupNow.notice.title[s.lang] : dupNow.kind === 'mine' ? `${dupNow.report.ref} is still open.` : 'A similar report nearby is still open.' } : null
  const lastHut = [...s.chat].reverse().find((m) => m.role === 'hut')
  const lastYou = [...s.chat].reverse().find((m) => m.role === 'user')

  const say = (text: string, lang: Lang, speakIt: boolean, voiceText = text) => {
    addChat([{ id: uid(), role: 'hut', text, at: new Date().toISOString() }])
    remember(voiceText)
    if (speakIt) voice.speak(voiceText, lang)
  }

  /** "Use my current location": one GPS reading, checked against the barangay boundaries; the resident only has to add the video. */
  const locateNow = async (lang: Lang, speakIt: boolean) => {
    const L = scripts(lang)
    setLocating(true)
    let msg: string
    try {
      const fix = await requestPosition()
      const res = buildLocationRecord({ lng: fix.lng, lat: fix.lat, method: 'gps', gpsAccuracyM: fix.accuracyM }, boundaries.data)
      if (res.ok) {
        setDraft({ location: res.record })
        // a notice or open report may already cover this: say so now instead of asking for a video
        const dup = checkDuplicate({ ...s.draft, location: res.record })
        msg = dup ? dupVoice(lang, dup, res.record.barangayName) : L.locOk(res.record.barangayName, fix.accuracyM)
      }
      else msg = L.locFail[res.reason === 'outside_city' ? 'outside_city' : res.reason === 'clarification_required' ? 'clarification_required' : 'other']
    } catch (e) {
      const k = typeof e === 'string' && e in L.locFail ? (e as keyof typeof L.locFail) : 'other'
      msg = L.locFail[k]
    }
    setLocating(false)
    if (alive.current) say(msg, lang, speakIt)
  }

  const send = (text: string) => {
    const spoken = fromVoice.current
    fromVoice.current = false
    addChat([{ id: uid(), role: 'user', text, at: new Date().toISOString() }])
    setBusy(true)
    setAwake(true)
    window.clearTimeout(sleepTimer.current)
    setTimeout(() => {
      if (!alive.current) return
      const { reply: r, state } = step(conv.current, text, env())
      conv.current = state
      const lang = r.lang ?? s.lang
      setReplyLang(lang)
      const d = s.draft
      // a new "report this" request starts a fresh draft, unless it continues the same problem the person was already filling in
      const continuing = !!(d.location || d.evidence) && !!d.category && d.category === r.draft?.category
      if (r.draft && !continuing) { setDraft(null); setDraft(r.draft) }
      if (r.draft) openPanel('draft', false)
      if (r.draftPatch) { setDraft(r.draftPatch); openPanel('draft', false) }
      setBusy(false)
      sleepTimer.current = window.setTimeout(() => setAwake(false), 9000)

      // things the app does for the person
      if (r.command === 'stop') return
      if (r.command === 'close-panel') { setStack((p) => p.slice(0, -1)); say(r.text, lang, spoken, r.voice); return }
      if (r.command === 'show-draft') { openPanel('draft'); say(r.text, lang, spoken, r.voice); return }
      if (r.command === 'open-map') {
        say(r.text, lang, spoken, r.voice)
        window.setTimeout(() => { closeVoice(); push({ name: 'locate' }) }, spoken ? 4500 : 600)
        return
      }
      if (r.command === 'use-location') { void locateNow(lang, spoken || voiceOpen); return }
      if (r.command === 'record-video') {
        say(r.text, lang, spoken, r.voice)
        window.setTimeout(() => { closeVoice(); push({ name: 'camera' }) }, spoken ? 2600 : 200)
        return
      }
      if (r.silent) return
      const full = r.voice ?? r.text
      const replyId = uid()
      addChat([{ id: replyId, role: 'hut', text: r.text, cards: r.cards, actions: r.actions, sources: r.sources, followUps: r.followUps, understood: r.understood, at: new Date().toISOString() }])
      if (r.cards?.some((c) => c.type !== 'draft') && !r.draft) showReply(replyId, r.cards, /\b(show|open|bring up|display|pull up|ipakita|ablihi|buksan|overlay|panel|card)\b/i.test(text))
      remember(full)
      if (spoken) voice.speak(full, lang)
    }, 550)
  }

  sendRef.current = send

  const act = (a: ChatAction) => {
    switch (a.id) {
      case 'confirm-location': return push(s.draft.category ? { name: 'locate' } : nextStepFor(s.draft))
      case 'record-video': return push({ name: 'camera' })
      case 'review-report': return push(nextStepFor(s.draft))
      case 'sign-in': return push({ name: 'signin' })
      case 'open-updates': return goTab('updates')
      case 'open-schedule': return goTab('schedule')
    }
  }

  const thread = (
    <div className="chatscroll">
      {s.chat.length === 0 && <HuttieHero mood={awake ? 'awake' : 'sleep'} busy={busy} />}
      <div className="chat" role="log" aria-live="polite" aria-label="Conversation with HUTTIE">
        {msgs.map((m, i) => (m.role === 'user' ? <ChatMessage key={m.id} m={m} /> : <ChatMessage key={m.id} m={m}><ContextualChatResponse m={m} onAction={act} onAsk={busy ? undefined : send} latest={i === msgs.length - 1} /></ChatMessage>))}
        {busy && <div className="msg"><span className="msg__avatar"><HuttieOrb size={32} busy /></span><div className="typing" role="status" aria-label="HUTTIE is typing"><i /><i /><i /></div></div>}
        <div ref={end} />
      </div>
    </div>
  )

  return (
    <Screen
      dock scroll={false}
      header={
        <header className="header huttie-head">
          <HuttieOrb size={44} busy={busy} />
          <div className="header__text">
            <h1 className="huttie-head__name">HUTTIE</h1>
            <p className="header__sub"><span className="dot" aria-hidden="true" />{voice.wakeArmed && !voice.live ? 'Listening for “Hey HUTTIE”' : 'Online · Your water assistant'}</p>
          </div>
          <div className="header__actions">
            {voice.supportedIn && <IconButton label={voice.wakeArmed ? 'Turn off Hey HUTTIE' : 'Turn on Hey HUTTIE'} icon={voice.wakeArmed ? 'mic' : 'micOff'} className={voice.wakeArmed ? 'iconbtn--on' : ''} aria-pressed={voice.wakeArmed} onClick={() => voice.armWake(!voice.wakeArmed)} />}
            <IconButton label="Start a new chat" icon="refresh" onClick={() => { conv.current = EMPTY_CONV; setStack([]); resetChat() }} />
          </div>
        </header>
      }
    >
      <div className={layout === 'expanded' ? 'chatwrap chatwrap--split' : 'chatwrap'}>
        <div className="chatcol">
          {s.chat.length > 0 && <div className="mascotbar"><HuttieHero size="sm" mood={awake ? 'awake' : 'sleep'} busy={busy} /></div>}
          {thread}
          <ChatComposer onSend={send} suggestions={s.chat.length ? [] : suggestionsFor(s.areaPsgc)} busy={busy} onVoice={voice.supportedIn ? openVoice : undefined} />
        </div>
        {layout === 'expanded' && (
          <aside className="chataside" aria-label="Your area">
            <h2 className="h-comp">Your area right now</h2>
            <WaterPulse psgc={s.areaPsgc} now={now} compact />
          </aside>
        )}
      </div>
      {voiceOpen && (
        <VoiceMode
          state={voice.state} interim={voice.interim} question={lastYou?.text} answer={lastHut?.text} reading={voice.reading} error={voice.error}
          lang={s.lang} speechOut={voice.supportedOut} engine={voice.engine} level={voice.level} mouth={voice.mouth}
          needsServer={!server.tts.length && (s.lang !== 'en' || replyLang !== 'en')}
          draft={draftActive ? s.draft : null} locating={locating}
          stack={stack.filter((id) => id !== 'draft' || draftActive)} showcases={showcases} onFront={openPanel} onClosePanel={closePanel}
          dup={dupInfo} onDup={() => { closeVoice(); push({ name: 'report', step: 'duplicate' }) }}
          onMute={voice.toggleMute} onInterrupt={voice.interrupt} onClose={closeVoice}
          onDescription={(text) => setDraft({ description: text })}
          onUseLocation={() => void locateNow(replyLang, true)}
          onMap={() => { closeVoice(); push({ name: 'locate' }) }}
          onRecord={() => { closeVoice(); push({ name: 'camera' }) }}
          onReview={() => { closeVoice(); push(nextStepFor(s.draft)) }}
        />
      )}
    </Screen>
  )
}
