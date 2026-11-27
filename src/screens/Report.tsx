import { useEffect, useRef, useState } from 'react'
import type { Report } from '../types'
import { CATEGORIES, STATUS_LABEL, brgyName, catLabel, makeRef, noticesFor, phaseOf, serviceFor } from '../data/sample'
import { coveringNotice } from '../lib/dedupe'
import { useDuplicateCheck } from './useDuplicate'
import { revalidateRecord } from '../geo/validate'
import { evidenceStore, validateAttachment, fmtClock } from '../lib/video'
import { fmtAgo, fmtDayTime, fmtTime } from '../lib/time'
import { nextStepFor, useApp, type ReportStep, type Route } from '../state/store'
import { Icon, type IconName } from '../components/icons'
import { PageHeader, Screen } from '../components/Shell'
import { FactRow, ReportStatusChip } from '../components/items'
import { RationTrip } from '../components/water'
import { Banner, Choice, PrimaryButton, SecondaryButton, StatusIndicator, TertiaryButton, TextArea, TextField } from '../components/ui'
import { MiniMap, OUTSIDE_MESSAGE } from '../components/geo'
import { MediaPreview, SKIP_REASONS, SamplePicker, SkipSheet, evidenceMeta, useEvidenceActions, useVideoIntake } from '../components/evidence'

const N = 5
const FLOW: { label: string; icon: IconName }[] = [
  { label: 'Type', icon: 'list' }, { label: 'Details', icon: 'edit' }, { label: 'Location', icon: 'pin' }, { label: 'Video', icon: 'video' }, { label: 'Review', icon: 'checkCircle' },
]
const STEP_ROUTE: Route[] = [
  { name: 'report', step: 'category' }, { name: 'report', step: 'describe' }, { name: 'locate' }, { name: 'report', step: 'evidence' }, { name: 'report', step: 'review' },
]
/** Step tracker. Steps you have already completed are buttons that take you straight back to that step. */
function Progress({ n }: { n: number }) {
  const { replace } = useApp()
  return (
    <ol className="fstep" aria-label={`Report progress: step ${n} of ${N}, ${FLOW[n - 1].label}`}>
      {FLOW.map((st, i) => {
        const done = i + 1 < n
        const inner = (
          <>
            <span className="fstep__n"><Icon name={done ? 'check' : st.icon} size={16} strokeWidth={done ? 2.4 : 1.75} /></span>
            <span className="fstep__l">{st.label}</span>
          </>
        )
        return (
          <li key={st.label} data-state={done ? 'done' : i + 1 === n ? 'current' : 'todo'}>
            {done
              ? <button className="fstep__btn" onClick={() => replace(STEP_ROUTE[i])} aria-label={`Go back to ${st.label}`}>{inner}</button>
              : <span className="fstep__btn" aria-current={i + 1 === n ? 'step' : undefined}>{inner}</span>}
          </li>
        )
      })}
    </ol>
  )
}
const head = (title: string, n: number) => <PageHeader title={title} sub={`Step ${n} of ${N}`} back />

export function ReportFlow({ step }: { step: ReportStep }) {
  switch (step) {
    case 'category': return <Category />
    case 'describe': return <Describe />
    case 'evidence': return <EvidenceStep />
    case 'review': return <Review />
    case 'done': return <Done />
    case 'duplicate': return <DuplicateStep />
  }
}

function Category() {
  const { s, setDraft, push } = useApp()
  const c = s.draft.category
  const { now } = useApp()
  const hint = c && s.areaPsgc ? coveringNotice(c, s.areaPsgc, now) : undefined
  return (
    <Screen header={head('What’s the problem?', 1)} footer={<PrimaryButton block disabled={!c} icon="next" onClick={() => push({ name: 'report', step: 'describe' })}>Continue</PrimaryButton>}>
      <div className="page page--wide flow stack-4">
        <Progress n={1} />
        <p className="secondary">Pick the closest match. You can describe it in your own words next.</p>
        <div className="choices" role="radiogroup" aria-label="Problem type">
          {CATEGORIES.map((x) => <Choice key={x.id} icon={x.icon} checked={c === x.id} onSelect={() => setDraft({ category: x.id })} label={x.label} hint={x.hint} />)}
        </div>
        {hint && s.areaPsgc && (
          <Banner tone="info" icon="bell">
            <b>There’s already a notice for {brgyName(s.areaPsgc)}.</b> “{hint.title[s.lang]}”. If your problem is the same, you don’t need to report it. A burst pipe or dirty water is a different problem and can still be reported.{' '}
            <button className="linkbtn" onClick={() => push({ name: 'notice', id: hint.id })}>Read the notice</button>
          </Banner>
        )}
      </div>
    </Screen>
  )
}

