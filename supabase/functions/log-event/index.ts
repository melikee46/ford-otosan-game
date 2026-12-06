// Supabase Edge Function: log-event (Deno)
// Servis anahtarı yalnızca Deno.env üzerinden okunur; kişisel veri saklanmaz.
import { createClient } from 'npm:@supabase/supabase-js@2'
import validCardsList from '../_shared/valid_cards.json' with { type: 'json' }
import { createLogEventHandler } from './handler.ts'

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const serverKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

const admin = createClient(supabaseUrl, serverKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const validCards = new Set<string>(Array.isArray(validCardsList) ? validCardsList : [])

const handler = createLogEventHandler({
  env: {
    ipSalt: Deno.env.get('IP_HASH_SALT') ?? '',
    allowedOrigins: (Deno.env.get('ALLOWED_ORIGINS') ?? '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  },
  validCards,
  now: () => Date.now(),

  async incrementRateLimit(key, windowStartIso, delta, limit) {
    const { data, error } = await admin.rpc('increment_rate_limit', {
      p_key: key,
      p_window_start: windowStartIso,
      p_delta: delta,
      p_limit: limit,
    })
    if (error) throw new Error(error.message)
    const row = Array.isArray(data) ? data[0] : data
    return {
      allowed: Boolean(row?.allowed),
      currentCount: Number(row?.current_count ?? 0),
    }
  },

  async insertEvents(deviceId, events) {
    const { data, error } = await admin.rpc('insert_events_batch', {
      p_device_id: deviceId,
      p_events: events,
    })
    if (error) throw new Error(error.message)
    return Number(data ?? 0)
  },

  async recordCompletion(deviceId, scenario) {
    const { data, error } = await admin.rpc('record_completion_safe', {
      p_device_id: deviceId,
      p_scenario: scenario,
    })
    if (error) throw new Error(error.message)
    return Boolean(data)
  },

  async notifyCountUpdated() {
    await fetch(`${supabaseUrl}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: {
        apikey: serverKey,
        Authorization: `Bearer ${serverKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ messages: [{ topic: 'team-count-updates', event: 'count_updated', payload: {} }] }),
    })
  },
})

Deno.serve(handler)
