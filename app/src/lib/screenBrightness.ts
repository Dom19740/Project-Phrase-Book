import { Capacitor } from '@capacitor/core'
import { ScreenBrightness } from '@capacitor-community/screen-brightness'

// Only set on native - the plugin has no web implementation, and a bare page can't change the
// OS-level screen brightness anyway.
let savedBrightness: number | null = null

/** Cranks the screen to full brightness so the QR code overlay scans easily; no-op on web. */
export async function setMaxBrightness(): Promise<void> {
  if (Capacitor.getPlatform() === 'web') return
  try {
    const { brightness } = await ScreenBrightness.getBrightness()
    savedBrightness = brightness
    await ScreenBrightness.setBrightness({ brightness: 1 })
  } catch {
    // Some devices/OS versions deny brightness writes - the QR code still displays either way.
  }
}

/** Restores whatever brightness the device had before setMaxBrightness() was called. */
export async function restoreBrightness(): Promise<void> {
  if (Capacitor.getPlatform() === 'web' || savedBrightness === null) return
  const brightness = savedBrightness
  savedBrightness = null
  try {
    await ScreenBrightness.setBrightness({ brightness })
  } catch {
    // ignore
  }
}