function Describe() {
  const { s, setDraft, push } = useApp()
  const d = s.draft
  const [err, setErr] = useState<string>()
  const next = () => {
    if (d.description.trim().length < 10) return setErr('Describe the problem in at least 10 characters so a reviewer understands it.')
    push(d.location ? { name: 'report', step: 'evidence' } : { name: 'locate' })
  }
  return (
    <Screen header={head('Describe the problem', 2)} footer={<><PrimaryButton block icon={d.location ? 'next' : 'pin'} onClick={next}>{d.location ? 'Continue' : 'Choose location on map'}</PrimaryButton>{d.location && <TertiaryButton icon="pin" onClick={() => push({ name: 'locate' })}>Change location ({d.location.barangayName})</TertiaryButton>}</>}>
      <div className="page page--wide flow flow--describe stack-5">
        <Progress n={2} />
        {d.category && <div className="catpill"><Icon name={CATEGORIES.find((x) => x.id === d.category)?.icon ?? 'info'} size={16} />{catLabel(d.category)}</div>}
        {d.from === 'chat' && <Banner tone="info" icon="chat">Drafted with HUTTIE from your message. Please check and edit it.{d.suggestedBarangay && !d.location ? ` HUTTIE suggested ${brgyName(d.suggestedBarangay)}; you’ll confirm the exact spot on the map next.` : ''}</Banner>}
        <div className="stack-3">
          <TextArea label="What is happening?" value={d.description} maxLength={280} error={err} hint={`${d.description.length}/280`} placeholder="For example: water keeps running from a cracked pipe near the road." onChange={(e) => { setErr(undefined); setDraft({ description: e.target.value }) }} />
        </div>
        <section className="wherecard" aria-labelledby="opt">
          <header className="wherecard__head"><span className="wherecard__ic"><Icon name="pin" size={20} /></span><div><h2 className="h-comp" id="opt">Where exactly?</h2><p className="meta">Optional. Helps the crew find the spot faster.</p></div></header>
          <div className="wherecard__fields">
            <TextField label="Street or sitio" optional value={d.street} onChange={(e) => setDraft({ street: e.target.value })} maxLength={80} />
            <TextField label="Purok" optional value={d.sitio} onChange={(e) => setDraft({ sitio: e.target.value })} maxLength={40} />
          </div>
        </section>
      </div>
    </Screen>
  )
}

