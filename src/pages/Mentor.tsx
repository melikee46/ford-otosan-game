import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { uiText } from '../content'
import { loadState, saveState } from '../game/state'
import {
  clearPendingApproval,
  createApproval,
  getApprovalStatus,
  getLocalMentorApprovalCount,
  incrementLocalMentorApprovalCount,
  isLocalMode,
  loadPendingApproval,
  normalizeApprovalCode,
  savePendingApproval,
  submitMentorApproval,
  subscribeApprovalSignal,
  type MentorChecklistPayload,
} from '../lib/supabase'
import { Badge, Button, Card, ScreenShell, useOnlineStatus } from '../components/ui'
import { IconAlert, IconCheck, IconClock } from '../components/Icons'

const askText = uiText.mentorAsk
const mentorText = uiText.mentor
const POLL_MS = 3000

type AskPhase = 'offline' | 'creating' | 'waiting' | 'approved' | 'expired' | 'error'

function grantGoldBadge() {
  const current = loadState()
  saveState({
    ...current,
    goldBadge: true,
    mentorApproved: true,
    rozetler: [...new Set([...current.rozetler, 'Altın rozet'])],
  })
}

export function MentorAsk() {
  const online = useOnlineStatus()
  const offline = isLocalMode || !online
  const [phase, setPhase] = useState<AskPhase>(offline ? 'offline' : 'creating')
  const [code, setCode] = useState('')
  const [qr, setQr] = useState('')
  const [generation, setGeneration] = useState(0)

  useEffect(() => {
    if (offline) {
      setPhase('offline')
      return
    }
    let active = true
    let poll: number | undefined
    let unsubscribe: () => void = () => undefined

    const stop = () => {
      if (poll) window.clearInterval(poll)
      poll = undefined
      unsubscribe()
    }

    const start = async () => {
      setPhase('creating')
      setQr('')
      let pending = loadPendingApproval()
      // Bu cihazda daha önce gösterilen ve henüz geçerli olan kodu yeniden kullan (sayfa yenilense de).
      let seenPending = Boolean(pending && pending.expiresAt > Date.now() + 5000)
      if (!seenPending) {
        clearPendingApproval()
        pending = await createApproval()
        if (!active) return
        if (!pending) {
          setPhase('error')
          return
        }
        savePendingApproval(pending)
      }
      const current = pending!
      setCode(current.code)
      setPhase('waiting')

      void import('qrcode')
        .then(({ default: QRCode }) => QRCode.toDataURL(current.code, { margin: 1, width: 360 }))
        .then((data) => active && setQr(data))
        .catch(() => undefined)

      const check = async () => {
        if (!active) return
        if (Date.now() >= current.expiresAt) {
          stop()
          clearPendingApproval()
          setPhase('expired')
          return
        }
        const result = await getApprovalStatus(current.code)
        if (!active || result === null) return // ağ hatası: sonraki turda tekrar dener
        if (result === 'yok') {
          // Daha önce "bekliyor" gördüysek kodun süresi sunucuda dolmuştur.
          if (seenPending) {
            stop()
            clearPendingApproval()
            setPhase('expired')
          }
          return
        }
        seenPending = true
        if (result.status === 'onaylandi') {
          stop()
          clearPendingApproval()
          grantGoldBadge()
          setPhase('approved')
        }
      }

      // Önce yoklama (yedek, her koşulda çalışır), mümkünse anlık sinyal.
      poll = window.setInterval(() => void check(), POLL_MS)
      unsubscribe = subscribeApprovalSignal(current.code, () => void check())
      void check()
    }

    void start()
    return () => {
      active = false
      stop()
    }
  }, [offline, generation])

  const newCode = () => {
    clearPendingApproval()
    setGeneration((value) => value + 1)
  }

  return (
    <ScreenShell>
      <header className="topbar">
        <span className="wordmark">{uiText.brand}</span>
        <Badge>{askText.badge}</Badge>
      </header>
      <div className="mentor-ask">
        <span className="eyebrow">{askText.eyebrow}</span>
        <h1>
          {askText.titleLine1}
          <br />
          {askText.titleLine2}
        </h1>
        <p className="muted">{askText.intro}</p>

        {phase === 'offline' && (
          <Card>
            <p className="danger-text" role="status">
              <IconAlert size={14} /> {uiText.offlineMessages.mentorAsk}
            </p>
          </Card>
        )}

        {phase === 'creating' && (
          <Card>
            <p role="status" aria-live="polite">
              <IconClock size={14} /> {askText.creating}
            </p>
          </Card>
        )}

        {(phase === 'waiting' || phase === 'approved') && (
          <>
            {qr && phase === 'waiting' && <img className="qr-code" src={qr} alt={askText.qrAlt} />}
            <div className="approval-code">
              <span>{askText.codeLabel}</span>
              <strong>{code}</strong>
            </div>
            <Card>
              <div role="status" aria-live="polite">
                <strong>
                  {phase === 'approved' ? <IconCheck size={14} /> : <IconClock size={14} />}{' '}
                  {phase === 'approved' ? askText.approved : askText.waiting}
                </strong>
                <p className="muted">{phase === 'approved' ? askText.approvedHelp : askText.waitingHelp}</p>
              </div>
            </Card>
          </>
        )}

        {(phase === 'expired' || phase === 'error') && (
          <Card>
            <div role="alert">
              <strong>
                <IconAlert size={14} /> {phase === 'expired' ? askText.expiredTitle : askText.errorTitle}
              </strong>
              <p className="muted">{phase === 'expired' ? askText.expiredHelp : askText.errorHelp}</p>
            </div>
            <Button onClick={newCode}>{askText.newCode}</Button>
          </Card>
        )}

        <Link className="button ghost back-link" to="/mentor" style={{ marginTop: 16 }}>
          {askText.openMentor}
        </Link>
        <Link className="back" to="/demo">
          {askText.backToMap}
        </Link>
        <p className="safety-footer">{askText.safety}</p>
      </div>
    </ScreenShell>
  )
}

