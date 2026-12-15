import { useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Check, GripVertical, Star, Volume2 } from 'lucide-react'
import type { Language } from '../db/types'
import { speak } from '../lib/tts'
import { motionSafeSpring, spatialFast, usePrefersReducedMotion } from '../lib/motionPresets'
import { useSpeakRate } from '../lib/useSpeakRate'
import type { PhraseListItem } from '../db/types'
import { PhraseActionSheet } from './PhraseActionSheet'
import { LoadingIndicator } from './ui/LoadingIndicator'

const LONG_PRESS_MS = 500
/** Horizontal drag distance (px) past which releasing commits the swipe action. */
const SWIPE_TRIGGER_PX = 72
/** Hard cap on how far the row visually slides, however far the pointer travels. */
const SWIPE_MAX_PX = 96

interface Props {
  phrase: PhraseListItem
  languageCode: string
  otherLanguages: Language[]
  /** True while this phrase's translation is still being generated in the background (new-language auto-translate). */
  translating?: boolean
  showPhonetics?: boolean
  /** Historically swapped which line came first for translation-sorted lists - the tile's text is
   * now always translation-first, so this no longer affects layout, but stays wired since
   * PhraseList still derives and passes it from the active sort mode. */
  translationFirst?: boolean
  onToggleLearned: (id: number, learned: boolean) => void
  onToggleFavorite: (id: number, favorite: boolean) => void
  onEdit: (phrase: PhraseListItem) => void
  onDeleteOneLanguage: (translationId: number) => Promise<void>
  onDeleteAllLanguages: (phraseConceptId: number) => Promise<void>
  onCopyToLanguages: (phraseConceptId: number, targetLanguageIds: number[]) => Promise<void>
  selectionMode?: boolean
  selected?: boolean
  onToggleSelect?: (translationId: number) => void
  /** Present when this row can be drag-reordered - wire its onPointerDown to the grip handle. */
  dragHandleProps?: { onPointerDown: (e: React.PointerEvent) => void }
  dragging?: boolean
}