function EvidenceStep() {
  const { s, push } = useApp()
  const ev = s.draft.evidence
  const { attachBlob, attachSample, remove, skip } = useEvidenceActions()
  const intake = useVideoIntake((b) => attachBlob(b, 'push'))
  const file = useRef<HTMLInputElement>(null)
  const [sheet, setSheet] = useState<'skip' | 'sample'>()
  const done = !!ev?.confirmed
  return (
    <Screen
      header={head('Add video evidence', 4)}
      footer={<PrimaryButton block icon="next" disabled={!done} onClick={() => push({ name: 'report', step: 'review' })}>Continue to review</PrimaryButton>}
    >
      <div className="page page--wide flow flow--video stack-5">
        <Progress n={4} />
        {!done ? (
          <>
            <section className="evhero">
              <span className="evhero__ic"><Icon name="video" size={28} /></span>
              <div><h2 className="h-section">Show the problem in 5 seconds</h2><p className="secondary">A short clip helps a reviewer see what you see. It supports your report; it doesn’t prove the cause.</p></div>
            </section>
            <div className="stack-3">
              <PrimaryButton block icon="camera" onClick={() => push({ name: 'camera' })}>Record video</PrimaryButton>
              <SecondaryButton block icon="upload" onClick={() => file.current?.click()}>Upload a video</SecondaryButton>
              <input ref={file} type="file" accept="video/*" hidden onChange={(e) => { void intake.pick(e.target.files?.[0]); e.target.value = '' }} />
            </div>
            {intake.error && <Banner tone="bad" icon="alert" role="alert">{intake.error}</Banner>}
            <div className="altgrid">
              <button className="alt" onClick={() => setSheet('sample')}><span className="alt__ic"><Icon name="image" size={20} /></span><span className="alt__txt"><span className="alt__t">Choose from gallery</span><span className="alt__s">Pick a saved clip</span></span><Icon name="next" size={18} /></button>
              <button className="alt" onClick={() => setSheet('skip')}><span className="alt__ic"><Icon name="shield" size={20} /></span><span className="alt__txt"><span className="alt__t">I can’t record</span><span className="alt__s">Continue without video</span></span><Icon name="next" size={18} /></button>
            </div>
            <section className="panelcard stack-3" aria-labelledby="safe">
              <h3 className="h-comp row" id="safe" style={{ gap: 8 }}><Icon name="shield" size={18} />Safety first</h3>
              <ul className="tips">
                <li><Icon name="alert" size={16} /><span>Stay at a safe distance. Don’t approach damaged pipes, flooding or electrical equipment.</span></li>
                <li><Icon name="eye" size={16} /><span>Avoid filming people or private household information.</span></li>
                <li><Icon name="lock" size={16} /><span>The camera is only on while you record, with no sound. Videos stay private to your account.</span></li>
              </ul>
            </section>
          </>
        ) : ev?.kind === 'none' ? (
          <section className="skipcard" aria-labelledby="skip-t">
            <span className="skipcard__ic"><Icon name="checkCircle" size={30} /></span>
            <h2 className="h-section" id="skip-t">Continuing without a video</h2>
            <p className="secondary">Your report can still be sent. The reviewer will see the reason you gave.</p>
            <dl className="skipcard__reason">
              <dt>Your reason</dt>
              <dd>{SKIP_REASONS.find((r) => r.id === ev.skipReason)?.label ?? 'Not given'}</dd>
            </dl>
            <div className="skipcard__actions">
              <SecondaryButton block icon="camera" onClick={() => remove()}>Add a video instead</SecondaryButton>
              <TertiaryButton onClick={() => setSheet('skip')}>Change reason</TertiaryButton>
            </div>
          </section>
        ) : ev ? (
          <div className="evcard">
            <StatusIndicator tone="ok" icon="checkCircle">Video attached</StatusIndicator>
            <MediaPreview ev={ev} />
            <p className="secondary">{evidenceMeta(ev).label} · {fmtClock(ev.durationS ?? 5)} · attached {evidenceMeta(ev).when}</p>
            <div className="row wrap">
              <SecondaryButton icon="camera" onClick={() => { remove(); push({ name: 'camera' }) }}>Replace</SecondaryButton>
              <TertiaryButton icon="trash" onClick={remove}>Remove video</TertiaryButton>
            </div>
          </div>
        ) : null}
      </div>
      {intake.sheet}
      {sheet === 'skip' && <SkipSheet onClose={() => setSheet(undefined)} onConfirm={(r) => { skip(r); setSheet(undefined) }} />}
      {sheet === 'sample' && <SamplePicker category={s.draft.category} onClose={() => setSheet(undefined)} onPick={(k) => { setSheet(undefined); attachSample(k) }} />}
    </Screen>
  )
}

const failText = (reason: string) =>
  reason === 'outside_city' ? OUTSIDE_MESSAGE
  : reason === 'data_unavailable' ? 'City boundary data isn’t available, so the location can’t be validated and the report can’t be submitted. Your draft is saved.'
  : reason === 'mismatch' || reason === 'clarification_required' ? 'The location no longer matches its barangay. Please confirm the location again.'
  : 'This location can’t be validated. Please confirm the location again.'

