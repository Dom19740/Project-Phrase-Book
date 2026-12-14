import type { ReactNode } from 'react'
import { Logo, Wordmark } from './Logo'

interface Props {
  menu: ReactNode
}

/** Large brand header above LanguageTabs, carrying the wordmark - always visible, never collapsed. */
export function Header({ menu }: Props) {
  return (
    <div className="shrink-0 flex items-center gap-2 bg-appbg px-4 py-3">
      <Logo size={28} className="shrink-0 text-fabpink" />
      <Wordmark size={18} oneLine />
      <div className="ml-auto shrink-0">{menu}</div>
    </div>
  )
}
