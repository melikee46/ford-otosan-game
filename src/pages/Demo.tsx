import { Link, useSearchParams } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import { characters, cards, uiText } from '../content'
import { initialState, loadState, markDaily, saveState } from '../game/state'
import type { GameState } from '../game/state'
import type { GameCard, GameOption } from '../game/types'
import { Avatar } from '../components/Avatar'
import { ScenarioArt, VideoSlot } from '../components/ScenarioArt'
import { Badge, Button, Card, ProgressBar, ScreenShell } from '../components/ui'
import { CellMap } from '../components/CellMap'
import { GeneralScenario } from './GeneralScenario'
import { MentorAsk } from './Mentor'
import { flushEventQueue, recordCompletion, recordEvent } from '../lib/supabase'
import { SafeContentScreen } from '../components/ErrorBoundary'
import { triggerCautionFeedback, useAudioFeedback } from '../lib/feedback'

type Character = typeof characters[number]
type Phase = 'select' | 'menu' | 'general' | 'mentor' | 'play' | 'result' | 'rewind' | 'complete'
const criticalCards = cards.filter((card) => card.id.startsWith('kritik-'))

function SafetyStop({ onStop }: { onStop: () => void }) {
  return (
    <button type="button" className="fixed-stop" onClick={onStop}>
      <span aria-hidden="true">■</span>DUR
    </button>
  )
}

function CharacterSelect({ onChoose }: { onChoose: (character: Character, name: string) => void }) {
  const [selected, setSelected] = useState<Character | null>(null)
  const [name, setName] = useState('')
  return (
    <ScreenShell>
      <header className="topbar">
        <span className="wordmark">{uiText.brand}</span>
        <Badge>Başlangıç</Badge>
      </header>
      <div className="demo-copy">
        <span className="eyebrow">Adım 01 · Kendini seç</span>
        <h1>
          Bu vardiyada
          <br />
          sen kimsin?
        </h1>
        <p className="muted">Bir avatar seç. İsim yazmak zorunlu değil.</p>
      </div>
      <div className="character-grid">
        {characters.map((character) => (
          <button
            type="button"
            className={`character-choice ${selected?.id === character.id ? 'is-selected' : ''}`}
            key={character.id}
            aria-pressed={selected?.id === character.id}
            onClick={() => setSelected(character)}
          >
            <Avatar {...character} />
            <strong>{character.ad}</strong>
            <small>{character.rol}</small>
          </button>
        ))}
      </div>
      <label className="field-label" htmlFor="player-name">
        İsim (opsiyonel)
      </label>
      <input
        id="player-name"
        className="name-input"
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="Örn. Deniz"
      />
      <Button disabled={!selected} onClick={() => selected && onChoose(selected, name)}>
        Hücreye geç
      </Button>
      <p className="muted microcopy">Karakterlerin KKD’si senaryoda doğru kontrol yapıldığında takılır.</p>
      <SafetyStop onStop={() => undefined} />
    </ScreenShell>
  )
}

function Completion({ character, onRestart }: { character: Character; onRestart: () => void }) {
  return (
    <ScreenShell dark>
      <div className="completion">
        <span className="eyebrow">Senaryo tamamlandı</span>
        <Avatar {...character} equipped size={120} />
        <h1>
          Dikkatli kararlar
          <br />
          güçlü bir alışkanlık.
        </h1>
        <p>Dijital simülasyon tamamlandı. Bu çalışma yetkisi değildir. Sahada mentor gözlemi gerekir.</p>
        <div className="stack">
          <Button variant="safe" onClick={onRestart}>
            Baştan oyna
          </Button>
          <Link className="button ghost back-link" to="/demo/stil">
            Stil rehberine bak
          </Link>
        </div>
      </div>
      <SafetyStop onStop={() => undefined} />
    </ScreenShell>
  )
}

