import critical from './critical.json'
import type { GameCard, LevelsData } from '../game/types'
import levels from './seviyeler.json'

export const cards = critical as GameCard[]
export const levelsData = levels as LevelsData
export { default as characters } from './characters.json'
export { default as generalScenario } from './general.json'
export { default as team } from './takim.json'
export { default as uiText } from './ui.json'
export { default as contentVersion } from './version.json'
