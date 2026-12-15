import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { BookOpen, FileText, Layers, Moon, Plus, Save, Shield, Smartphone, Sparkles, Sun, TriangleAlert } from 'lucide-react'
import { AddPhraseModal } from './components/AddPhraseModal'
import { BackupModal } from './components/BackupModal'
import { BackupReminderBanner } from './components/BackupReminderBanner'
import { EditPhraseModal } from './components/EditPhraseModal'
import { ErrorBoundary } from './components/ErrorBoundary'
import { FlashCardsModal } from './components/FlashCardsModal'
import { InstallPrompt } from './components/InstallPrompt'
import { LanguageTabs } from './components/LanguageTabs'
import { LearnFavoriteSettingModal } from './components/LearnFavoriteSettingModal'
import { LoadingScreen } from './components/LoadingScreen'
import { Logo, Wordmark } from './components/Logo'
import { OnboardingFlow } from './components/OnboardingFlow'
import { PhraseList } from './components/PhraseList'
import { Button } from './components/ui/Button'
import { LoadingIndicator } from './components/ui/LoadingIndicator'
import { MenuIcon } from './components/ui/MenuIcon'
import { SegmentedControl } from './components/ui/SegmentedControl'
import { WhatsNewModal } from './components/WhatsNewModal'
import { PhraseBookProvider, usePhraseBook } from './context/PhraseBookContext'
import { LANGUAGE_OPTIONS } from './lib/languageOptions'
import { applyMaterialTheme } from './lib/materialTheme'
import { detectInstallablePlatform } from './lib/platform'
import { usePersistedState } from './lib/usePersistedState'
import { syncStatusBarStyle } from './lib/systemBars'
import { onMissingVoice, openVoiceInstallScreen } from './lib/tts'
import { syncWidgetTheme, syncWidgetShowPhonetics } from './lib/widgetRefresh'
import { onEditPhraseRequested, onQuickAddRequested, onShareLinkOpened, type EditPhraseRequest } from './lib/deepLink'
import { fetchSharedCollection } from './lib/shareImport'
import { WHATS_NEW } from './lib/whatsNew'
import type { CsvPhraseRow } from './lib/csvImport'
import type { PhraseListItem } from './db/types'

type Theme = 'dark' | 'light'

const DEFAULT_ACCENT = '#EC1D8B'
const ACCENT_COLORS = [DEFAULT_ACCENT, '#71e3ca', '#c6ff3d']

// Per-accent derived tokens that aren't computable from a single hex the way --color-fabpink's
// readable-text-on logic is - deep/tint/control-bg are fixed design values per accent, and
// accInk needs its own dark-vs-light branch since lime/teal text is unreadable on white.
const ACCENT_TOKENS: Record<
  string,
  { accDeep: string; accInkDark: string; accInkLight: string; accTint: string; ctlBg: string }
> = {
  '#EC1D8B': {
    accDeep: '#A80F60',
    accInkDark: '#EC1D8B',
    accInkLight: '#C0106F',
    accTint: 'rgba(236,29,139,.14)',
    ctlBg: 'rgba(0,0,0,.22)',
  },
  '#71e3ca': {
    accDeep: '#3BA88F',
    accInkDark: '#71e3ca',
    accInkLight: '#13766A',
    accTint: 'rgba(113,227,202,.18)',
    ctlBg: 'rgba(0,0,0,.14)',
  },
  '#c6ff3d': {
    accDeep: '#86B81B',
    accInkDark: '#c6ff3d',
    accInkLight: '#3D7A12',
    accTint: 'rgba(198,255,61,.22)',
    ctlBg: 'rgba(0,0,0,.14)',
  },
}

