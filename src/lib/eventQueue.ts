import { z } from 'zod'
import { readStored, writeStored } from './storage'

export type EventTip = 'dogru' | 'yanlis' | 'yardim' | 'dur'
export type ScenarioKind = 'genel' | 'kritik'

export type QueuedEvent = {
  kart_id: string
  tip: EventTip
  ts: number
  idempotency_key: string
}

type QueueStore = {
  events: QueuedEvent[]
  completions: ScenarioKind[]
}

const QUEUE_KEY = 'usta-yolu-event-queue-v2'
const MAX_QUEUE_SIZE = 200
const FLUSH_THRESHOLD = 10
const FLUSH_INTERVAL_MS = 5000
const BATCH_LIMIT = 20
const REQUEST_TIMEOUT_MS = 3000
const MAX_BACKOFF_MS = 60_000
const STALE_TS_MS = 9 * 60 * 1000

const KART_ID_REGEX = /^[a-z0-9_-]{1,40}$/
const IDEM_REGEX = /^[a-zA-Z0-9_-]{8,80}$/

const queueStoreSchema = z.object({
  events: z.array(
    z.object({
      kart_id: z.string().regex(KART_ID_REGEX),
      tip: z.enum(['dogru', 'yanlis', 'yardim', 'dur']),
      ts: z.number(),
      idempotency_key: z.string().regex(IDEM_REGEX),
    }),
  ),
  completions: z.array(z.enum(['genel', 'kritik'])),
})

const emptyStore: QueueStore = { events: [], completions: [] }

export function computeBackoffMs(attempt: number, random = Math.random): number {
  const exp = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** Math.max(0, attempt - 1))
  const jitter = Math.round(exp * 0.2 * (random() * 2 - 1))
  return Math.max(500, Math.min(MAX_BACKOFF_MS, exp + jitter))
}

function makeIdempotencyKey(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID()
  }
  const bytes = new Uint8Array(12)
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256)
  }
  return `ev_${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`
}

export type EventQueueConfig = {
  endpoint: string | null
  apiKey?: string
  getDeviceId: () => string
  fetchFn?: typeof fetch
  now?: () => number
}

