import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeftRight, Check, ChevronLeft, ChevronRight, Languages, Layers, Shuffle, Star, StarOff, Volume2, X, XCircle } from 'lucide-react'
import type { Category, Language, PhraseListItem } from '../db/types'
import { getLanguageFlag } from '../lib/languageFlags'
import { speak } from '../lib/tts'
import { usePersistedState } from '../lib/usePersistedState'
import { useSpeakRate } from '../lib/useSpeakRate'
import { Button } from './ui/Button'
import { SegmentedControl } from './ui/SegmentedControl'
import { EditPhraseModal } from './EditPhraseModal'

type FlashFilterFlag = 'unlearned' | 'learned' | 'favorites'
type GuessDirection = 'english' | 'translation'

interface Props {
  /** The accent header strip's own background/foreground - plain colors computed from the raw
   * accent hex, independent of theme, so the strip matches LanguageTabs' header exactly. */
  headerBg: string
  headerFg: string
  headerFgMuted: string
  languages: Language[]
  categories: Category[]
  activeLanguageId: number | null
  getLanguagePhrases: (languageId: number) => Promise<PhraseListItem[]>
  onToggleLearned: (translationId: number, learned: boolean) => void
  onToggleFavorite: (translationId: number, favorite: boolean) => void
  onEditPhrase: (
    phraseConceptId: number,
    translationId: number,
    english: string,
    text: string,
    categoryName: string | null,
    phonetic: string,
    languageId: number,
  ) => Promise<void>
  onDeleteOneLanguage: (translationId: number) => Promise<void>
  onDeleteAllLanguages: (phraseConceptId: number) => Promise<void>
  onCopyToLanguages: (phraseConceptId: number, targetLanguageIds: number[]) => Promise<void>
  onClose: () => void
}

const LONG_PRESS_MS = 500

const FILTERS: { value: FlashFilterFlag; label: string }[] = [
  { value: 'unlearned', label: 'Not learned' },
  { value: 'learned', label: 'Learned' },
  { value: 'favorites', label: 'Favorites' },
]

function shuffled<T>(items: T[]): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

// This modal's surfaces are always the dark header/body (never a plain white popout), so a
// pink-outline unselected chip stays legible here - unlike the shared pillStyles.ts 'accent'
// variant (used by the Category/Sort/Bulk menus), which was changed to a dark-grey unselected
// look because that colored-border-on-transparent style disappears on their white surfaces.
function pillClass(active: boolean) {
  const base = 'rounded-xl border-2 border-fabpink px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider transition-all active:scale-95'
  return active ? `${base} bg-fabpink text-onaccent` : `${base} bg-transparent text-fabpink hover:bg-fabpink/10`
}

function cardFaceClass(isTranslation: boolean): string {
  return isTranslation ? 'bg-fabpink text-onaccent' : 'border-[3px] border-hairline bg-surface text-ink'
}

