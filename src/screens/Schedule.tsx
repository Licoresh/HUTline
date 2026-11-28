import { useEffect, useState } from 'react'
import { brgyName, hasSchedule, nextRationTrip, rationFor, serviceFor, supplyOutage, windowsOn } from '../data/sample'
import { fmtTime, relDayCompact, relDayTimeMid } from '../lib/time'
import { useApp } from '../state/store'
import { Icon } from '../components/icons'
import { PageHeader, Screen, useLayout } from '../components/Shell'
import { Banner, EmptyState, PrimaryButton, SecondaryButton, SourceInformation, TertiaryButton } from '../components/ui'
import { RationTrip, WaterWindow, Waterline } from '../components/water'

type Tab = 'supply' | 'ration'

export function Schedule() {
  const { s, now, push } = useApp()
  const { layout } = useLayout()
  const wide = layout === 'expanded'
  const psgc = s.areaPsgc
  const outage = supplyOutage(psgc)
  // When regular supply windows are on hold, the rotation is what residents need first.
  const notice = serviceFor(psgc, now).notice
  // The ration rotation only applies while supply is interrupted, or when there are no regular windows to follow.
  const rationOn = !!outage || !!notice || !hasSchedule(psgc)
  const [tab, setTab] = useState<Tab>(outage ? 'ration' : 'supply')
  useEffect(() => { setTab(supplyOutage(psgc) ? 'ration' : 'supply') }, [psgc])
  useEffect(() => { if (!rationOn) setTab('supply') }, [rationOn])
  const days = Array.from({ length: 7 }, (_, i) => new Date(now + i * 86400000))
  const ration = rationFor(psgc)
  const trip = nextRationTrip(psgc, now)
  const todayDow = new Date(now).getDay()

  const rotation = ration && (
    <section className="stack-4 rotsec" aria-labelledby="h-rot">
      <h2 className="h-section" id="h-rot">Rotation for {brgyName(psgc)}</h2>
      <ul className="rotlist">
        {ration.map((r) => (
          <li key={r.days} className="rotcard" data-today={r.dow.includes(todayDow)}>
            <div className="rotcard__top">
              <span className="rotcard__days">{r.days}</span>
              {r.group && <span className="rtrip__chip">{r.group}</span>}
            </div>
            <p className="rotcard__time"><Icon name="clock" size={16} /><span className="num">{r.time}</span></p>
            {r.stops && (
              <ul className="rotcard__stops" aria-label={`Truck stops, ${r.days}`}>
                {r.stops.map((p) => <li key={p}><Icon name="pin" size={16} /><span>{p}</span></li>)}
              </ul>
            )}
            {r.note && <p className="meta row" style={{ gap: 6 }}><Icon name="info" size={14} />{r.note}</p>}
          </li>
        ))}
      </ul>
    </section>
  )

  const tips = outage && (
    <section className="panelcard stack-3" aria-labelledby="h-tips">
      <h2 className="h-comp row" id="h-tips" style={{ gap: 8 }}><Icon name="info" size={18} />Good to know</h2>
      <ul className="tips">
        <li><Icon name="drop" size={16} /><span>Bring clean, covered containers. Trucks fill containers at the stop only.</span></li>
        <li><Icon name="clock" size={16} /><span>Arrive a little early. Trips end at the posted time even if the queue is still long.</span></li>
        <li><Icon name="user" size={16} /><span>A priority lane opens for seniors, PWDs and families with infants in the first 30 minutes.</span></li>
        <li><Icon name="alert" size={16} /><span>If the truck for your purok does not arrive, use Report a problem so the crew can be told.</span></li>
      </ul>
    </section>
  )

  return (
    <Screen dock header={<PageHeader title="Schedule" icon="calendar" sub={psgc ? `${brgyName(psgc)}, Iligan City` : 'Supply windows and rotation'} actions={psgc ? <TertiaryButton onClick={() => push({ name: 'area' })}>Change</TertiaryButton> : undefined} />}>
      <div className={wide ? 'page page--wide cols2' : 'page stack-4'}>
        {!psgc ? (
          <EmptyState icon="pin" title="Choose your barangay" body="Supply windows and ration rotation are published per barangay." action={<SecondaryButton onClick={() => push({ name: 'area' })}>Choose barangay</SecondaryButton>} />
        ) : (
          <>
            <div className="seg seg--tabs seg--two span-all" role="tablist" aria-label="Schedule type">
              <button role="tab" aria-selected={tab === 'supply'} onClick={() => setTab('supply')}><Icon name="calendar" size={16} /><span>Supply windows</span>{outage && <sup className="seg__count seg__count--float">On hold</sup>}</button>
              <button role="tab" aria-selected={tab === 'ration'} disabled={!rationOn} onClick={() => setTab('ration')}><Icon name="tanker" size={18} /><span>Ration rotation</span>{!rationOn && <sup className="seg__count seg__count--float">Not needed</sup>}</button>
            </div>
            {notice && <div className="span-all"><Banner tone="warn" icon="alert"><b>{outage ? 'Supply is interrupted.' : 'An interruption notice is active.'}</b> {outage ? 'Water trucks are serving the barangay on the rotation below.' : 'The regular schedule may not apply until it ends.'} <button className="linkbtn" onClick={() => push({ name: 'notice', id: notice.id })}>Read the notice</button></Banner></div>}
            {tab === 'supply' ? (
              outage ? (
                <div className="span-all">
                  <section className="unavail" aria-labelledby="h-unavail">
                    <div className="unavail__head"><span className="unavail__ic"><Icon name="alert" size={22} /></span><h2 className="h-section" id="h-unavail">{outage.title}</h2></div>
                    <p className="secondary">{outage.reason}</p>
                    <p className="meta row" style={{ gap: 6 }}><Icon name="clock" size={14} />On hold since {relDayTimeMid(outage.since, now)}. No restoration time has been announced.</p>
                    <PrimaryButton icon="tanker" onClick={() => setTab('ration')}>See ration rotation</PrimaryButton>
                  </section>
                </div>
              ) : hasSchedule(psgc) ? (
                <>
                  <div className="stack-6">
                    <div className="panelcard"><WaterWindow psgc={psgc} now={now} /></div>
                    <section className="stack-3 panelcard" aria-labelledby="h-day"><h2 className="h-section" id="h-day">Today</h2><Waterline psgc={psgc} now={now} /></section>
                  </div>
                  <section aria-labelledby="h-week" className="panelcard">
                    <h2 className="h-section" id="h-week">Next 7 days</h2>
                    <ul className="week" aria-label="Scheduled supply windows for the next seven days">
                      {days.map((d, i) => (
                        <li key={i} data-today={i === 0}>
                          <span className="week__day">{relDayCompact(d, now)}</span>
                          <span className="week__wins">{windowsOn(psgc, d).map((w, k) => <span key={k} className="num week__win">{fmtTime(w[0])} – {fmtTime(w[1])}</span>)}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                </>
              ) : <EmptyState icon="calendar" title="No published schedule" body={`There is no supply schedule for ${brgyName(psgc)} in HUTline yet. Check Updates for notices.`} />
            ) : ration ? (
              outage ? (
                <>
                  <div className="stack-5">
                    {trip && <div className="panelcard"><RationTrip psgc={psgc} now={now} /></div>}
                    {tips}
                  </div>
                  {rotation}
                </>
              ) : <div className="span-all">{rotation}</div>
            ) : <EmptyState icon="calendar" title="No ration rotation" body={`No ration rotation is published for ${brgyName(psgc)}. Supply follows the regular windows.`} />}
            <div className="span-all"><SourceInformation source="HUTline Service Desk" note="times can change by notice" /></div>
          </>
        )}
      </div>
    </Screen>
  )
}
