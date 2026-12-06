import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const LIVE_URL = process.env.LOG_EVENT_URL?.trim() || ''
const API_KEY = process.env.SUPABASE_ANON_KEY?.trim() || ''

const validCards = new Set(
  JSON.parse(fs.readFileSync(path.join(ROOT, 'supabase/functions/_shared/valid_cards.json'), 'utf8')),
)

let dispatch
let inspectStore = null

if (LIVE_URL) {
  console.log(`→ Canlı Edge Function testi: ${LIVE_URL}`)
  dispatch = async (bodyStr, headers = {}) => {
    const reqHeaders = { 'Content-Type': 'application/json', ...headers }
    if (API_KEY) reqHeaders.apikey = API_KEY
    return fetch(LIVE_URL, { method: 'POST', headers: reqHeaders, body: bodyStr })
  }
} else {
  console.log('→ Yerel handler testi (LOG_EVENT_URL verilmedi, bellek içi store ile çalışıyor)')
  const { createLogEventHandler } = await import('../supabase/functions/log-event/handler.ts')

  const rateLimits = new Map()
  const eventsByIdem = new Map()
  const lastByDeviceCard = new Map()
  const completions = new Set()
  const logs = []

  const handler = createLogEventHandler({
    env: {
      ipSalt: 'test-ip-salt-uzun-yeterli-123456',
      allowedOrigins: ['https://usta-yolu.example'],
    },
    validCards,
    now: () => Date.now(),
    async incrementRateLimit(key, windowStartIso, delta, limit) {
      const composite = `${key}|${windowStartIso}`
      const next = (rateLimits.get(composite) ?? 0) + Math.max(delta, 1)
      rateLimits.set(composite, next)
      return { allowed: next <= limit, currentCount: next }
    },
    async insertEvents(deviceId, events) {
      let inserted = 0
      const now = Date.now()
      for (const ev of events) {
        if (eventsByIdem.has(ev.idempotency_key)) continue
        const dcKey = `${deviceId}|${ev.kart_id}`
        const prev = lastByDeviceCard.get(dcKey)
        if (prev !== undefined && now - prev < 2000) continue
        lastByDeviceCard.set(dcKey, now)
        eventsByIdem.set(ev.idempotency_key, { deviceId, ...ev })
        inserted += 1
      }
      return inserted
    },
    async recordCompletion(deviceId, scenario) {
      const key = `${deviceId}|${scenario}`
      if (completions.has(key)) return false
      completions.add(key)
      return true
    },
    log: (entry) => logs.push(entry),
  })

  dispatch = async (bodyStr, headers = {}) => {
    const req = new Request('http://localhost:54321/functions/v1/log-event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.10', ...headers },
      body: bodyStr,
    })
    return handler(req)
  }

  inspectStore = () => ({ eventsByIdem, completions, logs })
}

// 1) Geçersiz kart_id -> 400
{
  const deviceId = crypto.randomUUID()
  const res = await dispatch(
    JSON.stringify({
      device_id: deviceId,
      events: [{ kart_id: 'gecersiz-kart-999', tip: 'dogru', ts: Date.now(), idempotency_key: crypto.randomUUID() }],
    }),
  )
  assert.equal(res.status, 400, `Geçersiz kart_id 400 dönmeli, dönen: ${res.status}`)
  console.log('✓ 1. Geçersiz kart_id reddedildi (400)')
}

// 2) 1 MB gövde -> 413
{
  const bigBody = JSON.stringify({ device_id: crypto.randomUUID(), pad: 'a'.repeat(1024 * 1024) })
  const res = await dispatch(bigBody)
  assert.equal(res.status, 413, `1 MB gövde 413 dönmeli, dönen: ${res.status}`)
  console.log('✓ 2. 1 MB gövde reddedildi (413)')
}

// 3) Tekrar idempotency_key -> tek kayıt
{
  const deviceId = crypto.randomUUID()
  const idem = crypto.randomUUID()
  const payload = JSON.stringify({
    device_id: deviceId,
    events: [{ kart_id: 'kritik-01', tip: 'dogru', ts: Date.now(), idempotency_key: idem }],
  })
  const r1 = await dispatch(payload)
  const j1 = await r1.json()
  assert.equal(r1.status, 200, `İlk istek 200 dönmeli, dönen: ${r1.status}`)
  assert.equal(j1.accepted, 1, `İlk istekte 1 kayıt yazılmalı, dönen: ${j1.accepted}`)

  const r2 = await dispatch(payload)
  const j2 = await r2.json()
  assert.equal(r2.status, 200, `Tekrar istek 200 dönmeli, dönen: ${r2.status}`)
  assert.equal(j2.accepted, 0, `Tekrar idempotency_key ek kayıt oluşturmamalı, dönen: ${j2.accepted}`)
  console.log('✓ 3. Tekrar idempotency_key tek kayıt oluşturdu')
}

// 4) 100 hızlı olay -> 429 beklenir (cihaz dakikada max 30)
{
  const deviceId = crypto.randomUUID()
  let okCount = 0
  let rateLimitedCount = 0
  let retryAfterSeen = false
  const validList = Array.from(validCards)

  for (let batch = 0; batch < 10; batch += 1) {
    const events = Array.from({ length: 10 }, (_, idx) => ({
      kart_id: validList[(batch * 10 + idx) % validList.length],
      tip: 'dogru',
      ts: Date.now(),
      idempotency_key: crypto.randomUUID(),
    }))
    const res = await dispatch(JSON.stringify({ device_id: deviceId, events }))
    if (res.status === 200) okCount += 1
    if (res.status === 429) {
      rateLimitedCount += 1
      if (Number(res.headers.get('retry-after')) > 0) retryAfterSeen = true
    }
  }

  assert.ok(okCount > 0, 'İlk istekler başarılı olmalı')
  assert.ok(rateLimitedCount > 0, `100 hızlı olayda 429 bekleniyordu (ok=${okCount}, 429=${rateLimitedCount})`)
  assert.ok(retryAfterSeen, '429 yanıtında Retry-After başlığı olmalı')
  console.log(`✓ 4. 100 hızlı olayda hız sınırı tetiklendi (200: ${okCount}, 429: ${rateLimitedCount})`)
}

// 5) Tekrar tamamlama tek sayılır & yapılandırılmış loglarda kişisel veri yok
{
  const deviceId = crypto.randomUUID()
  const body = JSON.stringify({ device_id: deviceId, completions: ['kritik'] })
  const r1 = await dispatch(body)
  const j1 = await r1.json()
  const r2 = await dispatch(body)
  const j2 = await r2.json()
  assert.equal(r1.status, 200)
  assert.equal(r2.status, 200)
  assert.equal(j1.completed, 1)
  assert.equal(j2.completed, 0)
  console.log('✓ 5. Tekrarlanan tamamlama tek sayıldı')

  if (inspectStore) {
    const { logs } = inspectStore()
    assert.ok(logs.length > 0, 'Reddedilen istekler JSON log üretmeli')
    for (const entry of logs) {
      const text = JSON.stringify(entry)
      assert.ok(!text.includes('203.0.113.10'), 'Logda ham IP olmamalı')
      assert.ok(typeof entry.kod === 'number' && typeof entry.neden === 'string')
    }
    console.log(`✓ 6. Yapılandırılmış JSON loglar doğrulandı (${logs.length} red kaydı, kişisel veri yok)`)
  }
}

console.log('✓ Tüm spam ve doğrulama testleri geçti.')
