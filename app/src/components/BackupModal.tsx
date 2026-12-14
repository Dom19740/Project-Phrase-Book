import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Plus, Share2 } from 'lucide-react'
import { getLastBackupAt } from '../lib/autoBackup'
import { getBackupFolderLabel, isNativeBackupSupported, type BackupFileInfo } from '../lib/backupTarget'
import { exportFile } from '../lib/exportFile'
import type { ShareLinkResult } from '../lib/shareLink'
import { shareUrl } from '../lib/shareUrl'
import { extractShareCode, fetchSharedCollection } from '../lib/shareImport'
import { detectLanguage, detectLanguageFromFilename } from '../lib/detectLanguage'
import { getLanguageFlag } from '../lib/languageFlags'
import type { LanguageOption } from '../lib/languageOptions'
import type { CsvPhraseRow } from '../lib/csvImport'
import type { BackupSnapshot } from '../db/backup'
import type { Language } from '../db/types'
import { LanguageSearchList } from './LanguageSearchList'
import { PopoutSelect } from './PopoutSelect'
import { ShareQrOverlay } from './ShareQrOverlay'
import { Dialog } from './ui/Dialog'

const APP_LINK = 'https://travelchatter.dpbcreative.com'

interface Props {
  languages: Language[]
  onClose: () => void
  onBackUpNow: () => Promise<string>
  onChooseBackupFolder: () => Promise<string>
  onListBackups: () => Promise<BackupFileInfo[]>
  onLoadBackup: (name: string) => Promise<BackupSnapshot>
  onLoadBackupFromFile: () => Promise<{ name: string; snapshot: BackupSnapshot }>
  onApplyBackup: (snapshot: BackupSnapshot) => Promise<void>
  onExportCsv: (languageId: number) => Promise<string>
  onPickCsv: () => Promise<{ name: string; rows: CsvPhraseRow[] }>
  onImportCsv: (rows: CsvPhraseRow[], language: Language) => Promise<{ created: number; updated: number }>
  onCreateLanguage: (name: string, code: string, includeConceptIds?: number[] | null) => Promise<Language>
  onCreateShareLink: (languageId: number) => Promise<ShareLinkResult>
  /** Set when a share link (opened via Android App Links or the web app's ?share= param) was
   * already fetched before this modal opened - seeds the import preview the same way a picked
   * CSV file would, then is consumed (cleared by the parent) so it doesn't re-fire on rerender. */
  pendingShareImport?: { name: string; rows: CsvPhraseRow[]; languageCode: string | null; languageName: string | null } | null
  onConsumePendingShareImport?: () => void
}

type ImportTarget = { kind: 'existing'; language: Language } | { kind: 'new'; option: LanguageOption }

