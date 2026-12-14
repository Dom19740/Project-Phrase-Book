import { getDb, persist } from './client'
import type { Category, Language, PhraseListItem } from './types'

export async function getLanguages(): Promise<Language[]> {
  const db = await getDb()
  const res = await db.query(
    `SELECT languages.id, languages.name, languages.code, languages.sort_order, languages.phonetics_enabled,
       (SELECT COUNT(*) FROM translations WHERE translations.language_id = languages.id) AS phrase_count
     FROM languages ORDER BY sort_order, id;`,
  )
  return (res.values ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    code: r.code,
    sortOrder: r.sort_order,
    phoneticsEnabled: !!r.phonetics_enabled,
    phraseCount: r.phrase_count ?? 0,
  }))
}

/**
 * @param includeConceptIds Restricts which existing phrases get carried into the new language (e.g. the
 * user's picks from the "copy phrases from" step). Omit/null to include every existing phrase, as before.
 * @param sourceLanguageId The phrasebook being copied from, if any - phrases favorited there stay
 * favorited in the new language too.
 */
export async function addLanguage(
  name: string,
  code: string,
  includeConceptIds?: number[] | null,
  sourceLanguageId?: number | null,
  phoneticsEnabled = false,
): Promise<Language> {
  const db = await getDb()
  const maxOrder = await db.query('SELECT COALESCE(MAX(sort_order), -1) AS m FROM languages;')
  const sortOrder = (maxOrder.values?.[0]?.m ?? -1) + 1
  const res = await db.run(
    'INSERT INTO languages (name, code, sort_order, phonetics_enabled) VALUES (?, ?, ?, ?);',
    [name, code, sortOrder, phoneticsEnabled ? 1 : 0],
  )
  const languageId = res.changes?.lastId ?? 0

  let favoriteConceptIds: Set<number> | null = null
  if (sourceLanguageId != null) {
    const favRes = await db.query('SELECT phrase_concept_id FROM translations WHERE language_id = ? AND favorite = 1;', [sourceLanguageId])
    favoriteConceptIds = new Set((favRes.values ?? []).map((r) => r.phrase_concept_id as number))
  }

  // A phrase not picked for this language is skipped entirely, not just left blank - it won't show
  // up in this language's list at all until the user adds it manually or via a future phrase.
  const concepts = await db.query('SELECT id FROM phrase_concepts;')
  const included = includeConceptIds ? new Set(includeConceptIds) : null
  const sets = (concepts.values ?? [])
    .filter((c) => !included || included.has(c.id))
    .map((c) => ({
      statement: 'INSERT INTO translations (phrase_concept_id, language_id, text, sort_order, favorite) VALUES (?, ?, ?, 0, ?);',
      values: [c.id, languageId, '', favoriteConceptIds?.has(c.id) ? 1 : 0],
    }))
  if (sets.length > 0) await db.executeSet(sets)

  await persist()
  return { id: languageId, name, code, sortOrder, phoneticsEnabled, phraseCount: sets.length }
}

export async function setLanguagePhoneticsEnabled(languageId: number, enabled: boolean): Promise<void> {
  const db = await getDb()
  await db.run('UPDATE languages SET phonetics_enabled = ? WHERE id = ?;', [enabled ? 1 : 0, languageId])
  await persist()
}

export async function getTranslationsNeedingPhonetics(languageId: number): Promise<{ translationId: number; text: string }[]> {
  const db = await getDb()
  const res = await db.query(
    "SELECT id, text FROM translations WHERE language_id = ? AND TRIM(text) <> '' AND TRIM(COALESCE(phonetic, '')) = '';",
    [languageId],
  )
  return (res.values ?? []).map((r) => ({ translationId: r.id as number, text: r.text as string }))
}

export async function bulkSetTranslationPhonetics(entries: { translationId: number; phonetic: string }[]): Promise<void> {
  if (entries.length === 0) return
  const db = await getDb()
  await db.executeSet(
    entries.map((entry) => ({
      statement: 'UPDATE translations SET phonetic = ? WHERE id = ?;',
      values: [entry.phonetic, entry.translationId],
    })),
  )
  await persist()
}

export async function deleteLanguage(languageId: number): Promise<void> {
  const db = await getDb()
  await db.executeSet([
    { statement: 'DELETE FROM translations WHERE language_id = ?;', values: [languageId] },
    { statement: 'DELETE FROM languages WHERE id = ?;', values: [languageId] },
  ])
  await persist()
}

