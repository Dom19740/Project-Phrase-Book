export interface WhatsNewEntry {
  version: string
  items: string[]
}

/**
 * Bump this (and add a new entry below) with every release that should show the "What's New"
 * sheet - keep the version in sync with android/app/build.gradle's versionName and mirror the
 * bullet points into the per-locale android/fastlane/metadata/android changelogs for the Play Store listing.
 */
export const WHATS_NEW: WhatsNewEntry = {
  version: '1.4.0',
  items: [
    'New cleaner interface',
    'New Phonetics guide text to help you pronounce your phrases. Add it in the language drop down or when adding a new language.',
    'Android widget has a new look',
    'Share your phrases easier with code shares',
    'General polish and bug fixes',
  ],
}
