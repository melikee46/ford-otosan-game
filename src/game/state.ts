import { z } from 'zod'
import { readStored, writeStored } from '../lib/storage'

export type MentorChecklist = { kilit: boolean; enerji: boolean; cikis: boolean }
export type GogglesPosition = 'none' | 'forehead' | 'eyes'
export type KkdState = {
  kask: boolean
  gozluk: GogglesPosition
  eldiven: boolean
}

export type GameState = {
  karakter: string | null
  oyuncuAdi: string
  tamamlananKartlar: string[]
  tamamlananKazanimlar: string[]
  tamamlananSeviyeler: string[]
  rozetler: string[]
  puan: number
  durVeSorSayisi: number
  kkd: KkdState
  dailyStreak: number
  lastActiveDate: string
  generalHazards: string[]
  generalWeldIndex: number
  generalCompleted: boolean
  digitalBadge: boolean
  goldBadge: boolean
  mentorApproved: boolean
  mentorChecklist: MentorChecklist
}

const KEY = 'usta-yolu-state'

export const initialKkd: KkdState = {
  kask: false,
  gozluk: 'none',
  eldiven: false,
}

export const initialState: GameState = {
  karakter: null,
  oyuncuAdi: '',
  tamamlananKartlar: [],
  tamamlananKazanimlar: [],
  tamamlananSeviyeler: [],
  rozetler: [],
  puan: 0,
  durVeSorSayisi: 0,
  kkd: initialKkd,
  dailyStreak: 0,
  lastActiveDate: '',
  generalHazards: [],
  generalWeldIndex: 0,
  generalCompleted: false,
  digitalBadge: false,
  goldBadge: false,
  mentorApproved: false,
  mentorChecklist: { kilit: false, enerji: false, cikis: false },
}

const checklistSchema = z.object({ kilit: z.boolean(), enerji: z.boolean(), cikis: z.boolean() })
const kkdSchema = z.object({
  kask: z.boolean(),
  gozluk: z.enum(['none', 'forehead', 'eyes']),
  eldiven: z.boolean(),
})

export const gameStateSchema = z.object({
  karakter: z.string().nullable(),
  oyuncuAdi: z.string(),
  tamamlananKartlar: z.array(z.string()),
  tamamlananKazanimlar: z.array(z.string()).default([]),
  tamamlananSeviyeler: z.array(z.string()).default([]),
  rozetler: z.array(z.string()),
  puan: z.number(),
  durVeSorSayisi: z.number().default(0),
  kkd: kkdSchema.default(initialKkd),
  dailyStreak: z.number(),
  lastActiveDate: z.string(),
  generalHazards: z.array(z.string()),
  generalWeldIndex: z.number(),
  generalCompleted: z.boolean(),
  digitalBadge: z.boolean(),
  goldBadge: z.boolean(),
  mentorApproved: z.boolean(),
  mentorChecklist: checklistSchema,
})

export function migrateV1State(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value
  const v1 = value as Record<string, unknown>
  const legacyName = typeof v1.ad === 'string' ? v1.ad : undefined
  return {
    ...initialState,
    ...v1,
    oyuncuAdi: typeof v1.oyuncuAdi === 'string' ? v1.oyuncuAdi : (legacyName ?? initialState.oyuncuAdi),
  }
}

export function loadState(): GameState {
  return readStored(KEY, gameStateSchema, initialState, migrateV1State)
}

export function saveState(state: GameState): void {
  writeStored(KEY, state)
}

export function resetState(): GameState {
  writeStored(KEY, initialState)
  return initialState
}

export function today(): string {
  return new Date().toISOString().slice(0, 10)
}

export function markDaily(state: GameState): GameState {
  const date = today()
  if (state.lastActiveDate === date) return state
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  const continued = state.lastActiveDate === yesterday.toISOString().slice(0, 10)
  return { ...state, lastActiveDate: date, dailyStreak: continued ? state.dailyStreak + 1 : 1 }
}
