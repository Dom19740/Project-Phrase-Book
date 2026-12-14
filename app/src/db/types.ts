export interface Language {
  id: number
  name: string
  code: string
  sortOrder: number
  phoneticsEnabled: boolean
  phraseCount: number
}

export interface Category {
  id: number
  name: string
  sortOrder: number
}

export interface PhraseConcept {
  id: number
  english: string
  categoryId: number | null
  sortOrder: number
  createdAt: string
}

export interface Translation {
  id: number
  phraseConceptId: number
  languageId: number
  text: string
  phonetic: string
  learned: boolean
  favorite: boolean
  sortOrder: number
}

/** A translation row joined with its parent concept, for a single language's phrase list. */
export interface PhraseListItem {
  translationId: number
  phraseConceptId: number
  languageId: number
  english: string
  text: string
  phonetic: string
  learned: boolean
  favorite: boolean
  sortOrder: number
  categoryId: number | null
  categoryName: string | null
}
