import { SystemBars, SystemBarsStyle } from '@capacitor/core'

/** Keeps the OS status/navigation bar icons readable against the header strip painted behind
 * them (see App.tsx's safe-area-inset-top fill), rather than following the app's light/dark
 * theme - the header's accent color can be light while the theme is dark, or vice versa. Android
 * 15+ no longer allows apps to paint the bar itself (edge-to-edge is enforced), so icon contrast
 * is the lever available. */
export function syncStatusBarStyle(headerIsDark: boolean): void {
  SystemBars.setStyle({ style: headerIsDark ? SystemBarsStyle.Light : SystemBarsStyle.Dark }).catch(() => {})
}