export async function getAllPhraseConcepts(): Promise<{ id: number; english: string }[]> {
  const db = await getDb()
  const res = await db.query('SELECT id, english FROM phrase_concepts ORDER BY id;')
  return (res.values ?? []).map((r) => ({ id: r.id, english: r.english }))
}

/** Fills in translation text for specific (phrase concept, language) pairs, e.g. after bulk-translating a newly added language. */
export async function bulkSetTranslationText(entries: { phraseConceptId: number; languageId: number; text: string }[]): Promise<void> {
  if (entries.length === 0) return
  const db = await getDb()
  const sets = entries.map((e) => ({
    statement: "UPDATE translations SET text = ?, phonetic = '' WHERE phrase_concept_id = ? AND language_id = ?;",
    values: [e.text, e.phraseConceptId, e.languageId],
  }))
  await db.executeSet(sets)
  await persist()
}

export async function getCategories(): Promise<Category[]> {
  const db = await getDb()
  const res = await db.query('SELECT id, name, sort_order FROM categories ORDER BY sort_order, name;')
  return (res.values ?? []).map((r) => ({ id: r.id, name: r.name, sortOrder: r.sort_order }))
}

/** Finds a category by exact name, creating it if it doesn't exist yet. */
export async function findOrCreateCategory(name: string): Promise<number> {
  const db = await getDb()
  const existing = await db.query('SELECT id FROM categories WHERE name = ?;', [name])
  if (existing.values?.[0]) return existing.values[0].id as number
  const maxOrder = await db.query('SELECT COALESCE(MAX(sort_order), -1) AS m FROM categories;')
  const sortOrder = (maxOrder.values?.[0]?.m ?? -1) + 1
  const res = await db.run('INSERT INTO categories (name, sort_order) VALUES (?, ?);', [name, sortOrder])
  await persist()
  return res.changes?.lastId ?? 0
}

export async function reorderCategories(orderedCategoryIds: number[]): Promise<void> {
  const db = await getDb()
  const sets = orderedCategoryIds.map((id, index) => ({
    statement: 'UPDATE categories SET sort_order = ? WHERE id = ?;',
    values: [index, id],
  }))
  if (sets.length > 0) await db.executeSet(sets)
  await persist()
}

export async function renameCategory(categoryId: number, newName: string): Promise<void> {
  const db = await getDb()
  await db.run('UPDATE categories SET name = ? WHERE id = ?;', [newName, categoryId])
  await persist()
}

/** Deletes a category; phrases that were in it fall back to Uncategorized rather than being deleted. */
export async function deleteCategory(categoryId: number): Promise<void> {
  const db = await getDb()
  await db.executeSet([
    { statement: 'UPDATE phrase_concepts SET category_id = NULL WHERE category_id = ?;', values: [categoryId] },
    { statement: 'DELETE FROM categories WHERE id = ?;', values: [categoryId] },
  ])
  await persist()
}

export async function getPhraseList(languageId: number): Promise<PhraseListItem[]> {
  const db = await getDb()
  const res = await db.query(
    `SELECT
       t.id AS translation_id,
       t.phrase_concept_id,
       t.language_id,
       pc.english,
       t.text,
       t.phonetic,
       t.learned,
       t.favorite,
       t.sort_order,
       pc.category_id,
       c.name AS category_name
     FROM translations t
     JOIN phrase_concepts pc ON pc.id = t.phrase_concept_id
     LEFT JOIN categories c ON c.id = pc.category_id
     WHERE t.language_id = ?
     ORDER BY t.id;`,
    [languageId],
  )
  return (res.values ?? []).map((r) => ({
    translationId: r.translation_id,
    phraseConceptId: r.phrase_concept_id,
    languageId: r.language_id,
    english: r.english,
    text: r.text,
    phonetic: r.phonetic ?? '',
    learned: !!r.learned,
    favorite: !!r.favorite,
    sortOrder: r.sort_order,
    categoryId: r.category_id,
    categoryName: r.category_name,
  }))
}

interface NewPhraseInput {
  english: string
  categoryName?: string | null
  /** Text for languages that already have a known translation (e.g. seed data, CSV import). */
  translations?: { languageId: number; text: string }[]
  /**
   * Which languages this phrase should exist in at all. A language not listed here gets no row -
   * the phrase simply doesn't appear there, rather than showing up blank/untranslated. Defaults to
   * every tracked language when omitted (e.g. seed data, where `translations` already covers them).
   */
  languageIds?: number[]
  /** Marks every created translation row as a favorite right away. */
  favorite?: boolean
}

