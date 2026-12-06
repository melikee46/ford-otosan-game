import critical from './critical.json'
import general from './general.json'
import type { GameCard } from '../game/types'
export const cards = [...critical, ...general] as GameCard[]
export { default as characters } from './characters.json'
