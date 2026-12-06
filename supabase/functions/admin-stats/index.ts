// Supabase Edge Function: admin-stats (Deno)
// Ayrı ADMIN_PIN_HASH ile sunucu doğrulaması + 10 sn önbellek + >=5 cihaz gizlilik eşiği.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { createAdminStatsHandler, type AdminStatsPayload } from './handler.ts'

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const serverKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

const admin = createClient(supabaseUrl, serverKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const handler = createAdminStatsHandler({
  env: {
    adminPinHash: Deno.env.get('ADMIN_PIN_HASH') ?? '',
    ipSalt: Deno.env.get('IP_HASH_SALT') ?? '',
    allowedOrigins: (Deno.env.get('ALLOWED_ORIGINS') ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  },
  now: () => Date.now(),

  async listRecentFailures(deviceId, ipHash, sinceMs) {
    const { data, error } = await admin
      .from('admin_attempts')
      .select('admin_device_id, ip_hash, created_at')
      .or(`admin_device_id.eq.${deviceId},ip_hash.eq.${ipHash}`)
      .gte('created_at', new Date(sinceMs).toISOString())
      .order('created_at', { ascending: true })
      .limit(500)
    if (error) throw new Error(error.message)
    return (data ?? []).map((row) => ({
      deviceId: String(row.admin_device_id),
      ipHash: String(row.ip_hash),
      at: Date.parse(String(row.created_at)),
    }))
  },

  async recordFailure(deviceId, ipHash) {
    const { error } = await admin.from('admin_attempts').insert({ admin_device_id: deviceId, ip_hash: ipHash })
    if (error) throw new Error(error.message)
  },

  async clearFailures(deviceId, ipHash) {
    const { error } = await admin
      .from('admin_attempts')
      .delete()
      .or(`admin_device_id.eq.${deviceId},ip_hash.eq.${ipHash}`)
    if (error) throw new Error(error.message)
  },

  async fetchStats() {
    const { data, error } = await admin.rpc('get_admin_stats_secure')
    if (error) throw new Error(error.message)
    return data as AdminStatsPayload
  },
})

Deno.serve(handler)
