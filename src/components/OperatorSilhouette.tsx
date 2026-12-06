import { motion } from 'motion/react'
import type { KkdState } from '../game/state'
import type { SilhouetteKind } from '../game/types'

type Props = {
  silhouette?: SilhouetteKind | string
  kkd?: KkdState
  size?: number
}

const DEFAULT_KKD: KkdState = { kask: false, gozluk: 'none', eldiven: false }

export function OperatorSilhouette({ silhouette = 'broad-cap', kkd = DEFAULT_KKD, size = 86 }: Props) {
  const torsoPath =
    silhouette === 'broad-cap'
      ? 'M18 118 C18 82 28 73 50 73 C72 73 82 82 82 118 Z'
      : silhouette === 'compact-bun'
        ? 'M22 118 C22 85 32 76 50 76 C68 76 78 85 78 118 Z'
        : silhouette === 'tall-short'
          ? 'M25 118 C26 80 34 71 50 71 C66 71 74 80 75 118 Z'
          : 'M24 118 C25 83 33 74 50 74 C67 74 75 83 76 118 Z'

  const headWidth = silhouette === 'tall-short' ? 28 : 30
  const headX = 50 - headWidth / 2

  const hairContour =
    silhouette === 'compact-bun'
      ? 'M35 37 C35 23 65 23 65 37 M64 27 C72 25 74 34 66 36'
      : silhouette === 'slim-long'
        ? 'M33 56 L33 34 C33 21 67 21 67 34 L67 58'
        : silhouette === 'broad-cap'
          ? 'M34 36 C35 24 65 24 66 36'
          : 'M35 35 C37 25 63 25 65 35'

  const gogglesOffset = kkd.gozluk === 'forehead' ? -11 : 0
  const gogglesFilled = kkd.gozluk === 'eyes' || kkd.gozluk === 'forehead'

  return (
    <svg
      className="silhouette-svg"
      width={size}
      height={Math.round(size * 1.24)}
      viewBox="0 0 100 124"
      role="img"
      aria-label="Yüzsüz operatör silueti"
    >
      {/* Gövde ve baş (iki tonlu: --surface-2 dolgu, --accent ince kontür) */}
      <path d={torsoPath} fill="var(--surface-2)" stroke="var(--accent)" strokeWidth="1.5" strokeLinejoin="round" />
      <rect
        x={headX}
        y="30"
        width={headWidth}
        height="34"
        rx="14"
        fill="var(--surface-2)"
        stroke="var(--accent)"
        strokeWidth="1.5"
      />
      <path d={hairContour} fill="none" stroke="var(--accent)" strokeWidth="1.3" strokeLinecap="round" />

      {/* Kollar (blueprint teknik çizgi) */}
      <path d="M26 84 L16 105 M74 84 L84 105" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round" />

      {/* KKD: Kask */}
      <motion.path
        d="M32 34 C33 17 67 17 68 34 L72 36 H28 Z"
        animate={{
          fillOpacity: kkd.kask ? 0.92 : 0.08,
          strokeOpacity: kkd.kask ? 1 : 0.4,
        }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
        fill="var(--accent)"
        stroke="var(--accent)"
        strokeWidth="1.4"
        strokeDasharray={kkd.kask ? undefined : '3 2'}
      />

      {/* KKD: Gözlük (alında veya göz hizasında) */}
      <motion.g
        data-goggles={kkd.gozluk}
        initial={false}
        animate={{
          y: gogglesOffset,
          opacity: kkd.gozluk === 'none' ? 0.35 : 1,
        }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
      >
        <rect
          x="36"
          y="43"
          width="12"
          height="7"
          rx="2"
          fill={gogglesFilled ? 'var(--accent)' : 'none'}
          fillOpacity={gogglesFilled ? 0.88 : 0}
          stroke="var(--accent)"
          strokeWidth="1.4"
          strokeDasharray={gogglesFilled ? undefined : '2 2'}
        />
        <rect
          x="52"
          y="43"
          width="12"
          height="7"
          rx="2"
          fill={gogglesFilled ? 'var(--accent)' : 'none'}
          fillOpacity={gogglesFilled ? 0.88 : 0}
          stroke="var(--accent)"
          strokeWidth="1.4"
          strokeDasharray={gogglesFilled ? undefined : '2 2'}
        />
        <path d="M48 46.5 H52" stroke="var(--accent)" strokeWidth="1.3" />
      </motion.g>

      {/* KKD: Eldivenler */}
      <motion.g
        animate={{
          fillOpacity: kkd.eldiven ? 0.92 : 0.08,
          strokeOpacity: kkd.eldiven ? 1 : 0.4,
        }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
      >
        <rect
          x="10"
          y="102"
          width="11"
          height="11"
          rx="3"
          fill="var(--accent)"
          stroke="var(--accent)"
          strokeWidth="1.4"
          strokeDasharray={kkd.eldiven ? undefined : '2.5 2'}
        />
        <rect
          x="79"
          y="102"
          width="11"
          height="11"
          rx="3"
          fill="var(--accent)"
          stroke="var(--accent)"
          strokeWidth="1.4"
          strokeDasharray={kkd.eldiven ? undefined : '2.5 2'}
        />
      </motion.g>
    </svg>
  )
}