export function Demo() {
  const [searchParams, setSearchParams] = useSearchParams()
  const juryMode = searchParams.get('mod') === 'jüri'
  const requestedCardId = searchParams.get('kart')
  const [state, setState] = useState<GameState>(() =>
    juryMode ? { ...initialState, karakter: 'usta' } : loadState(),
  )
  const [phase, setPhase] = useState<Phase>(() =>
    requestedCardId ? 'play' : state.karakter ? 'menu' : 'select',
  )
  const [cardId, setCardId] = useState(requestedCardId || 'kritik-01')
  const [result, setResult] = useState<GameOption | null>(null)
  const [mentor, setMentor] = useState(false)
  const [rewindNote, setRewindNote] = useState(false)
  const [stopMessage, setStopMessage] = useState(false)
  const [speechFallbackNote, setSpeechFallbackNote] = useState(false)
  const { isUnlocked, hasTrVoice, unlockAudio, speakTurkish } = useAudioFeedback()

  const character = characters.find((item) => item.id === state.karakter) ?? characters[0]
  const card = criticalCards.find((item) => item.id === cardId)
  const safeCard = card ?? criticalCards[0]

  const options = useMemo(
    () => [...safeCard.secenekler].sort(() => Math.random() - 0.5),
    [safeCard.id],
  )

  useEffect(() => {
    if (requestedCardId) {
      setCardId(requestedCardId)
      setPhase('play')
    }
  }, [requestedCardId])

  useEffect(() => {
    void flushEventQueue()
    if (phase !== 'rewind') return
    const timer = window.setTimeout(() => {
      setRewindNote(true)
      setPhase('play')
    }, 1250)
    return () => window.clearTimeout(timer)
  }, [phase])

  if (!card) {
    return (
      <SafeContentScreen
        onReturn={() => {
          setCardId('kritik-01')
          setResult(null)
          setPhase(state.karakter ? 'menu' : 'select')
          if (requestedCardId) {
            setSearchParams({})
          }
        }}
      />
    )
  }

  const persist = (next: GameState) => {
    setState(next)
    saveState(next)
  }

  const chooseCharacter = (picked: Character, playerName: string) => {
    persist(markDaily({ ...state, karakter: picked.id, oyuncuAdi: playerName }))
    setPhase('menu')
  }

  const stop = () => {
    void recordEvent(card.id, 'dur')
    setStopMessage(true)
    const next = {
      ...state,
      puan: state.puan + 1,
      rozetler: [...new Set([...state.rozetler, 'Dikkatli karar'])],
    }
    persist(next)
    window.setTimeout(() => setStopMessage(false), 2300)
  }

  const choose = (option: GameOption) => {
    void recordEvent(card.id, option.tip)
    setResult(option)
    if (option.tip === 'yanlis') {
      triggerCautionFeedback(180)
      setMentor(false)
      setRewindNote(false)
      setPhase('rewind')
      return
    }
    setMentor(option.tip === 'yardim')
    const next = {
      ...state,
      puan: state.puan + (option.tip === 'yardim' ? 2 : 1),
      tamamlananKartlar: [...new Set([...state.tamamlananKartlar, card.id])],
      rozetler:
        option.tip === 'yardim'
          ? [...new Set([...state.rozetler, 'Soru sormak güçtür'])]
          : state.rozetler,
    }
    persist(next)
    setPhase('result')
  }

  const next = () => {
    if (result?.sonraki_id === 'tamamlandi') {
      const nextState = markDaily({
        ...state,
        digitalBadge: true,
        rozetler: [...new Set([...state.rozetler, 'Dijital rozet'])],
      })
      persist(nextState)
      void recordCompletion('kritik')
      setPhase('mentor')
      return
    }
    setCardId(result?.sonraki_id ?? 'kritik-01')
    setResult(null)
    setMentor(false)
    setRewindNote(false)
    setSpeechFallbackNote(false)
    setPhase('play')
  }

  const restart = () => {
    const fresh: GameState = { ...initialState }
    persist(fresh)
    setCardId('kritik-01')
    setResult(null)
    setPhase('select')
  }

  const handleListen = () => {
    if (!isUnlocked) {
      unlockAudio()
    }
    const spoke = speakTurkish(card.usta_notu)
    setSpeechFallbackNote(!spoke)
  }

  if (phase === 'select') {
    return (
      <div className="phone-stage">
        <div className="phone">
          <CharacterSelect onChoose={chooseCharacter} />
        </div>
      </div>
    )
  }

  if (phase === 'menu') {
    return (
      <div className="phone-stage">
        <div className="phone">
          <CellMap
            criticalDone={state.tamamlananKartlar.includes('kritik-07')}
            generalDone={state.generalCompleted}
            digitalBadge={state.digitalBadge}
            goldBadge={state.goldBadge}
            streak={state.dailyStreak}
            onCritical={() => {
              setCardId('kritik-01')
              setResult(null)
              setPhase('play')
            }}
            onGeneral={() => setPhase('general')}
          />
          {juryMode && (
            <button
              type="button"
              className="jury-reset"
              onClick={() => {
                persist({ ...initialState, karakter: 'usta' })
                setPhase('menu')
              }}
            >
              Baştan başla
            </button>
          )}
        </div>
      </div>
    )
  }

  if (phase === 'general') {
    return (
      <div className="phone-stage">
        <div className="phone">
          <GeneralScenario
            state={state}
            persist={persist}
            onFinish={() => setPhase('menu')}
            onStop={stop}
          />
        </div>
      </div>
    )
  }

  if (phase === 'mentor') {
    return (
      <div className="phone-stage">
        <div className="phone">
          <MentorAsk />
        </div>
      </div>
    )
  }

  if (phase === 'complete') {
    return (
      <div className="phone-stage">
        <div className="phone">
          <Completion character={character} onRestart={restart} />
        </div>
      </div>
    )
  }

  return (
    <div className="phone-stage">
      <div className="phone">
        <ScreenShell>
          <header className="topbar">
            <span className="wordmark">{uiText.brand}</span>
            <span className="score">+{state.puan} dikkat</span>
          </header>
          <div className="scenario-head">
            <div>
              <span className="eyebrow">Kritik senaryo · {criticalCards.indexOf(card) + 1}/7</span>
              <h1>Hücre durdu.</h1>
            </div>
            <Avatar {...character} equipped={state.tamamlananKartlar.includes('kritik-05')} />
          </div>
          <ProgressBar />
          {phase === 'rewind' ? (
            <Rewind card={card} />
          ) : phase === 'result' && result ? (
            <Result card={card} result={result} mentor={mentor} onNext={next} />
          ) : (
            <>
              {rewindNote && (
                <Card dark>
                  <strong>⚠ Usta</strong>
                  <p>
                    Güvenlik adımını atlayıp uzanmak, beklenmedik hareket riskini büyütür. Şimdi aynı karara daha dikkatli bak.
                  </p>
                </Card>
              )}
              <ScenarioArt type={card.illustration} />
              <Card>
                <Badge>{card.tur}</Badge>
                <h2 style={{ fontSize: 22, margin: '14px 0 8px' }}>{card.baslik}</h2>
                <p>{card.durum}</p>
                {card.baski_mesaji && (
                  <div className="chat-bubble">
                    <span>Hat</span>
                    {card.baski_mesaji}
                  </div>
                )}
                <small className="draft-label">{uiText.draftLabel}</small>
              </Card>
              <div className="decision-label">Kararın ne?</div>
              <div className="stack decision-list">
                {options.map((option) => (
                  <Button
                    key={option.metin}
                    variant={option.tip === 'yardim' ? 'safe' : 'primary'}
                    onClick={() => choose(option)}
                  >
                    {option.metin}
                  </Button>
                ))}
              </div>
            </>
          )}
          <div className="why">
            <strong>Neden önemli?</strong>
            <span>{card.neden_onemli}</span>
          </div>
          <div className="usta-note">
            <Avatar {...characters[0]} size={42} />
            <div className="usta-note-body">
              <strong>Usta notu</strong>
              <span>{card.usta_notu}</span>
              <div className="audio-controls">
                {!isUnlocked ? (
                  <button type="button" className="button ghost audio-btn" onClick={() => unlockAudio()}>
                    🔊 {uiText.audio.unlock}
                  </button>
                ) : hasTrVoice ? (
                  <button type="button" className="button ghost audio-btn" onClick={handleListen}>
                    🔊 {uiText.audio.listen}
                  </button>
                ) : (
                  <span className="audio-status" role="status">
                    ✓ {uiText.audio.unlocked} · {uiText.audio.textFallback}
                  </span>
                )}
                {speechFallbackNote && (
                  <span className="audio-status" role="status">
                    {uiText.audio.textFallback}
                  </span>
                )}
              </div>
            </div>
          </div>
          <VideoSlot />
          <p className="microcopy muted">Zamanlayıcı yok. Dikkatli karar vermek için alanın var.</p>
          <SafetyStop onStop={stop} />
          <div aria-live="polite">
            {stopMessage && <div className="stop-toast" role="status">■ Dur ve sor, en güçlü hamle.</div>}
          </div>
        </ScreenShell>
      </div>
    </div>
  )
}