export function PhraseRow({
  phrase,
  languageCode,
  otherLanguages,
  translating = false,
  showPhonetics = false,
  onToggleLearned,
  onToggleFavorite,
  onEdit,
  onDeleteOneLanguage,
  onDeleteAllLanguages,
  onCopyToLanguages,
  selectionMode = false,
  selected = false,
  onToggleSelect,
  dragHandleProps,
  dragging = false,
}: Props) {
  const reducedMotion = usePrefersReducedMotion()
  const [actionSheetOpen, setActionSheetOpen] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const nextSpeakRate = useSpeakRate()
  const rowRef = useRef<HTMLDivElement>(null)
  const pressTimer = useRef<number | null>(null)
  const longPressFired = useRef(false)
  const pressStart = useRef<{ x: number; y: number } | null>(null)
  const displayedTranslation = showPhonetics && phrase.phonetic ? phrase.phonetic : phrase.text

  // Swipe-to-toggle: right reveals "favorite", left reveals "learned" - off while selecting (tap
  // already means something else there) or while a drag handle is on offer (reorder mode).
  const swipeEnabled = !selectionMode && !dragHandleProps
  const swipeState = useRef<{ startX: number; startY: number; active: boolean; dx: number } | null>(null)
  const [swipeX, setSwipeX] = useState(0)
  const [swiping, setSwiping] = useState(false)

  function clearPressTimer() {
    if (pressTimer.current != null) {
      window.clearTimeout(pressTimer.current)
      pressTimer.current = null
    }
  }

  function handlePointerDown(e: React.PointerEvent) {
    if (selectionMode) return
    longPressFired.current = false
    pressStart.current = { x: e.clientX, y: e.clientY }
    pressTimer.current = window.setTimeout(() => {
      longPressFired.current = true
      setActionSheetOpen(true)
      try {
        navigator.vibrate?.(15)
      } catch {
        // vibration unsupported/denied - the sheet still opens, this is just a nicety
      }
    }, LONG_PRESS_MS)
    if (swipeEnabled) swipeState.current = { startX: e.clientX, startY: e.clientY, active: false, dx: 0 }
  }

  function handlePointerMove(e: React.PointerEvent) {
    const start = pressStart.current
    if (start && (Math.abs(e.clientX - start.x) > 10 || Math.abs(e.clientY - start.y) > 10)) clearPressTimer()

    const swipe = swipeState.current
    if (!swipe) return
    const dx = e.clientX - swipe.startX
    const dy = e.clientY - swipe.startY
    if (!swipe.active) {
      // More vertical than horizontal so far - this is a scroll, not a swipe, so stop tracking it.
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
        swipeState.current = null
        return
      }
      if (Math.abs(dx) < 10) return
      swipe.active = true
      setSwiping(true)
    }
    swipe.dx = Math.max(-SWIPE_MAX_PX, Math.min(SWIPE_MAX_PX, dx))
    setSwipeX(swipe.dx)
  }

  function handlePointerUp() {
    clearPressTimer()
    pressStart.current = null
    const swipe = swipeState.current
    swipeState.current = null
    if (swipe?.active) {
      if (swipe.dx >= SWIPE_TRIGGER_PX) onToggleFavorite(phrase.translationId, !phrase.favorite)
      else if (swipe.dx <= -SWIPE_TRIGGER_PX) onToggleLearned(phrase.translationId, !phrase.learned)
    }
    setSwiping(false)
    setSwipeX(0)
  }

  function handleClick() {
    if (longPressFired.current) {
      longPressFired.current = false
      return
    }
    if (selectionMode) onToggleSelect?.(phrase.translationId)
  }

  return (
    <div className="flex items-center gap-1.5">
      <motion.div
        ref={rowRef}
        whileTap={{ scale: 0.99 }}
        transition={motionSafeSpring(spatialFast, reducedMotion)}
        className="relative min-w-0 flex-1 overflow-hidden rounded-2xl select-none"
      >
        {swipeEnabled && (
          <>
            <div className="absolute inset-y-0 left-0 flex w-20 items-center justify-center bg-fabpink text-onaccent" aria-hidden="true">
              <Star size={20} strokeWidth={2.5} fill="currentColor" />
            </div>
            <div className="absolute inset-y-0 right-0 flex w-20 items-center justify-center bg-fabpink text-onaccent" aria-hidden="true">
              <Check size={20} strokeWidth={2.5} />
            </div>
          </>
        )}

        <motion.div
          animate={{ x: swipeX }}
          transition={swiping ? { duration: 0 } : motionSafeSpring(spatialFast, reducedMotion)}
          className={`relative transition-colors ${
            selectionMode && selected ? 'bg-acctint' : dragging ? 'bg-surfacehover' : 'bg-surface'
          }`}
        >
          <div
            className="relative flex cursor-pointer items-center gap-3 pl-[10px] pr-[12px] py-[10px] [-webkit-touch-callout:none]"
            style={{ touchAction: swipeEnabled ? 'pan-y' : undefined }}
            onClick={handleClick}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={handlePointerUp}
            onContextMenu={(e) => e.preventDefault()}
            title={selectionMode ? 'Tap to select' : 'Press and hold for options'}
          >
            <button
              type="button"
              onClick={async (e) => {
                e.stopPropagation()
                setSpeaking(true)
                try {
                  await speak(phrase.text, languageCode, nextSpeakRate(phrase.translationId))
                } finally {
                  setSpeaking(false)
                }
              }}
              disabled={!phrase.text}
              className={`flex shrink-0 size-11 items-center justify-center rounded-xl border-2 disabled:opacity-25 transition-colors ${
                speaking ? 'border-fabpink bg-transparent text-fabpink' : 'border-fabpink bg-fabpink text-onaccent'
              }`}
              aria-label="Speak phrase"
              title="Speak"
            >
              <Volume2 size={21} strokeWidth={2} />
            </button>

            <div className="min-w-0 flex-1 py-0.5">
              <div className="sm:truncate text-base leading-6">
                {displayedTranslation ? (
                  <span className="font-semibold text-ink">{displayedTranslation}</span>
                ) : translating ? (
                  <span className="inline-flex items-center gap-1 italic text-muted">
                    <LoadingIndicator size={12} className="text-fabpink" />
                    Translating&hellip;
                  </span>
                ) : (
                  <span className="italic text-muted">needs translation</span>
                )}
              </div>
              <div className="sm:truncate flex items-center gap-1 text-sm leading-5 text-muted">
                {phrase.favorite && <Star size={13} strokeWidth={2} fill="currentColor" className="shrink-0 text-fabpink" aria-label="Favorite" />}
                <span className="truncate">{phrase.english}</span>
              </div>
            </div>

            <div className="shrink-0 flex items-center justify-end gap-0.5">
              {phrase.learned && (
                <span
                  aria-label="Learned"
                  className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-fabpink text-onaccent"
                >
                  <Check size={18} strokeWidth={2.5} />
                </span>
              )}
            </div>

            {dragHandleProps && !selectionMode && (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation()
                  dragHandleProps.onPointerDown(e)
                }}
                onClick={(e) => e.stopPropagation()}
                className="shrink-0 touch-none rounded-[10px] p-1.5 text-muted hover:bg-surfacehover active:cursor-grabbing cursor-grab"
                aria-label="Drag to reorder"
                title="Drag to reorder"
              >
                <GripVertical size={16} strokeWidth={2} />
              </button>
            )}
          </div>
        </motion.div>

        {actionSheetOpen && (
          <PhraseActionSheet
            phrase={phrase}
            otherLanguages={otherLanguages}
            onToggleLearned={() => onToggleLearned(phrase.translationId, !phrase.learned)}
            onToggleFavorite={() => onToggleFavorite(phrase.translationId, !phrase.favorite)}
            onEdit={() => onEdit(phrase)}
            onDeleteOneLanguage={onDeleteOneLanguage}
            onDeleteAllLanguages={onDeleteAllLanguages}
            onCopyToLanguages={onCopyToLanguages}
            onClose={() => setActionSheetOpen(false)}
          />
        )}
      </motion.div>

      {selectionMode && (
        <div
          className="shrink-0 flex items-center justify-center size-8"
          role="checkbox"
          aria-checked={selected}
          onClick={() => onToggleSelect?.(phrase.translationId)}
        >
          <span
            className={`size-6 shrink-0 rounded-full border-[2.5px] border-fabpink transition-colors ${
              selected ? 'bg-fabpink' : ''
            }`}
          />
        </div>
      )}
    </div>
  )
}
