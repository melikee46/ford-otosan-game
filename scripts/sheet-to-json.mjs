import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const inputArg = process.argv[2]
const outputArg = process.argv[3] || 'src/content/critical.json'

if (!inputArg) {
  console.error('Kullanım: node scripts/sheet-to-json.mjs <indirilen.csv> [hedef.json]')
  process.exit(1)
}

const inputPath = path.resolve(ROOT, inputArg)
const outputPath = path.resolve(ROOT, outputArg)

if (!fs.existsSync(inputPath)) {
  console.error(`❌ CSV dosyası bulunamadı: ${inputPath}`)
  process.exit(1)
}

/** RFC 4180 uyumlu basit CSV ayrıştırıcı (tırnak içi virgül ve yeni satırları destekler). */
function parseCsv(text) {
  const clean = text.replace(/^\uFEFF/, '')
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i]
    const next = clean[i + 1]
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"'
        i += 1
      } else if (ch === '"') {
        inQuotes = false
      } else {
        field += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field.trim())
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i += 1
      row.push(field.trim())
      if (row.some((cell) => cell.length > 0)) rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim())
    if (row.some((cell) => cell.length > 0)) rows.push(row)
  }
  return rows
}

const rows = parseCsv(fs.readFileSync(inputPath, 'utf8'))
if (rows.length < 2) {
  console.error('❌ CSV dosyasında başlık ve en az 1 içerik satırı olmalı.')
  process.exit(1)
}

const headers = rows[0].map((h) => h.toLowerCase().trim())
const requiredCols = [
  'adim_no',
  'tur',
  'metin',
  'dogru_secim',
  'yanlis_secimin_sonucu',
  'neden_onemli',
  'durma_kosulu',
  'onaylayan',
  'surum',
]
for (const col of requiredCols) {
  if (!headers.includes(col)) {
    console.error(`❌ Eksik sütun: "${col}". Beklenen sütunlar: ${requiredCols.join(', ')}`)
    process.exit(1)
  }
}

const idx = Object.fromEntries(headers.map((h, i) => [h, i]))
const illustrations = ['alarm', 'stop', 'lock', 'energy', 'ppe', 'exit', 'handoff']

const dataRows = rows.slice(1)
const cards = dataRows.map((cells, i) => {
  const num = String(cells[idx.adim_no] || i + 1).padStart(2, '0')
  const id = `kritik-${num}`
  const nextId =
    i === dataRows.length - 1
      ? 'tamamlandi'
      : `kritik-${String(dataRows[i + 1][idx.adim_no] || i + 2).padStart(2, '0')}`
  const onaylayan = cells[idx.onaylayan] || 'bekliyor'
  const taslak = onaylayan.toLocaleLowerCase('tr-TR') === 'bekliyor'

  return {
    id,
    tur: cells[idx.tur] || 'kontrol',
    baslik: cells[idx.baslik] || `Adım ${num}`,
    durum: cells[idx.metin],
    illustration: illustrations[i % illustrations.length],
    secenekler: [
      {
        metin: cells[idx.dogru_secim],
        tip: 'dogru',
        sonuc: 'Doğru adım. Bir sonraki kontrole geçebilirsin.',
        sonraki_id: nextId,
      },
      {
        metin: cells[idx.yanlis_secim] || 'Adımı atlayıp devam ederim',
        tip: 'yanlis',
        sonuc: cells[idx.yanlis_secimin_sonucu],
        sonraki_id: id,
      },
      {
        metin: 'Emin değilim, Takım Lideri ile doğrularım',
        tip: 'yardim',
        sonuc: 'Emin olmadığın yerde durup sormak en güvenli karardır.',
        sonraki_id: nextId,
      },
    ],
    neden_onemli: cells[idx.neden_onemli],
    durma_kosulu: cells[idx.durma_kosulu],
    usta_notu: cells[idx.usta_notu] || cells[idx.neden_onemli],
    taslak,
    surum: cells[idx.surum] || 'v0.1',
    onaylayan,
  }
})

fs.writeFileSync(outputPath, `${JSON.stringify(cards, null, 2)}\n`, 'utf8')
console.log(`✓ ${cards.length} kart dönüştürüldü -> ${path.relative(ROOT, outputPath)}`)

console.log('→ İçerik doğrulama otomatik çalıştırılıyor...')
execFileSync('node', ['scripts/verify-content.mjs', '--file', outputPath], {
  cwd: ROOT,
  stdio: 'inherit',
})