const emptyChecklist: MentorChecklistPayload = {
  kilit_takildi: false,
  sifir_enerji_dogrulandi: false,
  cikis_kontrolu_yapildi: false,
}
const checklistKeys = Object.keys(emptyChecklist) as Array<keyof MentorChecklistPayload>

export function Mentor() {
  const online = useOnlineStatus()
  const offline = isLocalMode || !online
  const [code, setCode] = useState('')
  const [checklist, setChecklist] = useState<MentorChecklistPayload>(emptyChecklist)
  const [pin, setPin] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [approved, setApproved] = useState(false)
  const [message, setMessage] = useState('')
  const [approvalCount, setApprovalCount] = useState(getLocalMentorApprovalCount)

  const allChecked = checklistKeys.every((item) => checklist[item])
  const canSubmit = !submitting && !offline && code.length === 8 && allChecked && pin.length >= 4

  const toggle = (item: keyof MentorChecklistPayload) =>
    setChecklist((current) => ({ ...current, [item]: !current[item] }))

  const submit = async () => {
    if (!canSubmit) return
    setSubmitting(true)
    setMessage('')
    const result = await submitMentorApproval({ code, pin, checklist })
    setSubmitting(false)
    setPin('') // PIN bellekte tutulmaz
    if (result.kind === 'ok') {
      setApproved(true)
      setApprovalCount(incrementLocalMentorApprovalCount())
      setMessage(mentorText.success)
      return
    }
    setMessage(
      result.kind === 'rate-limited'
        ? mentorText.rateLimited
        : result.kind === 'network'
          ? mentorText.network
          : result.kind === 'local'
            ? uiText.offlineMessages.mentorConfirm
            : mentorText.invalid,
    )
  }

  const reset = () => {
    setCode('')
    setChecklist(emptyChecklist)
    setPin('')
    setApproved(false)
    setMessage('')
  }

  return (
    <div className="phone-stage">
      <div className="phone">
        <ScreenShell>
          <header className="topbar">
            <span className="wordmark">{mentorText.wordmark}</span>
            <Badge>{mentorText.badge}</Badge>
          </header>
          <span className="eyebrow">{mentorText.eyebrow}</span>
          <h1 style={{ fontSize: 36, margin: '10px 0 18px' }}>{mentorText.title}</h1>

          {offline && (
            <Card>
              <p className="danger-text" role="status">
                <IconAlert size={14} /> {uiText.offlineMessages.mentorConfirm}
              </p>
            </Card>
          )}

          {approved ? (
            <Card>
              <p className="mentor-badge" role="status" aria-live="polite">
                <IconCheck size={14} /> {message}
              </p>
              <Button variant="ghost" onClick={reset}>
                {mentorText.another}
              </Button>
            </Card>
          ) : (
            <form
              onSubmit={(event) => {
                event.preventDefault()
                void submit()
              }}
            >
              <label className="field-label" htmlFor="mentor-code">
                {mentorText.codeLabel}
              </label>
              <input
                id="mentor-code"
                className="name-input code-input"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                maxLength={8}
                value={code}
                onChange={(e) => setCode(normalizeApprovalCode(e.target.value))}
                placeholder={mentorText.codePlaceholder}
              />

              <Card>
                <strong>{mentorText.checklistTitle}</strong>
                {checklistKeys.map((item) => (
                  <label className="check-row" key={item}>
                    <input type="checkbox" checked={checklist[item]} onChange={() => toggle(item)} />{' '}
                    {mentorText.checks[item]}
                  </label>
                ))}
                <small className="draft-label">{uiText.draftLabel}</small>
              </Card>

              <label className="field-label" htmlFor="mentor-pin" style={{ marginTop: 16 }}>
                {mentorText.pinLabel}
              </label>
              <input
                id="mentor-pin"
                className="name-input"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={64}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                aria-describedby="mentor-pin-help"
              />
              <p id="mentor-pin-help" className="muted microcopy">
                {mentorText.pinHelp}
              </p>

              <Button variant="safe" type="submit" disabled={!canSubmit}>
                {submitting ? mentorText.submitting : mentorText.submit}
              </Button>

              <div aria-live="polite">
                {message && (
                  <p className="danger-text" role="alert" style={{ marginTop: 12 }}>
                    <IconAlert size={14} /> {message}
                  </p>
                )}
              </div>
            </form>
          )}

          <p className="mentor-count">
            {approvalCount} {mentorText.countSuffix}
          </p>
          <p className="safety-footer">{mentorText.safety}</p>
          <Link className="back" to="/demo">
            {mentorText.back}
          </Link>
        </ScreenShell>
      </div>
    </div>
  )
}
