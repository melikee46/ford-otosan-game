import { useEffect, useState } from 'react'
import { registerSW } from 'virtual:pwa-register'
import { uiText } from '../content'

export function UpdatePrompt() {
  const [ready, setReady] = useState(false)
  const [update, setUpdate] = useState<((reloadPage?: boolean) => Promise<void>) | null>(null)

  useEffect(() => {
    try {
      const updateSW = registerSW({
        onNeedRefresh: () => setReady(true),
        onRegisteredSW: () => undefined,
        onRegisterError: (error) => console.warn('[usta-yolu] sw kaydı atlandı', error),
      })
      setUpdate(() => updateSW)
    } catch (error) {
      console.warn('[usta-yolu] sw başlatılamadı', error)
    }
  }, [])

  if (!ready) return null

  return (
    <div className="update-prompt" role="status" aria-live="polite">
      <span>{uiText.pwa.ready}</span>
      <button type="button" onClick={() => { void update?.(true) }}>
        {uiText.pwa.refresh}
      </button>
    </div>
  )
}
