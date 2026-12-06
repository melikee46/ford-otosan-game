import { Link } from 'react-router-dom'
import { cards, contentVersion, generalScenario, uiText } from '../content'
import { Badge, Card, ScreenShell } from '../components/ui'

const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.1.0'

export function formatContentVersionLine(): string {
  const { surum, taslakSayisi, toplamKart, onaylayanlar } = contentVersion
  return `${uiText.about.versionLabel}: ${surum} · ${taslakSayisi}/${toplamKart} ${uiText.about.draftRatioLabel} · ${uiText.about.approverLabel}: ${onaylayanlar.join(', ')}`
}

export function About() {
  const allItems = [
    ...cards.map((c) => ({
      id: c.id,
      baslik: c.baslik,
      taslak: c.taslak,
      surum: c.surum,
      onaylayan: c.onaylayan,
    })),
    {
      id: generalScenario.id,
      baslik: generalScenario.baslik,
      taslak: generalScenario.taslak,
      surum: generalScenario.surum,
      onaylayan: generalScenario.onaylayan,
    },
  ]

  return (
    <div className="phone-stage">
      <div className="phone">
        <ScreenShell>
          <header className="topbar">
            <span className="wordmark">{uiText.brand}</span>
            <Badge>{contentVersion.surum}</Badge>
          </header>
          <span className="eyebrow">{uiText.about.eyebrow}</span>
          <h1 style={{ fontSize: 36, margin: '10px 0 14px' }}>{uiText.about.title}</h1>
          <p className="muted">{uiText.about.intro}</p>

          <Card>
            <p style={{ margin: '0 0 6px', fontWeight: 700 }}>
              {uiText.about.appVersionLabel}: v{APP_VERSION}
            </p>
            <p style={{ margin: '0 0 8px', fontWeight: 700 }}>{formatContentVersionLine()}</p>
            <p className="muted microcopy" style={{ margin: 0 }}>
              {uiText.about.lastUpdatedLabel}: {contentVersion.sonDegisiklik}
            </p>
            <small className="draft-label">{uiText.draftLabel}</small>
          </Card>

          <Card>
            {allItems.map((item) => (
              <div className="metric-row" key={item.id}>
                <span>
                  <strong>{item.id}</strong> · {item.baslik}
                </span>
                <Badge>{item.taslak ? 'Taslak' : 'Onaylı'}</Badge>
              </div>
            ))}
          </Card>

          <p className="safety-footer">{uiText.about.safetyNote}</p>
          <Link className="back" to="/demo">
            {uiText.about.back}
          </Link>
        </ScreenShell>
      </div>
    </div>
  )
}