/** Creates a phrase concept and a translation row for each language it should exist in, in one transaction. */
export async function addPhraseConcept(input: NewPhraseInput): Promise<number> {
  const db = await getDb()
  const categoryId = input.categoryName ? await findOrCreateCategory(input.categoryName) : null

  const maxOrder = await db.query('SELECT COALESCE(MAX(sort_order), -1) AS m FROM phrase_concepts;')
  const sortOrder = (maxOrder.values?.[0]?.m ?? -1) + 1

  const conceptRes = await db.run('INSERT INTO phrase_concepts (english, category_id, sort_order) VALUES (?, ?, ?);', [
    input.english,
    categoryId,
    sortOrder,
  ])
  const conceptId = conceptRes.changes?.lastId ?? 0

  const allLanguages = await getLanguages()
  const languages = input.languageIds ? allLanguages.filter((l) => input.languageIds!.includes(l.id)) : allLanguages
  const textByLanguage = new Map((input.translations ?? []).map((t) => [t.languageId, t.text]))
  const sets = languages.map((lang) => ({
    statement: 'INSERT INTO translations (phrase_concept_id, language_id, text, sort_order, favorite) VALUES (?, ?, ?, ?, ?);',
    values: [conceptId, lang.id, textByLanguage.get(lang.id) ?? '', sortOrder, input.favorite ? 1 : 0],
  }))
  if (sets.length > 0) await db.executeSet(sets)

  await persist()
  return conceptId
}

export interface CsvImportRow {
  english: string
  text: string
  phonetic?: string
  category: string | null
}

/**
 * Imports CSV rows into one language: a row whose English text matches an existing phrase concept
 * (case-insensitive) fills in/overwrites that concept's translation for this language; an
 * unmatched row creates a new phrase concept with a translation for this language only. A blank
 * Translation cell never erases an existing translation - it only leaves the row queued in
 * `blank` (concepts with no translation text at all) for the caller to auto-translate.
 */
export async function importCsvPhrases(
  languageId: number,
  rows: CsvImportRow[],
): Promise<{ created: number; updated: number; blank: { id: number; english: string }[] }> {
  const db = await getDb()
  const existingConcepts = await db.query('SELECT id, english FROM phrase_concepts;')
  const conceptIdByEnglish = new Map((existingConcepts.values ?? []).map((r) => [String(r.english).trim().toLowerCase(), r.id as number]))

  const existingTranslations = await db.query('SELECT phrase_concept_id, text FROM translations WHERE language_id = ?;', [languageId])
  const existingTextByConcept = new Map((existingTranslations.values ?? []).map((r) => [r.phrase_concept_id as number, String(r.text ?? '')]))

  const maxOrder = await db.query('SELECT COALESCE(MAX(sort_order), -1) AS m FROM phrase_concepts;')
  let nextSortOrder = (maxOrder.values?.[0]?.m ?? -1) + 1

  const sets: { statement: string; values: unknown[] }[] = []
  const blank: { id: number; english: string }[] = []
  let created = 0
  let updated = 0

  for (const row of rows) {
    const key = row.english.toLowerCase()
    const categoryId = row.category ? await findOrCreateCategory(row.category) : null
    let conceptId = conceptIdByEnglish.get(key)

    if (conceptId == null) {
      const conceptRes = await db.run('INSERT INTO phrase_concepts (english, category_id, sort_order) VALUES (?, ?, ?);', [
        row.english,
        categoryId,
        nextSortOrder++,
      ])
      conceptId = conceptRes.changes?.lastId ?? 0
      conceptIdByEnglish.set(key, conceptId)
      sets.push({
        statement: 'INSERT INTO translations (phrase_concept_id, language_id, text, phonetic, sort_order) VALUES (?, ?, ?, ?, 0);',
        values: [conceptId, languageId, row.text, row.phonetic ?? ''],
      })
      // A second row later in the same import with the same English text (a duplicate line, or
      // the same phrase under two categories) must see this translation as already present -
      // otherwise it inserts a second translations row for the same concept+language pair.
      existingTextByConcept.set(conceptId, row.text)
      created++
      if (!row.text) blank.push({ id: conceptId, english: row.english })
      continue
    }

    const existingText = existingTextByConcept.get(conceptId)
    if (existingText == null) {
      sets.push({
        statement: 'INSERT INTO translations (phrase_concept_id, language_id, text, phonetic, sort_order) VALUES (?, ?, ?, ?, 0);',
        values: [conceptId, languageId, row.text, row.phonetic ?? ''],
      })
      existingTextByConcept.set(conceptId, row.text)
      created++
      if (!row.text) blank.push({ id: conceptId, english: row.english })
    } else if (row.text) {
      const textChanged = row.text !== existingText
      const phoneticProvided = row.phonetic != null
      if (textChanged && phoneticProvided) {
        sets.push({
          statement: 'UPDATE translations SET text = ?, phonetic = ? WHERE phrase_concept_id = ? AND language_id = ?;',
          values: [row.text, row.phonetic, conceptId, languageId],
        })
        updated++
      } else if (textChanged) {
        // No Phonetic column in this CSV - keep the existing phonetic guide intact.
        sets.push({
          statement: 'UPDATE translations SET text = ? WHERE phrase_concept_id = ? AND language_id = ?;',
          values: [row.text, conceptId, languageId],
        })
        updated++
      } else if (phoneticProvided) {
        sets.push({
          statement: 'UPDATE translations SET phonetic = ? WHERE phrase_concept_id = ? AND language_id = ?;',
          values: [row.phonetic, conceptId, languageId],
        })
        updated++
      }
    } else if (row.phonetic != null) {
      sets.push({
        statement: 'UPDATE translations SET phonetic = ? WHERE phrase_concept_id = ? AND language_id = ?;',
        values: [row.phonetic, conceptId, languageId],
      })
      updated++
    } else if (!existingText) {
      blank.push({ id: conceptId, english: row.english })
    }
  }

  if (sets.length > 0) await db.executeSet(sets)
  await persist()
  return { created, updated, blank }
}

