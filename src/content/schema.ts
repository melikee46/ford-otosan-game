import { z } from 'zod'

export const CARD_ID_REGEX = /^[a-z0-9_-]{1,40}$/
export const COMPLETION_TARGET = 'tamamlandi'

export const cardTypeSchema = z.enum(['eylem', 'kontrol', 'karar'])
export const optionTypeSchema = z.enum(['dogru', 'yanlis', 'yardim'])

export const optionSchema = z.object({
  metin: z.string().trim().min(1, 'Seçenek metni boş olamaz'),
  tip: optionTypeSchema,
  sonuc: z.string().trim().min(1, 'Seçenek sonucu boş olamaz'),
  sonraki_id: z
    .string()
    .trim()
    .refine(
      (val) => val === COMPLETION_TARGET || CARD_ID_REGEX.test(val),
      'sonraki_id "tamamlandi" veya [a-z0-9_-] biçiminde olmalı',
    ),
})

export const cardSchema = z
  .object({
    id: z.string().regex(CARD_ID_REGEX, 'Kart id sadece [a-z0-9_-] ve en fazla 40 karakter olmalı'),
    kazanim_id: z.string().regex(CARD_ID_REGEX).optional(),
    tur: cardTypeSchema,
    baslik: z.string().trim().min(1, 'Başlık boş olamaz'),
    durum: z.string().trim().min(1, 'Durum metni boş olamaz'),
    illustration: z.string().trim().min(1, 'Görsel türü boş olamaz'),
    baski_mesaji: z.string().trim().min(1).optional(),
    secenekler: z.array(optionSchema).min(2, 'En az 2 seçenek olmalı').max(3, 'En fazla 3 seçenek olmalı'),
    neden_onemli: z.string().trim().min(1, 'neden_onemli boş olamaz'),
    durma_kosulu: z.string().trim().optional(),
    usta_notu: z.string().trim().min(1, 'usta_notu boş olamaz'),
    taslak: z.boolean(),
    surum: z.string().trim().min(1, 'surum boş olamaz'),
    onaylayan: z.string().trim().min(1, 'onaylayan boş olamaz (ör. "bekliyor")'),
    onay_tarihi: z.string().trim().min(1).optional(),
    audio: z.string().nullable().optional(),
  })
  .superRefine((card, ctx) => {
    const hasDogru = card.secenekler.some((opt) => opt.tip === 'dogru')
    if (!hasDogru) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['secenekler'],
        message: `${card.id}: en az bir 'dogru' seçeneği olmalı`,
      })
    }

    const requiresStop =
      card.id.startsWith('kritik-') || card.id.startsWith('enerji-') || card.id.startsWith('tekrar-')
    if (requiresStop && (!card.durma_kosulu || card.durma_kosulu.trim().length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['durma_kosulu'],
        message: `${card.id}: senaryo kartlarında durma_kosulu zorunludur`,
      })
    }
  })

export const criticalCardsSchema = z.array(cardSchema).min(1, 'En az 1 kritik kart olmalı')

export const levelsDataSchema = z.object({
  hucreKod: z.string().trim().min(1),
  kazanimlar: z
    .array(
      z.object({
        id: z.string().regex(CARD_ID_REGEX),
        etiket: z.string().trim().min(1),
        tamAd: z.string().trim().min(1),
        neden_onemli: z.string().trim().min(1),
        x: z.number(),
        y: z.number(),
        zoomViewBox: z.string().trim().min(1),
        seviye_id: z.string().trim().min(1),
        kart_id: z.string().regex(CARD_ID_REGEX),
      }),
    )
    .min(1),
  seviyeler: z
    .array(
      z.object({
        id: z.string().regex(CARD_ID_REGEX),
        kod: z.string().trim().min(1),
        baslik: z.string().trim().min(1),
        aciklama: z.string().trim().min(1),
        durum: z.enum(['acik', 'kilitli']),
        etiket: z.string().trim().optional(),
        rozet_id: z.string().trim().optional(),
        taslak: z.boolean(),
        surum: z.string().trim().min(1),
        onaylayan: z.string().trim().min(1),
        kartlar: z.array(cardSchema).optional(),
        varyantlar: z
          .array(
            z.object({
              id: z.string().regex(CARD_ID_REGEX),
              baslik: z.string().trim().min(1),
              ramak_kala: z.string().trim().min(1),
              kartlar: z.array(cardSchema).min(1),
            }),
          )
          .optional(),
      }),
    )
    .min(1),
  rozetler: z
    .array(
      z.object({
        id: z.string().regex(CARD_ID_REGEX),
        baslik: z.string().trim().min(1),
        aciklama: z.string().trim().min(1),
        durum: z.enum(['simülasyon', 'mentor_kilitli']),
      }),
    )
    .min(1),
})

export const generalScenarioSchema = z.object({
  id: z.string().regex(CARD_ID_REGEX),
  baslik: z.string().trim().min(1),
  durum: z.string().trim().min(1),
  taslak: z.boolean(),
  surum: z.string().trim().min(1),
  onaylayan: z.string().trim().min(1),
  onay_tarihi: z.string().trim().min(1).optional(),
  riskler: z
    .array(
      z.object({
        id: z.string().regex(CARD_ID_REGEX),
        etiket: z.string().trim().min(1),
        ipucu: z.string().trim().min(1),
      }),
    )
    .min(1),
  kaynak_noktalari: z
    .array(
      z.object({
        id: z.string().regex(CARD_ID_REGEX),
        baslik: z.string().trim().min(1),
        ipucu: z.string().trim().min(1),
        guvenli: z.boolean(),
      }),
    )
    .min(1),
})
