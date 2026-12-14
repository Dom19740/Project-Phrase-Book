import type { ReactNode } from 'react'

interface Props {
  checked: boolean
  onChange: () => void
  label: ReactNode
  className?: string
}

/** Shared on/off switch row: label left, track+knob right. Replaces the small checkbox-dot rows
 * every boolean toggle used to hand-roll. */
export function Switch({ checked, onChange, label, className = '' }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className={`flex w-full items-center justify-between gap-3 py-1 text-left text-sm text-ink transition-colors ${className}`}
    >
      <span>{label}</span>
      <span
        aria-hidden="true"
        className={`relative h-7 w-[46px] shrink-0 rounded-full transition-colors ${checked ? 'bg-fabpink' : 'bg-hairline'}`}
      >
        <span className={`absolute top-1 size-5 rounded-full bg-white transition-all ${checked ? 'left-[22px]' : 'left-1'}`} />
      </span>
    </button>
  )
}
