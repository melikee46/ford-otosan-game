import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearMemoryStorageForTests, setStorageValue } from './storage'
import {
  APPROVAL_CODE_REGEX,
  generateApprovalCode,
  getDeviceId,
  normalizeApprovalCode,
} from './supabase'

beforeEach(() => {
  clearMemoryStorageForTests()
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v) },
    removeItem: (k: string) => { store.delete(k) },
  })
})

describe('supabase yardımcı doğrulamaları', () => {
  it('getDeviceId her zaman 36 karakter UUID üretir ve bozuk idyi yeniler', () => {
    setStorageValue('usta-yolu-device-id', 'local-eski-bozuk')
    const id = getDeviceId()
    expect(id).toHaveLength(36)
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
    expect(getDeviceId()).toBe(id)
  })

  it('onay kodu 8 karakterli karışmayan alfabe üretir (0,O,1,I,L yok)', () => {
    for (let i = 0; i < 30; i += 1) {
      const code = generateApprovalCode()
      expect(code).toHaveLength(8)
      expect(code).toMatch(APPROVAL_CODE_REGEX)
      expect(code).not.toMatch(/[01ILO]/)
    }
  })

  it('normalizeApprovalCode küçük harfi büyütür ve yasaklı karakterleri temizler', () => {
    expect(normalizeApprovalCode('ab0o1il2cd99')).toBe('AB2CD99')
    expect(normalizeApprovalCode('23456789abc')).toBe('23456789')
  })
})
