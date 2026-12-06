import { COMPLETION_TARGET } from '../content/schema'
import type { GameCard, GameOption } from './types'

export type StepOutcome =
  | { status: 'rewind'; nextCardId: string }
  | { status: 'advance'; nextCardId: string }
  | { status: 'complete' }
  | { status: 'missing'; targetId: string }

export function stepCriticalScenario(
  cards: GameCard[],
  currentCardId: string,
  option: GameOption,
): StepOutcome {
  const byId = new Map(cards.map((card) => [card.id, card]))
  if (!byId.has(currentCardId)) {
    return { status: 'missing', targetId: currentCardId }
  }
  if (option.tip === 'yanlis') {
    if (!byId.has(option.sonraki_id)) {
      return { status: 'missing', targetId: option.sonraki_id }
    }
    return { status: 'rewind', nextCardId: option.sonraki_id }
  }
  if (option.sonraki_id === COMPLETION_TARGET) {
    return { status: 'complete' }
  }
  if (!byId.has(option.sonraki_id)) {
    return { status: 'missing', targetId: option.sonraki_id }
  }
  return { status: 'advance', nextCardId: option.sonraki_id }
}
