import fs from 'node:fs'
import path from 'node:path'
import {
  COMPLETION_TARGET,
  criticalCardsSchema,
  generalScenarioSchema,
  levelsDataSchema,
} from '../src/content/schema.ts'

const ROOT = process.cwd()
const C = {
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
}

const errors = []
const warnings = []

const customCriticalArgIdx = process.argv.indexOf('--file')
const criticalPath =
  customCriticalArgIdx !== -1 && process.argv[customCriticalArgIdx + 1]
    ? path.resolve(ROOT, process.argv[customCriticalArgIdx + 1])
    : path.join(ROOT, 'src/content/critical.json')
const generalPath = path.join(ROOT, 'src/content/general.json')
const levelsPath = path.join(ROOT, 'src/content/seviyeler.json')
const forbiddenPath = path.join(ROOT, 'scripts/yasakli.json')

function readJson(filePath, label) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'))
  } catch (err) {
    errors.push(`${label}: JSON okunamadı (${err.message})`)
    return null
  }
}

function verifyCardGraph(cards, label, { checkSafetyConcepts = false } = {}) {
  const byId = new Map()

  for (const card of cards) {
    if (byId.has(card.id)) {
      errors.push(`[${label}:${card.id}] Yinelenen kart id bulundu.`)
    } else {
      byId.set(card.id, card)
    }

    for (const field of ['baslik', 'durum', 'neden_onemli', 'usta_notu']) {
      if (typeof card[field] === 'string' && card[field].length > 280) {
        warnings.push(`[${label}:${card.id}] "${field}" alanı 280 karakterden uzun (${card[field].length}).`)
      }
    }
    for (const opt of card.secenekler) {
      if (opt.metin.length > 280) {
        warnings.push(`[${label}:${card.id}] Seçenek metni 280 karakterden uzun (${opt.metin.length}).`)
      }
    }
  }

  for (const card of cards) {
    for (const opt of card.secenekler) {
      if (opt.sonraki_id !== COMPLETION_TARGET && !byId.has(opt.sonraki_id)) {
        errors.push(`[${label}:${card.id}] Geçersiz sonraki_id: "${opt.sonraki_id}" bulunamadı.`)
      }
      if (opt.tip === 'yanlis') {
        if (opt.sonraki_id === COMPLETION_TARGET) {
          errors.push(`[${label}:${card.id}] Güvenlik hatası: 'yanlis' seçenek doğrudan "${COMPLETION_TARGET}" hedefine gidemez.`)
        } else if (!byId.has(opt.sonraki_id)) {
          errors.push(`[${label}:${card.id}] Kırmızı adım için geçerli geri dönüş kartı tanımlı değil ("${opt.sonraki_id}").`)
        }
      }
    }
  }

  // Yetim kart kontrolü
  const startId = cards[0].id
  const reachable = new Set()
  const queue = [startId]
  while (queue.length > 0) {
    const id = queue.shift()
    if (reachable.has(id)) continue
    reachable.add(id)
    const card = byId.get(id)
    if (!card) continue
    for (const opt of card.secenekler) {
      if (opt.sonraki_id !== COMPLETION_TARGET && byId.has(opt.sonraki_id) && !reachable.has(opt.sonraki_id)) {
        queue.push(opt.sonraki_id)
      }
    }
  }
  for (const card of cards) {
    if (!reachable.has(card.id)) {
      errors.push(`[${label}:${card.id}] Yetim kart: başlangıç kartından ("${startId}") ulaşılamıyor.`)
    }
  }

  // Çıkmaz yol kontrolü
  const canFinish = new Set([COMPLETION_TARGET])
  let changed = true
  while (changed) {
    changed = false
    for (const card of cards) {
      if (canFinish.has(card.id)) continue
      const leadsOut = card.secenekler.some(
        (opt) => opt.tip !== 'yanlis' && canFinish.has(opt.sonraki_id),
      )
      if (leadsOut) {
        canFinish.add(card.id)
        changed = true
      }
    }
  }
  for (const card of cards) {
    if (!canFinish.has(card.id)) {
      errors.push(`[${label}:${card.id}] Çıkmaz yol: bu karttan tamamlama ekranına ulaşılamıyor.`)
    }
  }

  // Doğru / yardım yollarında sonsuz döngü kontrolü
  const color = new Map()
  function detectProgressCycle(id, stack) {
    color.set(id, 1)
    const card = byId.get(id)
    if (card) {
      for (const opt of card.secenekler) {
        if (opt.tip === 'yanlis') continue
        const next = opt.sonraki_id
        if (next === COMPLETION_TARGET || !byId.has(next)) continue
        const state = color.get(next) ?? 0
        if (state === 1) {
          errors.push(`[${label}:${id}] Sonsuz döngü tespit edildi (${[...stack, next].join(' -> ')}).`)
        } else if (state === 0) {
          detectProgressCycle(next, [...stack, next])
        }
      }
    }
    color.set(id, 2)
  }
  for (const card of cards) {
    if ((color.get(card.id) ?? 0) === 0) {
      detectProgressCycle(card.id, [card.id])
    }
  }

  if (checkSafetyConcepts) {
    const dogruPathIds = new Set()
    const dogruQueue = [startId]
    while (dogruQueue.length > 0) {
      const id = dogruQueue.shift()
      if (dogruPathIds.has(id)) continue
      dogruPathIds.add(id)
      const card = byId.get(id)
      if (!card) continue
      for (const opt of card.secenekler) {
        if (opt.tip === 'dogru' && opt.sonraki_id !== COMPLETION_TARGET && byId.has(opt.sonraki_id)) {
          dogruQueue.push(opt.sonraki_id)
        }
      }
    }
    const dogruCorpus = Array.from(dogruPathIds)
      .map((id) => {
        const c = byId.get(id)
        return [
          c.baslik,
          c.durum,
          c.neden_onemli,
          c.durma_kosulu ?? '',
          ...c.secenekler.filter((o) => o.tip === 'dogru').map((o) => `${o.metin} ${o.sonuc}`),
        ].join(' ')
      })
      .join(' ')
      .toLocaleLowerCase('tr-TR')

    const requiredConcepts = [
      { label: 'kilitle / kilit', test: /kilit/i },
      { label: 'sıfır enerji', test: /sıfır enerji/i },
      { label: 'çıkış kontrolü', test: /çıkış kontrol/i },
    ]
    for (const concept of requiredConcepts) {
      if (!concept.test.test(dogruCorpus)) {
        errors.push(`Güvenlik tutarlılığı hatası (${label}): doğru yolda "${concept.label}" kavramı geçmiyor.`)
      }
    }
  }
}

