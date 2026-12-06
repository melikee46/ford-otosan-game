// Toplu olay ve tamamlama kayıt işleyicisi — Deno ve Node test ortamında çalışır.
// Kişisel veri (isim, e-posta, ham IP) saklanmaz ve loglanmaz.

export const MAX_BODY_BYTES = 16 * 1024 // 16 KB
export const MAX_EVENTS_PER_BATCH = 20
export const MAX_COMPLETIONS_PER_BATCH = 2
export const TS_TOLERANCE_MS = 10 * 60 * 1000 // ±10 dk
export const DEDUPE_WINDOW_MS = 2000 // 2 sn

export const DEVICE_MIN_LIMIT = 30
export const DEVICE_HOUR_LIMIT = 300
export const IP_MIN_LIMIT = 120

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const IDEM_REGEX = /^[a-zA-Z0-9_-]{8,80}$/
const VALID_TIPS = new Set(['dogru', 'yanlis', 'yardim', 'dur'])
const VALID_SCENARIOS = new Set(['genel', 'kritik'])

export type ValidEvent = {
  kart_id: string
  tip: 'dogru' | 'yanlis' | 'yardim' | 'dur'
  ts: number
  idempotency_key: string
}

export type ValidScenario = 'genel' | 'kritik'

export type LogEventDeps = {
  env: {
    ipSalt: string
    allowedOrigins: string[]
  }
  validCards: ReadonlySet<string>
  now: () => number
  incrementRateLimit: (
    key: string,
    windowStartIso: string,
    delta: number,
    limit: number,
  ) => Promise<{ allowed: boolean; currentCount: number }>
  insertEvents: (deviceId: string, events: ValidEvent[]) => Promise<number>
  recordCompletion: (deviceId: string, scenario: ValidScenario) => Promise<boolean>
  notifyCountUpdated?: () => Promise<void>
  log?: (entry: Record<string, unknown>) => void
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

export function isAllowedOrigin(origin: string, allowed: string[]): boolean {
  if (allowed.includes(origin)) return true
  try {
    const parsed = new URL(origin)
    const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
    return local && (parsed.protocol === 'http:' || parsed.protocol === 'https:')
  } catch {
    return false
  }
}

function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  const ip = forwarded || req.headers.get('cf-connecting-ip') || req.headers.get('x-real-ip') || 'bilinmiyor'
  return ip.slice(0, 64)
}

function floorWindow(nowMs: number, intervalMs: number): { iso: string; retryAfterSec: number } {
  const start = Math.floor(nowMs / intervalMs) * intervalMs
  const retryAfterSec = Math.max(1, Math.ceil((start + intervalMs - nowMs) / 1000))
  return { iso: new Date(start).toISOString(), retryAfterSec }
}

/** Aynı kart için 2 saniye içinde gelen birden fazla olayı teke indirir. */
export function dedupeBatchEvents(events: ValidEvent[]): ValidEvent[] {
  const sorted = [...events].sort((a, b) => a.ts - b.ts)
  const lastByCard = new Map<string, number>()
  const seenIdem = new Set<string>()
  const kept: ValidEvent[] = []
  for (const item of sorted) {
    if (seenIdem.has(item.idempotency_key)) continue
    seenIdem.add(item.idempotency_key)
    const prevTs = lastByCard.get(item.kart_id)
    if (prevTs !== undefined && item.ts - prevTs < DEDUPE_WINDOW_MS) {
      continue
    }
    lastByCard.set(item.kart_id, item.ts)
    kept.push(item)
  }
  return kept
}

type ValidationResult =
  | { ok: true; deviceId: string; events: ValidEvent[]; completions: ValidScenario[] }
  | { ok: false; reason: string }

export function validatePayload(
  value: unknown,
  validCards: ReadonlySet<string>,
  nowMs: number,
): ValidationResult {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, reason: 'invalid_body' }
  }
  const body = value as Record<string, unknown>
  const deviceId = body.device_id
  if (typeof deviceId !== 'string' || !UUID_REGEX.test(deviceId)) {
    return { ok: false, reason: 'invalid_device_id' }
  }

  const rawEvents = body.events
  const rawCompletions = body.completions

  const events: ValidEvent[] = []
  if (rawEvents !== undefined) {
    if (!Array.isArray(rawEvents) || rawEvents.length > MAX_EVENTS_PER_BATCH) {
      return { ok: false, reason: 'invalid_events_batch' }
    }
    for (const item of rawEvents) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return { ok: false, reason: 'invalid_event_item' }
      }
      const ev = item as Record<string, unknown>
      if (typeof ev.kart_id !== 'string' || !validCards.has(ev.kart_id)) {
        return { ok: false, reason: 'invalid_kart_id' }
      }
      if (typeof ev.tip !== 'string' || !VALID_TIPS.has(ev.tip)) {
        return { ok: false, reason: 'invalid_tip' }
      }
      if (typeof ev.ts !== 'number' || !Number.isFinite(ev.ts) || Math.abs(nowMs - ev.ts) > TS_TOLERANCE_MS) {
        return { ok: false, reason: 'invalid_ts' }
      }
      if (typeof ev.idempotency_key !== 'string' || !IDEM_REGEX.test(ev.idempotency_key)) {
        return { ok: false, reason: 'invalid_idempotency_key' }
      }
      events.push({
        kart_id: ev.kart_id,
        tip: ev.tip as ValidEvent['tip'],
        ts: ev.ts,
        idempotency_key: ev.idempotency_key,
      })
    }
  }

  const completions: ValidScenario[] = []
  if (rawCompletions !== undefined) {
    if (!Array.isArray(rawCompletions) || rawCompletions.length > MAX_COMPLETIONS_PER_BATCH) {
      return { ok: false, reason: 'invalid_completions' }
    }
    for (const sc of rawCompletions) {
      if (typeof sc !== 'string' || !VALID_SCENARIOS.has(sc)) {
        return { ok: false, reason: 'invalid_scenario' }
      }
      if (!completions.includes(sc as ValidScenario)) {
        completions.push(sc as ValidScenario)
      }
    }
  }

  if (events.length === 0 && completions.length === 0) {
    return { ok: false, reason: 'empty_payload' }
  }

  return { ok: true, deviceId: deviceId.toLowerCase(), events, completions }
}

