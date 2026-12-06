import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const args = process.argv.slice(2)
const runLighthouse = args.includes('--lighthouse')

const C = {
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
}

const results = []

function runStep(label, cmd, cmdArgs) {
  console.log(`\n→ ${label}...`)
  const res = spawnSync(cmd, cmdArgs, { cwd: ROOT, stdio: 'inherit', shell: false })
  const ok = res.status === 0
  results.push({ label, status: ok ? 'GECTI' : 'KALDI' })
  return ok
}

function readEnvValue(key) {
  if (process.env[key]) return process.env[key].trim()
  const envPath = path.join(ROOT, '.env')
  if (!fs.existsSync(envPath)) return ''
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq === -1) continue
    if (trimmed.slice(0, eq).trim() === key) {
      return trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '')
    }
  }
  return ''
}

function isRealSupabaseUrl(value) {
  try {
    const parsed = new URL(value)
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      !parsed.hostname.includes('proje-ref') &&
      !parsed.hostname.includes('example')
    )
  } catch {
    return false
  }
}

runStep('Gizli anahtar taraması (check:secrets)', 'npm', ['run', 'check:secrets'])
runStep('İçerik, birim testleri ve tip kontrolü (verify)', 'npm', ['run', 'verify'])
runStep('Üretim derlemesi (build)', 'npm', ['run', 'build'])

// Health uç noktası kontrolü
const explicitHealth = readEnvValue('SUPABASE_HEALTH_URL')
const supabaseUrl = readEnvValue('VITE_SUPABASE_URL') || readEnvValue('SUPABASE_URL')
const healthUrl = explicitHealth || (isRealSupabaseUrl(supabaseUrl) ? `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/health` : '')

if (!healthUrl) {
  results.push({ label: 'Supabase health uç noktası', status: 'ATLANDI (yerel mod — canlı URL yok)' })
} else {
  console.log(`\n→ Health kontrolü: ${healthUrl}`)
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 5000)
    const res = await fetch(healthUrl, { signal: controller.signal })
    clearTimeout(timer)
    const json = await res.json().catch(() => ({}))
    const ok = res.ok && json?.ok === true
    results.push({ label: `Supabase health (${healthUrl})`, status: ok ? 'GECTI' : `KALDI (HTTP ${res.status})` })
  } catch (err) {
    results.push({
      label: `Supabase health (${healthUrl})`,
      status: `KALDI (${err instanceof Error ? err.message : 'bağlantı hatası'})`,
    })
  }
}

if (runLighthouse) {
  runStep('Lighthouse mobil denetimi', 'npx', [
    '-y',
    'lighthouse',
    'http://127.0.0.1:4173/demo',
    '--only-categories=performance,accessibility',
    '--quiet',
  ])
}

console.log(`\n${C.bold('================ PREFLIGHT RAPORU ================')}`)
let hasFailure = false
for (const item of results) {
  if (item.status === 'GECTI') {
    console.log(C.green(`✓ [GEÇTİ]  ${item.label}`))
  } else if (item.status.startsWith('ATLANDI')) {
    console.log(C.yellow(`• [ATLANDI] ${item.label} — ${item.status}`))
  } else {
    hasFailure = true
    console.log(C.red(`✖ [KALDI]  ${item.label} — ${item.status}`))
  }
}
console.log(C.bold('=================================================='))

if (hasFailure) {
  console.log(C.red(C.bold('SONUÇ: DEMOYA HAZIR DEĞİL — yukarıdaki kırmızı maddeleri düzeltin.')))
  process.exit(1)
}

console.log(C.green(C.bold('SONUÇ: DEMOYA HAZIR — tüm kontroller temiz.')))
