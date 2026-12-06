import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { uiText } from '../content'
import { isLocalMode } from '../lib/supabase'

export function Button({
  variant = 'primary',
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'safe' | 'stop' | 'ghost' }) {
  return (
    <button className={`button ${variant}`} {...props}>
      {children}
    </button>
  )
}

export function Card({
  children,
  dark = false,
  className = '',
  style,
}: {
  children: ReactNode
  dark?: boolean
  className?: string
  style?: React.CSSProperties
}) {
  return (
    <section className={`card ${dark ? 'dark-card' : ''} ${className}`.trim()} style={style}>
      {children}
    </section>
  )
}

export function ProgressBar() {
  return (
    <div className="progress" aria-label="İlerleme">
      <span />
    </div>
  )
}

export function Badge({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`badge ${className}`.trim()}>{children}</span>
}

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}

export function ConnectionStatus() {
  const online = useOnlineStatus()
  const local = isLocalMode || !online

  return (
    <div className="status-strip">
      <div className={`connection-status ${local ? 'is-local' : 'is-online'}`} role="status" aria-live="polite">
        <svg className="status-icon" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
          {local ? (
            <>
              <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeDasharray="3 2" />
              <path d="M5 8h6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </>
          ) : (
            <>
              <circle cx="8" cy="8" r="6" fill="currentColor" opacity="0.2" />
              <path d="M5 8.2l2 2 4-4.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </>
          )}
        </svg>
        <span>{local ? uiText.connection.offline : uiText.connection.online}</span>
      </div>
    </div>
  )
}

export function ScreenShell({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  return (
    <main className={`screen ${dark ? 'theme-dark' : ''}`}>
      <ConnectionStatus />
      {children}
    </main>
  )
}
