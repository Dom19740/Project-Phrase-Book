import { motion } from 'motion/react'
import type { ReactNode, CSSProperties } from 'react'
import { motionSafeSpring, spatialFast, usePrefersReducedMotion } from '../../lib/motionPresets'

export interface SegmentedOption<T extends string> {
  value: T
  label: ReactNode
  ariaLabel?: string
  selectedStyle?: CSSProperties
}

interface SegmentedControlProps<T extends string> {
  value: T
  onChange: (value: T) => void
  options: SegmentedOption<T>[]
  className?: string
  /** Fixed 26px square options (icon-only) instead of text-sized padding - matches the accent
   * color swatches next to this control so the two button groups read as one family. */
  square?: boolean
}

export function SegmentedControl<T extends string>({ value, onChange, options, className = '', square = false }: SegmentedControlProps<T>) {
  const reducedMotion = usePrefersReducedMotion()
  return (
    <div role="group" className={`inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-surfacehover p-1.5 ${className}`}>
      {options.map((option) => {
        const selected = option.value === value
        return (
          <motion.button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={selected}
            aria-label={option.ariaLabel}
            whileTap={{ scale: 0.92 }}
            transition={motionSafeSpring(spatialFast, reducedMotion)}
            style={selected ? option.selectedStyle : undefined}
            className={`flex items-center justify-center gap-1.5 transition-colors ${
              square ? 'size-[26px] rounded-[8px]' : 'rounded-[10px] px-3.5 py-2.5 text-sm font-semibold'
            } ${
              selected ? (option.selectedStyle ? '' : 'bg-fabpink text-onaccent') : 'bg-surface text-muted hover:text-ink'
            }`}
          >
            {option.label}
          </motion.button>
        )
      })}
    </div>
  )
}