/** Updates the shared English root and one language's translation text/category in a single transaction. */
export async function updatePhrase(
  phraseConceptId: number,
  translationId: number,
  english: string,
  text: string,
  categoryName: string | null,
  phonetic: string,
): Promise<void> {
  const db = await getDb()
  const categoryId = categoryName ? await findOrCreateCategory(categoryName) : null
  await db.executeSet([
    { statement: 'UPDATE phrase_concepts SET english = ?, category_id = ? WHERE id = ?;', values: [english, categoryId, phraseConceptId] },
    { statement: 'UPDATE translations SET text = ?, phonetic = ? WHERE id = ?;', values: [text, phonetic, translationId] },
  ])
  await persist()
}

/** Assigns a category to any existing uncategorized phrase whose English text matches a known mapping. */
export async function backfillCategoriesByEnglish(categoryByEnglish: Record<string, string>): Promise<void> {
  const db = await getDb()
  const uncategorized = await db.query('SELECT id, english FROM phrase_concepts WHERE category_id IS NULL;')
  const sets: { statement: string; values: unknown[] }[] = []
  for (const row of uncategorized.values ?? []) {
    const categoryName = categoryByEnglish[row.english as string]
    if (!categoryName) continue
    const categoryId = await findOrCreateCategory(categoryName)
    sets.push({ statement: 'UPDATE phrase_concepts SET category_id = ? WHERE id = ?;', values: [categoryId, row.id] })
  }
  if (sets.length > 0) {
    await db.executeSet(sets)
    await persist()
  }
}

/** Deletes a single language's translation of a phrase, leaving the concept and other languages intact. */
export async function deleteTranslation(translationId: number): Promise<void> {
  const db = await getDb()
  await db.run('DELETE FROM translations WHERE id = ?;', [translationId])
  await persist()
}

/** Deletes a phrase concept and its translations in every language. */
export async function deletePhraseConcept(phraseConceptId: number): Promise<void> {
  const db = await getDb()
  await db.executeSet([
    { statement: 'DELETE FROM translations WHERE phrase_concept_id = ?;', values: [phraseConceptId] },
    { statement: 'DELETE FROM phrase_concepts WHERE id = ?;', values: [phraseConceptId] },
  ])
  await persist()
}

export async function setLearned(translationId: number, learned: boolean): Promise<void> {
  const db = await getDb()
  await db.run('UPDATE translations SET learned = ? WHERE id = ?;', [learned ? 1 : 0, translationId])
  await persist()
}