function getSystemTheme(): Theme {
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/** Tracks the OS-level light/dark preference live, so the app keeps following it for anyone who
 * hasn't picked a theme of their own - including when the device's setting changes after launch
 * (e.g. an evening auto dark-mode schedule), not just at first open. */
function useSystemTheme(): Theme {
  const [systemTheme, setSystemTheme] = useState<Theme>(getSystemTheme)
  useEffect(() => {
    const mql = window.matchMedia('(prefers-color-scheme: dark)')
    const handleChange = () => setSystemTheme(getSystemTheme())
    mql.addEventListener('change', handleChange)
    return () => mql.removeEventListener('change', handleChange)
  }, [])
  return systemTheme
}

/** Picks black or white text so it stays legible on a solid-fill button/badge in this accent color. */
function readableTextOn(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  const yiq = (r * 299 + g * 587 + b * 114) / 1000
  return yiq >= 128 ? '#000000' : '#ffffff'
}

function Shell() {
  const {
    loading,
    languages,
    categories,
    activeLanguageId,
    setActiveLanguageId,
    phrases,
    backgroundTranslation,
    translationIncomplete,
    backgroundPhonetics,
    phoneticsIncomplete,
    generateLanguagePhonetics,
    retranslateLanguage,
    toggleLearned,
    toggleFavorite,
    removeFavoriteOnLearn,
    setRemoveFavoriteOnLearn,
    showLearnFavoritePrompt,
    resolveLearnFavoritePrompt,
    reorder,
    addPhrase,
    editPhrase,
    deleteOneLanguage,
    deleteAllLanguages,
    bulkMarkLearned,
    bulkMarkFavorite,
    bulkDeleteOneLanguage,
    bulkDeleteAllLanguages,
    bulkChangeCategory,
    bulkCopyToLanguages,
    createCategory,
    renameCategory,
    deleteCategory,
    reorderCategories,
    createLanguage,
    setLanguagePhoneticsEnabled,
    addStartupPhrases,
    removeLanguage,
    getLanguagePhrases,
    needsBackupReminder,
    autoBackupFailing,
    backUpToFile,
    chooseBackupFolder,
    listBackups,
    loadBackup,
    loadBackupFromFile,
    applyBackupSnapshot,
    exportLanguageCsv,
    pickCsvFile,
    importLanguageCsv,
    createShareLink,
  } = usePhraseBook()
  const [showAddPhrase, setShowAddPhrase] = useState(false)
  const [showBackup, setShowBackup] = useState(false)
  const [pendingShareImport, setPendingShareImport] = useState<{
    name: string
    rows: CsvPhraseRow[]
    languageCode: string | null
    languageName: string | null
  } | null>(null)
  const [shareLinkError, setShareLinkError] = useState<string | null>(null)
  const [pendingQuickAddLanguageCode, setPendingQuickAddLanguageCode] = useState<string | null>(null)
  const [pendingEditPhraseRequest, setPendingEditPhraseRequest] = useState<EditPhraseRequest | null>(null)
  const [showFlashCards, setShowFlashCards] = useState(false)
  const [showAddLanguage, setShowAddLanguage] = useState(false)
  // Prompt to add a language whenever there are none - first launch, or after removing the last one.
  // Gated on `loading` so this doesn't fire off `languages` still being its empty initial value
  // before the DB read resolves (a cold start - e.g. via the widget's open-app button once
  // Android has killed the process - would otherwise flash this open over an already-populated
  // phrase book and leave it stuck open, since nothing else ever sets it back to false).
  useEffect(() => {
    if (loading) return
    setShowAddLanguage(languages.length === 0)
  }, [loading, languages.length])
  const [menuOpen, setMenuOpen] = useState(false)
  const [editingPhrase, setEditingPhrase] = useState<PhraseListItem | null>(null)
  const [selectionModeActive, setSelectionModeActive] = useState(false)
  const [chromeVisible, setChromeVisible] = useState(true)

  function toggleChrome() {
    setChromeVisible((visible) => !visible)
  }
  const [themeOverride, setThemeOverride] = usePersistedState<Theme | null>('phrasebook-theme', null)
  const systemTheme = useSystemTheme()
  const theme = themeOverride ?? systemTheme
  const [accent, setAccent] = usePersistedState<string>('phrasebook-accent', DEFAULT_ACCENT)
  const [showPhonetics, setShowPhonetics] = usePersistedState('phrasebook-show-phonetics', false)
  useEffect(() => {
    syncWidgetShowPhonetics(showPhonetics)
  }, [showPhonetics])
  const [search, setSearch] = useState('')
  const [onboardingSeen, setOnboardingSeen] = usePersistedState('phrasebook-onboarding-seen', false)
  const [showOnboarding, setShowOnboarding] = useState(() => !onboardingSeen)
  const appliedAccent = accent
  // The header strip's own background/foreground, computed straight from the accent hex and
  // nothing else (no theme). Applied as plain inline styles rather than a dynamically-set CSS
  // variable + Tailwind utility class - that combination needs a fresh build/restart whenever a
  // *new* class name is introduced, which bit us twice already; a literal `style` prop has no
  // such dependency and is correct the instant this renders, every time.
  const headerBg = accent
  const headerIsDark = readableTextOn(accent) === '#000000'
  const headerFg = headerIsDark ? '#000000' : '#ffffff'
  const headerFgMuted = headerIsDark ? 'rgba(0,0,0,.7)' : 'rgba(255,255,255,.8)'

  const [installPromptOffered, setInstallPromptOffered] = usePersistedState('phrasebook-install-prompt-offered', false)
  const [showInstallPrompt, setShowInstallPrompt] = useState(false)
  const [installPlatform] = useState(detectInstallablePlatform)

  const [lastSeenWhatsNewVersion, setLastSeenWhatsNewVersion] = usePersistedState<string | null>('phrasebook-whats-new-version', null)
  const [showWhatsNew, setShowWhatsNew] = useState(false)

  // Shows automatically once per version bump for existing users, but a brand-new install
  // starts already "caught up" (set in finishOnboarding below) since there's nothing new to them.
  useEffect(() => {
    if (onboardingSeen && lastSeenWhatsNewVersion !== WHATS_NEW.version) setShowWhatsNew(true)
  }, [onboardingSeen, lastSeenWhatsNewVersion])

  function dismissWhatsNew() {
    setShowWhatsNew(false)
    setLastSeenWhatsNewVersion(WHATS_NEW.version)
  }

  // Dismissing only snoozes the banner for this session - it comes back next launch if the
  // phrasebook is still unbacked-up, rather than being silenced forever after one tap.
  const [backupReminderDismissed, setBackupReminderDismissed] = useState(false)
  const [backingUp, setBackingUp] = useState(false)
  const [backupError, setBackupError] = useState<string | null>(null)

  // Same "snooze for this session" behavior as backupReminderDismissed - it comes back next
  // launch if auto-backup is still failing, rather than being silenced forever after one tap.
  const [autoBackupWarningDismissed, setAutoBackupWarningDismissed] = useState(false)

  // Set by tts.ts the first time it notices the device has no voice installed for a phrase's
  // exact dialect (e.g. "pt-PT") and is silently substituting a different one (e.g. "pt-BR").
  const [missingVoiceLanguageCode, setMissingVoiceLanguageCode] = useState<string | null>(null)
  useEffect(() => onMissingVoice(setMissingVoiceLanguageCode), [])
  const missingVoiceLanguageName =
    LANGUAGE_OPTIONS.find((l) => l.code === missingVoiceLanguageCode)?.name ?? missingVoiceLanguageCode

  async function handleBackUpNow() {
    setBackingUp(true)
    setBackupError(null)
    try {
      await backUpToFile()
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : 'Backup failed.')
    }
    setBackingUp(false)
  }

  function finishOnboarding() {
    const wasFirstOnboarding = !onboardingSeen
    setOnboardingSeen(true)
    setShowOnboarding(false)
    if (wasFirstOnboarding) setLastSeenWhatsNewVersion(WHATS_NEW.version)
    if (wasFirstOnboarding && !installPromptOffered && installPlatform) {
      setShowInstallPrompt(true)
      setInstallPromptOffered(true)
    }
  }

  async function handleAddLanguage(
    name: string,
    code: string,
    includeConceptIds?: number[] | null,
    sourceLanguageId?: number | null,
    phoneticsEnabled = false,
    starterPhraseKeys?: string[] | null,
  ) {
    const lang = await createLanguage(name, code, includeConceptIds, sourceLanguageId, phoneticsEnabled)
    if (phoneticsEnabled) setShowPhonetics(true)
    if (starterPhraseKeys && starterPhraseKeys.length > 0) {
      await addStartupPhrases(lang.id, starterPhraseKeys)
    }
  }

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    syncStatusBarStyle(headerIsDark)
  }, [headerIsDark])

  useEffect(() => {
    document.documentElement.style.setProperty('--color-fabpink', appliedAccent)
    document.documentElement.style.setProperty('--color-onaccent', readableTextOn(appliedAccent))
    const tokens = ACCENT_TOKENS[accent] ?? ACCENT_TOKENS[DEFAULT_ACCENT]
    document.documentElement.style.setProperty('--acc-deep', tokens.accDeep)
    document.documentElement.style.setProperty('--acc-ink', theme === 'light' ? tokens.accInkLight : tokens.accInkDark)
    document.documentElement.style.setProperty('--acc-tint', tokens.accTint)
    document.documentElement.style.setProperty('--ctl-bg', tokens.ctlBg)
    applyMaterialTheme(appliedAccent, theme === 'dark')
  }, [appliedAccent, theme, accent])

  useEffect(() => {
    syncWidgetTheme(theme, accent)
  }, [theme, accent])

  async function handleShareCode(code: string) {
    setShareLinkError(null)
    try {
      setPendingShareImport(await fetchSharedCollection(code))
      setShowBackup(true)
    } catch (err) {
      setShareLinkError(err instanceof Error ? err.message : 'Could not open that share link.')
    }
  }

  // Web entry point for a share link: app.travelchatter.dpbcreative.com/?share=<code>. The
  // native entry point (Android App Links) is the separate onShareLinkOpened listener below -
  // browsers have no equivalent OS-level link interception for a plain web page.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const code = params.get('share')
    if (!code) return
    handleShareCode(code)
    params.delete('share')
    const rest = params.toString()
    window.history.replaceState(null, '', rest ? `${window.location.pathname}?${rest}` : window.location.pathname)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => onShareLinkOpened(handleShareCode), [])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => onQuickAddRequested(setPendingQuickAddLanguageCode), [])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => onEditPhraseRequested(setPendingEditPhraseRequest), [])

  // Deferred until languages have finished loading (a cold start from the widget's + button can
  // fire this before the DB read resolves) so the language lookup below has something to match.
  useEffect(() => {
    if (!pendingQuickAddLanguageCode || loading) return
    const lang = languages.find((l) => l.code === pendingQuickAddLanguageCode)
    if (lang) setActiveLanguageId(lang.id)
    setShowAddPhrase(true)
    setPendingQuickAddLanguageCode(null)
  }, [pendingQuickAddLanguageCode, loading, languages, setActiveLanguageId])

  // Same deferred-until-loaded guard as the quick-add effect above - a cold start from tapping a
  // widget phrase row can fire this before the DB read resolves. The widget only knows the
  // translation's language code and id (it reads the db directly, not through this context), so
  // the matching PhraseListItem has to be fetched fresh rather than assumed already in `phrases`
  // (which only ever holds the *active* language's list, and the tapped widget may be showing a
  // different one than whatever tab was last open).
  useEffect(() => {
    if (!pendingEditPhraseRequest || loading) return
    const { languageCode, translationId } = pendingEditPhraseRequest
    const lang = languages.find((l) => l.code === languageCode)
    setPendingEditPhraseRequest(null)
    if (!lang) return
    setActiveLanguageId(lang.id)
    void getLanguagePhrases(lang.id).then((list) => {
      const match = list.find((p) => p.translationId === translationId)
      if (match) setEditingPhrase(match)
    })
  }, [pendingEditPhraseRequest, loading, languages, setActiveLanguageId, getLanguagePhrases])

  if (loading) {
    return <LoadingScreen />
  }

  const activeLanguage = languages.find((l) => l.id === activeLanguageId)
  const activeLanguageCode = activeLanguage?.code ?? 'en'
  const activeLanguageName = activeLanguage?.name ?? ''
  const activeLanguagePhoneticsEnabled = activeLanguage?.phoneticsEnabled ?? false
  // Only ever true once a translation attempt has actually finished leaving phrases blank - never
  // while one is still in flight, so this doesn't flash on for the ordinary moment right after
  // adding a language or a phrase, before the background translation call has even landed.
  const needsRetranslate =
    backgroundTranslation?.languageId !== activeLanguageId && phrases.some((p) => p.english.trim() && !p.text.trim())

  // Flash cards can study a language other than the active tab, so the edit modal must resolve
  // its language from the phrase being edited rather than assuming the active tab's language.
  const editingLanguage = editingPhrase ? languages.find((l) => l.id === editingPhrase.languageId) : undefined
  const editingLanguageCode = editingLanguage?.code ?? 'en'
  const editingLanguageName = editingLanguage?.name ?? ''

  return (
    <div className="flex h-full flex-col bg-appbg text-ink">
      {/* Fills the status bar's reserved area with the header's own color - Android 15+ forces
          edge-to-edge (the OS won't paint the bar itself), so this is what makes the status bar
          read as matching the header instead of the app background behind it. */}
      <div className="shrink-0" style={{ height: 'var(--safe-area-inset-top, 0px)', backgroundColor: headerBg }} />
      <LanguageTabs
        menu={
          <div className="relative shrink-0">
            <button
              onClick={() => setMenuOpen((v) => !v)}
              className={`rounded-xl p-2.5 hover:bg-ctlbg active:scale-90 transition-all ${menuOpen ? 'bg-ctlbg' : ''}`}
              style={{ color: menuOpen ? headerFg : headerFgMuted }}
              aria-label="Menu"
              aria-expanded={menuOpen}
              title="Menu"
            >
              <MenuIcon open={menuOpen} size={20} />
            </button>

            {menuOpen && (
              <>
                <button className="fixed inset-0 z-40 cursor-default" onClick={() => setMenuOpen(false)} aria-label="Close menu" />
                <div className="animate-menu-open absolute right-0 top-full z-50 mt-2 w-64 rounded-2xl border border-hairline bg-surface p-1.5 shadow-[var(--shadow-menu)]">
                  <div className="mb-1 flex items-center gap-2 border-b border-hairline px-2.5 pb-2 pt-1">
                    <Logo size={22} className="shrink-0 text-fabpink" />
                    <Wordmark size={14} oneLine />
                  </div>
                  <button
                    onClick={() => {
                      setShowFlashCards(true)
                      setMenuOpen(false)
                    }}
                    disabled={languages.length === 0}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-sm text-left text-ink hover:bg-surfacehover transition-colors disabled:opacity-40 disabled:hover:bg-transparent"
                  >
                    <Layers size={16} strokeWidth={2} className="text-fabpink" />
                    Flash Cards
                  </button>
                  <button
                    onClick={() => {
                      setShowBackup(true)
                      setMenuOpen(false)
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-sm text-left text-ink hover:bg-surfacehover transition-colors"
                  >
                    <Save size={16} strokeWidth={2} className="text-fabpink" />
                    Backup & Share
                  </button>
                  <button
                    onClick={() => {
                      setShowOnboarding(true)
                      setMenuOpen(false)
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-sm text-left text-ink hover:bg-surfacehover transition-colors"
                  >
                    <BookOpen size={16} strokeWidth={2} className="text-fabpink" />
                    How to Use
                  </button>
                  <button
                    onClick={() => {
                      setShowWhatsNew(true)
                      setMenuOpen(false)
                    }}
                    className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-sm text-left text-ink hover:bg-surfacehover transition-colors"
                  >
                    <Sparkles size={16} strokeWidth={2} className="text-fabpink" />
                    What's New
                  </button>
                  {installPlatform && (
                    <button
                      onClick={() => {
                        setShowInstallPrompt(true)
                        setMenuOpen(false)
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-sm text-left text-ink hover:bg-surfacehover transition-colors"
                    >
                      <Smartphone size={16} strokeWidth={2} className="text-fabpink" />
                      {installPlatform === 'ios' ? 'Add to Home Screen' : 'Get the app'}
                    </button>
                  )}

                  <div className="mt-1 border-t border-hairline px-2.5 pt-2 pb-1">
                    <div className="flex items-center gap-1.5">
                      <SegmentedControl
                        value={theme}
                        onChange={setThemeOverride}
                        options={[
                          {
                            value: 'light',
                            label: <Sun size={16} strokeWidth={2} />,
                            ariaLabel: 'Light theme',
                            selectedStyle: { backgroundColor: appliedAccent, color: readableTextOn(appliedAccent) },
                          },
                          {
                            value: 'dark',
                            label: <Moon size={16} strokeWidth={2} />,
                            ariaLabel: 'Dark theme',
                            selectedStyle: { backgroundColor: appliedAccent, color: readableTextOn(appliedAccent) },
                          },
                        ]}
                        square
                      />
                      <div className="mx-0.5 h-4 w-px shrink-0 bg-hairline" />
                      {ACCENT_COLORS.map((color) => (
                        <button
                          key={color}
                          onClick={() => setAccent(color)}
                          aria-label={`Use accent color ${color}`}
                          aria-pressed={accent === color}
                          className="size-[26px] shrink-0 rounded-[8px] border-2 transition-transform active:scale-90"
                          style={
                            accent === color
                              ? { backgroundColor: color, borderColor: color }
                              : { backgroundColor: 'transparent', borderColor: color }
                          }
                        />
                      ))}
                    </div>
                  </div>

                  <div className="mt-1 border-t border-hairline pt-2">
                    <a
                      href="https://travelchatter.dpbcreative.com/privacy.html"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-sm text-left text-muted hover:bg-surfacehover transition-colors"
                    >
                      <Shield size={16} strokeWidth={2} className="text-muted" />
                      Privacy Policy
                    </a>
                    <a
                      href="https://travelchatter.dpbcreative.com/terms.html"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-sm text-left text-muted hover:bg-surfacehover transition-colors"
                    >
                      <FileText size={16} strokeWidth={2} className="text-muted" />
                      Terms & Conditions
                    </a>
                  </div>
                </div>
              </>
            )}
          </div>
        }
        headerBg={headerBg}
        headerFg={headerFg}
        headerFgMuted={headerFgMuted}
        languages={languages}
        activeLanguageId={activeLanguageId}
        onSelect={setActiveLanguageId}
        onAddLanguage={handleAddLanguage}
        onCreateLanguage={createLanguage}
        onImportCsv={importLanguageCsv}
        onSetLanguagePhonetics={async (languageId, enabled) => {
          await setLanguagePhoneticsEnabled(languageId, enabled)
          if (enabled) setShowPhonetics(true)
        }}
        onRemoveLanguage={removeLanguage}
        getLanguagePhrases={getLanguagePhrases}
        search={search}
        onSearchChange={setSearch}
        phoneticsEnabled={activeLanguagePhoneticsEnabled}
        showPhonetics={showPhonetics}
        onToggleShowPhonetics={() => setShowPhonetics((value) => !value)}
        needsRetranslate={needsRetranslate}
        onRetranslate={() => activeLanguageId != null && retranslateLanguage(activeLanguageId)}
        showAddLanguage={showAddLanguage}
        onOpenAddLanguage={() => setShowAddLanguage(true)}
        onCloseAddLanguage={() => setShowAddLanguage(false)}
        chromeVisible={chromeVisible}
        onToggleChrome={toggleChrome}
      />

      {needsBackupReminder && !backupReminderDismissed && (
        <>
          <BackupReminderBanner
            onBackUp={handleBackUpNow}
            onDismiss={() => setBackupReminderDismissed(true)}
            busy={backingUp}
          />
          {backupError && <p className="bg-surface px-4 pb-2 text-xs text-red-500">{backupError}</p>}
        </>
      )}

      {autoBackupFailing && !autoBackupWarningDismissed && (
        <p className="bg-surface px-4 pb-2 text-xs text-red-500">
          Automatic backup isn't working right now - back up manually to be safe.{' '}
          <button onClick={() => setShowBackup(true)} className="underline">
            Back up
          </button>{' '}
          <button onClick={() => setAutoBackupWarningDismissed(true)} className="underline">
            Dismiss
          </button>
        </p>
      )}

      {shareLinkError && (
        <p className="bg-surface px-4 pb-2 text-xs text-red-500">
          {shareLinkError}{' '}
          <button onClick={() => setShareLinkError(null)} className="underline">
            Dismiss
          </button>
        </p>
      )}

      {missingVoiceLanguageCode && (
        <p className="bg-surface px-4 pb-2 text-xs text-muted">
          {Capacitor.getPlatform() === 'android' ? (
            <>
              Your device doesn't have the {missingVoiceLanguageName} voice installed, so playback uses a different
              dialect.{' '}
              <button onClick={() => openVoiceInstallScreen()} className="underline">
                Install voice
              </button>{' '}
            </>
          ) : (
            <>
              Your device doesn't have the {missingVoiceLanguageName} voice installed, so playback uses a different
              dialect. Install it from Settings &gt; Accessibility &gt; Spoken Content &gt; Voices.{' '}
            </>
          )}
          <button onClick={() => setMissingVoiceLanguageCode(null)} className="underline">
            Dismiss
          </button>
        </p>
      )}

      <main className="flex-1 overflow-hidden">
        {languages.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-center">
            <p className="font-brand text-xl font-bold tracking-[-0.035em] text-ink">Start your phrasebook.</p>
            <p className="max-w-xs text-sm leading-relaxed text-muted">
              <button type="button" onClick={() => setShowAddLanguage(true)} className="text-fabpink hover:underline">
                Add a language
              </button>{' '}
              to get started.
            </p>
          </div>
        ) : backgroundTranslation?.languageId === activeLanguageId && phrases.length === 0 ? (
          // Nothing to show yet for this language at all - block briefly rather than flash an
          // empty list. Once there's at least one phrase row (even blank, filling in live as
          // translations land), show it straight away instead of hiding it behind a spinner for
          // however long translation takes - that can now run to several minutes of retries, and
          // there's no reason to block on it when there's already something real to look at.
          <div className="flex h-full flex-col items-center justify-center gap-3 text-muted">
            <LoadingIndicator size={28} className="text-fabpink" />
            <p className="text-sm">Translating {backgroundTranslation.languageName}&hellip;</p>
          </div>
        ) : (
          <PhraseList
            phrases={phrases}
            languageCode={activeLanguageCode}
            languageName={activeLanguageName}
            activeLanguageId={activeLanguageId!}
            languages={languages}
            showPhonetics={showPhonetics}
            generatingPhonetics={backgroundPhonetics?.languageId === activeLanguageId}
            phoneticsError={phoneticsIncomplete?.languageId === activeLanguageId ? phoneticsIncomplete.error : null}
            onGeneratePhonetics={() => generateLanguagePhonetics(activeLanguageId!)}
            categories={categories}
            search={search}
            onToggleLearned={(id, learned) => toggleLearned(id, learned)}
            onToggleFavorite={(id, favorite) => toggleFavorite(id, favorite)}
            onReorder={reorder}
            onEdit={setEditingPhrase}
            onSelectionModeChange={setSelectionModeActive}
            onBulkMarkLearned={bulkMarkLearned}
            onBulkMarkFavorite={bulkMarkFavorite}
            onBulkDeleteOneLanguage={bulkDeleteOneLanguage}
            onBulkDeleteAllLanguages={bulkDeleteAllLanguages}
            onBulkChangeCategory={bulkChangeCategory}
            onBulkCopyToLanguages={bulkCopyToLanguages}
            onCreateCategory={createCategory}
            onRenameCategory={renameCategory}
            onDeleteCategory={deleteCategory}
            onReorderCategories={reorderCategories}
            removeFavoriteOnLearn={removeFavoriteOnLearn}
            onToggleRemoveFavoriteOnLearn={setRemoveFavoriteOnLearn}
            chromeVisible={chromeVisible}
          />
        )}
      </main>

      {backgroundTranslation && (backgroundTranslation.languageId !== activeLanguageId || phrases.length > 0) && (
        <div
          className="fixed left-1/2 -translate-x-1/2 flex w-fit max-w-[85vw] items-start gap-2 rounded-2xl bg-surfacehover/95 backdrop-blur-md border border-hairline px-4 py-2 text-sm text-ink shadow-lg shadow-black/20"
          style={{ bottom: 'calc(6rem + var(--safe-area-inset-bottom, 0px))' }}
        >
          <LoadingIndicator size={15} className="text-fabpink" />
          <span className="min-w-0 whitespace-normal break-words leading-5">Translating {backgroundTranslation.languageName}&hellip;</span>
        </div>
      )}

      {backgroundPhonetics && (
        <div
          className="fixed left-1/2 -translate-x-1/2 flex w-fit max-w-[85vw] items-start gap-2 rounded-2xl bg-surfacehover/95 backdrop-blur-md border border-hairline px-4 py-2 text-sm text-ink shadow-lg shadow-black/20"
          style={{ bottom: 'calc(9rem + var(--safe-area-inset-bottom, 0px))' }}
        >
          <LoadingIndicator size={15} className="text-fabpink" />
          <span className="min-w-0 whitespace-normal break-words leading-5">Creating phonetic translations for {backgroundPhonetics.languageName}&hellip;</span>
        </div>
      )}

      {!backgroundTranslation && translationIncomplete && (
        <div
          className="fixed left-1/2 -translate-x-1/2 flex w-fit max-w-[85vw] items-start gap-2 rounded-2xl bg-surfacehover/95 backdrop-blur-md border border-hairline px-4 py-2 text-sm text-ink shadow-lg shadow-black/20"
          style={{ bottom: 'calc(6rem + var(--safe-area-inset-bottom, 0px))' }}
        >
          <TriangleAlert size={15} strokeWidth={2.5} className="shrink-0 text-fabpink" />
          <span className="min-w-0 whitespace-normal break-words leading-5">
            {translationIncomplete.count} phrase{translationIncomplete.count === 1 ? '' : 's'} in {translationIncomplete.languageName} need
            translation &mdash; add manually when ready.
          </span>
        </div>
      )}

      {!backgroundPhonetics && phoneticsIncomplete && (
        <div
          className="fixed left-1/2 -translate-x-1/2 flex w-fit max-w-[85vw] items-start gap-2 rounded-2xl bg-surfacehover/95 backdrop-blur-md border border-hairline px-4 py-2 text-sm text-ink shadow-lg shadow-black/20"
          style={{ bottom: 'calc(9rem + var(--safe-area-inset-bottom, 0px))' }}
        >
          <TriangleAlert size={15} strokeWidth={2.5} className="shrink-0 text-fabpink" />
          <span className="min-w-0 whitespace-normal break-words leading-5">
            {phoneticsIncomplete.count} phonetic translation{phoneticsIncomplete.count === 1 ? '' : 's'} in {phoneticsIncomplete.languageName} could not be generated.
            {phoneticsIncomplete.error ? ` ${phoneticsIncomplete.error}` : ''}
          </span>
        </div>
      )}

      {!selectionModeActive && (
        <Button
          onClick={() => setShowAddPhrase(true)}
          disabled={languages.length === 0}
          shape="square"
          className="fixed right-6 flex size-14 items-center justify-center shadow-[0_8px_20px_rgba(0,0,0,.22)]"
          style={{ bottom: 'calc(1.5rem + var(--safe-area-inset-bottom, 0px))' }}
          aria-label="Add phrase"
        >
          <Plus size={26} strokeWidth={2.5} />
        </Button>
      )}

      {showAddPhrase && (
        <AddPhraseModal
          categories={categories}
          languages={languages}
          activeLanguageId={activeLanguageId}
          onClose={() => setShowAddPhrase(false)}
          onSubmit={(english, categoryName, languageIds, manualTranslations, favorite) =>
            addPhrase(english, categoryName, languageIds, manualTranslations, favorite)
          }
        />
      )}

      {editingPhrase && (
        <EditPhraseModal
          phrase={editingPhrase}
          languageCode={editingLanguageCode}
          languageName={editingLanguageName}
          phoneticsEnabled={editingLanguage?.phoneticsEnabled ?? false}
          categories={categories}
          languages={languages}
          onClose={() => setEditingPhrase(null)}
          onSubmit={(english, text, categoryName, phonetic) =>
            editPhrase(editingPhrase.phraseConceptId, editingPhrase.translationId, english, text, categoryName, phonetic, editingPhrase.languageId)
          }
          onDeleteOneLanguage={deleteOneLanguage}
          onDeleteAllLanguages={deleteAllLanguages}
          onCopyToLanguages={(targetLanguageIds) => bulkCopyToLanguages([editingPhrase.phraseConceptId], targetLanguageIds)}
        />
      )}

      {showBackup && (
        <BackupModal
          languages={languages}
          onClose={() => setShowBackup(false)}
          onBackUpNow={backUpToFile}
          onChooseBackupFolder={chooseBackupFolder}
          onListBackups={listBackups}
          onLoadBackup={loadBackup}
          onLoadBackupFromFile={loadBackupFromFile}
          onApplyBackup={applyBackupSnapshot}
          onExportCsv={exportLanguageCsv}
          onPickCsv={pickCsvFile}
          onImportCsv={importLanguageCsv}
          onCreateLanguage={createLanguage}
          onCreateShareLink={createShareLink}
          pendingShareImport={pendingShareImport}
          onConsumePendingShareImport={() => setPendingShareImport(null)}
        />
      )}

      {showOnboarding && <OnboardingFlow onFinish={finishOnboarding} />}

      {showInstallPrompt && installPlatform && (
        <InstallPrompt platform={installPlatform} onClose={() => setShowInstallPrompt(false)} />
      )}

      {showWhatsNew && <WhatsNewModal entry={WHATS_NEW} onClose={dismissWhatsNew} />}

      {showLearnFavoritePrompt && <LearnFavoriteSettingModal onConfirm={resolveLearnFavoritePrompt} />}

      {showFlashCards && (
        <FlashCardsModal
          headerBg={headerBg}
          headerFg={headerFg}
          headerFgMuted={headerFgMuted}
          languages={languages}
          categories={categories}
          activeLanguageId={activeLanguageId}
          getLanguagePhrases={getLanguagePhrases}
          onToggleLearned={toggleLearned}
          onToggleFavorite={toggleFavorite}
          onEditPhrase={editPhrase}
          onDeleteOneLanguage={deleteOneLanguage}
          onDeleteAllLanguages={deleteAllLanguages}
          onCopyToLanguages={(phraseConceptId, targetLanguageIds) => bulkCopyToLanguages([phraseConceptId], targetLanguageIds)}
          onClose={() => setShowFlashCards(false)}
        />
      )}
    </div>
  )
}

function App() {
  return (
    <PhraseBookProvider>
      <div className="h-screen w-screen overflow-hidden">
        <ErrorBoundary>
          <Shell />
        </ErrorBoundary>
      </div>
    </PhraseBookProvider>
  )
}

export default App