function RvHead({ id, icon, title, onEdit }: { id: string; icon: IconName; title: string; onEdit: () => void }) {
  return (
    <header className="rvhead">
      <span className="rvhead__ic"><Icon name={icon} size={18} /></span>
      <h2 className="h-comp" id={id}>{title}</h2>
      <button className="btn btn--secondary btn--sm" onClick={onEdit} aria-label={`Edit ${title}`}><Icon name="edit" size={16} />Edit</button>
    </header>
  )
}
function Review() {
  const { s, now, push, replace, submit, boundaries, goHome } = useApp()
  const d = s.draft
  const checkDuplicate = useDuplicateCheck()
  const [err, setErr] = useState<{ reason: string }>()
  const [busy, setBusy] = useState(false)
  const notice = d.location ? serviceFor(d.location.barangayPsgc, now).notice : undefined
  const upcoming = d.location ? noticesFor(d.location.barangayPsgc).filter((a) => phaseOf(a, now) === 'upcoming')[0] : undefined
  const guest = s.user !== 'resident'
  const dup = d.category && d.location ? checkDuplicate() : null
  const ready = !!(d.category && d.location && d.description.trim()) && !dup

  const go = async () => {
    if (guest) return push({ name: 'signin' })
    if (!ready || !d.category || !d.location) return
    setErr(undefined)
    if (checkDuplicate()) return replace({ name: 'report', step: 'duplicate' }) // hard stop: never submit a duplicate
    const chk = revalidateRecord(d.location, boundaries.data) // second validation, right before submit
    if (!chk.ok) return setErr({ reason: chk.reason })
    setBusy(true)
    const ref = makeRef()
    let ev = d.evidence
    if (ev?.blobKey) {
      const v = validateAttachment({ sizeBytes: ev.sizeBytes ?? 0, durationS: ev.durationS ?? 5 })
      const moved = v.ok ? await evidenceStore.move(ev.blobKey, `report:${ref}`) : false
      if (!moved) { setBusy(false); return setErr({ reason: 'video' }) }
      ev = { ...ev, blobKey: `report:${ref}` }
    }
    const at = new Date().toISOString()
    const report: Report = {
      ref, evidence: ev, category: d.category, description: d.description.trim(), location: chk.record,
      street: d.street.trim() || undefined, sitio: d.sitio.trim() || undefined, landmark: (d.landmark ?? '').trim() || undefined,
      submittedAt: at, status: 'received', events: [{ status: 'received', at, note: 'Report received and reference number issued.' }],
    }
    submit(report)
    setBusy(false)
    replace({ name: 'report', step: 'done' })
  }

  return (
    <Screen
      header={head('Review your report', 5)}
      footer={
        <>
          <PrimaryButton block icon={guest ? 'user' : 'send'} disabled={!ready || busy} onClick={go}>{guest ? 'Sign in to submit' : busy ? 'Submitting…' : 'Confirm and submit'}</PrimaryButton>
          {dup && <TertiaryButton icon="home" onClick={goHome}>Back to home</TertiaryButton>}
          <p className="meta row" style={{ gap: 6 }}><Icon name="lock" size={14} />Your location and video are private. Only you and authorized reviewers can see them.</p>
        </>
      }
    >
      <div className="page page--wide stack-5">
        <Progress n={5} />
        {err && (
          <Banner tone="bad" icon="alert" role="alert">
            <b>Report not submitted.</b> {err.reason === 'video' ? 'The video could not be saved. Remove it and record it again, or continue without video.' : failText(err.reason)}
            {err.reason === 'data_unavailable' && <> <button className="linkbtn" onClick={boundaries.retry}>Retry loading boundaries</button></>}
            {(err.reason !== 'data_unavailable' && err.reason !== 'video') && <> <button className="linkbtn" onClick={() => push({ name: 'locate' })}>Change location</button></>}
          </Banner>
        )}
        {dup && <Banner tone="bad" icon="alert" role="alert"><b>This can’t be submitted.</b> {dup.kind === 'notice' ? `A notice already covers it: “${dup.notice.title[s.lang]}”.` : dup.kind === 'mine' ? `You already have an open report for it (${dup.report.ref}).` : 'A neighbour already reported the same problem nearby.'} <button className="linkbtn" onClick={() => replace({ name: 'report', step: 'duplicate' })}>See details</button></Banner>}
        {!dup && notice && <Banner tone="warn" icon="alert">There’s an active notice for {d.location!.barangayName}: “{notice.title[s.lang]}”. Your problem is different from it, so you can still report.</Banner>}
        {!notice && upcoming && <Banner tone="info">Planned work is announced for {d.location!.barangayName}: “{upcoming.title[s.lang]}”.</Banner>}
        <p className="secondary">Check everything below. You can edit any part before sending.</p>
        <div className="rvgrid">
          <section className="rvcard rvcard--p" aria-labelledby="r-problem">
            <RvHead id="r-problem" icon={CATEGORIES.find((x) => x.id === d.category)?.icon ?? 'clipboard'} title="Problem" onEdit={() => push({ name: 'report', step: 'describe' })} />
            <div className="rvbody">
              {d.category && <div className="catpill"><Icon name={CATEGORIES.find((x) => x.id === d.category)?.icon ?? 'info'} size={16} />{catLabel(d.category)}</div>}
              <blockquote className="rvquote">{d.description}</blockquote>
              {(d.street || d.sitio) && <div className="rvchips">{d.street && <span className="rvchip"><Icon name="pin" size={14} />{d.street}</span>}{d.sitio && <span className="rvchip"><Icon name="info" size={14} />Purok {d.sitio}</span>}</div>}
            </div>
          </section>
          <section className="rvcard rvcard--l" aria-labelledby="r-loc">
            <RvHead id="r-loc" icon="pin" title="Location" onEdit={() => push({ name: 'locate' })} />
            {d.location ? (
              <div className="rvbody">
                <div className="rvmap"><MiniMap lng={d.location.lng} lat={d.location.lat} /></div>
                <p className="rvplace"><b>{d.location.barangayName}</b><span>Iligan City{d.landmark ? ` · ${d.landmark}` : ''}</span></p>
                <StatusIndicator tone="ok" icon="checkCircle">{d.location.validationStatus === 'clarified' ? 'Inside Iligan City · barangay chosen by you' : 'Inside Iligan City'}</StatusIndicator>
              </div>
            ) : <p className="secondary">No location yet.</p>}
          </section>
          <section className="rvcard rvcard--e" aria-labelledby="r-ev">
            <RvHead id="r-ev" icon="video" title="Video" onEdit={() => push({ name: 'report', step: 'evidence' })} />
            {d.evidence && d.evidence.kind !== 'none' ? (
              <div className="rvbody">
                <div className="rvmap"><MediaPreview ev={d.evidence} /></div>
                <div className="rvchips rvchips--one"><span className="rvchip" title={`Attached ${fmtDayTime(d.evidence.attachedAt)}`}><Icon name="video" size={14} /><span>{evidenceMeta(d.evidence).label}{d.evidence.attachedAt ? ` · ${fmtTime(new Date(d.evidence.attachedAt))}` : ''}</span></span></div>
              </div>
            ) : <p className="secondary rvbody">{d.evidence?.kind === 'none' ? `No video. Reason: ${SKIP_REASONS.find((r) => r.id === d.evidence?.skipReason)?.label ?? 'not given'}.` : 'No video attached.'}</p>}
          </section>
        </div>
      </div>
    </Screen>
  )
}


