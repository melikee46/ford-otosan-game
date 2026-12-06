import { motion } from 'motion/react'
import type { LearningOutcome, SilhouetteKind } from '../game/types'

export const FULL_CELL_VIEWBOX = '0 0 360 210'

type Props = {
  outcomes: LearningOutcome[]
  completedIds: string[]
  selectedId: string | null
  viewBox?: string
  silhouette?: SilhouetteKind | string
  onSelect: (outcome: LearningOutcome) => void
}

export function BlueprintCellSvg({
  outcomes,
  completedIds,
  selectedId,
  viewBox = FULL_CELL_VIEWBOX,
  silhouette = 'broad-cap',
  onSelect,
}: Props) {
  return (
    <motion.svg
      animate={{ viewBox }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      viewBox={viewBox}
      role="img"
      aria-label="Robot kaynak hücresi blueprint haritası"
    >
      {/* Blueprint ızgara ve hücre sınırı */}
      <rect x="8" y="10" width="344" height="190" rx="8" fill="#0e1628" stroke="#2a3a58" strokeWidth="1.5" />
      <path
        d="M8 60 H352 M8 110 H352 M8 160 H352 M80 10 V200 M160 10 V200 M240 10 V200 M320 10 V200"
        stroke="#1b2842"
        strokeWidth="0.7"
      />

      {/* Hücre güvenlik çiti ve kapı (alt orta) */}
      <path d="M24 26 H336 V186 H166 M92 186 H24 V26" fill="none" stroke="#476086" strokeWidth="2.5" />
      <path d="M92 186 L124 166" stroke="#9aa8c2" strokeWidth="2.5" strokeLinecap="round" />
      <text x="128" y="195" fontSize="7.5" fontFamily="monospace" fill="#9aa8c2">
        KAPI
      </text>

      {/* Kilit tutucusu (sol üst) */}
      <rect x="34" y="42" width="46" height="28" rx="3" fill="#131c2e" stroke="#6d84a8" strokeWidth="1.4" />
      <path d="M44 52 H70 M44 60 H62" stroke="#f07b3f" strokeWidth="1.4" />
      <text x="34" y="36" fontSize="7.5" fontFamily="monospace" fill="#9aa8c2">
        KİLİT TUTUCU
      </text>

      {/* Ana şalter (sağ üst) */}
      <rect x="262" y="38" width="54" height="44" rx="3" fill="#131c2e" stroke="#6d84a8" strokeWidth="1.4" />
      <path d="M274 52 H304 M289 52 V68" stroke="#f07b3f" strokeWidth="1.6" />
      <text x="260" y="32" fontSize="7.5" fontFamily="monospace" fill="#9aa8c2">
        ANA ŞALTER
      </text>

      {/* Robot kol (merkez) */}
      <path
        d="M128 122 L156 84 L204 102 L226 78"
        fill="none"
        stroke="#6d84a8"
        strokeWidth="10"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="128" cy="122" r="10" fill="#1c2840" stroke="#9aa8c2" strokeWidth="1.5" />
      <circle cx="156" cy="84" r="7" fill="#1c2840" stroke="#f07b3f" strokeWidth="1.5" />
      <circle cx="204" cy="102" r="6" fill="#1c2840" stroke="#9aa8c2" strokeWidth="1.5" />
      <path d="M222 72 L238 80 L226 88" fill="none" stroke="#f07b3f" strokeWidth="2.5" strokeLinecap="round" />

      {/* Hava vanası ve basınç göstergesi (sağ orta) */}
      <circle cx="228" cy="116" r="12" fill="#131c2e" stroke="#6d84a8" strokeWidth="1.4" />
      <path d="M228 116 L234 110 M216 128 H240" stroke="#f07b3f" strokeWidth="1.4" strokeLinecap="round" />
      <text x="206" y="100" fontSize="7" fontFamily="monospace" fill="#9aa8c2">
        VANA / BAR
      </text>

      {/* Kontrol paneli (sağ alt) */}
      <rect x="284" y="126" width="46" height="36" rx="3" fill="#131c2e" stroke="#6d84a8" strokeWidth="1.4" />
      <path d="M292 136 H322 M292 144 H314" stroke="#9aa8c2" strokeWidth="1.4" />
      <text x="276" y="120" fontSize="7" fontFamily="monospace" fill="#9aa8c2">
        PANEL
      </text>

      {/* Hücre girişinde operatörün küçük silueti */}
      <g transform="translate(30, 128)" aria-label="Hücre girişinde operatör silueti">
        <circle cx="14" cy="10" r="6" fill="#1c2840" stroke="#f07b3f" strokeWidth="1.3" />
        <path
          d={
            silhouette === 'broad-cap'
              ? 'M4 34 C4 20 24 20 24 34 Z'
              : 'M6 34 C6 21 22 21 22 34 Z'
          }
          fill="#1c2840"
          stroke="#f07b3f"
          strokeWidth="1.3"
        />
      </g>

      {/* 7 tıklanabilir kazanım noktası */}
      {outcomes.map((item) => {
        const done = completedIds.includes(item.id)
        const selected = selectedId === item.id
        const strokeColor = done ? '#38a169' : selected ? '#f07b3f' : '#6b7d9e'
        const fillColor = done ? '#143326' : '#131c2e'

        return (
          <g
            key={item.id}
            className="bp-node"
            transform={`translate(${item.x} ${item.y})`}
            role="button"
            tabIndex={0}
            aria-label={`${item.tamAd}: ${done ? 'tamamlandı' : 'bekliyor'}`}
            onClick={() => onSelect(item)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onSelect(item)
              }
            }}
          >
            <motion.circle
              r={selected ? 15 : 13}
              animate={{ stroke: strokeColor, fill: fillColor }}
              transition={{ duration: 0.3, ease: 'easeOut' }}
              strokeWidth={selected ? 2.4 : 1.8}
              strokeDasharray={done || selected ? undefined : '3 2'}
            />
            {done ? (
              <path
                d="M-4.5 0.5 L-1.2 3.8 L4.8 -3.2"
                fill="none"
                stroke="#7ae2a8"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : (
              <circle r="3" fill={selected ? '#f07b3f' : '#9aa8c2'} />
            )}
            <text y="23" textAnchor="middle" className="bp-node-label">
              {item.etiket}
            </text>
          </g>
        )
      })}
    </motion.svg>
  )
}
