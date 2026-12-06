import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { Badge, Button, Card, ScreenShell, useOnlineStatus } from './ui'
import { BlueprintCellSvg, FULL_CELL_VIEWBOX } from './BlueprintCellSvg'
import { IconBadge, IconCheck, IconLock, IconStatusDot, IconUser } from './Icons'
import { characters, contentVersion, levelsData, team, uiText } from '../content'
import type { GameState } from '../game/state'
import type { LearningOutcome } from '../game/types'
import { getTeamCount, isLocalMode, subscribeTeamCountSignal } from '../lib/supabase'
import { createTeamBoardController } from '../lib/teamBoard'

const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.1.0'

export function CellMap({
  state,
  forceOffline = false,
  onSelectLevel,
  onOpenGeneral,
  onChangeCharacter,
  onOpenBadges,
}: {
  state: GameState
  forceOffline?: boolean
  onSelectLevel: (levelId: string, startCardId?: string) => void
  onOpenGeneral: () => void
  onChangeCharacter: () => void
  onOpenBadges: () => void
}) {
  const [count, setCount] = useState(team.tamamlayan)
  const [live, setLive] = useState(false)
  const [selectedOutcome, setSelectedOutcome] = useState<LearningOutcome | null>(null)
  const [zoomViewBox, setZoomViewBox] = useState(FULL_CELL_VIEWBOX)
  const [zooming, setZooming] = useState(false)
  const online = useOnlineStatus() && !forceOffline

  const character = characters.find((c) => c.id === state.karakter) ?? characters[0]
  const doneOutcomesCount = levelsData.kazanimlar.filter((k) => state.tamamlananKazanimlar.includes(k.id)).length

  useEffect(() => {
    if (!online || isLocalMode) {
      setLive(false)
      return
    }
    return createTeamBoardController({
      fetchCount: () => getTeamCount('genel'),
      subscribeSignal: subscribeTeamCountSignal,
      onCount: setCount,
      onLiveChange: setLive,
      pollIntervalMs: 10_000,
      debounceMs: 1000,
    })
  }, [online])

  const handleStudyOutcome = () => {
    if (!selectedOutcome || zooming) return
    setZooming(true)
    setZoomViewBox(selectedOutcome.zoomViewBox)
    window.setTimeout(() => {
      setZooming(false)
      onSelectLevel(selectedOutcome.seviye_id, selectedOutcome.kart_id)
    }, 400)
  }

  return (
    <ScreenShell>
      <header className="topbar">
        <span className="wordmark">{uiText.brand}</span>
        <div className="badge-stack">
          {state.digitalBadge && (
            <span className="badge is-accent">
              <IconBadge size={12} />
              Dijital
            </span>
          )}
          {state.goldBadge && (
            <span className="badge is-ok">
              <IconCheck size={12} />
              Altın
            </span>
          )}
        </div>
      </header>

      {forceOffline && (
        <div style={{ marginBottom: 8 }}>
          <Badge>{uiText.backupDemo.badge}</Badge>
        </div>
      )}

      <div className="map-header-bar">
        <span>{levelsData.hucreKod}</span>
        <span>
          {doneOutcomesCount}/{levelsData.kazanimlar.length} {uiText.cellMap.outcomeCountSuffix}
        </span>
      </div>

      <div className="map-actions-row">
        <button type="button" className="button ghost" onClick={onChangeCharacter}>
          <IconUser size={16} />
          {uiText.cellMap.changeCharacter}
        </button>
        <button type="button" className="button ghost" onClick={onOpenBadges}>
          <IconBadge size={16} />
          {uiText.cellMap.badgesButton}
        </button>
      </div>

      <div className="cell-map">
        <BlueprintCellSvg
          outcomes={levelsData.kazanimlar}
          completedIds={state.tamamlananKazanimlar}
          selectedId={selectedOutcome?.id ?? null}
          viewBox={zoomViewBox}
          silhouette={character.silhouette}
          onSelect={(outcome) => {
            setZoomViewBox(FULL_CELL_VIEWBOX)
            setSelectedOutcome(outcome)
          }}
        />
        <div className="map-legend">
          <span className="legend-item">
            <IconStatusDot done size={14} />
            {uiText.cellMap.legendDone}
          </span>
          <span className="legend-item">
            <IconStatusDot done={false} size={14} />
            {uiText.cellMap.legendPending}
          </span>
        </div>
      </div>

      {selectedOutcome ? (
        <Card className="node-detail-card">
          <div className="node-detail-head">
            <span className="eyebrow">{selectedOutcome.etiket}</span>
            <span className={`badge ${state.tamamlananKazanimlar.includes(selectedOutcome.id) ? 'is-ok' : ''}`}>
              <IconStatusDot done={state.tamamlananKazanimlar.includes(selectedOutcome.id)} size={12} />
              {state.tamamlananKazanimlar.includes(selectedOutcome.id)
                ? uiText.cellMap.legendDone
                : uiText.cellMap.legendPending}
            </span>
          </div>
          <h2 style={{ fontSize: 18, marginBottom: 6 }}>{selectedOutcome.tamAd}</h2>
          <p className="muted microcopy" style={{ margin: '0 0 12px' }}>
            <strong>{uiText.cellMap.whyLabel}</strong> {selectedOutcome.neden_onemli}
          </p>
          <Button onClick={handleStudyOutcome} disabled={zooming}>
            {uiText.cellMap.studyButton}
          </Button>
        </Card>
      ) : (
        <p className="muted microcopy" style={{ margin: '0 0 12px' }}>
          {uiText.cellMap.blueprintHint}
        </p>
      )}

      <div className="section-title">{uiText.cellMap.levelsHeading}</div>
      <div className="level-list">
        {levelsData.seviyeler.map((lvl) => {
          const locked = lvl.durum === 'kilitli'
          const done = state.tamamlananSeviyeler.includes(lvl.id)
          return (
            <button
              type="button"
              key={lvl.id}
              disabled={locked}
              className={`level-card ${locked ? 'is-locked' : ''} ${done ? 'is-done' : ''}`}
              onClick={() => !locked && onSelectLevel(lvl.id)}
            >
              <div className="level-card-top">
                <span className="eyebrow">{lvl.kod}</span>
                <span className={`badge ${locked ? '' : done ? 'is-ok' : 'is-accent'}`}>
                  {locked ? (
                    <>
                      <IconLock size={12} />
                      {lvl.etiket ?? uiText.cellMap.levelLockedBadge}
                    </>
                  ) : done ? (
                    <>
                      <IconCheck size={12} />
                      {uiText.cellMap.levelDoneBadge}
                    </>
                  ) : (
                    uiText.cellMap.levelOpenBadge
                  )}
                </span>
              </div>
              <strong>{lvl.baslik}</strong>
              <small>{lvl.aciklama}</small>
            </button>
          )
        })}

        <button
          type="button"
          className={`level-card ${state.generalCompleted ? 'is-done' : ''}`}
          onClick={onOpenGeneral}
        >
          <div className="level-card-top">
            <span className="eyebrow">TARAMA</span>
            <span className={`badge ${state.generalCompleted ? 'is-ok' : ''}`}>
              <IconStatusDot done={state.generalCompleted} size={12} />
              {state.generalCompleted ? uiText.cellMap.levelDoneBadge : uiText.cellMap.levelOpenBadge}
            </span>
          </div>
          <strong>{uiText.cellMap.generalLinkTitle}</strong>
          <small>{uiText.cellMap.generalLinkDesc}</small>
        </button>
      </div>

      <Card style={{ marginTop: 14 }}>
        <div className="team-head">
          <div>
            <Badge>{live && online ? 'Canlı takım panosu' : 'Yerel görünüm'}</Badge>
            <h2>{team.hat}</h2>
          </div>
          <strong className="mono">
            {live && online ? `${count}/${team.toplam}` : '—'}
          </strong>
        </div>
        <div className="team-bar" aria-hidden="true">
          <span style={{ width: `${live && online ? Math.min((count / team.toplam) * 100, 100) : 0}%` }} />
        </div>
        <p className="muted microcopy" role="status" style={{ margin: 0 }}>
          {live && online ? uiText.offlineMessages.teamBoardLive : uiText.offlineMessages.teamBoard}
        </p>
      </Card>

      <div className="badge-row">
        <Link className="back" to="/mentor">
          Mentor ekranı
        </Link>
        <Link className="back microcopy" to="/demo/hakkinda">
          v{APP_VERSION} · {contentVersion.surum} · {contentVersion.taslakSayisi}/{contentVersion.toplamKart} taslak
        </Link>
      </div>
      <small className="draft-label">{uiText.draftLabel}</small>
    </ScreenShell>
  )
}
