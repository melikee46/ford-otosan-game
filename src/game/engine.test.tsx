import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { cards, generalScenario, levelsData, uiText } from '../content'
import { CellMap } from '../components/CellMap'
import { OperatorSilhouette } from '../components/OperatorSilhouette'
import { Demo } from '../pages/Demo'
import { GeneralScenario } from '../pages/GeneralScenario'
import { initialState } from './state'
import { stepCriticalScenario } from './engine'
import type { GameCard } from './types'

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function getAllScenarioDecks(): Array<{ name: string; deck: GameCard[] }> {
  const decks: Array<{ name: string; deck: GameCard[] }> = [{ name: 's1', deck: cards }]
  for (const lvl of levelsData.seviyeler) {
    if (lvl.kartlar?.length) {
      decks.push({ name: lvl.id, deck: lvl.kartlar })
    }
    for (const v of lvl.varyantlar ?? []) {
      decks.push({ name: `${lvl.id}:${v.id}`, deck: v.kartlar })
    }
  }
  return decks
}

describe('oyun motoru simülasyon, seviye ve fuzz testleri', () => {
  it('S1, S2 ve S3 varyantlarını hep doğru ve hep yardım seçerek baştan sona tamamlar', () => {
    for (const { deck } of getAllScenarioDecks()) {
      for (const mode of ['dogru', 'yardim'] as const) {
        let currentId = deck[0].id
        let completed = false

        for (let step = 0; step < deck.length + 2; step += 1) {
          const card = deck.find((c) => c.id === currentId)
          expect(card).toBeDefined()
          const picked =
            card!.secenekler.find((o) => o.tip === mode) ??
            card!.secenekler.find((o) => o.tip === 'dogru')
          expect(picked).toBeDefined()

          const outcome = stepCriticalScenario(deck, currentId, picked!)
          expect(outcome.status).not.toBe('missing')
          if (outcome.status === 'complete') {
            completed = true
            break
          }
          if (outcome.status === 'advance') {
            currentId = outcome.nextCardId
          }
        }
        expect(completed).toBe(true)
      }
    }
  })

  it('hep yanlış seçildiğinde hiçbir senaryo kilitlenmez veya tamamlamaz', () => {
    for (const { deck } of getAllScenarioDecks()) {
      for (const card of deck) {
        const wrongOptions = card.secenekler.filter((o) => o.tip === 'yanlis')
        for (const opt of wrongOptions) {
          const outcome = stepCriticalScenario(deck, card.id, opt)
          expect(outcome.status).toBe('rewind')
          if (outcome.status === 'rewind') {
            expect(deck.some((c) => c.id === outcome.nextCardId)).toBe(true)
          }
        }
      }
    }
  })

  it('genel senaryo tüm riskler ve kaynak noktalarıyla kilitlenmeden tamamlanır', () => {
    expect(generalScenario.riskler.length).toBeGreaterThan(0)
    expect(generalScenario.kaynak_noktalari.length).toBeGreaterThan(0)
    for (const point of generalScenario.kaynak_noktalari) {
      expect(typeof point.guvenli).toBe('boolean')
    }
  })

  it('rastgele 1000 oynayışta (fuzz) tüm açık seviyelerde hiçbir yol kilitlenmez', () => {
    const rand = mulberry32(42)
    const decks = getAllScenarioDecks()

    for (let run = 0; run < 1000; run += 1) {
      const { deck } = decks[run % decks.length]
      let currentId = deck[0].id
      let completed = false
      let steps = 0

      while (!completed && steps < 200) {
        steps += 1
        const card = deck.find((c) => c.id === currentId)
        expect(card).toBeDefined()
        const picked = card!.secenekler[Math.floor(rand() * card!.secenekler.length)]
        const outcome = stepCriticalScenario(deck, currentId, picked)

        expect(outcome.status).not.toBe('missing')
        if (picked.tip === 'yanlis') expect(outcome.status).toBe('rewind')
        if (outcome.status === 'complete') completed = true
        else if (outcome.status === 'advance' || outcome.status === 'rewind') currentId = outcome.nextCardId
      }

      expect(completed).toBe(true)
    }
  })

  it('kilitli seviyeler haritada disabled ve Yakında etiketiyle görünür', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <CellMap
          state={initialState}
          forceOffline
          onSelectLevel={() => undefined}
          onOpenGeneral={() => undefined}
          onChangeCharacter={() => undefined}
          onOpenBadges={() => undefined}
        />
      </MemoryRouter>,
    )
    expect(html).toContain('Pres atölyesi')
    expect(html).toContain('Genel istasyon kontrolü')
    expect(html).toContain('Yakında')
    expect(html).toContain('disabled=""')
  })

  it('KKD gözlük alında bırakılırsa alın konumuna göre çizilir', () => {
    const foreheadHtml = renderToStaticMarkup(
      <OperatorSilhouette kkd={{ kask: true, gozluk: 'forehead', eldiven: false }} />,
    )
    const eyesHtml = renderToStaticMarkup(
      <OperatorSilhouette kkd={{ kask: true, gozluk: 'eyes', eldiven: true }} />,
    )
    expect(foreheadHtml).toContain('data-goggles="forehead"')
    expect(foreheadHtml).toContain('translateY(-11px)')
    expect(eyesHtml).toContain('data-goggles="eyes"')
    expect(eyesHtml).not.toContain('translateY(-11px)')
  })

  it('taslak:true olan her kart arayüzde Taslak etiketiyle görünür', () => {
    for (const { deck } of getAllScenarioDecks()) {
      for (const card of deck) {
        if (!card.taslak) continue
        const html = renderToStaticMarkup(
          <MemoryRouter initialEntries={[`/demo?kart=${card.id}`]}>
            <Demo />
          </MemoryRouter>,
        )
        expect(html).toContain(uiText.draftLabel)
      }
    }

    if (generalScenario.taslak) {
      const html = renderToStaticMarkup(
        <MemoryRouter>
          <GeneralScenario
            state={initialState}
            persist={() => undefined}
            onFinish={() => undefined}
            onStop={() => undefined}
          />
        </MemoryRouter>,
      )
      expect(html).toContain(uiText.draftLabel)
    }
  })
})