function json(status: number, body: Record<string, unknown>, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  })
}

export function createLogEventHandler(deps: LogEventDeps) {
  const emitLog = deps.log ?? ((entry) => console.log(JSON.stringify(entry)))

  const reject = (kod: number, neden: string, headers: Record<string, string> = {}) => {
    emitLog({ event: 'log_event_rejected', kod, neden })
    return json(kod, { ok: false, error: neden }, headers)
  }

  return async (req: Request): Promise<Response> => {
    const origin = req.headers.get('origin')
    let cors: Record<string, string> = {}
    if (origin) {
      if (!isAllowedOrigin(origin, deps.env.allowedOrigins)) {
        return reject(403, 'origin_not_allowed')
      }
      cors = {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Expose-Headers': 'Retry-After',
        'Access-Control-Max-Age': '600',
        Vary: 'Origin',
      }
    }

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (req.method !== 'POST') return reject(405, 'method_not_allowed', cors)

    if (deps.env.ipSalt.length < 16) {
      return reject(500, 'missing_ip_salt', cors)
    }

    const declared = Number(req.headers.get('content-length') ?? '0')
    if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
      return reject(413, 'payload_too_large', cors)
    }

    let raw: string
    try {
      raw = await req.text()
    } catch {
      return reject(400, 'body_read_error', cors)
    }

    if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) {
      return reject(413, 'payload_too_large', cors)
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      return reject(400, 'invalid_json', cors)
    }

    const nowMs = deps.now()
    const checked = validatePayload(parsed, deps.validCards, nowMs)
    if (!checked.ok) {
      return reject(400, checked.reason, cors)
    }

    try {
      const ipHash = await sha256Hex(`${deps.env.ipSalt}:${clientIp(req)}`)
      const delta = Math.max(checked.events.length + checked.completions.length, 1)

      const minWin = floorWindow(nowMs, 60 * 1000)
      const hourWin = floorWindow(nowMs, 60 * 60 * 1000)

      const [devMin, devHour, ipMin] = await Promise.all([
        deps.incrementRateLimit(`dev:m:${checked.deviceId}`, minWin.iso, delta, DEVICE_MIN_LIMIT),
        deps.incrementRateLimit(`dev:h:${checked.deviceId}`, hourWin.iso, delta, DEVICE_HOUR_LIMIT),
        deps.incrementRateLimit(`ip:m:${ipHash}`, minWin.iso, delta, IP_MIN_LIMIT),
      ])

      if (!devMin.allowed) {
        return reject(429, 'rate_limit_device_minute', { ...cors, 'Retry-After': String(minWin.retryAfterSec) })
      }
      if (!devHour.allowed) {
        return reject(429, 'rate_limit_device_hour', { ...cors, 'Retry-After': String(hourWin.retryAfterSec) })
      }
      if (!ipMin.allowed) {
        return reject(429, 'rate_limit_ip_minute', { ...cors, 'Retry-After': String(minWin.retryAfterSec) })
      }

      const dedupedEvents = dedupeBatchEvents(checked.events)
      const inserted = dedupedEvents.length > 0 ? await deps.insertEvents(checked.deviceId, dedupedEvents) : 0

      let completed = 0
      for (const scenario of checked.completions) {
        const recorded = await deps.recordCompletion(checked.deviceId, scenario)
        if (recorded) completed += 1
      }

      if (completed > 0 && deps.notifyCountUpdated) {
        try {
          await deps.notifyCountUpdated()
        } catch {
          // Yayın hatası kayıt yanıtını bozmaz; pano 10 sn polling yedeğiyle güncellenir.
        }
      }

      return json(200, { ok: true, accepted: inserted, completed }, cors)
    } catch {
      return reject(500, 'internal_error', cors)
    }
  }
}
