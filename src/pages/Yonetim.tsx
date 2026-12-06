import { useState } from 'react'
import { Link } from 'react-router-dom'
import { uiText } from '../content'
import { Badge, Button, Card, ScreenShell, useOnlineStatus } from '../components/ui'
import { getAdminMetrics, isLocalMode } from '../lib/supabase'

export function Yonetim() {
  const online = useOnlineStatus()
  const offline = isLocalMode || !online
  const [pin, setPin] = useState('')
  const [pinError, setPinError] = useState('')
  const [open, setOpen] = useState(false)
  const [metrics, setMetrics] = useState<{
    completions: number
    approvals: number
    top_wrong: Array<{ kart_id: string; adet: number }>
  }>({ completions: 0, approvals: 0, top_wrong: [] })

  const load = async () => {
    if (pin !== '1234') {
      setPinError(uiText.admin.wrongPin)
      return
    }
    setPinError('')
    setOpen(true)
    setMetrics(await getAdminMetrics())
  }

  if (!open) {
    return (
      <div className="phone-stage">
        <div className="phone">
          <ScreenShell>
            <header className="topbar">
              <span className="wordmark">YÖNETİM</span>
              <Badge>demo</Badge>
            </header>
            <div className="mentor-login">
              <span className="eyebrow">Pilot KPI · demo</span>
              <h1>Takım görünümü</h1>
              <p className="muted">Kişi bazlı veri gösterilmez. demo PIN: 1234</p>
              <label className="field-label" htmlFor="admin-pin">
                Yönetim PIN
              </label>
              <input
                id="admin-pin"
                className="name-input"
                type="password"
                inputMode="numeric"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="PIN"
              />
              {pinError && (
                <p className="danger-text" role="alert">
                  ⚠ {pinError}
                </p>
              )}
              <Button onClick={() => void load()}>Raporu aç</Button>
              <Link className="back" to="/demo">
                ← Hücre haritası
              </Link>
            </div>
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
            <span className="wordmark">YÖNETİM</span>
            <Badge>{offline ? '○ Demo verisi' : '● Canlı'}</Badge>
          </header>
          <span className="eyebrow">Pilot KPI raporu</span>
          <h1 style={{ fontSize: 36, margin: '10px 0 22px' }}>Takım özeti</h1>
          {offline && (
            <Card>
              <p className="muted" role="status">
                ⚠ {uiText.offlineMessages.adminOffline}
              </p>
            </Card>
          )}
          <div className="kpi-grid">
            <Card>
              <strong>Toplam tamamlama</strong>
              <b>{metrics.completions}</b>
            </Card>
            <Card>
              <strong>Mentor onayı</strong>
              <b>{metrics.approvals}</b>
            </Card>
          </div>
          <Card>
            <h2>En çok yanlış seçilen kartlar</h2>
            {metrics.top_wrong.length ? (
              metrics.top_wrong.map((row) => (
                <div className="metric-row" key={row.kart_id}>
                  <span>{row.kart_id}</span>
                  <strong>{row.adet}</strong>
                </div>
              ))
            ) : (
              <p className="muted">Henüz olay kaydı yok.</p>
            )}
          </Card>
          <p className="muted microcopy">Anonim olay kaydı · kişi bazlı veri yok</p>
          <Link className="back" to="/demo">
            ← Hücre haritası
          </Link>
        </ScreenShell>
      </div>
    </div>
  )
}
