// Supabase Edge Function: health (Deno)
// Veritabanına basit bir ping atıp yalnızca { ok, ts } döner; kişisel veri veya iç ayrıntı sızdırmaz.
import { createClient } from 'npm:@supabase/supabase-js@2'

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
const serverKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

const admin = createClient(supabaseUrl, serverKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const headers = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (req.method !== 'GET') {
    return new Response(JSON.stringify({ ok: false, ts: new Date().toISOString() }), { status: 405, headers })
  }

  try {
    const { error } = await admin.rpc('health_ping')
    if (error) {
      return new Response(JSON.stringify({ ok: false, ts: new Date().toISOString() }), { status: 503, headers })
    }
    return new Response(JSON.stringify({ ok: true, ts: new Date().toISOString() }), { status: 200, headers })
  } catch {
    return new Response(JSON.stringify({ ok: false, ts: new Date().toISOString() }), { status: 503, headers })
  }
})
