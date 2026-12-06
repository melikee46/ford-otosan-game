import { z } from 'zod'

const memory = new Map<string, string>()
export const BACKUP_KEY = 'usta_yolu_bozuk_yedek'
const NON_ESSENTIAL_KEYS = [BACKUP_KEY, 'usta-yolu-event-queue', 'usta-yolu-event-queue-v2', 'usta-yolu-mentor-approval-count']

function getLocalStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage
    }
  } catch {
    return null
  }
  return null
}

function evictNonEssentialKeys(store: Storage, targetKey: string): void {
  for (const candidate of NON_ESSENTIAL_KEYS) {
    if (candidate !== targetKey) {
      try { store.removeItem(candidate) } catch { /* devam */ }
    }
  }
  try {
    const keys: string[] = []
    for (let i = 0; i < store.length; i += 1) {
      const k = store.key(i)
      if (k && k !== targetKey && k !== 'usta-yolu-state') {
        keys.push(k)
      }
    }
    for (const k of keys) {
      try { store.removeItem(k) } catch { /* devam */ }
    }
  } catch { /* length/key erişilemeyebilir */ }
}

export function getStorageValue(key: string): string | null {
  if (memory.has(key)) {
    return memory.get(key) ?? null
  }
  const store = getLocalStorage()
  if (store) {
    try {
      const value = store.getItem(key)
      if (value !== null) return value
    } catch { /* bellek yedeği */ }
  }
  return null
}

export function setStorageValue(key: string, value: string): boolean {
  const store = getLocalStorage()
  if (store) {
    try {
      store.setItem(key, value)
      memory.delete(key)
      return true
    } catch {
      try {
        evictNonEssentialKeys(store, key)
        store.setItem(key, value)
        memory.delete(key)
        return true
      } catch { /* kota veya erişim yok */ }
    }
  }
  memory.set(key, value)
  return false
}

export function removeStorageValue(key: string): void {
  const store = getLocalStorage()
  if (store) {
    try { store.removeItem(key) } catch { /* devam */ }
  }
  memory.delete(key)
}

const envelope = z.object({ v: z.number(), data: z.unknown() })

export function readStored<T>(
  key: string,
  schema: z.ZodType<T>,
  fallback: T,
  migrate?: (value: unknown) => unknown,
): T {
  const raw = getStorageValue(key)
  if (!raw) return fallback
  try {
    const parsed: unknown = JSON.parse(raw)
    const checked = envelope.safeParse(parsed)
    if (!checked.success) throw new Error('geçersiz kayıt kabı')
    const candidate =
      checked.data.v === 1 && migrate
        ? migrate(checked.data.data)
        : checked.data.v === 2
          ? checked.data.data
          : undefined
    const result = schema.safeParse(candidate)
    if (!result.success) throw new Error('geçersiz kayıt verisi')
    return result.data
  } catch (error) {
    console.warn('[usta-yolu] bozuk kayıt sıfırlandı', error)
    removeStorageValue(key)
    setStorageValue(BACKUP_KEY, raw)
    return fallback
  }
}

export function writeStored<T>(key: string, value: T): boolean {
  try {
    return setStorageValue(key, JSON.stringify({ v: 2, data: value }))
  } catch {
    return false
  }
}

export function clearMemoryStorageForTests(): void {
  memory.clear()
}
