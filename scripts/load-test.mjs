import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline/promises'
import { stdin as input, stdout as output } from 'node:process'

const ROOT = process.cwd()
const args = process.argv.slice(2)

function getArg(name, fallback = '') {
  const pref = `--${name}=`
  const hit = args.find((a) => a.startsWith(pref))
  if (hit) return hit.slice(pref.length)
  const idx = args.indexOf(`--${name}`)
  if (idx !== -1 && args[idx + 1] && !args[idx + 1].startsWith('--')) return args[idx + 1]
  return fallback
}

const isLocal = args.includes('--local')
const durationSec = Math.max(1, Number(getArg('duration', '30')) || 30)
const vus = Math.max(1, Number(getArg('vus', '100')) || 100)
const mentorVus = Math.max(1, Number(getArg('mentors', '20')) || 20)
const confirmFlag = getArg('confirm', '')
const targetUrl = (getArg('url', '') || process.env.SUPABASE_URL || '').replace(/\/+$/, '')
const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || ''

if (!isLocal && !targetUrl) {
  console.error('❌ Kullanım:')
  console.error('  Canlı: node scripts/load-test.mjs --url=https://<proje>.supabase.co')
  console.error('  Yerel: node scripts/load-test.mjs --local --duration=5')
  process.exit(1)
}

const displayTarget = isLocal ? 'YEREL SİMÜLASYON (bellek içi Edge handler + store)' : targetUrl
console.log(`\nHedef: ${displayTarget}`)
console.log(`Senaryo 1: ${vus} eşzamanlı kullanıcı, ${durationSec} sn`)
console.log(`Senaryo 2: ${mentorVus} eşzamanlı mentor onayı\n`)

if (confirmFlag !== 'EVET') {
  if (!input.isTTY) {
    console.error('❌ Onay verilmedi (--confirm=EVET veya etkileşimli EVET girişi gerekir).')
    process.exit(1)
  }
  const rl = readline.createInterface({ input, output })
  const answer = (await rl.question('UYARI: Yalnızca kendi projenizde çalıştırın. Devam etmek için EVET yazın: ')).trim()
  rl.close()
  if (answer !== 'EVET') {
    console.log('İptal edildi.')
    process.exit(0)
  }
}

const VALID_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
function randomCode() {
  const bytes = crypto.randomBytes(8)
  return Array.from(bytes, (b) => VALID_ALPHABET[b % VALID_ALPHABET.length]).join('')
}

let callTeamCount
let callLogEvent
let callCreateApproval
let callMentorApprove
let resetApprovalsForMentorTest
let mentorPinForTest = '5678'

