import { motion } from 'motion/react'
import type { MouseEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { motionSafeSpring, spatialDefault, usePrefersReducedMotion } from '../../lib/motionPresets'

interface SheetProps {
  onClose: () => void
  children: ReactNode
  maxWidthClassName?: string
  className?: string
  /** Some forms (Add phrase) deliberately ignore a backdrop tap so typed-in-progress text isn't lost - set false to keep that. */
  dismissOnBackdropClick?: boolean
}

/**
 * Shared bottom-sheet shell (dialog on larger screens). See Dialog.tsx for the same split: CSS
 * backdrop fade, spring panel entrance. Portals to document.body - some callers (e.g. a phrase
 * tile's long-press menu) render this from deep inside a `motion.div` that gets a `transform`
 * style applied for its own tap/press animations, and `position: fixed` is positioned relative to
 * the nearest transformed ancestor instead of the viewport, which would otherwise trap the sheet
 * inside that tiny element's bounds instead of covering the screen.
 */
export function Sheet({ onClose, children, maxWidthClassName = 'sm:max-w-sm', className = '', dismissOnBackdropClick = true }: SheetProps) {
  const reducedMotion = usePrefersReducedMotion()
  function stopPropagation(event: MouseEvent) {
    event.stopPropagation()
  }

  return createPortal(
    <div
      className="animate-modal-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center"
      onClick={dismissOnBackdropClick ? onClose : undefined}
    >
      <motion.div
        initial={{ opacity: 0, y: 32 }}
        animate={{ opacity: 1, y: 0 }}
        transition={motionSafeSpring(spatialDefault, reducedMotion)}
        className={`w-full min-w-0 rounded-t-[28px] border-[1.5px] border-hairline bg-surface p-5 pb-[calc(1.25rem+var(--safe-area-inset-bottom,0px))] shadow-[var(--shadow-menu)] ${maxWidthClassName} sm:rounded-[28px] sm:pb-5 ${className}`}
        onClick={stopPropagation}
      >
        <div className="mx-auto mb-3 h-[5px] w-11 shrink-0 rounded-full bg-hairline sm:hidden" aria-hidden="true" />
        {children}
      </motion.div>
    </div>,
    document.body,
  )
}