const DUP_ICON = { notice: 'bell', mine: 'clipboard', community: 'user' } as const
/** Shown instead of submitting when the report would only repeat a notice or an open report. */
function DuplicateStep() {
  const { s, now, push, replace, goHome, setDraft } = useApp()
  const check = useDuplicateCheck()
  const d = s.draft
  const dup = check()
  useEffect(() => { if (!dup) replace(nextStepFor(d)) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (!dup || !d.category || !d.location) return <Screen header={head('Checking…', 3)}><div className="page"><p className="secondary">One moment…</p></div></Screen>
  const cat = catLabel(d.category).toLowerCase()
  const b = d.location.barangayName
  const discard = () => { setDraft(null); goHome() }
  const different = <SecondaryButton block icon="edit" onClick={() => replace({ name: 'report', step: 'category' })}>My problem is different</SecondaryButton>
  return (
    <Screen
      header={head('Already reported', 3)}
      footer={
        dup.kind === 'notice' ? <><PrimaryButton block icon="bell" onClick={() => push({ name: 'notice', id: dup.notice.id })}>Read the full notice</PrimaryButton>{different}<TertiaryButton icon="home" onClick={goHome}>Back to home (keep draft)</TertiaryButton><TertiaryButton onClick={discard}>Discard this draft</TertiaryButton></>
        : dup.kind === 'mine' ? <><PrimaryButton block icon="clipboard" onClick={() => push({ name: 'reportDetail', ref: dup.report.ref })}>Open my report</PrimaryButton><SecondaryButton block icon="pin" onClick={() => replace({ name: 'locate' })}>It’s a different spot</SecondaryButton><TertiaryButton icon="home" onClick={goHome}>Back to home (keep draft)</TertiaryButton><TertiaryButton onClick={discard}>Discard this draft</TertiaryButton></>
        : <><PrimaryButton block icon="check" onClick={discard}>Got it, I won’t send this</PrimaryButton><SecondaryButton block icon="pin" onClick={() => replace({ name: 'locate' })}>It’s a different spot</SecondaryButton>{different}</>
      }
    >
      <div className="page page--wide flow stack-5">
        <Progress n={3} />
        <section className="dupe" data-kind={dup.kind} aria-live="polite">
          <span className="dupe__ic" aria-hidden="true"><Icon name={DUP_ICON[dup.kind]} size={26} /></span>
          <div className="dupe__txt">
            <p className="eyebrow">{dup.kind === 'notice' ? 'Already announced' : dup.kind === 'mine' ? 'You already reported this' : 'Someone nearby already reported this'}</p>
            <h2 className="notice__title">
              {dup.kind === 'notice' ? `There’s already a notice for ${b}.` : dup.kind === 'mine' ? `Your report ${dup.report.ref} covers this.` : `A neighbour in ${b} reported the same problem.`}
            </h2>
            <p className="secondary">
              {dup.kind === 'notice' ? `“${dup.notice.title[s.lang]}” already explains ${cat}, so a new report wouldn’t tell us anything new. You’ll see every update in Notifications.`
                : dup.kind === 'mine' ? `It’s the same problem (${cat}), ${dup.distanceM < 30 ? 'at the same spot' : `about ${dup.distanceM} m away`}, and it is still open.`
                : `It’s the same problem (${cat}) ${AREA_WIDE_TEXT[d.category] ? `in the same area` : `about ${dup.distanceM} m from your pin`}, and it is still open. Sending it again would only add noise.`}
            </p>
          </div>
        </section>

        {dup.kind === 'notice' && (
          <section className="panelcard stack-3" aria-label="The notice">
            <div className="row" style={{ gap: 8 }}><StatusIndicator tone={dup.notice.kind === 'planned' ? 'warn' : 'bad'} icon={dup.notice.kind === 'planned' ? 'wrench' : 'alert'}>{dup.notice.kind === 'planned' ? 'Planned work in progress' : 'Active interruption notice'}</StatusIndicator><span className="nitem__tag">{dup.notice.id}</span></div>
            <p className="h-comp">{dup.notice.title[s.lang]}</p>
            <p className="secondary">{dup.notice.body[s.lang]}</p>
            <p className="meta row" style={{ gap: 6 }}><Icon name="clock" size={14} />Updated {fmtAgo(dup.notice.updatedAt, now)} · {dup.notice.restoreBy ? `work window ends ${fmtDayTime(dup.notice.restoreBy)}` : 'no restoration time announced yet'}</p>
            <RationTrip psgc={d.location.barangayPsgc} now={now} />
          </section>
        )}

        {dup.kind === 'mine' && (
          <section className="panelcard stack-3" aria-label="Your report">
            <div className="row" style={{ gap: 8 }}><ReportStatusChip status={dup.report.status} /><span className="nitem__tag">{dup.report.ref}</span></div>
            <p className="h-comp">{catLabel(dup.report.category)} · {dup.report.location.barangayName}</p>
            <p className="secondary">{dup.report.description}</p>
            <p className="meta row" style={{ gap: 6 }}><Icon name="clock" size={14} />Sent {fmtDayTime(dup.report.submittedAt)} · latest: {dup.report.events[dup.report.events.length - 1]?.note}</p>
          </section>
        )}

        {dup.kind === 'community' && (
          <section className="panelcard stack-3" aria-label="The other report">
            <div className="row" style={{ gap: 8 }}><ReportStatusChip status={dup.report.status} /></div>
            <p className="h-comp">{catLabel(dup.report.category)} · {dup.report.location.barangayName}{dup.report.sitio ? `, ${dup.report.sitio}` : ''}</p>
            <p className="secondary">Received {fmtAgo(dup.report.submittedAt, now)}. Status: {STATUS_LABEL[dup.report.status]}.</p>
            <p className="meta row" style={{ gap: 6 }}><Icon name="lock" size={14} />What other residents write and film stays private, so only the problem type, area and status are shown.</p>
          </section>
        )}

        <section className="tips-box" aria-label="What you can still report">
          <h3 className="h-comp row" style={{ gap: 8 }}><Icon name="info" size={18} />What you can still report</h3>
          <ul className="tips">
            <li><Icon name="drop" size={16} /><span>A <b>different problem</b>, such as a burst pipe, a leak or dirty water, even while a notice is active.</span></li>
            <li><Icon name="pin" size={16} /><span>The <b>same problem somewhere else</b>: choose a spot more than a short walk away.</span></li>
          </ul>
        </section>
      </div>
    </Screen>
  )
}
const AREA_WIDE_TEXT: Record<string, boolean> = { 'no-water': true, 'low-pressure': true }

function Done() {
  const { s, goHome, push, replace } = useApp()
  const [copied, setCopied] = useState(false)
  const r = s.reports[0]
  if (!r) return <Screen header={<PageHeader title="Report" back />}><div className="page"><Banner tone="warn">Nothing to show.</Banner></div></Screen>
  const copy = () => { void navigator.clipboard?.writeText(r.ref).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600) }).catch(() => undefined) }
  const steps: { icon: IconName; title: string; note: string; done: boolean }[] = [
    { icon: 'checkCircle', title: 'Received', note: 'Your report is in the queue with its reference number.', done: true },
    { icon: 'eye', title: 'Review', note: 'A reviewer checks the details, location and video.', done: false },
    { icon: 'wrench', title: 'Field check', note: 'If needed, a crew is asked to inspect the spot. No visit time is promised.', done: false },
  ]
  return (
    <Screen
      header={<PageHeader title="Report submitted" icon="send" small />}
      footer={<><PrimaryButton block icon="clipboard" onClick={() => replace({ name: 'reportDetail', ref: r.ref })}>Track my report</PrimaryButton><SecondaryButton block icon="home" onClick={goHome}>Back to home</SecondaryButton></>}
    >
      <div className="page stack-5">
        <section className="donehero" aria-live="polite">
          <div className="donehero__ring" aria-hidden="true"><i /><i /><span className="donehero__check"><Icon name="check" size={34} strokeWidth={2.6} /></span></div>
          <div className="donehero__txt">
            <h2 className="notice__title">We’ve got your report.</h2>
            <p className="secondary">Thanks{s.user === 'resident' ? ', Alex' : ''}. A reviewer will look at it and you’ll see every status change in Notifications.</p>
          </div>
        </section>

        <section className="refcard" aria-label="Reference number">
          <p className="eyebrow">Reference number</p>
          <div className="refcard__row">
            <span className="ref refcard__ref">{r.ref}</span>
            <button className="btn btn--secondary btn--sm" onClick={copy} aria-label={`Copy reference ${r.ref}`}><Icon name={copied ? 'check' : 'copy'} size={18} />{copied ? 'Copied' : 'Copy'}</button>
          </div>
          <p className="meta row" style={{ gap: 6 }}><Icon name="info" size={14} />Keep this number to track your report.</p>
        </section>

        <div className="group">
          <FactRow icon={CATEGORIES.find((x) => x.id === r.category)?.icon ?? 'info'} label="Problem">{catLabel(r.category)}</FactRow>
          <FactRow icon="pin" label="Barangay">{r.location.barangayName}, Iligan City</FactRow>
          <FactRow icon="video" label="Video">{r.evidence && r.evidence.kind !== 'none' ? `Attached · ${fmtClock(r.evidence.durationS ?? 5)}` : 'None attached'}</FactRow>
          <FactRow icon="clock" label="Submitted">{fmtDayTime(r.submittedAt)}</FactRow>
        </div>

        <section aria-labelledby="next">
          <h3 className="gtitle" id="next">What happens next</h3>
          <ol className="timeline panelcard">
            {steps.map((st, i) => (
              <li key={st.title} data-done={st.done} data-current={i === 1}>
                <span className="timeline__dot" aria-hidden="true">{st.done ? <Icon name="check" size={14} strokeWidth={2.5} /> : <Icon name={st.icon} size={12} />}</span>
                <div><p className="timeline__title">{st.title}{i === 1 && <span className="meta"> · up next</span>}</p><p className="timeline__note">{st.note}</p></div>
              </li>
            ))}
          </ol>
        </section>
        <TertiaryButton icon="list" onClick={() => push({ name: 'reports' })}>See all my reports</TertiaryButton>
      </div>
    </Screen>
  )
}
