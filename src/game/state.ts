export type MentorChecklist = { kilit: boolean; enerji: boolean; cikis: boolean }
export type GameState = {
  karakter: string | null; oyuncuAdi: string; tamamlananKartlar: string[]; rozetler: string[]; puan: number;
  dailyStreak: number; lastActiveDate: string; generalHazards: string[]; generalWeldIndex: number; generalCompleted: boolean;
  digitalBadge: boolean; goldBadge: boolean; mentorApproved: boolean; mentorChecklist: MentorChecklist
}
const KEY = 'usta-yolu-state'
export const initialState: GameState = { karakter: null, oyuncuAdi: '', tamamlananKartlar: [], rozetler: [], puan: 0, dailyStreak: 0, lastActiveDate: '', generalHazards: [], generalWeldIndex: 0, generalCompleted: false, digitalBadge: false, goldBadge: false, mentorApproved: false, mentorChecklist: { kilit: false, enerji: false, cikis: false } }
export function loadState(): GameState { try { const raw = localStorage.getItem(KEY); if (!raw) return initialState; const parsed = JSON.parse(raw); return { ...initialState, ...parsed, mentorChecklist: { ...initialState.mentorChecklist, ...parsed.mentorChecklist } } } catch { return initialState } }
export function saveState(state: GameState) { try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* storage unavailable */ } }
export function today() { return new Date().toISOString().slice(0, 10) }
export function markDaily(state: GameState): GameState { const date = today(); if (state.lastActiveDate === date) return state; const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1); const continued = state.lastActiveDate === yesterday.toISOString().slice(0, 10); return { ...state, lastActiveDate: date, dailyStreak: continued ? state.dailyStreak + 1 : 1 } }