export function BackupModal({
  languages,
  onClose,
  onBackUpNow,
  onChooseBackupFolder,
  onListBackups,
  onLoadBackup,
  onLoadBackupFromFile,
  onApplyBackup,
  onExportCsv,
  onPickCsv,
  onImportCsv,
  onCreateLanguage,
  onCreateShareLink,
  pendingShareImport,
  onConsumePendingShareImport,
}: Props) {
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [folderLabel, setFolderLabel] = useState(() => getBackupFolderLabel())
  const [backupList, setBackupList] = useState<BackupFileInfo[] | null>(null)
  const [pendingRestore, setPendingRestore] = useState<{ name: string; snapshot: BackupSnapshot } | null>(null)
  const [csvLanguageId, setCsvLanguageId] = useState<number | ''>(languages[0]?.id ?? '')

  const [pendingImport, setPendingImport] = useState<{ name: string; rows: CsvPhraseRow[] } | null>(null)
  const [includedRowIdx, setIncludedRowIdx] = useState<Set<number>>(new Set())
  const [importTarget, setImportTarget] = useState<ImportTarget | null>(null)
  const [detectedCode, setDetectedCode] = useState<string | null>(null)
  // Set when the file itself already carries translations and we're confident which language
  // they're in (matched an existing language, or a strong script/filename guess) - skips straight
  // to a one-line confirmation instead of making the user pick from the language list.
  const [autoConfirm, setAutoConfirm] = useState(false)
  const [showLanguagePicker, setShowLanguagePicker] = useState(false)
  const [manualEntry, setManualEntry] = useState(false)
  const [manualName, setManualName] = useState('')
  const [manualCode, setManualCode] = useState('')
  const [shareCodeInput, setShareCodeInput] = useState('')
  const [qrUrl, setQrUrl] = useState<string | null>(null)

  // React's `busy` state only re-renders (and disables the button) on the next frame, which a fast
  // double-tap can beat - this ref blocks re-entry synchronously so two restores never run at once.
  const restoringRef = useRef(false)

  const existingCodes = useMemo(() => new Set(languages.map((l) => l.code.toLowerCase())), [languages])

  async function handleBackUpNow() {
    setBusy(true)
    setStatus(null)
    try {
      const name = await onBackUpNow()
      setFolderLabel(getBackupFolderLabel())
      setStatus(isNativeBackupSupported() ? `Backed up to ${getBackupFolderLabel() ?? 'chosen folder'}/${name}` : `Backed up as ${name}.`)
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Backup failed.')
    }
    setBusy(false)
  }

  async function handleChooseFolder() {
    setBusy(true)
    setStatus(null)
    try {
      const label = await onChooseBackupFolder()
      setFolderLabel(label)
      setStatus(`Backup folder set to ${label}.`)
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Could not set the backup folder.')
    }
    setBusy(false)
  }

  async function handleExportCsv() {
    if (csvLanguageId === '') return
    setBusy(true)
    setStatus(null)
    try {
      const language = languages.find((l) => l.id === csvLanguageId)
      const csv = await onExportCsv(csvLanguageId)
      await exportFile(csv, `${(language?.name ?? 'phrases').toLowerCase()}-phrases.csv`, 'text/csv', {
        text: `My ${language?.name ?? ''} phrases from Travel Chatter - get the app at ${APP_LINK}`,
        dialogTitle: 'Share phrases',
      })
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Export failed.')
    }
    setBusy(false)
  }

  async function handleShareLink() {
    if (csvLanguageId === '') return
    setBusy(true)
    setStatus(null)
    try {
      const language = languages.find((l) => l.id === csvLanguageId)
      const { url } = await onCreateShareLink(csvLanguageId)
      const outcome = await shareUrl(url, `My ${language?.name ?? ''} phrases from Travel Chatter`, 'Share phrases')
      if (outcome === 'copied') setStatus('Link copied to clipboard.')
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Could not create a share link.')
    }
    setBusy(false)
  }

  async function handleShareQr() {
    if (csvLanguageId === '') return
    setBusy(true)
    setStatus(null)
    try {
      const { url } = await onCreateShareLink(csvLanguageId)
      setQrUrl(url)
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Could not create a share link.')
    }
    setBusy(false)
  }

  function resetImportState() {
    setPendingImport(null)
    setIncludedRowIdx(new Set())
    setImportTarget(null)
    setDetectedCode(null)
    setAutoConfirm(false)
    setShowLanguagePicker(false)
    setManualEntry(false)
    setManualName('')
    setManualCode('')
  }

  function toggleIncludedRow(index: number) {
    setIncludedRowIdx((prev) => {
      const next = new Set(prev)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
  }

  // Shared by a picked CSV file and an incoming share link - populates the import preview from
  // a set of rows plus a best-effort (or, for a share link, authoritative) language guess.
  function beginImport(name: string, rows: CsvPhraseRow[], guess: LanguageOption | null) {
    const hasTranslations = rows.some((r) => r.text.trim() !== '')
    const matched = guess ? languages.find((l) => l.code.toLowerCase() === guess.code.toLowerCase()) : undefined

    setPendingImport({ name, rows })
    setIncludedRowIdx(new Set(rows.map((_, i) => i)))
    setDetectedCode(guess?.code ?? null)
    setShowLanguagePicker(false)
    setManualEntry(false)

    if (matched) setImportTarget({ kind: 'existing', language: matched })
    else if (guess) setImportTarget({ kind: 'new', option: guess })
    else setImportTarget(languages[0] ? { kind: 'existing', language: languages[0] } : null)

    // Only skip the picker when the rows actually have translations in them AND we know which
    // language they're in - an English-only list always needs a target picked, and a translated
    // file we can't identify still needs the user to say what it is.
    setAutoConfirm(hasTranslations && (matched != null || guess != null))
  }

  async function handleChooseCsv() {
    setBusy(true)
    setStatus(null)
    try {
      const picked = await onPickCsv()

      // Best-effort local guess (no detection API is wired up): first from the translation
      // text's script, then - since scripts like Cyrillic/Arabic/Devanagari/Han can't be safely
      // guessed that way - from the filename, which matches this app's own CSV export naming
      // ("${language}-phrases.csv") so a round-tripped export is recognized without any typing.
      const guess = detectLanguage(picked.rows.map((r) => r.text)) ?? detectLanguageFromFilename(picked.name)
      beginImport(picked.name, picked.rows, guess ?? null)
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Could not read that file.')
    }
    setBusy(false)
  }

  // Pasting a code/link works everywhere App Links can't - notably iOS, where a tapped link
  // opens Safari's storage rather than the separate storage an installed homescreen web app
  // uses, so the fetch+import needs to run inside whichever instance is actually open right now.
  async function handleImportShareCode() {
    const code = extractShareCode(shareCodeInput)
    if (!code) {
      setStatus("Couldn't find a share code in that.")
      return
    }
    setBusy(true)
    setStatus(null)
    try {
      const fetched = await fetchSharedCollection(code)
      const guess: LanguageOption | null = fetched.languageCode
        ? { name: fetched.languageName ?? fetched.languageCode, code: fetched.languageCode }
        : null
      beginImport(fetched.name, fetched.rows, guess)
      setShareCodeInput('')
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Could not import that share link.')
    }
    setBusy(false)
  }

  // A share link already comes with the sender's authoritative language name/code (no guessing
  // needed) - fires once per link, then hands back to the parent so it doesn't re-fire on rerender.
  useEffect(() => {
    if (!pendingShareImport) return
    const guess: LanguageOption | null = pendingShareImport.languageCode
      ? { name: pendingShareImport.languageName ?? pendingShareImport.languageCode, code: pendingShareImport.languageCode }
      : null
    beginImport(pendingShareImport.name, pendingShareImport.rows, guess)
    onConsumePendingShareImport?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingShareImport])

  function confirmManual() {
    if (!manualName.trim() || !manualCode.trim()) return
    setImportTarget({ kind: 'new', option: { name: manualName.trim(), code: manualCode.trim() } })
    setManualEntry(false)
    setShowLanguagePicker(false)
  }

  async function confirmImportCsv() {
    if (!pendingImport || !importTarget) return
    setBusy(true)
    setStatus(null)
    let succeeded = false
    try {
      // Empty array, not omitted - a CSV-imported language should start with only what the file
      // itself supplies, not a blank row for every existing phrase from every other language
      // (which is addLanguage()'s default, meant for the normal "Add Language" flow's "copy my
      // existing phrasebook over" option - that default silently turned every CSV import of a new
      // language into a background-translate job for the user's *entire* phrasebook, not just the
      // rows being imported).
      const language =
        importTarget.kind === 'existing' ? importTarget.language : await onCreateLanguage(importTarget.option.name, importTarget.option.code, [])
      const rowsToImport = pendingImport.rows.filter((_, i) => includedRowIdx.has(i))
      await onImportCsv(rowsToImport, language)
      resetImportState()
      succeeded = true
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Import failed.')
    }
    setBusy(false)
    // Closing the whole modal (instead of just returning to the main Backup screen) is the
    // clearest signal the import actually went through, now that there's no success message.
    if (succeeded) onClose()
  }

  async function handleRestoreClick() {
    setBusy(true)
    setStatus(null)
    try {
      setBackupList(await onListBackups())
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Could not read the backup folder.')
    }
    setBusy(false)
  }

  async function handlePickBackup(name: string) {
    setBusy(true)
    setStatus(null)
    try {
      const snapshot = await onLoadBackup(name)
      setPendingRestore({ name, snapshot })
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Could not read that file.')
    }
    setBusy(false)
  }

  // Bypasses the automatic Documents/Travel Chatter listing (which relies on the OS's MediaStore
  // recognizing the file as this app's own - something a reinstall can break even when the file is
  // still physically there) by handing the pick off to the system file picker instead.
  async function handlePickBackupFile() {
    setBusy(true)
    setStatus(null)
    try {
      const { name, snapshot } = await onLoadBackupFromFile()
      setPendingRestore({ name, snapshot })
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Could not read that file.')
    }
    setBusy(false)
  }

  async function confirmRestore() {
    if (!pendingRestore || restoringRef.current) return
    restoringRef.current = true
    setBusy(true)
    setStatus(null)
    try {
      await onApplyBackup(pendingRestore.snapshot)
      setStatus('Restored from backup.')
      setBackupList(null)
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Restore failed.')
    }
    setBusy(false)
    setPendingRestore(null)
    restoringRef.current = false
  }

  const lastBackupAt = getLastBackupAt()
  const selectedRows = pendingImport ? pendingImport.rows.filter((_, i) => includedRowIdx.has(i)) : []
  const blankCount = selectedRows.filter((r) => !r.text.trim()).length

  function renderPhraseChecklist(rows: CsvPhraseRow[]) {
    return (
      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-accink">Phrases to include</span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setIncludedRowIdx(new Set(rows.map((_, i) => i)))}
              className="text-xs font-semibold text-fabpink hover:underline"
            >
              All
            </button>
            <button type="button" onClick={() => setIncludedRowIdx(new Set())} className="text-xs font-semibold text-fabpink hover:underline">
              None
            </button>
          </div>
        </div>
        <div className="flex flex-col gap-0.5 max-h-56 overflow-y-auto rounded-[14px] border border-hairline p-1.5">
          {rows.map((row, i) => {
            const checked = includedRowIdx.has(i)
            return (
              <button
                key={i}
                type="button"
                role="checkbox"
                aria-checked={checked}
                onClick={() => toggleIncludedRow(i)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-ink hover:bg-surfacehover transition-colors"
              >
                <span
                  aria-hidden="true"
                  className={`flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border-2 border-fabpink transition-colors ${checked ? 'bg-fabpink' : ''}`}
                >
                  {checked && <Check size={12} strokeWidth={3} className="text-onaccent" />}
                </span>
                <span className="min-w-0 flex-1 truncate text-ink">{row.english}</span>
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <>
    <Dialog onClose={onClose} maxWidthClassName="sm:max-w-md">
      <>
        <h2 className="text-lg font-bold tracking-tight mb-1 text-ink">Backup & Share</h2>
        <p className="text-xs text-muted mb-4">
          {lastBackupAt ? `Last automatic backup: ${new Date(lastBackupAt).toLocaleString()}` : 'No automatic backup yet on this device.'}{' '}
          {isNativeBackupSupported() ? (
            folderLabel ? (
              <>
                Saved to {folderLabel}.{' '}
                <button onClick={handleChooseFolder} disabled={busy} className="text-fabpink underline hover:no-underline disabled:opacity-40">
                  Change
                </button>
              </>
            ) : (
              <>
                Saved to a folder you choose - pick one now, or it's chosen the first time you back up.{' '}
                <button onClick={handleChooseFolder} disabled={busy} className="text-fabpink underline hover:no-underline disabled:opacity-40">
                  Choose folder
                </button>
              </>
            )
          ) : null}
        </p>

        {pendingRestore ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-ink">
              Replace <strong>everything</strong> currently in the app with <strong>{pendingRestore.name}</strong>? This can't be undone.
            </p>
            <div className="flex gap-2">
              <button onClick={() => setPendingRestore(null)} disabled={busy} className="flex-1 rounded-[14px] border border-hairline px-4 py-3 text-sm font-bold uppercase tracking-wide text-ink hover:bg-surfacehover active:scale-95 transition-all disabled:opacity-40">
                Cancel
              </button>
              <button
                onClick={confirmRestore}
                disabled={busy}
                className="flex-1 rounded-[14px] bg-fabpink px-4 py-3 text-sm font-bold uppercase tracking-wide text-onaccent active:scale-95 transition-all disabled:opacity-40"
              >
                Replace everything
              </button>
            </div>
          </div>
        ) : backupList ? (
          <div className="flex flex-col gap-3">
            {backupList.length === 0 ? (
              <p className="text-sm text-muted">
                {folderLabel ? `No backups found in ${folderLabel}.` : 'No backup folder set up on this device yet.'} If you know a backup file exists
                (e.g. after reinstalling the app), use <strong>Choose file…</strong> below to pick it directly - otherwise, back up now to create one.
              </p>
            ) : (
              <div className="flex flex-col gap-1 max-h-64 overflow-y-auto">
                {backupList.map((file) => (
                  <button
                    key={file.name}
                    onClick={() => handlePickBackup(file.name)}
                    disabled={busy}
                    className="flex flex-col items-start rounded-lg px-2.5 py-2 text-left text-ink hover:bg-surfacehover transition-colors disabled:opacity-40"
                  >
                    <span className="text-sm font-medium">{file.name}</span>
                    <span className="text-xs text-muted">{new Date(file.mtime).toLocaleString()}</span>
                  </button>
                ))}
              </div>
            )}
            <button
              onClick={handlePickBackupFile}
              disabled={busy}
              className="rounded-[14px] border border-hairline px-4 py-3 text-sm font-bold uppercase tracking-wide text-ink hover:bg-surfacehover active:scale-95 transition-all disabled:opacity-40"
            >
              Choose file…
            </button>
            <button
              onClick={() => setBackupList(null)}
              disabled={busy}
              className="rounded-[14px] border border-hairline px-4 py-3 text-sm font-bold uppercase tracking-wide text-ink hover:bg-surfacehover active:scale-95 transition-all disabled:opacity-40"
            >
              Back
            </button>
          </div>
        ) : pendingImport && autoConfirm && importTarget ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-ink">
              Import <strong>{selectedRows.length}</strong> of {pendingImport.rows.length} phrase{pendingImport.rows.length === 1 ? '' : 's'} from{' '}
              <strong>{pendingImport.name}</strong> to{' '}
              <strong>
                <span aria-hidden="true">{getLanguageFlag(importTarget.kind === 'existing' ? importTarget.language.code : importTarget.option.code)}</span>{' '}
                {importTarget.kind === 'existing' ? importTarget.language.name : importTarget.option.name}
              </strong>
              ?
            </p>

            {renderPhraseChecklist(pendingImport.rows)}

            {blankCount > 0 && (
              <p className="text-xs text-muted">
                {blankCount} of {selectedRows.length} selected phrase{blankCount === 1 ? '' : 's'} {blankCount === 1 ? "doesn't" : "don't"} have a translation yet -{' '}
                {blankCount === 1 ? 'it' : 'they'} will be auto-translated after import.
              </p>
            )}

            <button
              onClick={() => setAutoConfirm(false)}
              className="self-start text-xs text-muted hover:text-ink underline transition-colors"
            >
              Not the right language?
            </button>

            <div className="flex gap-2">
              <button onClick={resetImportState} disabled={busy} className="flex-1 rounded-[14px] border border-hairline px-4 py-3 text-sm font-bold uppercase tracking-wide text-ink hover:bg-surfacehover active:scale-95 transition-all disabled:opacity-40">
                Cancel
              </button>
              <button
                onClick={confirmImportCsv}
                disabled={busy || selectedRows.length === 0}
                className="flex-1 rounded-[14px] bg-fabpink px-4 py-3 text-sm font-bold uppercase tracking-wide text-onaccent active:scale-95 transition-all disabled:opacity-40"
              >
                Import
              </button>
            </div>
          </div>
        ) : pendingImport ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-ink">
              Import <strong>{selectedRows.length}</strong> of {pendingImport.rows.length} phrase{pendingImport.rows.length === 1 ? '' : 's'} from{' '}
              <strong>{pendingImport.name}</strong>
            </p>

            {renderPhraseChecklist(pendingImport.rows)}

            {blankCount > 0 && (
              <p className="text-xs text-muted">
                {blankCount} of {selectedRows.length} selected phrase{blankCount === 1 ? '' : 's'} {blankCount === 1 ? "doesn't" : "don't"} have a translation yet -{' '}
                {blankCount === 1 ? 'it' : 'they'} will be auto-translated after import.
              </p>
            )}

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-accink mb-1">Import into</label>

              {showLanguagePicker ? (
                manualEntry ? (
                  <div className="flex flex-col gap-2">
                    <div className="flex gap-2">
                      <input
                        autoFocus
                        value={manualName}
                        onChange={(e) => setManualName(e.target.value)}
                        placeholder="Name, e.g. Vietnamese"
                        className="flex-1 min-w-0 rounded-[14px] border-2 border-hairline bg-transparent text-ink px-3 py-3 text-base outline-none focus:border-fabpink transition-all"
                      />
                      <input
                        value={manualCode}
                        onChange={(e) => setManualCode(e.target.value)}
                        placeholder="Code, e.g. vi"
                        className="w-24 shrink-0 rounded-[14px] border-2 border-hairline bg-transparent text-ink px-3 py-3 text-base outline-none focus:border-fabpink transition-all"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <button onClick={() => setManualEntry(false)} className="text-xs text-muted hover:text-ink underline transition-colors">
                        Back to list
                      </button>
                      <button
                        onClick={confirmManual}
                        disabled={!manualName.trim() || !manualCode.trim()}
                        className="rounded-[10px] bg-fabpink px-4 py-3 text-sm font-bold uppercase tracking-wide text-onaccent active:scale-95 transition-all disabled:opacity-40"
                      >
                        Use this language
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <LanguageSearchList
                      disabledCodes={existingCodes}
                      highlightCode={detectedCode}
                      onChoose={(option) => {
                        setImportTarget({ kind: 'new', option })
                        setShowLanguagePicker(false)
                      }}
                    />
                    <div className="flex items-center justify-between gap-2 mt-2">
                      <button onClick={() => setManualEntry(true)} className="text-xs text-muted hover:text-ink underline transition-colors">
                        Can't find it? Add manually
                      </button>
                      <button onClick={() => setShowLanguagePicker(false)} className="text-xs text-muted hover:text-ink underline transition-colors">
                        Back
                      </button>
                    </div>
                  </>
                )
              ) : (
                <div className="flex flex-col gap-1">
                  {languages.map((lang) => (
                    <button
                      key={lang.id}
                      onClick={() => setImportTarget({ kind: 'existing', language: lang })}
                      className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-left transition-colors ${
                        importTarget?.kind === 'existing' && importTarget.language.id === lang.id
                          ? 'bg-fabpink/10 text-fabpink font-medium'
                          : 'text-ink hover:bg-surfacehover'
                      }`}
                    >
                      <span aria-hidden="true">{getLanguageFlag(lang.code)}</span>
                      {lang.name}
                    </button>
                  ))}

                  {importTarget?.kind === 'new' && (
                    <div className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm bg-fabpink/10 text-fabpink font-medium">
                      <span aria-hidden="true">{getLanguageFlag(importTarget.option.code)}</span>
                      <span className="flex-1">
                        {importTarget.option.name} (new{detectedCode === importTarget.option.code ? ', detected' : ''})
                      </span>
                    </div>
                  )}

                  <button
                    onClick={() => setShowLanguagePicker(true)}
                    className="flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm text-left text-fabpink font-medium hover:bg-surfacehover transition-colors"
                  >
                    <Plus size={16} strokeWidth={2.5} />
                    {importTarget?.kind === 'new' ? 'Change new language' : 'Add a new language'}
                  </button>
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <button onClick={resetImportState} disabled={busy} className="flex-1 rounded-[14px] border border-hairline px-4 py-3 text-sm font-bold uppercase tracking-wide text-ink hover:bg-surfacehover active:scale-95 transition-all disabled:opacity-40">
                Cancel
              </button>
              <button
                onClick={confirmImportCsv}
                disabled={busy || !importTarget || selectedRows.length === 0}
                className="flex-1 rounded-[14px] bg-fabpink px-4 py-3 text-sm font-bold uppercase tracking-wide text-onaccent active:scale-95 transition-all disabled:opacity-40"
              >
                Import
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <button
              onClick={handleBackUpNow}
              disabled={busy}
              className="rounded-[14px] bg-fabpink px-4 py-3.5 text-sm font-bold uppercase tracking-wide text-onaccent active:scale-[0.98] transition-all disabled:opacity-40"
            >
              Back up now
            </button>
            <button
              onClick={handleRestoreClick}
              disabled={busy}
              className="rounded-[14px] border border-hairline text-ink px-4 py-3.5 text-sm font-bold uppercase tracking-wide hover:bg-surfacehover active:scale-[0.98] transition-all disabled:opacity-40"
            >
              Restore backup
            </button>

            {languages.length > 0 && (
              <div className="mt-2 border-t border-hairline pt-3">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-accink mb-1">Share phrases</label>
                <div className="flex gap-2">
                  <PopoutSelect
                    className="flex-1 min-w-0"
                    align="left"
                    value={csvLanguageId}
                    onChange={setCsvLanguageId}
                    options={languages.map((lang) => ({ value: lang.id, label: lang.name }))}
                  />
                  <button
                    onClick={handleShareLink}
                    disabled={busy}
                    title="Share as a link - works over WhatsApp, opens the app directly if the recipient has it"
                    className="shrink-0 flex items-center gap-1.5 rounded-[10px] border border-hairline text-ink px-3 py-2.5 text-sm font-bold uppercase tracking-wide hover:bg-surfacehover active:scale-95 transition-all disabled:opacity-40"
                  >
                    <Share2 size={16} strokeWidth={2.5} />
                    Share
                  </button>
                  <button
                    onClick={handleShareQr}
                    disabled={busy}
                    title="Show a full-screen QR code for the share link"
                    className="shrink-0 rounded-[10px] border border-hairline text-ink px-3 py-2.5 text-sm font-bold uppercase tracking-wide hover:bg-surfacehover active:scale-95 transition-all disabled:opacity-40"
                  >
                    QR
                  </button>
                  <button
                    onClick={handleExportCsv}
                    disabled={busy}
                    title="Share as a CSV file"
                    className="shrink-0 rounded-[10px] border border-hairline text-ink px-3 py-2.5 text-sm font-bold uppercase tracking-wide hover:bg-surfacehover active:scale-95 transition-all disabled:opacity-40"
                  >
                    File
                  </button>
                </div>
              </div>
            )}

            <div className="mt-2 border-t border-hairline pt-3">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-accink mb-1">Import phrases</label>

              <div className="flex gap-2">
                <input
                  value={shareCodeInput}
                  onChange={(e) => setShareCodeInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleImportShareCode()}
                  placeholder="Paste a share code"
                  className="flex-1 min-w-0 rounded-[14px] border-2 border-hairline bg-transparent text-ink placeholder:text-ink px-3 py-3 text-base outline-none focus:border-fabpink transition-all"
                />
                <button
                  onClick={handleImportShareCode}
                  disabled={busy || !shareCodeInput.trim()}
                  className="shrink-0 rounded-[10px] border border-hairline text-ink px-4 py-3 text-sm font-bold uppercase tracking-wide hover:bg-surfacehover active:scale-95 transition-all disabled:opacity-40"
                >
                  Import
                </button>
              </div>

              <button
                onClick={handleChooseCsv}
                disabled={busy}
                className="mt-3 w-full rounded-[14px] border border-hairline text-ink px-4 py-3 text-sm font-bold uppercase tracking-wide hover:bg-surfacehover active:scale-[0.98] transition-all disabled:opacity-40"
              >
                Choose file
              </button>
              <p className="mt-1 text-xs text-muted">A CSV (English, Translation, optional Phonetic, Category) or a plain list of phrases, one per line.</p>
            </div>
          </div>
        )}

        {status && <p className="mt-3 rounded-lg bg-fabpink/10 px-3 py-2 text-sm font-semibold text-fabpink">{status}</p>}

        {!pendingRestore && !pendingImport && !backupList && (
          <div className="flex justify-end mt-4">
            <button onClick={onClose} className="rounded-[14px] border border-hairline px-4 py-3 text-sm font-bold uppercase tracking-wide text-ink hover:bg-surfacehover active:scale-95 transition-all">
              Close
            </button>
          </div>
        )}
      </>
    </Dialog>
    {qrUrl && <ShareQrOverlay url={qrUrl} onClose={() => setQrUrl(null)} />}
    </>
  )
}
