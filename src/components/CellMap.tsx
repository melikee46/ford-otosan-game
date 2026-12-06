import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { Badge, Button, Card, ScreenShell, useOnlineStatus } from './ui'
import { team, uiText } from '../content'
import { getTeamCount, isLocalMode } from '../lib/supabase'

export function CellMap({
  criticalDone,
  generalDone,
  digitalBadge,
  goldBadge,
  streak,
  onCritical,
  onGeneral,
}: {
  criticalDone: boolean
  generalDone: boolean
  digitalBadge: boolean
  goldBadge: boolean
  streak: number
  onCritical: () => void
  onGeneral: () => void
}) {
  const [count, setCount] = useState(team.tamamlayan)
  const [live, setLive] = useState(false)
  const online = useOnlineStatus()

  useEffect(() => {
    if (!online || isLocalMode) {
      setLive(false)
      return
    }
    let active = true
    const refresh = () => {
      void getTeamCount('genel')
        .then((value) => {
          if (active) {
            setCount(value)
            setLive(true)
          }
        })
        .catch(() => active && setLive(false))
    }
    refresh()
    const timer = window.setInterval(refresh, 15000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [online])

  const point = (done: boolean, label: string, x: number, y: number) => (
    <g className={done ? 'map-point is-done' : 'map-point'} transform={`translate(${x} ${y})`}>
      <circle r="13" />
      <text y="4" textAnchor="middle">
        {done ? '✓' : '•'}
      </text>
      <title>{`${label}: ${done ? 'tamamlandı' : 'bekliyor'}`}</title>
    </g>
  )

  return (
    <ScreenShell>
      <header className="topbar">
        <span className="wordmark">{uiText.brand}</span>
        <div className="map-top">
          <span aria-label={`Günlük seri: ${streak}`}>🔥 {streak}</span>
          {goldBadge && <span aria-label="Altın rozet açık">🏅</span>}
        </div>
      </header>
      <div className="demo-copy">
        <span className="eyebrow">Hücre haritası</span>
        <h1>
          Bugün nereden
          <br />
          başlıyoruz?
        </h1>
        <p className="muted">İstasyonu gözünle tara. Rota seç, tempo değil dikkat kazan.</p>
      </div>
      <div className="cell-map">
        <svg viewBox="0 0 360 210" role="img" aria-label="Robot kaynak hücresi haritası">
          <rect x="12" y="15" width="336" height="180" rx="16" fill="#e7eceb" />
          <path d="M28 170 H332 M28 42 H332" stroke="#bdc8c8" strokeWidth="5" />
          <rect x="250" y="52" width="58" height="72" rx="5" fill="#80909a" />
          <path d="M260 68h38M260 79h38M260 90h38" stroke="#d8e0dd" strokeWidth="3" />
          <path d="M75 145 Q100 120 112 82 L148 105" fill="none" stroke="#4f6d83" strokeWidth="16" strokeLinecap="round" />
          <circle cx="75" cy="145" r="12" fill="#e8743b" />
          <circle cx="112" cy="82" r="10" fill="#e8743b" />
          <path d="M148 105 L177 76" stroke="#4f6d83" strokeWidth="10" />
          <path d="M171 70 l20 6 -14 14" fill="none" stroke="#e8743b" strokeWidth="7" />
          <rect x="42" y="55" width="38" height="30" rx="5" fill="#435975" />
          <path d="M48 64h26M48 72h26" stroke="#e8743b" strokeWidth="3" />
          <path d="M218 152 C218 130 236 130 236 152" fill="none" stroke="#5e818a" strokeWidth="8" />
          <path d="M210 151h36" stroke="#5e818a" strokeWidth="8" />
          <path d="M200 33v32" stroke="#5e818a" strokeWidth="5" />
          <path d="M200 33h20" stroke="#5e818a" strokeWidth="5" />
          {point(criticalDone, 'Hücre durdu', 75, 145)}
          {point(generalDone, 'Vardiya başlıyor', 218, 152)}
          <text x="260" y="145" fontSize="9" fill="#52616e">
            ELEKTRİK
          </text>
          <text x="51" y="103" fontSize="9" fill="#52616e">
            KİLİT
          </text>
        </svg>
        <div className="map-legend">
          <span>
            <span className={`legend-symbol ${criticalDone ? 'is-done' : ''}`} aria-hidden="true">
              {criticalDone ? '✓' : '•'}
            </span>{' '}
            Hücre durdu ({criticalDone ? 'Tamam' : 'Hazır'})
          </span>
          <span>
            <span className={`legend-symbol ${generalDone ? 'is-done' : ''}`} aria-hidden="true">
              {generalDone ? '✓' : '•'}
            </span>{' '}
            Vardiya ({generalDone ? 'Tamam' : 'Hazır'})
          </span>
        </div>
      </div>
      <div className="stack">
        <Button variant={generalDone ? 'safe' : 'primary'} onClick={onGeneral}>
          {generalDone ? '✓ Vardiya tamamlandı' : 'Vardiya başlıyor · hafif'}
        </Button>
        <Button variant={criticalDone ? 'safe' : 'primary'} onClick={onCritical}>
          {criticalDone ? '✓ Hücre durdu tamamlandı' : 'Hücre durdu · dikkatli'}
        </Button>
      </div>
      <Card>
        <div className="team-head">
          <div>
            <Badge>{live && online ? '● Canlı takım panosu' : '○ Demo verisi'}</Badge>
            <h2>{team.hat}</h2>
          </div>
          <strong>
            {count}/{team.toplam}
          </strong>
        </div>
        <div className="team-bar" aria-hidden="true">
          <span style={{ width: `${Math.min((count / team.toplam) * 100, 100)}%` }} />
        </div>
        <p className="muted" role="status">
          {live && online ? uiText.offlineMessages.teamBoardLive : uiText.offlineMessages.teamBoard}
        </p>
      </Card>
      <div className="badge-row">
        <div className="badge-stack">
          {digitalBadge && <Badge>✓ Dijital rozet · açık</Badge>}
          <Badge>{goldBadge ? '🏅 Altın rozet · açık' : '🔒 Altın rozet · mentor kilitli'}</Badge>
        </div>
        <Link className="back" to="/mentor">
          Mentor ekranı ↗
        </Link>
      </div>
      <small className="draft-label">{uiText.draftLabel}</small>
    </ScreenShell>
  )
}
