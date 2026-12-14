import { useState } from 'react'
import { Check, ChevronLeft, Copy, Pencil, Star, Trash2 } from 'lucide-react'
import type { Language, PhraseListItem } from '../db/types'
import { getLanguageFlag } from '../lib/languageFlags'
import { Button } from './ui/Button'
import { Sheet } from './ui/Sheet'

interface Props {
  phrase: PhraseListItem
  otherLanguages: Language[]
  onToggleLearned: () => void
  onToggleFavorite: () => void
  onEdit: () => void
  onDeleteOneLanguage: (translationId: number) => Promise<void>
  onDeleteAllLanguages: (phraseConceptId: number) => Promise<void>
  onCopyToLanguages: (phraseConceptId: number, targetLanguageIds: number[]) => Promise<void>
  onClose: () => void
}

type Screen = 'main' | 'copy' | 'delete'

const rowClass =
  'flex h-[50px] w-full items-center gap-3 rounded-[14px] bg-surfacehover px-3 text-left text-[15px] font-semibold text-ink transition-colors hover:brightness-95 active:scale-[0.98]'

const backButtonClass = 'mb-3 flex items-center gap-1 text-sm font-semibold text-muted'

/** Long-press action sheet for a single phrase tile - mirrors EditPhraseModal's own copy/delete
 * sub-screens so there is exactly one implementation of each context call, not two. */
export function PhraseActionSheet({
  phrase,
  otherLanguages,
  onToggleLearned,
  onToggleFavorite,
  onEdit,
  onDeleteOneLanguage,
  onDeleteAllLanguages,
  onCopyToLanguages,
  onClose,
}: Props) {
  const [screen, setScreen] = useState<Screen>('main')
  const [copyTargetIds, setCopyTargetIds] = useState<Set<number>>(new Set())
  const [copying, setCopying] = useState(false)
  const [deleting, setDeleting] = useState(false)

  function toggleCopyTarget(id: number) {
    setCopyTargetIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function applyCopy() {
    if (copyTargetIds.size === 0) return
    setCopying(true)
    await onCopyToLanguages(phrase.phraseConceptId, [...copyTargetIds])
    setCopying(false)
    onClose()
  }

  async function handleDelete(scope: 'language' | 'all') {
    setDeleting(true)
    if (scope === 'language') await onDeleteOneLanguage(phrase.translationId)
    else await onDeleteAllLanguages(phrase.phraseConceptId)
    setDeleting(false)
    onClose()
  }

  if (screen === 'copy') {
    return (
      <Sheet onClose={onClose}>
        <button type="button" onClick={() => setScreen('main')} className={backButtonClass}>
          <ChevronLeft size={16} strokeWidth={2.5} />
          Back
        </button>
        {otherLanguages.length === 0 ? (
          <p className="text-sm text-muted">Add another language first to copy this phrase into.</p>
        ) : (
          <>
            <p className="mb-2 text-sm text-muted">Copy this phrase into:</p>
            <div className="mb-3 flex max-h-60 flex-col gap-1 overflow-y-auto">
              {otherLanguages.map((lang) => {
                const checked = copyTargetIds.has(lang.id)
                return (
                  <button
                    key={lang.id}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => toggleCopyTarget(lang.id)}
                    className="flex w-full items-center gap-2 rounded-lg px-1.5 py-2 text-left text-sm text-ink hover:bg-surfacehover transition-colors"
                  >
                    <span
                      aria-hidden="true"
                      className={`flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border-2 border-fabpink transition-colors ${checked ? 'bg-fabpink' : ''}`}
                    >
                      {checked && <Check size={12} strokeWidth={3} className="text-onaccent" />}
                    </span>
                    <span aria-hidden="true">{getLanguageFlag(lang.code)}</span>
                    {lang.name}
                  </button>
                )
              })}
            </div>
            <Button onClick={applyCopy} disabled={copying || copyTargetIds.size === 0} className="w-full px-4 py-3 text-sm font-medium">
              {copying ? 'Copying...' : 'Copy'}
            </Button>
          </>
        )}
      </Sheet>
    )
  }

  if (screen === 'delete') {
    return (
      <Sheet onClose={onClose}>
        <button type="button" onClick={() => setScreen('main')} className={backButtonClass}>
          <ChevronLeft size={16} strokeWidth={2.5} />
          Back
        </button>
        <h2 className="mb-4 text-lg font-bold tracking-tight text-ink">Delete phrase</h2>
        <div className="flex flex-col gap-2">
          <button
            onClick={() => handleDelete('language')}
            disabled={deleting}
            className="rounded-[14px] border border-fabpink px-4 py-2 text-sm font-bold uppercase tracking-wide text-fabpink hover:bg-surfacehover active:scale-95 transition-all disabled:opacity-40"
          >
            Delete from this language only
          </button>
          <Button onClick={() => handleDelete('all')} disabled={deleting} className="px-4 py-3 text-sm font-medium">
            Delete from all languages
          </Button>
        </div>
      </Sheet>
    )
  }

  return (
    <Sheet onClose={onClose}>
      <div className="mb-3 flex flex-col gap-0.5 px-1">
        <span className="text-lg font-bold leading-tight text-ink">{phrase.text || phrase.english}</span>
        {phrase.text && <span className="text-sm text-muted">{phrase.english}</span>}
      </div>
      <div className="flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => {
            onToggleLearned()
            onClose()
          }}
          className={rowClass}
        >
          <Check size={18} strokeWidth={2.5} className="text-accink" />
          {phrase.learned ? 'Mark as not learned' : 'Mark as learned'}
        </button>
        <button
          type="button"
          onClick={() => {
            onToggleFavorite()
            onClose()
          }}
          className={rowClass}
        >
          <Star size={18} strokeWidth={2.5} fill={phrase.favorite ? 'currentColor' : 'none'} className="text-accink" />
          {phrase.favorite ? 'Remove from favorites' : 'Add to favorites'}
        </button>
        <button
          type="button"
          onClick={() => {
            onEdit()
            onClose()
          }}
          className={rowClass}
        >
          <Pencil size={18} strokeWidth={2.5} className="text-ink" />
          Edit phrase
        </button>
        <button type="button" onClick={() => setScreen('copy')} className={rowClass}>
          <Copy size={18} strokeWidth={2.5} className="text-accink" />
          Copy to&hellip;
        </button>
        <button
          type="button"
          onClick={() => setScreen('delete')}
          className="flex h-[50px] w-full items-center gap-3 rounded-[14px] bg-red-500/10 px-3 text-left text-[15px] font-semibold text-red-500 transition-colors hover:bg-red-500/15 active:scale-[0.98]"
        >
          <Trash2 size={18} strokeWidth={2.5} />
          Delete
        </button>
      </div>
    </Sheet>
  )
}
