import { useState } from 'react'
import { Link } from 'react-router-dom'
import { uiText } from '../content'
import { Badge, Button, Card, ScreenShell, useOnlineStatus } from '../components/ui'
import { IconAlert } from '../components/Icons'
import { fetchAdminStats, isLocalMode, type AdminStatsData } from '../lib/supabase'

const t = uiText.admin

export function Yonetim() {
  const online = useOnlineStatus()
  const offline = isLocalMode || !online
  const [pin, setPin] = useState('')
  const [loading, setLoading] = useState(false)
  const [pinError, setPinError] = useState('')
  const [open, setOpen] = useState(false)
  const [stats, setStats] = useState<AdminStatsData>({
    completions: { genel: 0, kritik: 0, toplam: 0 },
    approvals: 0,
    top_wrong: [],
    positive_signals: { yeterli_veri: false, yardim_orani: null, dur_orani: null },
  })

  const load = async () => {
    if (offline) {
      setPinError(uiText.offlineMessages.adminOffline)
      return
    }
    if (pin.length < 4 || loading) return
    setLoading(true)
    setPinError('')
    const res = await fetchAdminStats(pin)
    setLoading(false)
    setPin('')
    if (res.kind === 'ok') {
      setStats(res.data)
      setOpen(true)
      return
    }
    setPinError(
      res.kind === 'rate-limited'
        ? t.rateLimited
        : res.kind === 'network' || res.kind === 'local'
          ? t.networkError
          : t.invalidPin,
    )
  }

  if (!open) {
    return (
      <div className="phone-stage">
        <div className="phone">
          <ScreenShell>
            <header className="topbar">
              <span className="wordmark">{t.wordmark}</span>
              <Badge>{t.demoBadge}</Badge>
            </header>
            <form
              className="mentor-login"
              onSubmit={(event) => {
                event.preventDefault()
                void load()
              }}
            >
              <span className="eyebrow">{t.eyebrow}</span>
              <h1>{t.loginTitle}</h1>
              <p className="muted">{t.privacyNote}</p>
              <label className="field-label" htmlFor="admin-pin">
                {t.pinLabel}
              </label>
              <input
                id="admin-pin"
                className="name-input"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={64}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                aria-describedby="admin-pin-help"
              />
              <p id="admin-pin-help" className="muted microcopy">
                {t.pinHelp}
              </p>
              {pinError && (
                <p className="danger-text" role="alert">
                  <IconAlert size={14} /> {pinError}
                </p>
              )}
              <Button type="submit" disabled={loading || pin.length < 4}>
                {loading ? t.loading : t.openReport}
              </Button>
              <Link className="back" to="/demo">
                {t.back}
              </Link>
            </form>
          </ScreenShell>
        </div>
      </div>
    )
  }

  return (
    <div className="phone-stage">
      <div className="phone">
        <ScreenShell>
          <header className="topbar">
            <span className="wordmark">{t.wordmark}</span>
            <Badge>{t.demoBadge}</Badge>
          </header>
          <span className="eyebrow">{t.eyebrow}</span>
          <h1 style={{ fontSize: 36, margin: '10px 0 8px' }}>{t.title}</h1>
          <p className="muted">{t.privacyNote}</p>

          <div className="kpi-grid">
            <Card>
              <strong>{t.completions}</strong>
              <b>{stats.completions.toplam}</b>
              <small className="muted">
                {t.generalLabel}: {stats.completions.genel} · {t.criticalLabel}: {stats.completions.kritik}
              </small>
            </Card>
            <Card>
              <strong>{t.approvals}</strong>
              <b>{stats.approvals}</b>
            </Card>
          </div>

          <Card dark>
            <span className="eyebrow">{t.positiveTitle}</span>
            <div className="kpi-grid" style={{ marginTop: 12, marginBottom: 8 }}>
              <div>
                <small className="muted">{t.helpRateLabel}</small>
                <div style={{ fontSize: 26, fontWeight: 700 }}>
                  {stats.positive_signals.yeterli_veri && stats.positive_signals.yardim_orani !== null
                    ? `%${stats.positive_signals.yardim_orani}`
                    : t.insufficientData}
                </div>
              </div>
              <div>
                <small className="muted">{t.stopRateLabel}</small>
                <div style={{ fontSize: 26, fontWeight: 700 }}>
                  {stats.positive_signals.yeterli_veri && stats.positive_signals.dur_orani !== null
                    ? `%${stats.positive_signals.dur_orani}`
                    : t.insufficientData}
                </div>
              </div>
            </div>
            <p className="muted microcopy" style={{ margin: 0 }}>
              {t.positiveNote}
            </p>
          </Card>

          <Card>
            <h2>{t.contentSignalTitle}</h2>
            <p className="muted microcopy">{t.contentSignalNote}</p>
            {stats.top_wrong.length ? (
              stats.top_wrong.map((row) => (
                <div className="metric-row" key={row.kart_id}>
                  <span>{row.kart_id}</span>
                  <strong>
                    {row.yeterli_veri && row.oran !== null ? `%${row.oran}` : t.insufficientData}
                  </strong>
                </div>
              ))
            ) : (
              <p className="muted">{t.empty}</p>
            )}
          </Card>

          <p className="muted microcopy">{t.footer}</p>
          <Link className="back" to="/demo">
            {t.back}
          </Link>
        </ScreenShell>
      </div>
    </div>
  )
}
