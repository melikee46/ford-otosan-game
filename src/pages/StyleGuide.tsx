import { Link } from 'react-router-dom'
import { Badge, Button, Card, ProgressBar, ScreenShell } from '../components/ui'

export function StyleGuide() {
  return (
    <div className="phone-stage">
      <div className="phone">
        <ScreenShell>
          <header className="topbar">
            <span className="wordmark">USTA YOLU</span>
            <Link className="back" to="/demo">
              ← Demo
            </Link>
          </header>
          <span className="eyebrow">Sistem / stil rehberi</span>
          <h1 style={{ fontSize: 36, margin: '10px 0 26px' }}>
            Güven veren
            <br />
            arayüz.
          </h1>
          <div className="style-grid">
            <Card>
              <Badge>Badge / güvenlik</Badge>
              <h2 style={{ fontSize: 20, margin: '16px 0 6px' }}>Card / içerik</h2>
              <p className="muted">Büyük tipografi, yüksek kontrast ve net hiyerarşi.</p>
              <ProgressBar />
            </Card>
            <div className="stack">
              <Button>Normal devam</Button>
              <Button variant="safe">Yardım iste</Button>
              <Button variant="stop">DUR</Button>
              <Button variant="ghost">İkincil işlem</Button>
            </div>
            <Card dark>
              <span className="eyebrow">Koyu tema</span>
              <h2 style={{ fontSize: 20, margin: '10px 0' }}>Dikkat ödüllendirilir.</h2>
              <p>Karar vermeden önce durmak her zaman değerlidir.</p>
            </Card>
          </div>
        </ScreenShell>
      </div>
    </div>
  )
}
