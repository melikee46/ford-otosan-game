import { describe, expect, it, vi } from 'vitest'
import { createAdminStatsHandler, sha256Hex, type AdminStatsPayload, type FailureRecord } from '../../supabase/functions/admin-stats/handler'

const SAMPLE_STATS: AdminStatsPayload = {
  completions: { genel: 12, kritik: 9, toplam: 21 },
  approvals: 7,
  top_wrong: [
    { kart_id: 'kritik-04', oran: 32.5, yeterli_veri: true },
    { kart_id: 'kritik-01', oran: null, yeterli_veri: false },
  ],
  positive_signals: {
    yeterli_veri: true,
    yardim_orani: 28.4,
    dur_orani: 11.2,
  },
}

async function makeTestEnv() {
  const salt = '0123456789abcdef0123456789abcdef'
  const pinHash = `${salt}:${await sha256Hex(`${salt}5678`)}`
  const failures: FailureRecord[] = []
  let now = 1_700_000_000_000
  const fetchStats = vi.fn(async () => SAMPLE_STATS)

  const handler = createAdminStatsHandler({
    env: {
      adminPinHash: pinHash,
      ipSalt: 'ip-tuzu-en-az-16-karakter-test',
      allowedOrigins: ['https://usta-yolu.example'],
    },
    now: () => now,
    listRecentFailures: async () => failures,
    recordFailure: async (deviceId, ipHash) => {
      failures.push({ deviceId, ipHash, at: now })
    },
    clearFailures: async () => {
      failures.length = 0
    },
    fetchStats,
  })

  const call = (pin: string, deviceId = '11111111-1111-4111-8111-111111111111') =>
    handler(
      new Request('http://localhost/functions/v1/admin-stats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '198.51.100.5' },
        body: JSON.stringify({ pin, admin_device_id: deviceId }),
      }),
    )

  return { call, fetchStats, advanceMs: (ms: number) => { now += ms } }
}

describe('admin-stats Edge Function işleyicisi', () => {
  it('yanlış PIN için genel 401 döner ve 6. denemede 429 ile kilitler', async () => {
    const { call } = await makeTestEnv()

    for (let i = 0; i < 5; i += 1) {
      const res = await call('0000')
      expect(res.status).toBe(401)
      const json = await res.json()
      expect(json.error).toBe('Geçersiz bilgi')
    }

    const locked = await call('5678')
    expect(locked.status).toBe(429)
    expect(Number(locked.headers.get('retry-after'))).toBeGreaterThan(0)
  })

  it('doğru PIN sonrası yalnızca toplu ve eşik uygulanmış veri döner, 10 sn önbellekler', async () => {
    const { call, fetchStats, advanceMs } = await makeTestEnv()

    const r1 = await call('5678')
    expect(r1.status).toBe(200)
    const j1 = await r1.json()
    expect(j1.data).toEqual(SAMPLE_STATS)
    expect(JSON.stringify(j1)).not.toContain('device_id')
    expect(fetchStats).toHaveBeenCalledTimes(1)

    // 5 sn sonra önbellekten dönmeli
    advanceMs(5000)
    const r2 = await call('5678')
    expect(r2.status).toBe(200)
    expect(fetchStats).toHaveBeenCalledTimes(1)

    // 10 sn geçince yeniden sorgulamalı
    advanceMs(6000)
    const r3 = await call('5678')
    expect(r3.status).toBe(200)
    expect(fetchStats).toHaveBeenCalledTimes(2)
  })
})
