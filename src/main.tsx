import React, { Suspense, lazy } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { MotionConfig } from 'motion/react'
import { Home } from './pages/Home'
import { Demo } from './pages/Demo'
import { ErrorBoundary, SafeContentScreen, installGlobalErrorHandlers } from './components/ErrorBoundary'
import { UpdatePrompt } from './components/UpdatePrompt'
import { ScreenShell } from './components/ui'
import './styles/tokens.css'
import './styles/app.css'

const StyleGuide = lazy(() => import('./pages/StyleGuide').then((m) => ({ default: m.StyleGuide })))
const About = lazy(() => import('./pages/About').then((m) => ({ default: m.About })))
const Mentor = lazy(() => import('./pages/Mentor').then((m) => ({ default: m.Mentor })))
const MentorAsk = lazy(() => import('./pages/Mentor').then((m) => ({ default: m.MentorAsk })))
const Yonetim = lazy(() => import('./pages/Yonetim').then((m) => ({ default: m.Yonetim })))

installGlobalErrorHandlers()

const route = (element: React.ReactNode) => (
  <ErrorBoundary>
    <Suspense
      fallback={
        <div className="phone-stage">
          <div className="phone">
            <ScreenShell>
              <p className="muted">Yükleniyor...</p>
            </ScreenShell>
          </div>
        </div>
      }
    >
      {element}
    </Suspense>
  </ErrorBoundary>
)

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <BrowserRouter>
          <UpdatePrompt />
          <Routes>
            <Route path="/" element={route(<Home />)} />
            <Route path="/demo" element={route(<Demo />)} />
            <Route path="/demo/yedek" element={route(<Demo forceOffline />)} />
            <Route path="/demo/stil" element={route(<StyleGuide />)} />
            <Route path="/demo/hakkinda" element={route(<About />)} />
            <Route path="/mentor" element={route(<Mentor />)} />
            <Route path="/mentor/iste" element={route(<MentorAsk />)} />
            <Route path="/yonetim" element={route(<Yonetim />)} />
            <Route path="*" element={route(<SafeContentScreen />)} />
          </Routes>
        </BrowserRouter>
      </ErrorBoundary>
    </MotionConfig>
  </React.StrictMode>,
)
