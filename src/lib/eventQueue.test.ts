import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearMemoryStorageForTests } from './storage'
import { computeBackoffMs, createEventQueue } from './eventQueue'

function makeMockStorage() {
  const store = new Map<string, string>()
  return {
    get length() {
      return store.size
    },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v)
    },
    removeItem: (k: string) => {
      store.delete(k)
    },
  }
}

beforeEach(() => {
  clearMemoryStorageForTests()
  vi.stubGlobal('localStorage', makeMockStorage())
  vi.stubGlobal('navigator', { onLine: true, sendBeacon: vi.fn(() => true) })
})

describe('istemci olay kuyruğu', () => {
  it('çevrimdışıyken en fazla 200 olayı saklar ve internet gelince yinelenmeden boşaltır', async () => {
    vi.stubGlobal('navigator', { onLine: false })
    const sentBatches: Array<{ events?: Array<{ idempotency_key: string }>; completions?: string[] }> = []

    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      sentBatches.push(JSON.parse(String(init?.body)))
      return new Response(JSON.stringify({ ok: true }), { status: 200 })
    })

    const queue = createEventQueue({
      endpoint: 'https://example.supabase.co/functions/v1/log-event',
      getDeviceId: () => '11111111-1111-4111-8111-111111111111',
      fetchFn: fetchMock as unknown as typeof fetch,
    })

    for (let i = 0; i < 205; i += 1) {
      queue.enqueueEvent('kritik-01', 'dogru')
    }
    queue.enqueueCompletion('kritik')

    expect(queue.getSize()).toEqual({ events: 200, completions: 1 })
    expect(fetchMock).not.toHaveBeenCalled()

    // İnternet geldiğinde kuyruk 20'şerli paketlerle tamamen boşalır
    vi.stubGlobal('navigator', { onLine: true })
    const ok = await queue.flush()
    expect(ok).toBe(true)
    expect(queue.getSize()).toEqual({ events: 0, completions: 0 })

    const allKeys = sentBatches.flatMap((b) => (b.events ?? []).map((e) => e.idempotency_key))
    expect(allKeys).toHaveLength(200)
    expect(new Set(allKeys).size).toBe(200)
    expect(sentBatches.some((b) => b.completions?.includes('kritik'))).toBe(true)
    queue.stopForTests()
  })

  it('geçici sunucu hatasında üstel geri çekilme uygular ve aynı idempotency_key ile tekrar dener', async () => {
    let clock = 1_700_000_000_000
    const seenKeys: string[] = []
    let failOnce = true

    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const parsed = JSON.parse(String(init?.body))
      for (const ev of parsed.events ?? []) seenKeys.push(ev.idempotency_key)
      if (failOnce) {
        failOnce = false
        return new Response(JSON.stringify({ ok: false }), { status: 500 })
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 })
    })

    const queue = createEventQueue({
      endpoint: 'https://example.supabase.co/functions/v1/log-event',
      getDeviceId: () => '11111111-1111-4111-8111-111111111111',
      fetchFn: fetchMock as unknown as typeof fetch,
      now: () => clock,
    })

    queue.enqueueEvent('kritik-02', 'yardim')
    expect(await queue.flush()).toBe(false)
    expect(queue.getSize().events).toBe(1)

    // Backoff süresince tekrar göndermez
    expect(await queue.flush()).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // Backoff geçince aynı idempotency_key ile gönderir
    clock += 2000
    expect(await queue.flush()).toBe(true)
    expect(queue.getSize().events).toBe(0)
    expect(seenKeys).toHaveLength(2)
    expect(seenKeys[0]).toBe(seenKeys[1])
    queue.stopForTests()
  })

  it('üstel geri çekilme 60 saniye tavanını aşmaz', () => {
    expect(computeBackoffMs(1, () => 0.5)).toBe(1000)
    expect(computeBackoffMs(2, () => 0.5)).toBe(2000)
    expect(computeBackoffMs(3, () => 0.5)).toBe(4000)
    expect(computeBackoffMs(10, () => 1)).toBe(60_000)
  })

  it('sayfa kapanırken navigator.sendBeacon ile kalanı göndermeyi dener', () => {
    const beaconMock = vi.fn(() => true)
    vi.stubGlobal('navigator', { onLine: true, sendBeacon: beaconMock })

    const queue = createEventQueue({
      endpoint: 'https://example.supabase.co/functions/v1/log-event',
      getDeviceId: () => '11111111-1111-4111-8111-111111111111',
    })

    queue.enqueueEvent('kritik-03', 'dur')
    expect(queue.flushWithBeacon()).toBe(true)
    expect(beaconMock).toHaveBeenCalledOnce()
    expect(queue.getSize().events).toBe(0)
    queue.stopForTests()
  })
})