export async function setFavorite(translationId: number, favorite: boolean): Promise<void> {
  const db = await getDb()
  await db.run('UPDATE translations SET favorite = ? WHERE id = ?;', [favorite ? 1 : 0, translationId])
  await persist()
}

export async function bulkSetLearned(translationIds: number[], learned: boolean): Promise<void> {
  if (translationIds.length === 0) return
  const db = await getDb()
  const sets = translationIds.map((id) => ({
    statement: 'UPDATE translations SET learned = ? WHERE id = ?;',
    values: [learned ? 1 : 0, id],
  }))
  await db.executeSet(sets)
  await persist()
}

export async function bulkSetFavorite(translationIds: number[], favorite: boolean): Promise<void> {
  if (translationIds.length === 0) return
  const db = await getDb()
  const sets = translationIds.map((id) => ({
    statement: 'UPDATE translations SET favorite = ? WHERE id = ?;',
    values: [favorite ? 1 : 0, id],
  }))
  await db.executeSet(sets)
  await persist()
}

export async function bulkDeleteTranslations(translationIds: number[]): Promise<void> {
  if (translationIds.length === 0) return
  const db = await getDb()
  const sets = translationIds.map((id) => ({ statement: 'DELETE FROM translations WHERE id = ?;', values: [id] }))
  await db.executeSet(sets)
  await persist()
}

export async function bulkDeletePhraseConcepts(phraseConceptIds: number[]): Promise<void> {
  if (phraseConceptIds.length === 0) return
  const db = await getDb()
  const sets = phraseConceptIds.flatMap((id) => [
    { statement: 'DELETE FROM translations WHERE phrase_concept_id = ?;', values: [id] },
    { statement: 'DELETE FROM phrase_concepts WHERE id = ?;', values: [id] },
  ])
  await db.executeSet(sets)
  await persist()
}

export async function bulkSetCategory(phraseConceptIds: number[], categoryName: string | null): Promise<void> {
  if (phraseConceptIds.length === 0) return
  const db = await getDb()
  const categoryId = categoryName ? await findOrCreateCategory(categoryName) : null
  const sets = phraseConceptIds.map((id) => ({
    statement: 'UPDATE phrase_concepts SET category_id = ? WHERE id = ?;',
    values: [categoryId, id],
  }))
  await db.executeSet(sets)
  await persist()
}

/**
 * Copies phrase concepts into additional languages, skipping any (concept, language) pair that
 * already has a row there rather than overwriting it. Returns the pairs that were newly created -
 * blank, for the caller to auto-translate - so an already-translated phrase is left untouched.
 */
export async function copyPhrasesToLanguages(
  phraseConceptIds: number[],
  targetLanguageIds: number[],
): Promise<{ languageId: number; conceptId: number; english: string }[]> {
  if (phraseConceptIds.length === 0 || targetLanguageIds.length === 0) return []
  const db = await getDb()

  const concepts = await getAllPhraseConcepts()
  const englishMap = new Map(concepts.map((c) => [c.id, c.english]))

  const toInsert: { languageId: number; conceptId: number; english: string }[] = []
  for (const languageId of targetLanguageIds) {
    const existing = await db.query('SELECT phrase_concept_id FROM translations WHERE language_id = ?;', [languageId])
    const existingConceptIds = new Set((existing.values ?? []).map((r) => r.phrase_concept_id as number))
    for (const conceptId of phraseConceptIds) {
      if (!existingConceptIds.has(conceptId)) {
        toInsert.push({ languageId, conceptId, english: englishMap.get(conceptId) ?? '' })
      }
    }
  }

  if (toInsert.length > 0) {
    const sets = toInsert.map((t) => ({
      statement: 'INSERT INTO translations (phrase_concept_id, language_id, text, sort_order) VALUES (?, ?, ?, 0);',
      values: [t.conceptId, t.languageId, ''],
    }))
    await db.executeSet(sets)
    await persist()
  }

  return toInsert
}

export async function reorderTranslations(orderedTranslationIds: number[]): Promise<void> {
  const db = await getDb()
  const sets = orderedTranslationIds.map((id, index) => ({
    statement: 'UPDATE translations SET sort_order = ? WHERE id = ?;',
    values: [index, id],
  }))
  if (sets.length > 0) await db.executeSet(sets)
  await persist()
}
