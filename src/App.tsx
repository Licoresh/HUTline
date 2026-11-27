import { useEffect } from 'react'
import { AppProvider, useApp } from './state/store'
import { AppShell, DevicePreview } from './components/Shell'
import { AreaPicker, SignIn, Welcome } from './screens/Onboarding'
import { Home } from './screens/Home'
import { NoticeScreen, Updates } from './screens/Updates'
import { Schedule } from './screens/Schedule'
import { Huttie } from './screens/Huttie'
import { ReportFlow } from './screens/Report'
import { Locate } from './screens/Locate'
import { Me } from './screens/Me'
import { Notifications, ReportDetail, Reports } from './screens/Reports'
import { CameraScreen, ClipScreen } from './components/evidence'

function Router() {
  const { s } = useApp()
  const r = s.stack[s.stack.length - 1]
  const key = JSON.stringify(r)
  // Move focus to the new screen so keyboard and screen-reader users start at the top.
  useEffect(() => { document.getElementById('main')?.focus({ preventScroll: true }) }, [key])
  switch (r.name) {
    case 'welcome': return <Welcome />
    case 'area': return <AreaPicker first={r.first} />
    case 'tab':
      return r.tab === 'home' ? <Home /> : r.tab === 'updates' ? <Updates /> : r.tab === 'schedule' ? <Schedule /> : r.tab === 'ask' ? <Huttie /> : <Me />
    case 'notifications': return <Notifications />
    case 'notice': return <NoticeScreen id={r.id} />
    case 'report': return <ReportFlow step={r.step} />
    case 'locate': return <Locate />
    case 'camera': return <CameraScreen />
    case 'clip': return <ClipScreen />
    case 'reports': return <Reports />
    case 'reportDetail': return <ReportDetail id={r.ref} />
    case 'signin': return <SignIn />
  }
}

export default function App() {
  return (
    <AppProvider>
      <DevicePreview>
        <AppShell>
          <Router />
        </AppShell>
      </DevicePreview>
    </AppProvider>
  )
}
