export type GameState = { karakter: string | null; oyuncuAdi: string; tamamlananKartlar: string[]; rozetler: string[]; puan: number }
const KEY = 'usta-yolu-state'
export const initialState: GameState = { karakter: null, oyuncuAdi: '', tamamlananKartlar: [], rozetler: [], puan: 0 }
export function loadState(): GameState { try { const raw = localStorage.getItem(KEY); return raw ? { ...initialState, ...JSON.parse(raw) } : initialState } catch { return initialState } }
export function saveState(state: GameState) { try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* storage unavailable */ } }
