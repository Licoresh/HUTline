import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource-variable/space-grotesk'
import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/tokens.css'
import './styles/base.css'
import './styles/components.css'
import './styles/screens.css'
import './styles/futuristic.css'
import App from './App'
import { applyAdminNotices, applyAdminSchedules } from './admin/data'

// Notices published from the admin site are merged in before anything is drawn, in the resident app and in the admin site.
applyAdminNotices()
applyAdminSchedules()

// /admin (and /admin/...) is the admin website; everything else is the resident app. The admin code loads only when it is needed.
const Admin = lazy(() => import('./admin/AdminApp'))
const isAdmin = /^\/admin(\/|$)/.test(location.pathname)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isAdmin ? <Suspense fallback={null}><Admin /></Suspense> : <App />}
  </StrictMode>,
)
