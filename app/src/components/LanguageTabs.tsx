import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ChevronDown, Languages, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react'
import type { Language, PhraseListItem } from '../db/types'
import { getLanguageFlag } from '../lib/languageFlags'
import type { CsvPhraseRow } from '../lib/csvImport'
import { AddLanguageModal } from './AddLanguageModal'

interface Props {
  languages: Language[]
  activeLanguageId: number | null
  onSelect: (id: number) => void
  onAddLanguage: (
    name: string,
    code: string,
    includeConceptIds?: number[] | null,
    sourceLanguageId?: number | null,
    phoneticsEnabled?: boolean,
    starterPhraseKeys?: string[] | null,
  ) => Promise<void>
  onCreateLanguage: (name: string, code: string, includeConceptIds?: number[] | null) => Promise<Language>
  onImportCsv: (rows: CsvPhraseRow[], language: Language) => Promise<{ created: number; updated: number }>
  onSetLanguagePhonetics: (languageId: number, enabled: boolean) => Promise<void>
  onRemoveLanguage: (id: number) => void
  getLanguagePhrases: (languageId: number) => Promise<PhraseListItem[]>
  search: string
  onSearchChange: (value: string) => void
  phoneticsEnabled: boolean
  showPhonetics: boolean
  onToggleShowPhonetics: () => void
  /** True once a translation attempt has actually finished leaving some phrase(s) in the active
   * language untranslated - shows a retry button beside the language bar, hidden otherwise. */
  needsRetranslate: boolean
  onRetranslate: () => void
  /** False collapses the phrase list's sort/view toolbar below - this bar itself always stays visible. */
  chromeVisible: boolean
  onToggleChrome: () => void
  showAddLanguage: boolean
  onOpenAddLanguage: () => void
  onCloseAddLanguage: () => void
  /** The app's overflow menu button, rendered in this row beside the collapse arrow. */
  menu: ReactNode
  /** The accent header strip's own background/foreground - plain colors computed from the raw
   * accent hex, independent of theme, so the strip looks identical in light and dark mode. */
  headerBg: string
  headerFg: string
  headerFgMuted: string
}

