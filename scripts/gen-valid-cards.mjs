import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const CONTENT_DIR = path.join(ROOT, 'src/content')
const OUT_FILE = path.join(ROOT, 'supabase/functions/_shared/valid_cards.json')
const KART_ID_REGEX = /^[a-z0-9_-]{1,40}$/

const ids = new Set()

function addId(value) {
  if (typeof value === 'string' && KART_ID_REGEX.test(value)) {
    ids.add(value)
  }
}

for (const file of fs.readdirSync(CONTENT_DIR)) {
  if (!file.endsWith('.json')) continue
  if (file === 'characters.json' || file === 'takim.json' || file === 'ui.json' || file === 'version.json') continue

  const parsed = JSON.parse(fs.readFileSync(path.join(CONTENT_DIR, file), 'utf8'))
  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      if (item && typeof item === 'object') addId(item.id)
    }
  } else if (parsed && typeof parsed === 'object') {
    addId(parsed.id)
    if (Array.isArray(parsed.kaynak_noktalari)) {
      for (const item of parsed.kaynak_noktalari) {
        if (item && typeof item === 'object') addId(item.id)
      }
    }
    if (Array.isArray(parsed.seviyeler)) {
      for (const lvl of parsed.seviyeler) {
        if (Array.isArray(lvl.kartlar)) {
          for (const card of lvl.kartlar) addId(card?.id)
        }
        if (Array.isArray(lvl.varyantlar)) {
          for (const v of lvl.varyantlar) {
            if (Array.isArray(v.kartlar)) {
              for (const card of v.kartlar) addId(card?.id)
            }
          }
        }
      }
    }
  }
}

const sorted = Array.from(ids).sort()
if (sorted.length === 0) {
  console.error('❌ src/content/*.json içinde geçerli kart_id bulunamadı.')
  process.exit(1)
}

fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true })
fs.writeFileSync(OUT_FILE, `${JSON.stringify(sorted, null, 2)}\n`, 'utf8')
console.log(`✓ ${sorted.length} geçerli kart_id üretildi -> ${path.relative(ROOT, OUT_FILE)}`)