function Rewind({ card }: { card: GameCard }) {
  return (
    <div className="rewind-screen" role="alert" aria-live="assertive">
      <div className="rewind-tape" aria-hidden="true">
        ◀ ◀ ◀
      </div>
      <span className="danger-kicker">⚠ Kırmızı adım</span>
      <h2>
        DUR,
        <br />
        bu güvenli değil.
      </h2>
      <p>{card.secenekler.find((option) => option.tip === 'yanlis')?.sonuc}</p>
      <div className="rewind-line" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>
      <small>Kararı geri sarıyoruz. Ceza yok, öğrenme var.</small>
    </div>
  )
}

function Result({
  card,
  result,
  mentor,
  onNext,
}: {
  card: GameCard
  result: GameOption
  mentor: boolean
  onNext: () => void
}) {
  return (
    <div className="result-view" role="status" aria-live="polite">
      <div className="result-icon" aria-hidden="true">
        ✓
      </div>
      <span className="eyebrow">{result.tip === 'yardim' ? 'Doğru karar' : 'Kontrol tamam'}</span>
      <h2>{result.tip === 'yardim' ? 'Yardım istemek güçlüdür.' : 'Sakin ve doğru.'}</h2>
      <p>{result.sonuc}</p>
      {mentor && (
        <Card dark>
          <div className="leader-row">
            <Avatar {...characters[1]} size={54} />
            <div>
              <strong>Takım Lideri</strong>
              <span>Emin olmadığın yerde birlikte doğrularız. Şimdi sıradaki adıma bakalım.</span>
            </div>
          </div>
        </Card>
      )}
      <div className="result-detail">
        <strong>Neden önemli?</strong>
        <span>{card.neden_onemli}</span>
      </div>
      <Button variant="safe" onClick={onNext}>
        Sıradaki adıma geç
      </Button>
    </div>
  )
}