export function FlashCardsModal({
  headerBg,
  headerFg,
  headerFgMuted,
  languages,
  categories,
  activeLanguageId,
  getLanguagePhrases,
  onToggleLearned,
  onToggleFavorite,
  onEditPhrase,
  onDeleteOneLanguage,
  onDeleteAllLanguages,
  onCopyToLanguages,
  onClose,
}: Props) {
  const [step, setStep] = useState<'setup' | 'session' | 'complete'>('setup')
  const [languageId, setLanguageId] = useState<number | null>(activeLanguageId ?? languages[0]?.id ?? null)
  const [filterFlags, setFilterFlags] = useState<Set<FlashFilterFlag>>(new Set())
  const [categoryIds, setCategoryIds] = useState<Set<number>>(new Set())
  const [direction, setDirection] = useState<GuessDirection>('english')
  const [shuffle, setShuffle] = useState(false)
  const [showPhonetics, setShowPhonetics] = usePersistedState('phrasebook-show-phonetics', false)
  const [languagePhrases, setLanguagePhrases] = useState<PhraseListItem[]>([])
  const [loadingPhrases, setLoadingPhrases] = useState(false)

  const [deck, setDeck] = useState<PhraseListItem[]>([])
  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [cardDirection, setCardDirection] = useState<'forward' | 'back'>('forward')
  const [speaking, setSpeaking] = useState(false)
  const [editingCard, setEditingCard] = useState<PhraseListItem | null>(null)
  const dragStartRef = useRef<{ x: number; y: number } | null>(null)
  const pressTimer = useRef<number | null>(null)
  const longPressFired = useRef(false)
  const swipeFired = useRef(false)
  const nextSpeakRate = useSpeakRate()

  useEffect(() => {
    if (languageId == null) {
      setLanguagePhrases([])
      return
    }
    let cancelled = false
    setLoadingPhrases(true)
    getLanguagePhrases(languageId).then((list) => {
      if (cancelled) return
      setLanguagePhrases(list)
      setLoadingPhrases(false)
    })
    return () => {
      cancelled = true
    }
  }, [languageId, getLanguagePhrases])

  // Categories chosen for one language may not exist for another - reset rather than filter
  // against ids that no longer apply once the language changes.
  useEffect(() => {
    setCategoryIds(new Set())
  }, [languageId])

  // Deleting the card being studied (via the edit dialog) shrinks the deck out from under the
  // current index - keep it in range, or end the session if nothing's left.
  useEffect(() => {
    if (step !== 'session') return
    if (deck.length === 0) {
      setStep('complete')
    } else if (index > deck.length - 1) {
      setIndex(deck.length - 1)
    }
  }, [deck, step, index])

  function toggleFilterFlag(flag: FlashFilterFlag) {
    setFilterFlags((prev) => {
      const next = new Set(prev)
      if (next.has(flag)) next.delete(flag)
      else next.add(flag)
      return next
    })
  }

  function toggleCategory(id: number) {
    setCategoryIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const availableCategories = useMemo(() => {
    const map = new Map<number, string>()
    for (const p of languagePhrases) {
      if (p.categoryId != null && p.categoryName) map.set(p.categoryId, p.categoryName)
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [languagePhrases])

  const matchingPhrases = useMemo(() => {
    return languagePhrases.filter((p) => {
      if (!p.text) return false
      if (filterFlags.has('favorites') && !p.favorite) return false
      if (filterFlags.has('unlearned') && p.learned) return false
      if (filterFlags.has('learned') && !p.learned) return false
      if (categoryIds.size > 0 && (p.categoryId == null || !categoryIds.has(p.categoryId))) return false
      return true
    })
  }, [languagePhrases, filterFlags, categoryIds])

  const activeLanguage = languages.find((l) => l.id === languageId)
  const languageCode = activeLanguage?.code ?? 'en'
  const card = deck[index]
  const promptIsTranslation = direction === 'translation'
  const translationText = card ? (showPhonetics && card.phonetic ? card.phonetic : card.text) : ''
  const frontText = card ? (promptIsTranslation ? translationText : card.english) : ''
  const backText = card ? (promptIsTranslation ? card.english : translationText) : ''
  const shownIsTranslation = flipped ? !promptIsTranslation : promptIsTranslation
  const frontIsTranslation = promptIsTranslation

  function startSession() {
    setDeck(shuffle ? shuffled(matchingPhrases) : matchingPhrases)
    setIndex(0)
    setFlipped(false)
    setStep('session')
  }

  function goNext() {
    if (index >= deck.length - 1) {
      setStep('complete')
      return
    }
    setCardDirection('forward')
    setIndex((i) => i + 1)
    setFlipped(false)
  }

  function goPrev() {
    if (index === 0) return
    setCardDirection('back')
    setIndex((i) => i - 1)
    setFlipped(false)
  }

  function updateCard(patch: Partial<Pick<PhraseListItem, 'learned' | 'favorite'>>) {
    if (!card) return
    setDeck((prev) => prev.map((p, i) => (i === index ? { ...p, ...patch } : p)))
    if (patch.learned != null) onToggleLearned(card.translationId, patch.learned)
    if (patch.favorite != null) onToggleFavorite(card.translationId, patch.favorite)
  }

  function clearPressTimer() {
    if (pressTimer.current != null) {
      window.clearTimeout(pressTimer.current)
      pressTimer.current = null
    }
  }

  function handleCardPointerDown(e: React.PointerEvent) {
    longPressFired.current = false
    dragStartRef.current = { x: e.clientX, y: e.clientY }
    // Capture so a fast drag that carries the pointer outside the card's bounds still delivers
    // move/up here instead of losing the gesture - without this, onPointerLeave firing mid-swipe
    // reset the drag before pointerup could measure it, and the swipe never registered.
    e.currentTarget.setPointerCapture(e.pointerId)
    pressTimer.current = window.setTimeout(() => {
      longPressFired.current = true
      if (card) setEditingCard(card)
    }, LONG_PRESS_MS)
  }

  function handleCardPointerMove(e: React.PointerEvent) {
    const start = dragStartRef.current
    if (!start) return
    // A pointer that's already moved is swiping/dragging, not long-pressing - don't let a slow
    // drag open Edit.
    if (Math.abs(e.clientX - start.x) > 10 || Math.abs(e.clientY - start.y) > 10) clearPressTimer()
  }

  function handleCardPointerUp(e: React.PointerEvent) {
    clearPressTimer()
    const start = dragStartRef.current
    dragStartRef.current = null
    if (!start) return

    const deltaX = e.clientX - start.x
    const deltaY = e.clientY - start.y

    if (Math.abs(deltaX) < 50 || Math.abs(deltaX) < Math.abs(deltaY) * 1.5) return

    // A drag would otherwise still end in a click a moment later, which would immediately flip
    // the card that just slid in - flag it so handleCardClick can swallow that click.
    swipeFired.current = true
    if (deltaX < 0) goNext()
    else goPrev()
  }

  function handleCardPointerCancel() {
    clearPressTimer()
    dragStartRef.current = null
  }

  function handleCardClick() {
    if (longPressFired.current) {
      longPressFired.current = false
      return
    }
    if (swipeFired.current) {
      swipeFired.current = false
      return
    }
    setFlipped((f) => !f)
  }

  return (
    <div
      className="animate-modal-backdrop fixed inset-0 z-50 flex flex-col bg-appbg text-ink"
      style={{ paddingTop: 'var(--safe-area-inset-top, 0px)', paddingBottom: 'var(--safe-area-inset-bottom, 0px)' }}
    >
      <header className="flex flex-col gap-3 px-4 py-3 shrink-0 rounded-b-3xl" style={{ backgroundColor: headerBg, color: headerFg }}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {step === 'session' ? (
              <button
                onClick={() => setStep('setup')}
                className="rounded-[10px] p-1.5 -ml-1.5 hover:bg-ctlbg active:scale-90 transition-all"
                style={{ color: headerFgMuted }}
                aria-label="Back to settings"
              >
                <ChevronLeft size={20} strokeWidth={2} />
              </button>
            ) : (
              <Layers size={20} strokeWidth={2} />
            )}
            <h1 className="text-lg font-bold tracking-tight">Flash Cards</h1>
          </div>
          <div className="flex items-center gap-3">
            {step === 'session' && (
              <span className="text-sm font-medium" style={{ color: headerFgMuted }}>
                {index + 1} / {deck.length}
              </span>
            )}
            <button
              onClick={onClose}
              className="rounded-[10px] p-2 hover:bg-ctlbg active:scale-90 transition-all"
              style={{ color: headerFgMuted }}
              aria-label="Close flash cards"
            >
              <X size={20} strokeWidth={2} />
            </button>
          </div>
        </div>
        {step === 'session' && (
          <div className="h-2 w-full overflow-hidden rounded bg-ctlbg" aria-hidden="true">
            <div
              className="h-full rounded transition-[width] duration-300 ease-out"
              style={{ backgroundColor: headerFg, width: deck.length > 0 ? `${((index + 1) / deck.length) * 100}%` : '0%' }}
            />
          </div>
        )}
      </header>

      {step === 'setup' && (
        <>
          <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-5">
            {languages.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-12 text-center">
                <p className="font-brand text-xl font-bold tracking-[-0.035em] text-ink">Start your phrasebook.</p>
                <p className="max-w-xs text-sm leading-relaxed text-muted">Close Flash Cards and add your first language to get started.</p>
              </div>
            ) : (
              <>
                <section>
                  <h2 className="text-[11px] font-bold uppercase tracking-wider text-ink mb-2">Language</h2>
                  <div className="flex flex-wrap gap-2">
                    {languages.map((lang) => (
                      <button key={lang.id} onClick={() => setLanguageId(lang.id)} className={pillClass(languageId === lang.id)}>
                        <span className="text-base leading-none mr-1.5" aria-hidden="true">
                          {getLanguageFlag(lang.code)}
                        </span>
                        {lang.name}
                      </button>
                    ))}
                    {activeLanguage?.phoneticsEnabled && (
                      <button
                        type="button"
                        onClick={() => setShowPhonetics((v) => !v)}
                        aria-pressed={showPhonetics}
                        className={`flex items-center gap-1.5 ${pillClass(showPhonetics)}`}
                        title={showPhonetics ? 'Show native script' : 'Show phonetic translation'}
                      >
                        <Languages size={16} strokeWidth={2} />
                        {showPhonetics ? 'Phonetics' : 'Native'}
                      </button>
                    )}
                  </div>
                </section>

                <section>
                  <h2 className="text-[11px] font-bold uppercase tracking-wider text-ink mb-2">Phrases</h2>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => setFilterFlags(new Set())} className={pillClass(filterFlags.size === 0)}>
                      All
                    </button>
                    {FILTERS.map((f) => (
                      <button key={f.value} onClick={() => toggleFilterFlag(f.value)} className={pillClass(filterFlags.has(f.value))}>
                        {f.label}
                      </button>
                    ))}
                  </div>
                </section>

                {availableCategories.length > 0 && (
                  <section>
                    <h2 className="text-[11px] font-bold uppercase tracking-wider text-ink mb-2">Category</h2>
                    <div className="flex flex-wrap gap-2">
                      <button onClick={() => setCategoryIds(new Set())} className={pillClass(categoryIds.size === 0)}>
                        All categories
                      </button>
                      {availableCategories.map((c) => (
                        <button key={c.id} onClick={() => toggleCategory(c.id)} className={pillClass(categoryIds.has(c.id))}>
                          {c.name}
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                <section>
                  <h2 className="text-[11px] font-bold uppercase tracking-wider text-ink mb-2">Guess via</h2>
                  <SegmentedControl
                    value={direction}
                    onChange={setDirection}
                    options={[
                      { value: 'english', label: 'English' },
                      { value: 'translation', label: activeLanguage?.name ?? 'Translation' },
                    ]}
                  />
                </section>

                <section>
                  <h2 className="text-[11px] font-bold uppercase tracking-wider text-ink mb-2">Order</h2>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => setShuffle((s) => !s)} className={pillClass(shuffle) + ' flex items-center gap-1.5'}>
                      <Shuffle size={15} strokeWidth={2.5} />
                      Shuffle cards
                    </button>
                  </div>
                </section>
              </>
            )}
          </div>

          {languages.length > 0 && (
            <footer className="px-4 py-4 border-t border-hairline shrink-0">
              <p className="text-sm text-muted mb-3 text-center">
                {loadingPhrases ? 'Loading phrases…' : `${matchingPhrases.length} phrase${matchingPhrases.length === 1 ? '' : 's'} match`}
              </p>
              <Button onClick={startSession} disabled={matchingPhrases.length === 0 || loadingPhrases} className="w-full px-5 py-3 text-base">
                Start
              </Button>
            </footer>
          )}
        </>
      )}

      {step === 'session' && card && (
        <div className="flex-1 flex flex-col px-4 py-4 min-h-0">
          <div className="flex items-center justify-center pb-3 shrink-0">
            <Button
              variant="outline"
              onClick={() => {
                setDirection((d) => (d === 'english' ? 'translation' : 'english'))
                setFlipped(false)
              }}
              className="flex items-center gap-1.5 px-4 py-2.5 text-xs"
              title="Swap guess direction"
            >
              <ArrowLeftRight size={16} strokeWidth={2.5} className="text-fabpink" />
              Guess via {promptIsTranslation ? 'English' : (activeLanguage?.name ?? 'Translation')}
            </Button>
          </div>

          <div className="flex-1 flex flex-col items-center justify-center gap-4 min-h-0">
            <button
              key={index}
              onClick={handleCardClick}
              onPointerDown={handleCardPointerDown}
              onPointerMove={handleCardPointerMove}
              onPointerUp={handleCardPointerUp}
              onPointerCancel={handleCardPointerCancel}
              className="animate-slide-in w-full max-w-sm aspect-square shrink-0 select-none active:scale-[0.99] transition-transform touch-pan-y"
              style={{ '--slide-from': cardDirection === 'forward' ? '24px' : '-24px', perspective: '1200px' } as React.CSSProperties}
              title="Tap to flip, long-press to edit"
            >
              <div
                className="relative h-full w-full transition-transform duration-500 ease-out"
                style={{ transformStyle: 'preserve-3d', transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)' }}
              >
                <div
                  className={`absolute inset-0 flex flex-col items-center justify-center gap-4 overflow-y-auto rounded-2xl px-6 py-10 text-center ${cardFaceClass(frontIsTranslation)}`}
                  style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' } as React.CSSProperties}
                >
                  <span className={`text-[11px] font-bold uppercase tracking-wider ${frontIsTranslation ? 'text-onaccent/80' : 'text-muted'}`}>Tap to reveal</span>
                  <span className="text-2xl font-bold leading-snug break-words">{frontText || <span className="italic opacity-60">&mdash;</span>}</span>
                </div>
                <div
                  className={`absolute inset-0 flex flex-col items-center justify-center gap-4 overflow-y-auto rounded-2xl px-6 py-10 text-center ${cardFaceClass(!frontIsTranslation)}`}
                  style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden', transform: 'rotateY(180deg)' } as React.CSSProperties}
                >
                  <span className={`text-[11px] font-bold uppercase tracking-wider ${!frontIsTranslation ? 'text-onaccent/80' : 'text-muted'}`}>
                    {promptIsTranslation ? 'English' : (activeLanguage?.name ?? 'Translation')}
                  </span>
                  <span className="text-2xl font-bold leading-snug break-words">{backText || <span className="italic opacity-60">&mdash;</span>}</span>
                </div>
              </div>
            </button>

            <div className="w-full max-w-sm flex items-center justify-between gap-3 shrink-0">
              <Button variant="outline" onClick={goPrev} disabled={index === 0} className="flex-1 flex items-center justify-center gap-1 py-3 text-sm">
                <ChevronLeft size={18} strokeWidth={2} /> Previous
              </Button>
              <Button onClick={goNext} className="flex-1 flex items-center justify-center gap-1 py-3 text-sm">
                {index === deck.length - 1 ? 'Finish' : 'Next'} <ChevronRight size={18} strokeWidth={2} />
              </Button>
            </div>

            <div className="flex items-center justify-center gap-3 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  if (!shownIsTranslation) return
                  setSpeaking(true)
                  try {
                    await speak(card.text, languageCode, nextSpeakRate(card.translationId))
                  } finally {
                    setSpeaking(false)
                  }
                }}
                disabled={!shownIsTranslation}
                className={`flex shrink-0 size-11 items-center justify-center rounded-xl border-2 disabled:opacity-25 transition-colors ${
                  speaking ? 'border-fabpink bg-transparent text-fabpink' : 'border-fabpink bg-fabpink text-onaccent'
                }`}
                aria-label="Speak"
                title="Speak"
              >
                <Volume2 size={21} strokeWidth={2} />
              </button>
              <button
                onClick={() => updateCard({ favorite: !card.favorite })}
                className={`flex h-11 w-32 shrink-0 items-center justify-center gap-1.5 rounded-xl border-2 border-fabpink text-[11px] font-bold uppercase tracking-wider transition-all active:scale-95 ${
                  card.favorite ? 'bg-fabpink text-onaccent' : 'bg-transparent text-fabpink hover:bg-fabpink/10'
                }`}
              >
                {card.favorite ? <StarOff size={15} strokeWidth={2.5} /> : <Star size={15} strokeWidth={2.5} />}
                {card.favorite ? 'Unfavorite' : 'Favorite'}
              </button>
              <button
                onClick={() => updateCard({ learned: !card.learned })}
                className={`flex h-11 w-32 shrink-0 items-center justify-center gap-1.5 rounded-xl border-2 border-fabpink text-[11px] font-bold uppercase tracking-wider transition-all active:scale-95 ${
                  card.learned ? 'bg-fabpink text-onaccent' : 'bg-transparent text-fabpink hover:bg-fabpink/10'
                }`}
              >
                {card.learned ? <XCircle size={15} strokeWidth={2.5} /> : <Check size={15} strokeWidth={2.5} />}
                {card.learned ? 'Unlearn' : 'Learned'}
              </button>
            </div>
          </div>
        </div>
      )}

      {step === 'complete' && (
        <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6 text-center">
          <Layers size={40} strokeWidth={1.5} className="text-fabpink" />
          <h2 className="text-xl font-bold">Deck complete</h2>
          <p className="text-sm text-muted">
            You reviewed {deck.length} phrase{deck.length === 1 ? '' : 's'}.
          </p>
          <div className="flex flex-col gap-2 w-full max-w-xs mt-2">
            <Button
              onClick={() => {
                setIndex(0)
                setFlipped(false)
                setStep('session')
              }}
              className="px-5 py-3 text-sm"
            >
              Study again
            </Button>
            <Button variant="outline" onClick={() => setStep('setup')} className="px-5 py-3 text-sm">
              Change settings
            </Button>
            <Button variant="outline" onClick={onClose} className="px-5 py-3 text-sm">
              Close
            </Button>
          </div>
        </div>
      )}

      {editingCard && (
        <EditPhraseModal
          phrase={editingCard}
          languageCode={languageCode}
          languageName={activeLanguage?.name ?? ''}
          phoneticsEnabled={activeLanguage?.phoneticsEnabled ?? false}
          categories={categories}
          languages={languages}
          onClose={() => setEditingCard(null)}
          onSubmit={async (english, text, categoryName, phonetic) => {
            await onEditPhrase(editingCard.phraseConceptId, editingCard.translationId, english, text, categoryName, phonetic, editingCard.languageId)
            const patch = { english, text, categoryName, phonetic }
            setLanguagePhrases((prev) => prev.map((p) => (p.translationId === editingCard.translationId ? { ...p, ...patch } : p)))
            setDeck((prev) => prev.map((p) => (p.translationId === editingCard.translationId ? { ...p, ...patch } : p)))
          }}
          onDeleteOneLanguage={async (translationId) => {
            await onDeleteOneLanguage(translationId)
            setLanguagePhrases((prev) => prev.filter((p) => p.translationId !== translationId))
            setDeck((prev) => prev.filter((p) => p.translationId !== translationId))
          }}
          onDeleteAllLanguages={async (phraseConceptId) => {
            await onDeleteAllLanguages(phraseConceptId)
            setLanguagePhrases((prev) => prev.filter((p) => p.phraseConceptId !== phraseConceptId))
            setDeck((prev) => prev.filter((p) => p.phraseConceptId !== phraseConceptId))
          }}
          onCopyToLanguages={(targetLanguageIds) => onCopyToLanguages(editingCard.phraseConceptId, targetLanguageIds)}
        />
      )}
    </div>
  )
}
