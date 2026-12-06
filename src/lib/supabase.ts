import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { getStorageValue, setStorageValue, readStored, writeStored, removeStorageValue } from './storage'
import { createEventQueue } from './eventQueue'

const rawUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const rawKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

function clean(value: string | undefined): string {
  return value?.trim().replace(/^['"]|['"]$/g, '') || ''
}

const url = clean(rawUrl)
const key = clean(rawKey)

function validHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

export const supabaseConfigError = url && !validHttpUrl(url) ? 'VITE_SUPABASE_URL geçerli bir http/https adresi değil.' : ''
export const isLocalMode = !validHttpUrl(url) || !key
export const supabase = !isLocalMode
  ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  : null

const DEVICE_KEY = 'usta-yolu-device-id'
const MENTOR_COUNT_KEY = 'usta-yolu-mentor-approval-count'

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const APPROVAL_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
export const APPROVAL_CODE_REGEX = /^[2-9A-HJ-KM-NP-Z]{8}$/

function generateUuidV4(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID()
  }
  const bytes = new Uint8Array(16)
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256)
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function generateApprovalCode(): string {
  const bytes = new Uint32Array(8)
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * APPROVAL_ALPHABET.length)
    }
  }
  return Array.from(bytes, (value) => APPROVAL_ALPHABET[value % APPROVAL_ALPHABET.length]).join('')
}

export function normalizeApprovalCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^2-9A-HJ-KM-NP-Z]/g, '')
    .slice(0, 8)
}

const timeout = <T>(promise: PromiseLike<T>, ms = 3000) =>
  Promise.race([
    Promise.resolve(promise),
    new Promise<T>((_, reject) => window.setTimeout(() => reject(new Error('supabase-timeout')), ms)),
  ])

export function getDeviceId(): string {
  const saved = getStorageValue(DEVICE_KEY)
  if (saved && UUID_REGEX.test(saved)) return saved
  const id = generateUuidV4()
  setStorageValue(DEVICE_KEY, id)
  return id
}

async function request<T>(task: () => PromiseLike<T>, fallback: T): Promise<T> {
  if (!supabase) return fallback
  try {
    return await timeout(task())
  } catch {
    return fallback
  }
}

const eventQueue = createEventQueue({
  endpoint: !isLocalMode ? `${url.replace(/\/+$/, '')}/functions/v1/log-event` : null,
  apiKey: key,
  getDeviceId,
})

export async function flushEventQueue(): Promise<void> {
  await eventQueue.flush()
}

export async function recordEvent(kartId: string, tip: 'dogru' | 'yanlis' | 'yardim' | 'dur'): Promise<void> {
  eventQueue.enqueueEvent(kartId, tip)
}

export async function recordCompletion(scenario: 'genel' | 'kritik'): Promise<void> {
  eventQueue.enqueueCompletion(scenario)
}

export async function getTeamCount(scenario: 'genel' | 'kritik' = 'genel'): Promise<number> {
  return request(async () => {
    const { data, error } = await supabase!.rpc('get_team_count', { scenario })
    if (error) return 0
    return Number(data || 0)
  }, 0)
}

// ---------- Mentor onayı (operatör tarafı) ----------

export const APPROVAL_TTL_MS = 15 * 60 * 1000
const PENDING_APPROVAL_KEY = 'usta-yolu-pending-approval'
const pendingSchema = z.object({ code: z.string().regex(APPROVAL_CODE_REGEX), expiresAt: z.number() })
export type PendingApproval = z.infer<typeof pendingSchema>

export function loadPendingApproval(): PendingApproval | null {
  return readStored<PendingApproval | null>(PENDING_APPROVAL_KEY, pendingSchema.nullable(), null)
}

export function savePendingApproval(value: PendingApproval): void {
  writeStored(PENDING_APPROVAL_KEY, value)
}

export function clearPendingApproval(): void {
  removeStorageValue(PENDING_APPROVAL_KEY)
}

/** 8 karakterli kodu cihazda üretir; çakışmada (unique ihlali) yeni kodla yeniden dener. */
export async function createApproval(maxAttempts = 5): Promise<PendingApproval | null> {
  if (!supabase) return null
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const code = generateApprovalCode()
    const startedAt = Date.now()
    const result = await request<'ok' | 'collision' | 'error'>(async () => {
      const { error } = await supabase!.from('approvals').insert({ code, device_id: getDeviceId() })
      if (!error) return 'ok'
      return error.code === '23505' ? 'collision' : 'error'
    }, 'error')
    // Sunucu süresi now()+15 dk; istemci 10 sn erken "doldu" der ki onaylanamayan kod gösterilmesin.
    if (result === 'ok') return { code, expiresAt: startedAt + APPROVAL_TTL_MS - 10_000 }
    if (result === 'error') return null
  }
  return null
}

/** null = sorulamadı (ağ); 'yok' = kod yok veya süresi doldu. */
export type ApprovalLookup = { status: 'bekliyor' | 'onaylandi'; approved_at: string | null } | 'yok' | null

