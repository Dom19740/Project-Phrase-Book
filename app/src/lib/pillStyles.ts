export type PillVariant = 'muted' | 'accent'

/**
 * Shared look for every toggle/chip control app-wide: a rounded-rect chip (12px radius, never a
 * full pill) that becomes a solid accent fill when selected. Unselected is always a dark-grey
 * hairline chip - never a colored border/text on a transparent background, which disappears on
 * light surfaces. `variant` only changes sizing/casing: 'muted' (default) is the regular-size chip
 * used by category and language filters; 'accent' is the smaller small-caps chip used by the
 * Sort/View option rows and the View/Bulk trigger buttons.
 */
export function pillClass(selected: boolean, variant: PillVariant = 'muted'): string {
  if (variant === 'accent') {
    const base = 'rounded-xl border px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider transition-all'
    return selected
      ? `${base} border-fabpink bg-fabpink text-onaccent`
      : `${base} border-hairline bg-surface text-muted hover:border-fabpink/40 hover:text-ink`
  }
  const base = 'rounded-xl border px-3 py-1.5 text-sm transition-all'
  return selected
    ? `${base} border-fabpink bg-fabpink text-onaccent`
    : `${base} border-hairline bg-surfacehover text-ink hover:border-fabpink`
}
