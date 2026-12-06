export type CardType = 'eylem' | 'kontrol' | 'karar'
export type OptionType = 'dogru' | 'yanlis' | 'yardim'
export type GameOption = { metin: string; tip: OptionType; sonuc: string; sonraki_id: string }
export type GameCard = { id: string; tur: CardType; baslik: string; durum: string; illustration: string; baski_mesaji?: string; secenekler: GameOption[]; neden_onemli: string; durma_kosulu: string; usta_notu: string; taslak: true; audio?: string | null }