export function LanguageTabs({
  languages,
  activeLanguageId,
  onSelect,
  onAddLanguage,
  onCreateLanguage,
  onImportCsv,
  onSetLanguagePhonetics,
  onRemoveLanguage,
  getLanguagePhrases,
  search,
  onSearchChange,
  phoneticsEnabled,
  showPhonetics,
  onToggleShowPhonetics,
  needsRetranslate,
  onRetranslate,
  chromeVisible,
  onToggleChrome,
  showAddLanguage,
  onOpenAddLanguage,
  onCloseAddLanguage,
  menu,
  headerBg,
  headerFg,
  headerFgMuted,
}: Props) {
  const [open, setOpen] = useState(false)
  const [confirmingRemoveId, setConfirmingRemoveId] = useState<number | null>(null)
  const [searchFocused, setSearchFocused] = useState(false)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const searchExpanded = searchFocused || search.length > 0

  const activeLanguage = languages.find((l) => l.id === activeLanguageId)

  return (
    <div className="flex shrink-0 flex-col">
      <div className="flex items-center gap-1.5 px-4 py-3 rounded-b-3xl" style={{ backgroundColor: headerBg }}>
      <div className="relative flex flex-1 min-w-0 items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <button
            onClick={() => (languages.length === 0 ? onOpenAddLanguage() : setOpen((v) => !v))}
            aria-expanded={open}
            aria-controls="language-selection-panel"
            className="h-11 w-full flex items-center justify-between gap-1.5 rounded-xl bg-ctlbg px-3 text-base font-bold active:scale-[0.98] transition-all"
            style={{ color: headerFg }}
          >
            {languages.length === 0 ? (
              <>
                <Plus size={16} strokeWidth={2.5} className="shrink-0" />
                <span className="flex-1 text-left truncate">Add a language</span>
              </>
            ) : (
              <>
                <span className="shrink-0 text-base leading-none">{activeLanguage ? getLanguageFlag(activeLanguage.code) : '🌐'}</span>
                {/* With the phonetics pill or the retry-translation button also in this row,
                    there's rarely room for the full name - collapse to just the flag then and
                    leave the name for the dropdown list below. Otherwise there's space to spare,
                    so show the name too. */}
                {!phoneticsEnabled && !needsRetranslate && (
                  <span className="flex-1 min-w-0 text-left truncate">{activeLanguage?.name ?? 'Select a language'}</span>
                )}
              </>
            )}
            <ChevronDown size={18} strokeWidth={2.5} className="shrink-0" />
          </button>
        </div>

        {phoneticsEnabled && (
          <button
            type="button"
            onClick={onToggleShowPhonetics}
            aria-pressed={showPhonetics}
            className="flex h-11 w-28 shrink-0 items-center justify-center gap-1 rounded-xl bg-ctlbg px-1.5 text-[11px] font-bold uppercase tracking-wider active:scale-95 transition-all"
            style={{ color: headerFg }}
            title={showPhonetics ? 'Show native script' : 'Show phonetic translation'}
          >
            <Languages size={16} strokeWidth={2} className="shrink-0" />
            {showPhonetics ? 'Phonetic' : 'Native'}
          </button>
        )}

        {needsRetranslate && (
          <button
            type="button"
            onClick={onRetranslate}
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-ctlbg px-2.5 text-[11px] font-bold uppercase tracking-wider active:scale-95 transition-all"
            style={{ color: headerFg }}
            title="Some phrases didn't translate - retry"
          >
            <RefreshCw size={16} strokeWidth={2} className="shrink-0" />
            Retry translation
          </button>
        )}

        {/* Reserves the collapsed search control's width in the flex row so nothing has to
            reflow when the overlay below expands/collapses - it stays absolutely positioned
            the whole time instead of switching in and out of flow, which used to make a
            mid-transition frame overlap the menu button next to it. */}
        <div className="h-11 w-11 shrink-0" aria-hidden="true" />

        <div
          className={`absolute inset-y-0 right-0 z-10 flex h-11 items-center overflow-hidden rounded-xl transition-[width,background-color] duration-300 ease-out ${
            searchExpanded ? 'w-full bg-surface' : 'w-11 bg-ctlbg'
          }`}
        >
          <button
            type="button"
            onClick={() => searchInputRef.current?.focus()}
            className="absolute inset-y-0 left-0 z-20 flex w-11 shrink-0 items-center justify-center"
            aria-label="Search"
          >
            <Search size={18} strokeWidth={2} className={searchExpanded ? 'text-fabpink' : ''} style={searchExpanded ? undefined : { color: headerFg }} />
          </button>
          <input
            ref={searchInputRef}
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            onFocus={() => {
              setSearchFocused(true)
              setOpen(false)
            }}
            onBlur={() => setSearchFocused(false)}
            placeholder="Search"
            className={`h-full w-full bg-transparent pl-11 pr-8 text-base text-ink placeholder:text-muted outline-none transition-opacity duration-150 ${
              searchExpanded ? 'opacity-100' : 'pointer-events-none opacity-0'
            }`}
          />
          {searchExpanded && (
            <button
              type="button"
              onClick={() => {
                onSearchChange('')
                searchInputRef.current?.focus()
              }}
              className="absolute right-1.5 top-1/2 z-20 -translate-y-1/2 rounded-[10px] p-1 text-muted hover:text-ink transition-colors"
              aria-label="Clear search"
            >
              <X size={16} strokeWidth={2} />
            </button>
          )}
        </div>
      </div>

      {menu}

      <button
        type="button"
        onClick={onToggleChrome}
        aria-expanded={chromeVisible}
        aria-label={chromeVisible ? 'Hide sort and view bar' : 'Show sort and view bar'}
        title={chromeVisible ? 'Hide sort and view bar' : 'Show sort and view bar'}
        className="shrink-0 rounded-xl p-2.5 hover:bg-ctlbg active:scale-90 transition-all"
        style={{ color: headerFgMuted }}
      >
        <ChevronDown
          size={20}
          strokeWidth={2.5}
          className={`transition-transform duration-200 ${chromeVisible ? '' : '-rotate-90'}`}
        />
      </button>
      </div>

      {open && (
        <button
          className="fixed inset-0 z-40 cursor-default"
          onClick={() => setOpen(false)}
          aria-label="Close language menu"
        />
      )}
      <div
        id="language-selection-panel"
        className="menu-panel-reveal relative z-50 shrink-0"
        data-open={open}
        aria-hidden={!open}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="m-3 rounded-[20px] bg-surface p-2 shadow-[var(--shadow-menu)]">
            <div className="max-h-64 overflow-y-auto">
              <div className="flex flex-col gap-1">
                {languages.map((lang) => (
                  <div
                    key={lang.id}
                    className={`flex items-center gap-1 rounded-[14px] h-14 transition-colors ${
                      lang.id === activeLanguageId ? 'bg-acctint' : 'hover:bg-surfacehover'
                    }`}
                  >
                    {confirmingRemoveId === lang.id ? (
                      <div className="flex flex-1 items-center justify-end gap-1 px-2 py-1.5">
                        <button
                          onClick={() => {
                            onRemoveLanguage(lang.id)
                            setConfirmingRemoveId(null)
                          }}
                          className="rounded-[8px] px-2.5 py-1 text-xs font-bold uppercase tracking-wide bg-fabpink text-onaccent active:scale-95 transition-transform"
                        >
                          Delete
                        </button>
                        <button onClick={() => setConfirmingRemoveId(null)} className="rounded-[8px] px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-muted">
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="shrink-0 p-2 text-base leading-none" aria-hidden="true">
                          {getLanguageFlag(lang.code)}
                        </span>
                        <button
                          onClick={() => {
                            onSelect(lang.id)
                            setOpen(false)
                          }}
                          className="flex flex-1 min-w-0 flex-col items-start justify-center rounded-lg py-1 pr-2 text-left"
                        >
                          <span className="truncate text-sm font-semibold text-ink">{lang.name}</span>
                          <span className="text-xs text-muted">
                            {lang.phraseCount} phrase{lang.phraseCount === 1 ? '' : 's'}
                          </span>
                        </button>
                        <button
                          onClick={() => onSetLanguagePhonetics(lang.id, !lang.phoneticsEnabled)}
                          className={`flex h-7 shrink-0 items-center justify-center rounded-[8px] px-3 text-[11px] font-bold uppercase tracking-wide transition-colors ${
                            lang.phoneticsEnabled ? 'bg-acctint text-accink' : 'bg-surfacehover text-muted hover:text-ink'
                          }`}
                          aria-label={lang.phoneticsEnabled ? `Disable phonetics for ${lang.name}` : `Enable phonetics for ${lang.name}`}
                          title={lang.phoneticsEnabled ? 'Disable phonetics' : 'Enable phonetics'}
                        >
                          {lang.phoneticsEnabled ? 'Phonetics On' : 'Phonetics'}
                        </button>
                        <button
                          onClick={() => setConfirmingRemoveId(lang.id)}
                          className="shrink-0 rounded-[10px] bg-surfacehover p-2 text-muted hover:text-ink transition-colors"
                          aria-label={`Delete ${lang.name}`}
                        >
                          <Trash2 size={16} strokeWidth={2} />
                        </button>
                      </>
                    )}
                  </div>
                ))}
              </div>
              <button
                onClick={() => {
                  setOpen(false)
                  onOpenAddLanguage()
                }}
                className="mt-2 flex h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-acctint text-sm font-bold uppercase tracking-wide text-accink active:scale-[0.98] transition-all"
              >
                <Plus size={15} strokeWidth={2.5} />
                Add language
              </button>
            </div>
          </div>
        </div>
      </div>

      {showAddLanguage && (
        <AddLanguageModal
          languages={languages}
          activeLanguageId={activeLanguageId}
          getLanguagePhrases={getLanguagePhrases}
          onClose={onCloseAddLanguage}
          onSubmit={onAddLanguage}
          onCreateLanguage={onCreateLanguage}
          onImportCsv={onImportCsv}
        />
      )}
    </div>
  )
}
