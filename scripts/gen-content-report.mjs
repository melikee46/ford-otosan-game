import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const CRITICAL_PATH = path.join(ROOT, 'src/content/critical.json')
const GENERAL_PATH = path.join(ROOT, 'src/content/general.json')
const LEVELS_PATH = path.join(ROOT, 'src/content/seviyeler.json')
const SURUM_MD_PATH = path.join(ROOT, 'src/content/SURUM.md')
const VERSION_JSON_PATH = path.join(ROOT, 'src/content/version.json')

const critical = JSON.parse(fs.readFileSync(CRITICAL_PATH, 'utf8'))
const general = JSON.parse(fs.readFileSync(GENERAL_PATH, 'utf8'))
const levels = JSON.parse(fs.readFileSync(LEVELS_PATH, 'utf8'))

const levelCards = []
for (const lvl of levels.seviyeler ?? []) {
  for (const c of lvl.kartlar ?? []) levelCards.push(c)
  for (const v of lvl.varyantlar ?? []) {
    for (const c of v.kartlar ?? []) levelCards.push(c)
  }
}

const mapItem = (c) => ({
  id: c.id,
  baslik: c.baslik,
  taslak: Boolean(c.taslak),
  surum: c.surum ?? 'v0.1',
  onaylayan: c.onaylayan ?? 'bekliyor',
  onay_tarihi: c.onay_tarihi ?? null,
})

const items = [...critical.map(mapItem), ...levelCards.map(mapItem), mapItem(general)]

const toplamKart = items.length
const taslakSayisi = items.filter((i) => i.taslak).length
const onayliSayisi = toplamKart - taslakSayisi
const surum = items[0]?.surum ?? 'v0.1'
const onaylayanlar = Array.from(new Set(items.map((i) => i.onaylayan)))

const mtimeMs = Math.max(
  fs.statSync(CRITICAL_PATH).mtimeMs,
  fs.statSync(GENERAL_PATH).mtimeMs,
  fs.statSync(LEVELS_PATH).mtimeMs,
)
const sonDegisiklik = new Date(mtimeMs).toISOString().slice(0, 10)

const summary = {
  surum,
  toplamKart,
  taslakSayisi,
  onayliSayisi,
  onaylayanlar,
  sonDegisiklik,
}

fs.writeFileSync(VERSION_JSON_PATH, `${JSON.stringify(summary, null, 2)}\n`, 'utf8')

const rows = items
  .map(
    (item) =>
      `| \`${item.id}\` | ${item.baslik} | ${item.taslak ? 'Taslak' : 'Onaylı'} | ${item.surum} | ${item.onaylayan} | ${item.onay_tarihi ?? '—'} |`,
  )
  .join('\n')

const md = `# Usta Yolu — İçerik Sürüm Raporu

> Bu dosya \`scripts/gen-content-report.mjs\` ile otomatik üretilir.

- **İçerik sürümü:** \`${surum}\`
- **Toplam kart / senaryo:** ${toplamKart}
- **Taslak / Onaylı:** ${taslakSayisi}/${toplamKart} taslak · ${onayliSayisi}/${toplamKart} onaylı
- **Onaylayan(lar):** ${onaylayanlar.join(', ')}
- **Son değişiklik:** ${sonDegisiklik}

## Kart Listesi

| ID | Başlık | Durum | Sürüm | Onaylayan | Onay Tarihi |
| --- | --- | --- | --- | --- | --- |
${rows}
`

fs.writeFileSync(SURUM_MD_PATH, md, 'utf8')
console.log(`✓ İçerik raporu üretildi -> src/content/SURUM.md (${surum}, ${taslakSayisi}/${toplamKart} taslak)`)
