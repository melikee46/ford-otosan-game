// Supabase Edge Function: mentor-approve (Deno)
// Servis anahtarı yalnızca burada, Deno.env üzerinden okunur. İstemciye asla gönderilmez.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { createHandler } from './handler.ts'

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const serverKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

const admin = createClient(supabaseUrl, serverKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const handler = createHandler({
  env: {
    pinHash: Deno.env.get('MENTOR_PIN_HASH') ?? '',
    ipSalt: Deno.env.get('IP_HASH_SALT') ?? '',
    allowedOrigins: (Deno.env.get('ALLOWED_ORIGINS') ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  },
  now: () => Date.now(),

  async listRecentFailures(deviceId, ipHash, sinceMs) {
    // deviceId (uuid) ve ipHash (hex) handler'da doğrulandı; filtreye güvenle girer.
    const { data, error } = await admin
      .from('mentor_attempts')
      .select('mentor_device_id, ip_hash, created_at')
      .or(`mentor_device_id.eq.${deviceId},ip_hash.eq.${ipHash}`)
      .gte('created_at', new Date(sinceMs).toISOString())
      .order('created_at', { ascending: true })
      .limit(500)
    if (error) throw new Error(error.message)
    return (data ?? []).map((row) => ({
      deviceId: String(row.mentor_device_id),
      ipHash: String(row.ip_hash),
      at: Date.parse(String(row.created_at)),
    }))
  },

  async recordFailure(deviceId, ipHash) {
    const { error } = await admin.from('mentor_attempts').insert({ mentor_device_id: deviceId, ip_hash: ipHash })
    if (error) throw new Error(error.message)
  },

  async clearFailures(deviceId, ipHash) {
    const { error } = await admin
      .from('mentor_attempts')
      .delete()
      .or(`mentor_device_id.eq.${deviceId},ip_hash.eq.${ipHash}`)
    if (error) throw new Error(error.message)
  },

  async approveCode(code, checklist, commit) {
    // Atomik: UPDATE ... WHERE status='bekliyor' AND expires_at > now() RETURNING (veritabanı saatiyle).
    const { data, error } = await admin.rpc('approve_code', {
      p_code: code,
      p_checklist: checklist,
      p_commit: commit,
    })
    if (error) throw new Error(error.message)
    return Array.isArray(data) && data.length > 0
  },

  async notifyApproved(code) {
    // Realtime Broadcast: istemci yalnızca "tekrar sor" sinyali olarak kullanır, durumu RPC ile doğrular.
    await fetch(`${supabaseUrl}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: {
        apikey: serverKey,
        Authorization: `Bearer ${serverKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ messages: [{ topic: `approval-${code}`, event: 'approved', payload: {} }] }),
    })
  },
})

Deno.serve(handler)
