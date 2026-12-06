import { Component, type ErrorInfo, type ReactNode } from 'react'
import { uiText } from '../content'
import { resetState } from '../game/state'

type Props = { children: ReactNode }
type State = { hasError: boolean }

let globalHandlersInstalled = false

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[usta-yolu] ekran hatası', error, info)
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children
    return <SafeFailureScreen onRetry={() => this.setState({ hasError: false })} />
  }
}

export function SafeFailureScreen({ onRetry }: { onRetry?: () => void }) {
  return (
    <div className="phone-stage">
      <div className="phone">
        <main className="safe-screen" role="alert" aria-live="assertive">
          <span className="eyebrow">{uiText.errorBoundary.eyebrow}</span>
          <h1>{uiText.errorBoundary.title}</h1>
          <p>{uiText.errorBoundary.body}</p>
          <div className="error-actions">
            <button
              type="button"
              className="button primary"
              onClick={() => {
                if (onRetry) {
                  onRetry()
                } else {
                  window.location.reload()
                }
              }}
            >
              {uiText.errorBoundary.retry}
            </button>
            <button
              type="button"
              className="button stop"
              onClick={() => {
                resetState()
                window.location.assign('/demo')
              }}
            >
              {uiText.errorBoundary.restart}
            </button>
          </div>
        </main>
      </div>
    </div>
  )
}

export function SafeContentScreen({ onReturn }: { onReturn?: () => void }) {
  return (
    <div className="phone-stage">
      <div className="phone">
        <main className="safe-screen" role="alert" aria-live="polite">
          <span className="eyebrow">{uiText.contentError.eyebrow}</span>
          <h1>{uiText.contentError.title}</h1>
          <p>{uiText.contentError.body}</p>
          <div className="error-actions">
            {onReturn ? (
              <button type="button" className="button primary" onClick={onReturn}>
                {uiText.contentError.backHome}
              </button>
            ) : (
              <a className="button primary back-link" href="/demo">
                {uiText.contentError.backHome}
              </a>
            )}
          </div>
        </main>
      </div>
    </div>
  )
}

export function installGlobalErrorHandlers(): void {
  if (globalHandlersInstalled || typeof window === 'undefined') return
  globalHandlersInstalled = true
  window.addEventListener('error', (event) => {
    console.error('[usta-yolu] beklenmedik hata', event.error || event.message)
  })
  window.addEventListener('unhandledrejection', (event) => {
    console.error('[usta-yolu] yakalanmamış işlem hatası', event.reason)
  })
}
