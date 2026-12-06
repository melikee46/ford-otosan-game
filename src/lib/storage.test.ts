import { beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import {
  BACKUP_KEY,
  clearMemoryStorageForTests,
  getStorageValue,
  readStored,
  setStorageValue,
  writeStored,
} from './storage'
import { initialState, loadState } from '../game/state'

const schema = z.object({ name: z.string(), count: z.number() })
const fallback = { name: 'başlangıç', count: 0 }

function makeMockStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial))
  return {
    get length() {
      return store.size
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    getItem: vi.fn((key: string) => store.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      store.set(key, value)
    }),
    removeItem: vi.fn((key: string) => {
      store.delete(key)
    }),
    _store: store,
  }
}

beforeEach(() => {
  clearMemoryStorageForTests()
  vi.stubGlobal('localStorage', makeMockStorage())
})

describe('güvenli depolama', () => {
  it('bozuk JSON kaydını sıfırlar ve yedeğini alır', () => {
    setStorageValue('demo', '{bozuk')
    expect(readStored('demo', schema, fallback)).toEqual(fallback)
    expect(getStorageValue(BACKUP_KEY)).toBe('{bozuk')
    expect(getStorageValue('demo')).toBeNull()
  })

  it('eksik alanı sıfırlar ve yedeğini alır', () => {
    const raw = JSON.stringify({ v: 2, data: { name: 'x' } })
    setStorageValue('demo', raw)
    expect(readStored('demo', schema, fallback)).toEqual(fallback)
    expect(getStorageValue(BACKUP_KEY)).toBe(raw)
  })

  it('yanlış tipi sıfırlar', () => {
    const raw = JSON.stringify({ v: 2, data: { name: 'x', count: '1' } })
    setStorageValue('demo', raw)
    expect(readStored('demo', schema, fallback)).toEqual(fallback)
    expect(getStorageValue(BACKUP_KEY)).toBe(raw)
  })

  it('bilinmeyen sürümü sıfırlar', () => {
    const raw = JSON.stringify({ v: 99, data: { name: 'x', count: 1 } })
    setStorageValue('demo', raw)
    expect(readStored('demo', schema, fallback)).toEqual(fallback)
    expect(getStorageValue(BACKUP_KEY)).toBe(raw)
  })

  it('erişim hatasında bellek yedeğiyle devam eder', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('engelli') },
      setItem: () => { throw new Error('engelli') },
      removeItem: () => { throw new Error('engelli') },
    })
    expect(setStorageValue('memory', 'ok')).toBe(false)
    expect(getStorageValue('memory')).toBe('ok')
  })

  it('kota dolunca önemsiz verileri temizleyip tekrar yazar', () => {
    const mock = makeMockStorage({
      'usta-yolu-event-queue': '[{"kart_id":"kritik-01"}]',
      [BACKUP_KEY]: '{old-bad',
      'usta-yolu-old-cache': 'junk',
    })
    let full = true
    mock.setItem = vi.fn((key: string, value: string) => {
      if (full) {
        full = false
        throw new DOMException('QuotaExceededError', 'QuotaExceededError')
      }
      mock._store.set(key, value)
    })
    vi.stubGlobal('localStorage', mock)

    expect(setStorageValue('usta-yolu-state', '{"v":2}')).toBe(true)
    expect(mock._store.has('usta-yolu-event-queue')).toBe(false)
    expect(mock._store.has(BACKUP_KEY)).toBe(false)
    expect(mock._store.get('usta-yolu-state')).toBe('{"v":2}')
  })

  it('v1 verisini v2 şemasına taşır', () => {
    setStorageValue('demo', JSON.stringify({ v: 1, data: { name: 'eski', count: 2 } }))
    expect(readStored('demo', schema, fallback, (value) => value)).toEqual({ name: 'eski', count: 2 })
  })

  it('oyun durumu v1 -> v2 geçişini ve v2 yazımını doğru yapar', () => {
    setStorageValue(
      'usta-yolu-state',
      JSON.stringify({ v: 1, data: { karakter: 'usta', ad: 'Deniz', puan: 3 } }),
    )
    const loaded = loadState()
    expect(loaded).toEqual({
      ...initialState,
      karakter: 'usta',
      oyuncuAdi: 'Deniz',
      puan: 3,
    })

    writeStored('usta-yolu-state', loaded)
    const raw = getStorageValue('usta-yolu-state')
    expect(raw).not.toBeNull()
    expect(JSON.parse(raw!).v).toBe(2)
  })
})