export async function getApprovalStatus(code: string): Promise<ApprovalLookup> {
  if (!APPROVAL_CODE_REGEX.test(code)) return 'yok'
  return request<ApprovalLookup>(async () => {
    const { data, error } = await supabase!.rpc('get_approval_status', { code })
    if (error) return null
    const row = Array.isArray(data) ? data[0] : data
    if (!row) return 'yok'
    if (row.status !== 'bekliyor' && row.status !== 'onaylandi') return 'yok'
    return { status: row.status, approved_at: typeof row.approved_at === 'string' ? row.approved_at : null }
  }, null)
}

/** Realtime Broadcast'i yalnızca "hemen tekrar sor" sinyali olarak dinler; durum her zaman RPC ile doğrulanır. */
export function subscribeApprovalSignal(code: string, onSignal: () => void): () => void {
  if (!supabase || !APPROVAL_CODE_REGEX.test(code)) return () => undefined
  try {
    const channel = supabase
      .channel(`approval-${code}`)
      .on('broadcast', { event: 'approved' }, () => onSignal())
      .subscribe()
    return () => {
      void supabase!.removeChannel(channel)
    }
  } catch {
    return () => undefined
  }
}

// ---------- Mentor onayı (mentor tarafı) ----------

export type MentorChecklistPayload = {
  kilit_takildi: boolean
  sifir_enerji_dogrulandi: boolean
  cikis_kontrolu_yapildi: boolean
}

export type MentorApprovalResult =
  | { kind: 'ok' }
  | { kind: 'invalid' }
  | { kind: 'rate-limited' }
  | { kind: 'network' }
  | { kind: 'local' }

/** PIN tarayıcıda karşılaştırılmaz; Edge Function'a gönderilir ve sunucuda doğrulanır. */
export async function submitMentorApproval(input: {
  code: string
  pin: string
  checklist: MentorChecklistPayload
}): Promise<MentorApprovalResult> {
  if (isLocalMode) return { kind: 'local' }
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetch(`${url.replace(/\/+$/, '')}/functions/v1/mentor-approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: key },
      body: JSON.stringify({
        code: input.code,
        pin: input.pin,
        checklist: input.checklist,
        mentor_device_id: getDeviceId(),
      }),
      signal: controller.signal,
    })
    if (response.ok) return { kind: 'ok' }
    if (response.status === 429) return { kind: 'rate-limited' }
    if (response.status >= 500) return { kind: 'network' }
    return { kind: 'invalid' }
  } catch {
    return { kind: 'network' }
  } finally {
    window.clearTimeout(timer)
  }
}

export async function getApprovalCount(): Promise<number> {
  return request(async () => {
    const { data } = await supabase!.rpc('get_approval_count')
    return Number(data || 0)
  }, 0)
}

export type AdminStatsData = {
  completions: { genel: number; kritik: number; toplam: number }
  approvals: number
  top_wrong: Array<{ kart_id: string; oran: number | null; yeterli_veri: boolean }>
  positive_signals: {
    yeterli_veri: boolean
    yardim_orani: number | null
    dur_orani: number | null
  }
}

export type AdminStatsResult =
  | { kind: 'ok'; data: AdminStatsData }
  | { kind: 'invalid' }
  | { kind: 'rate-limited' }
  | { kind: 'network' }
  | { kind: 'local' }

/** Yönetim istatistiklerini sunucu PIN doğrulamasıyla Edge Function üzerinden alır. */
export async function fetchAdminStats(pin: string): Promise<AdminStatsResult> {
  if (isLocalMode) return { kind: 'local' }
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetch(`${url.replace(/\/+$/, '')}/functions/v1/admin-stats`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: key },
      body: JSON.stringify({ pin, admin_device_id: getDeviceId() }),
      signal: controller.signal,
    })
    if (response.status === 429) return { kind: 'rate-limited' }
    if (response.status >= 500) return { kind: 'network' }
    if (!response.ok) return { kind: 'invalid' }
    const json = (await response.json()) as { ok?: boolean; data?: AdminStatsData }
    if (!json?.ok || !json.data) return { kind: 'network' }
    return { kind: 'ok', data: json.data }
  } catch {
    return { kind: 'network' }
  } finally {
    window.clearTimeout(timer)
  }
}

/** Takım sayacı için ham satır yerine yalnızca sayı güncelleme broadcast sinyalini dinler. */
export function subscribeTeamCountSignal(
  onSignal: () => void,
  onStateChange?: (connected: boolean) => void,
): () => void {
  if (!supabase) return () => undefined
  try {
    const channel = supabase
      .channel('team-count-updates')
      .on('broadcast', { event: 'count_updated' }, () => onSignal())
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          onStateChange?.(true)
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          onStateChange?.(false)
        }
      })
    return () => {
      void supabase!.removeChannel(channel)
    }
  } catch {
    onStateChange?.(false)
    return () => undefined
  }
}

export function getLocalMentorApprovalCount(): number {
  const value = getStorageValue(MENTOR_COUNT_KEY)
  return value ? Number(value) || 0 : 0
}

export function incrementLocalMentorApprovalCount(): number {
  const next = getLocalMentorApprovalCount() + 1
  setStorageValue(MENTOR_COUNT_KEY, String(next))
  return next
}