// 1. S1 (critical.json) şema + graf doğrulaması
const rawCritical = readJson(criticalPath, path.relative(ROOT, criticalPath))
let criticalIds = new Set()
if (rawCritical !== null) {
  const parsed = criticalCardsSchema.safeParse(rawCritical)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors.push(`Şema hatası (${issue.path.join('.')}): ${issue.message}`)
    }
  } else {
    criticalIds = new Set(parsed.data.map((c) => c.id))
    verifyCardGraph(parsed.data, 's1', { checkSafetyConcepts: true })
  }
}

// 2. Genel senaryo doğrulaması
const rawGeneral = readJson(generalPath, 'src/content/general.json')
if (rawGeneral !== null) {
  const parsed = generalScenarioSchema.safeParse(rawGeneral)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors.push(`Genel senaryo şema hatası (${issue.path.join('.')}): ${issue.message}`)
    }
  } else {
    const riskIds = new Set()
    for (const r of parsed.data.riskler) {
      if (riskIds.has(r.id)) errors.push(`[genel] Yinelenen risk id: "${r.id}".`)
      riskIds.add(r.id)
    }
    const weldIds = new Set()
    for (const w of parsed.data.kaynak_noktalari) {
      if (weldIds.has(w.id)) errors.push(`[genel] Yinelenen kaynak noktası id: "${w.id}".`)
      weldIds.add(w.id)
    }
  }
}

// 3. Seviyeler (seviyeler.json: S2 kartları, S3 varyantları, kazanım hedefleri)
const rawLevels = readJson(levelsPath, 'src/content/seviyeler.json')
if (rawLevels !== null) {
  const parsed = levelsDataSchema.safeParse(rawLevels)
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      errors.push(`Seviyeler şema hatası (${issue.path.join('.')}): ${issue.message}`)
    }
  } else {
    const allCardIds = new Set(criticalIds)
    const levelIds = new Set(parsed.data.seviyeler.map((l) => l.id))

    for (const lvl of parsed.data.seviyeler) {
      if (lvl.kartlar?.length) {
        verifyCardGraph(lvl.kartlar, lvl.id)
        for (const c of lvl.kartlar) allCardIds.add(c.id)
      }
      if (lvl.varyantlar?.length) {
        for (const v of lvl.varyantlar) {
          verifyCardGraph(v.kartlar, `${lvl.id}:${v.id}`)
          for (const c of v.kartlar) allCardIds.add(c.id)
        }
      }
    }

    for (const k of parsed.data.kazanimlar) {
      if (!levelIds.has(k.seviye_id)) {
        errors.push(`[kazanim:${k.id}] Geçersiz seviye_id: "${k.seviye_id}".`)
      }
      if (!allCardIds.has(k.kart_id)) {
        errors.push(`[kazanim:${k.id}] Geçersiz kart_id: "${k.kart_id}" bulunamadı.`)
      }
    }
  }
}

// 4. Yasaklı ifade taraması (src/ ve src/content/)
const forbiddenList = readJson(forbiddenPath, 'scripts/yasakli.json') ?? []
const normalizedForbidden = forbiddenList.map((phrase) => ({
  raw: phrase,
  lower: String(phrase).toLocaleLowerCase('tr-TR'),
}))

function scanDir(dirPath) {
  if (!fs.existsSync(dirPath)) return
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name)
    if (entry.isDirectory()) {
      scanDir(full)
    } else if (entry.isFile() && /\.(ts|tsx|json|md|css|html)$/i.test(entry.name)) {
      const text = fs.readFileSync(full, 'utf8').toLocaleLowerCase('tr-TR')
      for (const item of normalizedForbidden) {
        if (item.lower && text.includes(item.lower)) {
          errors.push(`Yasaklı ifade bulundu (${path.relative(ROOT, full)}): "${item.raw}"`)
        }
      }
    }
  }
}
scanDir(path.join(ROOT, 'src'))

if (warnings.length > 0) {
  console.log(C.yellow(C.bold(`⚠ ${warnings.length} uyarı:`)))
  for (const w of warnings) console.log(C.yellow(`  - ${w}`))
}

if (errors.length > 0) {
  console.error(C.red(C.bold(`✖ İçerik doğrulama başarısız (${errors.length} hata):`)))
  for (const e of errors) console.error(C.red(`  - ${e}`))
  process.exit(1)
}

console.log(C.green(C.bold('✓ İçerik doğrulama geçti: şema, graf, güvenlik tutarlılığı ve yasaklı ifade taraması temiz.')))
