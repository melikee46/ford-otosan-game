export type CardType = 'eylem' | 'kontrol' | 'karar'
export type OptionType = 'dogru' | 'yanlis' | 'yardim'
export type SilhouetteKind = 'broad-cap' | 'compact-bun' | 'tall-short' | 'slim-long'

export type GameOption = {
  metin: string
  tip: OptionType
  sonuc: string
  sonraki_id: string
}

export type GameCard = {
  id: string
  kazanim_id?: string
  tur: CardType
  baslik: string
  durum: string
  illustration: string
  baski_mesaji?: string
  secenekler: GameOption[]
  neden_onemli: string
  durma_kosulu?: string
  usta_notu: string
  taslak: boolean
  surum: string
  onaylayan: string
  onay_tarihi?: string
  audio?: string | null
}

export type LearningOutcome = {
  id: string
  etiket: string
  tamAd: string
  neden_onemli: string
  x: number
  y: number
  zoomViewBox: string
  seviye_id: string
  kart_id: string
}

export type LevelVariant = {
  id: string
  baslik: string
  ramak_kala: string
  kartlar: GameCard[]
}

export type LevelDef = {
  id: string
  kod: string
  baslik: string
  aciklama: string
  durum: 'acik' | 'kilitli'
  etiket?: string
  rozet_id?: string
  taslak: boolean
  surum: string
  onaylayan: string
  kartlar?: GameCard[]
  varyantlar?: LevelVariant[]
}

export type BadgeDef = {
  id: string
  baslik: string
  aciklama: string
  durum: 'simülasyon' | 'mentor_kilitli'
}

export type LevelsData = {
  hucreKod: string
  kazanimlar: LearningOutcome[]
  seviyeler: LevelDef[]
  rozetler: BadgeDef[]
}
