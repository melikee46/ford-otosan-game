import { useState } from 'react'
import type { TouchEvent } from 'react'
import { generalScenario, uiText } from '../content'
import { GameState, markDaily } from '../game/state'
import { Badge, Button, Card, ProgressBar, ScreenShell } from '../components/ui'
import { ScenarioArt } from '../components/ScenarioArt'
import { recordCompletion, recordEvent } from '../lib/supabase'
import { triggerCautionFeedback, useAudioFeedback } from '../lib/feedback'
import { IconCheck, IconStop, IconVolume } from '../components/Icons'

type Props = {
  state: GameState
  persist: (state: GameState) => void
  onFinish: () => void
  onStop: () => void
}

export function GeneralScenario({ state, persist, onFinish, onStop }: Props) {
  const [stage, setStage] = useState<'hazard' | 'weld'>('hazard')
  const [found, setFound] = useState(state.generalHazards)
  const [weld, setWeld] = useState(state.generalWeldIndex)
  const [message, setMessage] = useState('')
  const [cautionFeedback, setCautionFeedback] = useState(false)
  const [downX, setDownX] = useState<number | null>(null)
  const { isUnlocked, unlockAudio } = useAudioFeedback()

  const risk = generalScenario.riskler[found.length] ?? generalScenario.riskler[0]
  const source = generalScenario.kaynak_noktalari[weld]

  const tapRisk = (id: string) => {
    if (found.includes(id)) return
    if (id === risk.id) {
      setCautionFeedback(false)
      const next = [...found, id]
      setFound(next)
      persist({ ...state, generalHazards: next })
      setMessage(`${risk.etiket}: ${risk.ipucu}`)
      if (next.length === generalScenario.riskler.length) {
        window.setTimeout(() => setStage('weld'), 550)
      }
    } else {
      triggerCautionFeedback(70)
      setCautionFeedback(true)
      setMessage('Burada belirgin bir risk görmedin. İpucu: alanın tamamını yavaşça tara.')
    }
  }

  const rate = (safe: boolean) => {
    const correct = safe === source.guvenli
    void recordEvent(source.id, correct ? 'dogru' : 'yanlis')
    if (!correct) {
      triggerCautionFeedback(70)
      setCautionFeedback(true)
      setMessage('Bir daha bak. Usta: görsel kontrolü varsayıma bırakma.')
      return
    }
    setCautionFeedback(false)
    setMessage(safe ? 'Geçer: dikiş temiz görünüyor.' : 'Ayır ve yetkiliye bildir: doğru karar.')
    if (weld === generalScenario.kaynak_noktalari.length - 1) {
      const next = markDaily({
        ...state,
        generalWeldIndex: 0,
        generalCompleted: true,
        digitalBadge: true,
        rozetler: [...new Set([...state.rozetler, 'Dijital rozet'])],
      })
      persist(next)
      void recordCompletion('genel')
      window.setTimeout(onFinish, 450)
    } else {
      const nextIndex = weld + 1
      setWeld(nextIndex)
      persist({ ...state, generalWeldIndex: nextIndex })
    }
  }

  const endSwipe = (event: TouchEvent<HTMLDivElement>) => {
    if (downX === null) return
    const distance = event.changedTouches[0].clientX - downX
    setDownX(null)
    if (Math.abs(distance) > 45) rate(distance > 0)
  }

  return (
    <ScreenShell>
      <header className="topbar">
        <span className="wordmark">{uiText.brand}</span>
        <Badge>Genel · {stage === 'hazard' ? '1/2' : '2/2'}</Badge>
      </header>
      <div className="demo-copy">
        <span className="eyebrow">Vardiya başlıyor</span>
        <h1>{stage === 'hazard' ? 'Tehlikeyi bul.' : 'Hatayı bul.'}</h1>
        <p className="muted">
          {stage === 'hazard'
            ? generalScenario.durum
            : 'Kaynak noktalarını tek tek kontrol et. Sağa geç, sola ayır ve bildir.'}
        </p>
      </div>
      <ProgressBar />
      {!isUnlocked && (
        <div className="audio-unlock-row">
          <button type="button" className="button ghost audio-btn" onClick={() => unlockAudio()}>
            <IconVolume size={16} />
            {uiText.audio.unlock}
          </button>
        </div>
      )}
      {stage === 'hazard' ? (
        <>
          <ScenarioArt type="weld" />
          <div className="hazard-scene">
            <div className="hazard-object object-head" />
            <div className="hazard-object object-electrode" />
            <div className="hazard-object object-hose" />
            <div className="hazard-object object-flammable" />
            <div className="hazard-object object-floor" />
            {generalScenario.riskler.map((item, index) => (
              <button
                type="button"
                key={item.id}
                className={`risk-target risk-${index} ${found.includes(item.id) ? 'found' : ''}`}
                aria-label={`${item.etiket}${found.includes(item.id) ? ' bulundu' : ''}`}
                onClick={() => tapRisk(item.id)}
              >
                {found.includes(item.id) ? <IconCheck size={16} /> : '?'}
              </button>
            ))}
          </div>
          <p className="risk-count">
            <strong>{found.length}/5</strong> risk bulundu
          </p>
          <div aria-live="polite">
            {message && (
              <Card dark>
                <p className={cautionFeedback ? 'caution-feedback' : ''}>{message}</p>
                {found.length < 5 && <small>İpucu: {risk.ipucu}</small>}
              </Card>
            )}
          </div>
        </>
      ) : (
        <>
          <Card>
            <Badge>Kaynak noktası {weld + 1}/5</Badge>
            <h2 style={{ fontSize: 22, margin: '15px 0 8px' }}>{source.baslik}</h2>
            <p className="muted">{source.ipucu}</p>
          </Card>
          <div className="swipe-card" onTouchStart={(event) => setDownX(event.touches[0].clientX)} onTouchEnd={endSwipe}>
            <div className="swipe-hint">← ayır ve bildir &nbsp; | &nbsp; geçer →</div>
            <div className="swipe-actions">
              <Button variant="safe" onClick={() => rate(false)}>
                ← Ayır ve bildir
              </Button>
              <Button onClick={() => rate(true)}>Geçer →</Button>
            </div>
          </div>
          <div aria-live="polite">
            {message && (
              <p className={`result-detail ${cautionFeedback ? 'caution-feedback-box' : ''}`} role="status">
                {message}
              </p>
            )}
          </div>
        </>
      )}
      <small className="draft-label">{uiText.draftLabel}</small>
      <button
        type="button"
        className="fixed-stop"
        onClick={() => {
          void recordEvent('genel-vardiya', 'dur')
          onStop()
        }}
      >
        <IconStop size={14} />
        DUR
      </button>
    </ScreenShell>
  )
}