if (isLocal) {
  const validCards = new Set(
    JSON.parse(fs.readFileSync(path.join(ROOT, 'supabase/functions/_shared/valid_cards.json'), 'utf8')),
  )
  const { createLogEventHandler } = await import('../supabase/functions/log-event/handler.ts')
  const { createHandler, sha256Hex } = await import('../supabase/functions/mentor-approve/handler.ts')

  const salt = '0123456789abcdef0123456789abcdef'
  const pinHash = `${salt}:${await sha256Hex(`${salt}${mentorPinForTest}`)}`

  const rateLimits = new Map()
  const eventsByIdem = new Set()
  const completions = new Set()
  const approvals = new Map()
  const mentorFailures = []

  const logEventHandler = createLogEventHandler({
    env: { ipSalt: 'local-load-test-ip-salt-123456', allowedOrigins: ['http://localhost:4173'] },
    validCards,
    now: () => Date.now(),
    async incrementRateLimit(key, winIso, delta, limit) {
      const k = `${key}|${winIso}`
      const next = (rateLimits.get(k) ?? 0) + Math.max(delta, 1)
      rateLimits.set(k, next)
      return { allowed: next <= limit, currentCount: next }
    },
    async insertEvents(_deviceId, events) {
      let inserted = 0
      for (const ev of events) {
        if (!eventsByIdem.has(ev.idempotency_key)) {
          eventsByIdem.add(ev.idempotency_key)
          inserted += 1
        }
      }
      return inserted
    },
    async recordCompletion(deviceId, scenario) {
      const k = `${deviceId}|${scenario}`
      if (completions.has(k)) return false
      completions.add(k)
      return true
    },
    log: () => undefined,
  })

  const mentorHandler = createHandler({
    env: { pinHash, ipSalt: 'local-load-test-ip-salt-123456', allowedOrigins: ['http://localhost:4173'] },
    now: () => Date.now(),
    listRecentFailures: async () => mentorFailures,
    recordFailure: async (deviceId, ipHash) => { mentorFailures.push({ deviceId, ipHash, at: Date.now() }) },
    clearFailures: async () => { mentorFailures.length = 0 },
    async approveCode(code, _checklist, commit) {
      const row = approvals.get(code)
      if (!row || row.status !== 'bekliyor' || row.expiresAt <= Date.now()) return false
      if (!commit) return false
      row.status = 'onaylandi'
      return true
    },
    notifyApproved: async () => undefined,
  })

  callTeamCount = async () => {
    const t0 = performance.now()
    const count = completions.size
    return { status: 200, latencyMs: performance.now() - t0, ok: count >= 0 }
  }

  callLogEvent = async (deviceId, idx) => {
    const t0 = performance.now()
    const res = await logEventHandler(
      new Request('http://localhost/functions/v1/log-event', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          // Gerçekçi çoklu kullanıcı IP dağılımı
          'x-forwarded-for': `10.0.0.${(idx % 50) + 1}`,
        },
        body: JSON.stringify({
          device_id: deviceId,
          events: [{ kart_id: 'kritik-01', tip: 'dogru', ts: Date.now(), idempotency_key: crypto.randomUUID() }],
        }),
      }),
    )
    return { status: res.status, latencyMs: performance.now() - t0, ok: res.ok || res.status === 429 }
  }

  callCreateApproval = async (deviceId) => {
    const t0 = performance.now()
    const code = randomCode()
    approvals.set(code, { deviceId, status: 'bekliyor', expiresAt: Date.now() + 15 * 60 * 1000 })
    return { status: 201, latencyMs: performance.now() - t0, ok: true, code }
  }

  callMentorApprove = async (code, mentorDeviceId, idx) => {
    const t0 = performance.now()
    const res = await mentorHandler(
      new Request('http://localhost/functions/v1/mentor-approve', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': `10.1.0.${idx + 1}`,
        },
        body: JSON.stringify({
          code,
          pin: mentorPinForTest,
          mentor_device_id: mentorDeviceId,
          checklist: {
            kilit_takildi: true,
            sifir_enerji_dogrulandi: true,
            cikis_kontrolu_yapildi: true,
          },
        }),
      }),
    )
    return { status: res.status, latencyMs: performance.now() - t0, ok: res.ok }
  }

  resetApprovalsForMentorTest = async (count) => {
    const codes = []
    for (let i = 0; i < count; i += 1) {
      const code = randomCode()
      approvals.set(code, { deviceId: crypto.randomUUID(), status: 'bekliyor', expiresAt: Date.now() + 15 * 60 * 1000 })
      codes.push(code)
    }
    return codes
  }
} else {
  const mentorPinEnv = process.env.MENTOR_TEST_PIN || ''
  const headers = { 'Content-Type': 'application/json' }
  if (anonKey) {
    headers.apikey = anonKey
    headers.Authorization = `Bearer ${anonKey}`
  }

  callTeamCount = async () => {
    const t0 = performance.now()
    const res = await fetch(`${targetUrl}/rest/v1/rpc/get_team_count`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ scenario: 'genel' }),
    })
    return { status: res.status, latencyMs: performance.now() - t0, ok: res.ok }
  }

  callLogEvent = async (deviceId) => {
    const t0 = performance.now()
    const res = await fetch(`${targetUrl}/functions/v1/log-event`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        device_id: deviceId,
        events: [{ kart_id: 'kritik-01', tip: 'dogru', ts: Date.now(), idempotency_key: crypto.randomUUID() }],
      }),
    })
    return { status: res.status, latencyMs: performance.now() - t0, ok: res.ok || res.status === 429 }
  }

  callCreateApproval = async (deviceId) => {
    const t0 = performance.now()
    const code = randomCode()
    const res = await fetch(`${targetUrl}/rest/v1/approvals`, {
      method: 'POST',
      headers: { ...headers, Prefer: 'return=minimal' },
      body: JSON.stringify({ code, device_id: deviceId }),
    })
    return { status: res.status, latencyMs: performance.now() - t0, ok: res.ok, code }
  }

  callMentorApprove = async (code, mentorDeviceId) => {
    const t0 = performance.now()
    if (!mentorPinEnv) {
      return { status: 0, latencyMs: performance.now() - t0, ok: false }
    }
    const res = await fetch(`${targetUrl}/functions/v1/mentor-approve`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        code,
        pin: mentorPinEnv,
        mentor_device_id: mentorDeviceId,
        checklist: {
          kilit_takildi: true,
          sifir_enerji_dogrulandi: true,
          cikis_kontrolu_yapildi: true,
        },
      }),
    })
    return { status: res.status, latencyMs: performance.now() - t0, ok: res.ok }
  }

  resetApprovalsForMentorTest = async (count) => {
    const created = []
    for (let i = 0; i < count; i += 1) {
      const res = await callCreateApproval(crypto.randomUUID())
      if (res.ok) created.push(res.code)
    }
    return created
  }
}

