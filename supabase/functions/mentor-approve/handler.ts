// Mentor onay işleyicisi — ortamdan bağımsız (Deno ve Node test ortamında çalışır).
// Gizli değerler (PIN hash'i, IP tuzu, servis anahtarı) yalnızca sunucu ortam değişkenlerinden gelir.

export const GENERIC_ERROR = 'Geçersiz bilgi'
export const RATE_LIMIT_ERROR = 'Biraz bekleyip tekrar dene'
export const UNAVAILABLE_ERROR = 'Şu an işlenemedi'

export const MAX_BODY_BYTES = 2048
export const FAILURE_WINDOW_MS = 10 * 60 * 1000
export const LOCK_MS = 15 * 60 * 1000
export const MAX_FAILURES = 5

const CODE_REGEX = /^[2-9A-HJ-KM-NP-Z]{8}$/
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const CHECKLIST_KEYS = ['kilit_takildi', 'sifir_enerji_dogrulandi', 'cikis_kontrolu_yapildi'] as const

export type Checklist = Record<(typeof CHECKLIST_KEYS)[number], true>
export type FailureRecord = { deviceId: string; ipHash: string; at: number }

export type MentorApproveDeps = {
  env: { pinHash: string; ipSalt: string; allowedOrigins: string[] }
  now: () => number
  listRecentFailures: (deviceId: string, ipHash: string, sinceMs: number) => Promise<FailureRecord[]>
  recordFailure: (deviceId: string, ipHash: string) => Promise<void>
  clearFailures: (deviceId: string, ipHash: string) => Promise<void>
  /** commit=false iken yalnızca okuma yapar (zamanlama farkını azaltmak için) ve false döner. */
  approveCode: (code: string, checklist: Checklist, commit: boolean) => Promise<boolean>
  notifyApproved: (code: string) => Promise<void>
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Uzunluktan bağımsız, erken çıkışsız karşılaştırma. */
export function timingSafeEqualHex(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length)
  let diff = a.length ^ b.length
  for (let i = 0; i < len; i += 1) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0)
  }
  return diff === 0
}

export function parsePinHash(value: string): { salt: string; hash: string } | null {
  const match = /^([0-9a-f]{32,128}):([0-9a-f]{64})$/i.exec(value.trim())
  if (!match) return null
  return { salt: match[1].toLowerCase(), hash: match[2].toLowerCase() }
}

/** 10 dakika içinde 5 hatalı deneme olduysa 5. denemeden itibaren 15 dakika kilit. */
export function computeLockUntil(timestamps: number[]): number {
  const sorted = [...timestamps].sort((x, y) => x - y)
  let lockUntil = 0
  for (let i = MAX_FAILURES - 1; i < sorted.length; i += 1) {
    if (sorted[i] - sorted[i - (MAX_FAILURES - 1)] <= FAILURE_WINDOW_MS) {
      lockUntil = Math.max(lockUntil, sorted[i] + LOCK_MS)
    }
  }
  return lockUntil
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

type ValidInput = { code: string; pin: string; deviceId: string; checklist: Checklist }

export function validateBody(value: unknown): ValidInput | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const body = value as Record<string, unknown>
  const { code, pin, checklist, mentor_device_id: deviceId } = body
  if (typeof code !== 'string' || !CODE_REGEX.test(code)) return null
  if (typeof pin !== 'string' || pin.length < 4 || pin.length > 64) return null
  if (typeof deviceId !== 'string' || !UUID_REGEX.test(deviceId)) return null
  if (!checklist || typeof checklist !== 'object' || Array.isArray(checklist)) return null
  const entries = Object.entries(checklist as Record<string, unknown>)
  if (entries.length !== CHECKLIST_KEYS.length) return null
  for (const key of CHECKLIST_KEYS) {
    if ((checklist as Record<string, unknown>)[key] !== true) return null
  }
  return {
    code,
    pin,
    deviceId: deviceId.toLowerCase(),
    checklist: { kilit_takildi: true, sifir_enerji_dogrulandi: true, cikis_kontrolu_yapildi: true },
  }
}

function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  const ip = forwarded || req.headers.get('cf-connecting-ip') || req.headers.get('x-real-ip') || 'bilinmiyor'
  return ip.slice(0, 64)
}

function json(status: number, body: Record<string, unknown>, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  })
}

export function createHandler(deps: MentorApproveDeps) {
  return async (req: Request): Promise<Response> => {
    const origin = req.headers.get('origin')
    let cors: Record<string, string> = {}
    if (origin) {
      if (!isAllowedOrigin(origin, deps.env.allowedOrigins)) return json(403, { error: GENERIC_ERROR })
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
    if (req.method !== 'POST') return json(405, { error: GENERIC_ERROR }, cors)

    const pinHash = parsePinHash(deps.env.pinHash)
    if (!pinHash || deps.env.ipSalt.length < 16) {
      console.error('[mentor-approve] eksik veya hatalı yapılandırma (MENTOR_PIN_HASH / IP_HASH_SALT)')
      return json(500, { error: UNAVAILABLE_ERROR }, cors)
    }

    const declared = Number(req.headers.get('content-length') ?? '0')
    if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return json(413, { error: GENERIC_ERROR }, cors)

    let raw: string
    try {
      raw = await req.text()
    } catch {
      return json(400, { error: GENERIC_ERROR }, cors)
    }
    if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) return json(413, { error: GENERIC_ERROR }, cors)

    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      return json(400, { error: GENERIC_ERROR }, cors)
    }

    const input = validateBody(parsed)
    if (!input) return json(400, { error: GENERIC_ERROR }, cors)

    try {
      const ipHash = await sha256Hex(`${deps.env.ipSalt}:${clientIp(req)}`)
      const now = deps.now()
      const failures = await deps.listRecentFailures(input.deviceId, ipHash, now - FAILURE_WINDOW_MS - LOCK_MS)
      const lockUntil = Math.max(
        computeLockUntil(failures.filter((f) => f.deviceId === input.deviceId).map((f) => f.at)),
        computeLockUntil(failures.filter((f) => f.ipHash === ipHash).map((f) => f.at)),
      )
      if (lockUntil > now) {
        return json(429, { error: RATE_LIMIT_ERROR }, { ...cors, 'Retry-After': String(Math.ceil((lockUntil - now) / 1000)) })
      }

      const pinOk = timingSafeEqualHex(await sha256Hex(pinHash.salt + input.pin), pinHash.hash)
      // PIN yanlış olsa da veritabanına (salt okunur) gidilir; PIN mi kod mu yanlış, süre farkından anlaşılmasın.
      const approved = await deps.approveCode(input.code, input.checklist, pinOk)

      if (!pinOk || !approved) {
        await deps.recordFailure(input.deviceId, ipHash)
        return json(401, { error: GENERIC_ERROR }, cors)
      }

      await deps.clearFailures(input.deviceId, ipHash)
      try {
        await deps.notifyApproved(input.code)
      } catch {
        console.warn('[mentor-approve] anlık bildirim gönderilemedi; istemci yoklama ile görecek')
      }
      return json(200, { ok: true }, cors)
    } catch (error) {
      console.error('[mentor-approve] beklenmeyen hata', error instanceof Error ? error.message : 'bilinmiyor')
      return json(500, { error: UNAVAILABLE_ERROR }, cors)
    }
  }
}
