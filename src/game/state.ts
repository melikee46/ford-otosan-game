import { z } from 'zod'
import { readStored, writeStored } from '../lib/storage'

export type MentorChecklist = { kilit: boolean; enerji: boolean; cikis: boolean }
export type GameState = {
  karakter: string | null
  oyuncuAdi: string
  tamamlananKartlar: string[]
  rozetler: string[]
  puan: number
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

export const initialState: GameState = {
  karakter: null,
  oyuncuAdi: '',
  tamamlananKartlar: [],
  rozetler: [],
  puan: 0,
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

export const gameStateSchema = z.object({
  karakter: z.string().nullable(),
  oyuncuAdi: z.string(),
  tamamlananKartlar: z.array(z.string()),
  rozetler: z.array(z.string()),
  puan: z.number(),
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