function percentile(values, p) {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)
  return Number(sorted[index].toFixed(2))
}

// ---------- Senaryo 1 ----------
const latencies = []
let totalReqs = 0
let rateLimited429 = 0
let errorsNon429 = 0
const endAt = Date.now() + durationSec * 1000

await Promise.all(
  Array.from({ length: vus }, async (_, workerIdx) => {
    const deviceId = crypto.randomUUID()
    let step = 0
    while (Date.now() < endAt) {
      const mod = step % 3
      step += 1
      let r
      try {
        if (mod === 0) r = await callTeamCount()
        else if (mod === 1) r = await callLogEvent(deviceId, workerIdx)
        else r = await callCreateApproval(deviceId)
      } catch {
        r = { status: 0, latencyMs: 0, ok: false }
      }
      totalReqs += 1
      latencies.push(r.latencyMs)
      if (r.status === 429) rateLimited429 += 1
      else if (!r.ok) errorsNon429 += 1
      await new Promise((resolve) => setTimeout(resolve, isLocal ? 20 : 120))
    }
  }),
)

const errPct = totalReqs > 0 ? Number(((errorsNon429 * 100) / totalReqs).toFixed(2)) : 0
const rate429Pct = totalReqs > 0 ? Number(((rateLimited429 * 100) / totalReqs).toFixed(2)) : 0
const p50 = percentile(latencies, 50)
const p95 = percentile(latencies, 95)

// ---------- Senaryo 2 ----------
const mentorCodes = await resetApprovalsForMentorTest(mentorVus)
const mentorLatencies = []
let mentorOk = 0
let mentorErrors = 0

await Promise.all(
  mentorCodes.map(async (code, idx) => {
    const r = await callMentorApprove(code, crypto.randomUUID(), idx)
    mentorLatencies.push(r.latencyMs)
    if (r.ok) mentorOk += 1
    else mentorErrors += 1
  }),
)

const mentorP95 = percentile(mentorLatencies, 95)
const s1Passed = errPct < 1 && p95 < 1000
const s2Passed = mentorCodes.length > 0 && mentorErrors === 0 && mentorP95 < 1000

const report = `# Yük Testi Sonucu

- **Tarih:** ${new Date().toISOString()}
- **Ortam:** ${displayTarget}
- **Eşikler:** Hata (429 hariç) < %1 · p95 gecikme < 1000 ms

## Senaryo 1 — ${vus} eşzamanlı sanal kullanıcı (${durationSec} sn)

| Ölçüm | Değer | Durum |
| --- | --- | --- |
| Toplam istek | ${totalReqs} | — |
| Hata oranı (429 hariç) | %${errPct} (${errorsNon429} hata) | ${errPct < 1 ? 'GEÇTİ' : 'KALDI'} |
| 429 oranı | %${rate429Pct} (${rateLimited429} istek) | — |
| p50 gecikme | ${p50} ms | — |
| p95 gecikme | ${p95} ms | ${p95 < 1000 ? 'GEÇTİ' : 'KALDI'} |

## Senaryo 2 — ${mentorVus} eşzamanlı mentor onayı

| Ölçüm | Değer | Durum |
| --- | --- | --- |
| Başarılı onay | ${mentorOk}/${mentorCodes.length} | ${mentorErrors === 0 ? 'GEÇTİ' : 'KALDI'} |
| p95 gecikme | ${mentorP95} ms | ${mentorP95 < 1000 ? 'GEÇTİ' : 'KALDI'} |

## Genel Sonuç

${s1Passed && s2Passed ? '**GEÇTİ:** Tüm yük testi eşikleri sağlandı.' : '**KALDI:** En az bir eşik sağlanamadı.'}
`

const reportPath = path.join(ROOT, 'docs/YUK-TESTI-SONUCU.md')
fs.writeFileSync(reportPath, report, 'utf8')
console.log(report)
console.log(`Rapor yazıldı -> docs/YUK-TESTI-SONUCU.md`)

if (!s1Passed || !s2Passed) {
  process.exit(1)
}
