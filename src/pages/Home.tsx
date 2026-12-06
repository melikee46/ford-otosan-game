import { Link } from 'react-router-dom'
import { ScreenShell } from '../components/ui'

export function Home() {
  return (
    <div className="app">
      <ScreenShell dark>
        <div className="hero">
          <span className="eyebrow">Usta Yolu</span>
          <h1>
            Yakında
            <br />
            buradayız.
          </h1>
          <p>Operatörler için güvenli kararları deneyimleten dijital simülasyon hazırlanıyor.</p>
          <Link className="button primary back-link" style={{ marginTop: 24 }} to="/demo">
            Demoyu aç
          </Link>
        </div>
      </ScreenShell>
    </div>
  )
}
