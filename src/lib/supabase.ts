import { createClient } from '@supabase/supabase-js'
import type { RealtimeChannel } from '@supabase/supabase-js'

const rawUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
const rawKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
function clean(value: string | undefined) { return value?.trim().replace(/^['"]|['"]$/g, '') || '' }
const url = clean(rawUrl)
const key = clean(rawKey)
function validHttpUrl(value: string) { try { const parsed = new URL(value); return parsed.protocol === 'http:' || parsed.protocol === 'https:' } catch { return false } }
export const supabaseConfigError = url && !validHttpUrl(url) ? 'VITE_SUPABASE_URL geçerli bir http/https adresi değil.' : ''
export const isLocalMode = !validHttpUrl(url) || !key
export const supabase = !isLocalMode ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null
const DEVICE_KEY = 'usta-yolu-device-id'
const EVENT_QUEUE_KEY = 'usta-yolu-event-queue'
const MENTOR_COUNT_KEY = 'usta-yolu-mentor-approval-count'
const timeout = <T>(promise: PromiseLike<T>, ms = 3000) => Promise.race([Promise.resolve(promise), new Promise<T>((_, reject) => window.setTimeout(() => reject(new Error('supabase-timeout')), ms))])
export function getDeviceId() { try { const saved = localStorage.getItem(DEVICE_KEY); if (saved) return saved; const id = crypto.randomUUID(); localStorage.setItem(DEVICE_KEY, id); return id } catch { return `local-${Math.random().toString(36).slice(2)}` } }
async function request<T>(task: () => PromiseLike<T>, fallback: T): Promise<T> { if (!supabase) return fallback; try { return await timeout(task()) } catch { return fallback } }
function readQueue(): Array<Record<string, unknown>> { try { return JSON.parse(localStorage.getItem(EVENT_QUEUE_KEY) || '[]') } catch { return [] } }
function writeQueue(queue: Array<Record<string, unknown>>) { try { localStorage.setItem(EVENT_QUEUE_KEY, JSON.stringify(queue.slice(-40))) } catch { /* local storage unavailable */ } }
export async function flushEventQueue() { if (!supabase) return; const queue = readQueue(); const remaining: Array<Record<string, unknown>> = []; for (const item of queue) { const { error } = await request(() => supabase!.from('events').insert(item), { error: new Error('offline') } as never); if (error) remaining.push(item) } writeQueue(remaining) }
export async function recordEvent(kartId: string, tip: 'dogru'|'yanlis'|'yardim'|'dur') { const item = { device_id: getDeviceId(), kart_id: kartId, tip }; if (!supabase) return; const { error } = await request(() => supabase!.from('events').insert(item), { error: new Error('offline') } as never); if (error) { const queue = readQueue(); queue.push(item); writeQueue(queue) } }
export async function recordCompletion(scenario: 'genel'|'kritik') { await request(() => supabase!.from('completions').insert({ device_id: getDeviceId(), scenario }), null) }
export async function getTeamCompletionCount(scenario = 'genel') { return request(async () => { const { data } = await supabase!.rpc('get_completion_count', { p_scenario: scenario }); return Number(data || 0) }, 0) }
export function subscribeTeamCompletions(onChange: () => void, onError: () => void): RealtimeChannel | null { if (!supabase) return null; return supabase.channel('team-completions').on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'completions' }, onChange).subscribe((status) => { if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') onError() }) }
export async function createApproval(code: string) { return request(async () => { const { error } = await supabase!.from('approvals').insert({ code, device_id: getDeviceId(), status: 'bekliyor', checklist: { kilit: false, enerji: false, cikis: false } }); return !error }, false) }
export async function getApproval(code: string) { return request(async () => { const { data } = await supabase!.rpc('get_approval_status', { p_code: code }); return (data || null) as { status: 'bekliyor'|'onaylandi'; checklist: Record<string, boolean> } | null }, null) }
export function subscribeApproval(code: string, onChange: () => void): RealtimeChannel | null { if (!supabase) return null; return supabase.channel(`approval-${code}`).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'approvals', filter: `code=eq.${code}` }, onChange).subscribe() }
export async function approve(code: string, checklist: Record<string, boolean>) { return request(async () => { const { error } = await supabase!.from('approvals').update({ status: 'onaylandi', checklist, approved_at: new Date().toISOString() }).eq('code', code).eq('status', 'bekliyor'); return !error }, false) }
export async function getApprovalCount() { return request(async () => { const { data } = await supabase!.rpc('get_approval_count'); return Number(data || 0) }, 0) }
export async function getAdminMetrics() { return request(async () => { const { data } = await supabase!.rpc('get_admin_metrics'); return (data || { completions: 0, approvals: 0, top_wrong: [] }) as { completions: number; approvals: number; top_wrong: Array<{ kart_id: string; adet: number }> } }, { completions: 0, approvals: 0, top_wrong: [] }) }
export function getLocalMentorApprovalCount() { try { return Number(localStorage.getItem(MENTOR_COUNT_KEY) || 0) } catch { return 0 } }
export function incrementLocalMentorApprovalCount() { const next = getLocalMentorApprovalCount() + 1; try { localStorage.setItem(MENTOR_COUNT_KEY, String(next)) } catch { /* local storage unavailable */ } return next }
