import { useState } from 'react'
import { ANNOUNCEMENTS, brgyName, hasSchedule, noticesFor, phaseOf, supplyOutage } from '../data/sample'
import { nextStepFor, useApp } from '../state/store'
import { Icon } from '../components/icons'
import { PageHeader, Screen, useLayout } from '../components/Shell'
import { Dialog, IconButton, PrimaryButton, SecondaryButton, TertiaryButton } from '../components/ui'
import { RationTrip, WaterPulse, WaterWindow, Waterline } from '../components/water'
import { AnnouncementItem } from '../components/items'

export function useStartReport() {
  const { s, push, setDraft } = useApp()
  const [ask, setAsk] = useState(false)
  const d = s.draft
  const has = !!(d.category || d.description || d.location || d.evidence)
  const start = () => (has ? setAsk(true) : push({ name: 'report', step: 'category' }))
  const dialog = ask && (
    <Dialog
      title="Continue your draft?"
      onClose={() => setAsk(false)}
      actions={
        <>
          <PrimaryButton onClick={() => { setAsk(false); push(nextStepFor(d)) }}>Continue draft</PrimaryButton>
          <SecondaryButton onClick={() => { setAsk(false); setDraft(null); push({ name: 'report', step: 'category' }) }}>Start a new report</SecondaryButton>
        </>
      }
    >
      <p className="secondary">You have an unfinished report{d.location ? ` near ${d.location.barangayName}` : ''}. Nothing has been submitted.</p>
    </Dialog>
  )
  return { start, dialog }
}

export function Home() {
  const { s, now, push, goTab, unread, theme, patch } = useApp()
  const { layout } = useLayout()
  const { start, dialog } = useStartReport()
  const psgc = s.areaPsgc
  const list = noticesFor(psgc).filter((a) => phaseOf(a, now) !== 'ended').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 2)

  const pulseBlock = (
    <div className="stack-4">
      <WaterPulse psgc={psgc} now={now} lang={s.lang} />
      {!psgc && <PrimaryButton block icon="pin" onClick={() => push({ name: 'area' })}>Choose my barangay</PrimaryButton>}
    </div>
  )
  const supplyBlock = (
    <>
      {supplyOutage(psgc) && (
        <section className="stack-4" aria-labelledby="h-trucks">
          <div className="sec-head"><h2 className="h-section" id="h-trucks">Water truck rotation</h2><TertiaryButton onClick={() => goTab('schedule')}>Full rotation</TertiaryButton></div>
          <RationTrip psgc={psgc} now={now} />
          <p className="meta row" style={{ gap: 6 }}><Icon name="info" size={14} />Regular supply windows are on hold for {brgyName(psgc)} until the repair is finished.</p>
        </section>
      )}
      {hasSchedule(psgc) && (
        <section className="stack-4" aria-labelledby="h-today">
          <div className="sec-head"><h2 className="h-section" id="h-today">Today’s supply</h2><TertiaryButton onClick={() => goTab('schedule')}>Full schedule</TertiaryButton></div>
          <WaterWindow psgc={psgc} now={now} />
          <Waterline psgc={psgc} now={now} />
        </section>
      )}
    </>
  )
  const left = <>{pulseBlock}{supplyBlock}</>
  const right = (
    <>
      <section className="stack-3" aria-label="Actions">
        <PrimaryButton block icon="clipboard" onClick={start} className={psgc ? '' : 'btn--secondary'}>Report a problem</PrimaryButton>
        <div className="row">
          <SecondaryButton className="grow" icon="chat" onClick={() => goTab('ask')}>Ask HUTTIE</SecondaryButton>
          <SecondaryButton className="grow" icon="list" onClick={() => push({ name: 'reports' })}>My reports</SecondaryButton>
        </div>
      </section>
      <section aria-labelledby="h-notices">
        <div className="sec-head"><h2 className="h-section" id="h-notices">Notices for you</h2><TertiaryButton onClick={() => goTab('updates')}>See all</TertiaryButton></div>
        {list.length ? (
          <ul className="nlist" style={{ marginTop: 'var(--s-3)' }}>{list.map((a) => <AnnouncementItem key={a.id} a={a} lang={s.lang} now={now} onOpen={() => push({ name: 'notice', id: a.id })} />)}</ul>
        ) : (
          <p className="secondary" style={{ marginTop: 'var(--s-3)' }}>{psgc ? `No active or upcoming notices for ${brgyName(psgc)}.` : 'Choose a barangay to see notices.'} Open Updates for all {ANNOUNCEMENTS.length} citywide notices.</p>
        )}
      </section>
    </>
  )

  return (
    <Screen
      dock
      header={
        <PageHeader
          brand title="HUTline" small
          sub={psgc ? undefined : 'Water help for Iligan City'}
          actions={<><IconButton label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} icon={theme === 'dark' ? 'sun' : 'moon'} onClick={() => patch({ theme: theme === 'dark' ? 'light' : 'dark' })} /><IconButton label="Notifications" icon="bell" badge={unread} onClick={() => push({ name: 'notifications' })} /></>}
        />
      }
    >
      <div className={`page ${layout === 'expanded' ? 'page--wide home-grid' : ''}`}>
        {psgc && (
          <button className="areaChip" onClick={() => push({ name: 'area' })} aria-label={`Barangay: ${brgyName(psgc)}. Change`}>
            <Icon name="pin" size={16} />{brgyName(psgc)}, Iligan City<span className="areaChip__chg">Change</span>
          </button>
        )}
        {layout === 'expanded' ? <><div className="stack-6">{left}</div><div className="stack-6">{right}</div></> : <>{left}{right}</>}
      </div>
      {dialog}
    </Screen>
  )
}
