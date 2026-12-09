import { Capacitor, registerPlugin } from '@capacitor/core'

export interface WidgetRefreshPlugin {
  /** Re-reads the database and redraws every placed homescreen widget. */
  refresh(): Promise<void>
  /** Pushes the app's current theme/accent so the widget's colors match instead of only following the OS setting. */
  syncTheme(options: { theme: string; accent: string }): Promise<void>
  /** Pushes the app's current sort mode so the widget's phrase order matches what's on screen in the app. */
  syncSortMode(options: { sortMode: string }): Promise<void>
  /** Pushes the app's "show phonetics" toggle so the widget's translations match what's on screen in the app. */
  syncShowPhonetics(options: { showPhonetics: boolean }): Promise<void>
  /** Pushes the app's "group by category" toggle so the widget groups its phrase list the same way. */
  syncGroupByCategory(options: { groupByCategory: boolean }): Promise<void>
  /** Pushes the app's "favorites at top" toggle so the widget only pins favorites to the top when the app is too. */
  syncFavoritesOnTop(options: { favoritesOnTop: boolean }): Promise<void>
}

const WidgetRefresh = registerPlugin<WidgetRefreshPlugin>('WidgetRefresh')

/** No-op on web/iOS, where the native widget (and this plugin) doesn't exist. */
export function refreshWidget(): void {
  if (Capacitor.getPlatform() !== 'android') return
  WidgetRefresh.refresh().catch(() => {})
}

/** Called whenever the app's resolved theme or (pre-light-mode-swap) accent choice changes, so the
 * widget can mirror it - it applies the same light-mode accent swap itself once it knows the theme. */
export function syncWidgetTheme(theme: 'dark' | 'light', accent: string): void {
  if (Capacitor.getPlatform() !== 'android') return
  WidgetRefresh.syncTheme({ theme, accent }).catch(() => {})
}

/** Called whenever the app's active sort mode changes, so the widget's phrase order tracks it
 * live instead of always showing the custom drag order. */
export function syncWidgetSortMode(sortMode: string): void {
  if (Capacitor.getPlatform() !== 'android') return
  WidgetRefresh.syncSortMode({ sortMode }).catch(() => {})
}

/** Called whenever the app's "show phonetics" toggle changes, so the widget shows the same
 * phonetic-vs-native text as the app (for languages that have phonetics enabled). */
export function syncWidgetShowPhonetics(showPhonetics: boolean): void {
  if (Capacitor.getPlatform() !== 'android') return
  WidgetRefresh.syncShowPhonetics({ showPhonetics }).catch(() => {})
}

/** Called whenever the app's "group by category" toggle changes, so the widget's phrase list is
 * grouped under the same category headers as the app - or flat, when the app is showing it flat. */
export function syncWidgetGroupByCategory(groupByCategory: boolean): void {
  if (Capacitor.getPlatform() !== 'android') return
  WidgetRefresh.syncGroupByCategory({ groupByCategory }).catch(() => {})
}

/** Called whenever the app's "favorites at top" toggle changes, so the widget only pins favorites
 * to the top of each list/group when the app is actually doing that too. */
export function syncWidgetFavoritesOnTop(favoritesOnTop: boolean): void {
  if (Capacitor.getPlatform() !== 'android') return
  WidgetRefresh.syncFavoritesOnTop({ favoritesOnTop }).catch(() => {})
}