export function createEventQueue(config: EventQueueConfig) {
  const now = config.now ?? (() => Date.now())
  let flushing = false
  let failureCount = 0
  let nextAllowedAt = 0
  let intervalId: number | null = null
  let retryTimerId: number | null = null
  let listenersAttached = false

  function readQueue(): QueueStore {
    return readStored(QUEUE_KEY, queueStoreSchema, emptyStore)
  }

  function writeQueue(store: QueueStore): void {
    const trimmed: QueueStore = {
      events: store.events.slice(-MAX_QUEUE_SIZE),
      completions: [...new Set(store.completions)].slice(-2),
    }
    writeStored(QUEUE_KEY, trimmed)
  }

  function isOnline(): boolean {
    try {
      return typeof navigator === 'undefined' || navigator.onLine !== false
    } catch {
      return true
    }
  }

  function buildPayload(store: QueueStore): {
    body: string
    eventBatch: QueuedEvent[]
    completionBatch: ScenarioKind[]
  } | null {
    const eventBatch = store.events.slice(0, BATCH_LIMIT).map((ev) => ({
      ...ev,
      // Uzun çevrimdışı kalındığında zaman damgası pencere dışına düştüyse güncellenir;
      // idempotency_key aynı kaldığı için yinelenme olmaz.
      ts: now() - ev.ts > STALE_TS_MS ? now() : ev.ts,
    }))
    const completionBatch = store.completions.slice(0, 2)
    if (eventBatch.length === 0 && completionBatch.length === 0) return null

    const payload: Record<string, unknown> = { device_id: config.getDeviceId() }
    if (eventBatch.length > 0) payload.events = eventBatch
    if (completionBatch.length > 0) payload.completions = completionBatch
    return { body: JSON.stringify(payload), eventBatch, completionBatch }
  }

  function removeSent(sentEventKeys: Set<string>, sentCompletions: Set<ScenarioKind>): void {
    const current = readQueue()
    writeQueue({
      events: current.events.filter((ev) => !sentEventKeys.has(ev.idempotency_key)),
      completions: current.completions.filter((sc) => !sentCompletions.has(sc)),
    })
  }

  function scheduleRetry(delayMs: number): void {
    if (typeof window === 'undefined') return
    if (retryTimerId !== null) window.clearTimeout(retryTimerId)
    retryTimerId = window.setTimeout(() => {
      retryTimerId = null
      void flush()
    }, delayMs)
  }

  function ensureRunning(): void {
    if (typeof window === 'undefined' || listenersAttached) return
    listenersAttached = true

    intervalId = window.setInterval(() => {
      const store = readQueue()
      if (store.events.length > 0 || store.completions.length > 0) {
        void flush()
      }
    }, FLUSH_INTERVAL_MS)

    window.addEventListener('online', () => {
      failureCount = 0
      nextAllowedAt = 0
      void flush()
    })

    const onLeave = () => {
      flushWithBeacon()
    }
    window.addEventListener('pagehide', onLeave)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') onLeave()
    })
  }

  function enqueueEvent(kartId: string, tip: EventTip): void {
    if (!KART_ID_REGEX.test(kartId)) return
    try {
      ensureRunning()
      const store = readQueue()
      const nextEvents = [
        ...store.events,
        { kart_id: kartId, tip, ts: now(), idempotency_key: makeIdempotencyKey() },
      ].slice(-MAX_QUEUE_SIZE)
      writeQueue({ ...store, events: nextEvents })
      if (nextEvents.length >= FLUSH_THRESHOLD) {
        void flush()
      }
    } catch {
      /* kuyruk hatası oyunu asla bozmaz */
    }
  }

  function enqueueCompletion(scenario: ScenarioKind): void {
    try {
      ensureRunning()
      const store = readQueue()
      const nextCompletions = [...new Set([...store.completions, scenario])]
      writeQueue({ ...store, completions: nextCompletions })
      void flush()
    } catch {
      /* kuyruk hatası oyunu asla bozmaz */
    }
  }

  function flushWithBeacon(): boolean {
    if (!config.endpoint || !isOnline()) return false
    try {
      if (typeof navigator === 'undefined' || typeof navigator.sendBeacon !== 'function') return false
      const store = readQueue()
      const built = buildPayload(store)
      if (!built) return false
      const sent = navigator.sendBeacon(
        config.endpoint,
        new Blob([built.body], { type: 'text/plain;charset=UTF-8' }),
      )
      if (sent) {
        removeSent(
          new Set(built.eventBatch.map((e) => e.idempotency_key)),
          new Set(built.completionBatch),
        )
      }
      return sent
    } catch {
      return false
    }
  }

  async function flush(): Promise<boolean> {
    if (!config.endpoint || flushing || !isOnline()) return false
    if (now() < nextAllowedAt) return false

    const fetchImpl = config.fetchFn ?? (typeof fetch === 'function' ? fetch : null)
    if (!fetchImpl) return false

    flushing = true
    try {
      while (isOnline()) {
        const store = readQueue()
        const built = buildPayload(store)
        if (!built) {
          failureCount = 0
          return true
        }

        const controller = new AbortController()
        const timeoutId =
          typeof globalThis.setTimeout === 'function'
            ? globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
            : null

        try {
          const headers: Record<string, string> = { 'Content-Type': 'application/json' }
          if (config.apiKey) headers.apikey = config.apiKey
          const response = await fetchImpl(config.endpoint, {
            method: 'POST',
            headers,
            body: built.body,
            signal: controller.signal,
            keepalive: true,
          })

          if (response.ok) {
            removeSent(
              new Set(built.eventBatch.map((e) => e.idempotency_key)),
              new Set(built.completionBatch),
            )
            failureCount = 0
            nextAllowedAt = 0
            continue
          }

          if (response.status === 400 || response.status === 413) {
            // Kalıcı geçersiz paket: kuyruğu tıkamamak için düşür
            removeSent(
              new Set(built.eventBatch.map((e) => e.idempotency_key)),
              new Set(built.completionBatch),
            )
            continue
          }

          failureCount += 1
          const retryHeader = Number(response.headers?.get?.('Retry-After') ?? '0')
          const delay =
            response.status === 429 && Number.isFinite(retryHeader) && retryHeader > 0
              ? Math.min(MAX_BACKOFF_MS, retryHeader * 1000)
              : computeBackoffMs(failureCount)
          nextAllowedAt = now() + delay
          scheduleRetry(delay)
          return false
        } catch {
          failureCount += 1
          const delay = computeBackoffMs(failureCount)
          nextAllowedAt = now() + delay
          scheduleRetry(delay)
          return false
        } finally {
          if (timeoutId !== null) globalThis.clearTimeout(timeoutId)
        }
      }
      return false
    } finally {
      flushing = false
    }
  }

  function getSize(): { events: number; completions: number } {
    const store = readQueue()
    return { events: store.events.length, completions: store.completions.length }
  }

  function stopForTests(): void {
    if (intervalId !== null && typeof window !== 'undefined') window.clearInterval(intervalId)
    if (retryTimerId !== null && typeof window !== 'undefined') window.clearTimeout(retryTimerId)
    intervalId = null
    retryTimerId = null
    listenersAttached = false
  }

  return { enqueueEvent, enqueueCompletion, flush, flushWithBeacon, getSize, stopForTests }
}
