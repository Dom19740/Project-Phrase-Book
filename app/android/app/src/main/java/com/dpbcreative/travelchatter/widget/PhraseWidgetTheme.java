package com.dpbcreative.travelchatter.widget;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Color;
import com.dpbcreative.travelchatter.R;

/**
 * Resolves the widget's colors to match the app's own in-app theme/accent settings - synced from
 * JS into PhraseWidgetThemePrefs (see App.tsx's syncWidgetTheme effect) - falling back to the
 * system light/dark setting and the app's default pink accent before the app has ever synced.
 *
 * App.tsx only ever offers three accent swatches (App.tsx#ACCENT_COLORS), and swaps the lemon one
 * for a darker olive in light theme (App.tsx#LIGHT_MODE_ACCENT_OVERRIDES) - small enough a set that
 * every reachable (theme, accent) combination gets its own pre-baked drawable rather than trying to
 * tint an arbitrary color into a two-tone shape (fill + differently-colored stroke) at runtime.
 */
final class PhraseWidgetTheme {

    private static final int DEFAULT_ACCENT = Color.parseColor("#EC1D8B");
    private static final String TEAL_HEX = "#71E3CA";
    private static final String LEMON_HEX = "#C6FF3D";
    private static final int OLIVE = Color.parseColor("#3D8B40");

    final boolean dark;
    final int surface;
    final int surfaceHover;
    final int hairline;
    final int ink;
    final int muted;
    final int accent;
    final int onAccent;
    final int backgroundRes;
    final int itemBackgroundRes;
    final int languageChipRes;
    final int fabRes;
    /** Chunky-square speaker button backgrounds, mirroring PhraseRow.tsx's filled (default) vs
     * outline (actively speaking) states. */
    final int speakerFillRes;
    final int speakerOutlineRes;
    /** The small "learned" badge behind the check icon (PhraseRow.tsx's filled check pill). */
    final int badgeRes;
    /** Mirrors PhraseList.tsx#triggerPillClass's two states for the filter pill: 'idle' (the "All"
     * filter - border-hairline/bg-surface/text-ink, theme-only) and 'toggleOn' (any other filter -
     * border-fabpink/bg-acctint/text-accink, accent-only - the app never re-themes fabpink/acctint
     * for light vs dark, so unlike languageChipRes/fabRes these don't need a per-theme variant). */
    final int filterIdleRes;
    final int filterActiveRes;
    final int filterIdleInk;
    final int filterActiveInk;

    private PhraseWidgetTheme(
            boolean dark,
            int accent,
            int backgroundRes,
            int itemBackgroundRes,
            int languageChipRes,
            int fabRes,
            int speakerFillRes,
            int speakerOutlineRes,
            int badgeRes,
            int filterIdleRes,
            int filterActiveRes,
            int filterActiveInk) {
        this.dark = dark;
        this.accent = accent;
        this.onAccent = readableTextOn(accent);
        this.backgroundRes = backgroundRes;
        this.itemBackgroundRes = itemBackgroundRes;
        this.languageChipRes = languageChipRes;
        this.fabRes = fabRes;
        this.speakerFillRes = speakerFillRes;
        this.speakerOutlineRes = speakerOutlineRes;
        this.badgeRes = badgeRes;
        this.filterIdleRes = filterIdleRes;
        this.filterActiveRes = filterActiveRes;
        this.filterActiveInk = filterActiveInk;
        if (dark) {
            surface = Color.parseColor("#1E1E1E");
            surfaceHover = Color.parseColor("#292929");
            hairline = Color.parseColor("#333333");
            ink = Color.parseColor("#D1D5DB");
            muted = Color.parseColor("#9CA3AF");
        } else {
            surface = Color.parseColor("#FFFFFF");
            surfaceHover = Color.parseColor("#ECECEF");
            hairline = Color.parseColor("#E0E0E3");
            ink = Color.parseColor("#18181B");
            muted = Color.parseColor("#6B7280");
        }
        this.filterIdleInk = ink;
    }

    static PhraseWidgetTheme resolve(Context context) {
        boolean dark = resolveDark(context);
        String rawAccentHex = PhraseWidgetThemePrefs.getAccent(context);

        int accent;
        int chipRes;
        int fabRes;
        int speakerFillRes;
        int speakerOutlineRes;
        int badgeRes;
        int filterActiveRes;
        int filterActiveInk;
        if (TEAL_HEX.equalsIgnoreCase(rawAccentHex)) {
            accent = Color.parseColor(TEAL_HEX);
            chipRes = dark ? R.drawable.widget_language_chip_dark_teal : R.drawable.widget_language_chip_light_teal;
            fabRes = R.drawable.widget_fab_teal;
            speakerFillRes = R.drawable.widget_speaker_fill_teal;
            speakerOutlineRes = R.drawable.widget_speaker_outline_teal;
            badgeRes = R.drawable.widget_badge_teal;
            filterActiveRes = R.drawable.widget_filter_pill_active_teal;
            // Java port of App.tsx#ACCENT_TOKENS['#71e3ca'].accInkLight/accInkDark.
            filterActiveInk = dark ? Color.parseColor("#71E3CA") : Color.parseColor("#13766A");
        } else if (LEMON_HEX.equalsIgnoreCase(rawAccentHex)) {
            accent = dark ? Color.parseColor(LEMON_HEX) : OLIVE;
            chipRes = dark ? R.drawable.widget_language_chip_dark_lemon : R.drawable.widget_language_chip_light_olive;
            fabRes = dark ? R.drawable.widget_fab_lemon : R.drawable.widget_fab_olive;
            speakerFillRes = dark ? R.drawable.widget_speaker_fill_lemon : R.drawable.widget_speaker_fill_olive;
            speakerOutlineRes = dark ? R.drawable.widget_speaker_outline_lemon : R.drawable.widget_speaker_outline_olive;
            badgeRes = dark ? R.drawable.widget_badge_lemon : R.drawable.widget_badge_olive;
            filterActiveRes = R.drawable.widget_filter_pill_active_lemon;
            // Java port of App.tsx#ACCENT_TOKENS['#c6ff3d'].accInkLight/accInkDark - note this is
            // its own hand-picked green, not the same hex as the OLIVE used for solid fills above.
            filterActiveInk = dark ? Color.parseColor("#C6FF3D") : Color.parseColor("#3D7A12");
        } else {
            accent = DEFAULT_ACCENT;
            chipRes = dark ? R.drawable.widget_language_chip_dark_pink : R.drawable.widget_language_chip_light_pink;
            fabRes = R.drawable.widget_fab_pink;
            speakerFillRes = R.drawable.widget_speaker_fill_pink;
            speakerOutlineRes = R.drawable.widget_speaker_outline_pink;
            badgeRes = R.drawable.widget_badge_pink;
            filterActiveRes = R.drawable.widget_filter_pill_active_pink;
            // Java port of App.tsx#ACCENT_TOKENS['#EC1D8B'].accInkLight/accInkDark.
            filterActiveInk = dark ? Color.parseColor("#EC1D8B") : Color.parseColor("#C0106F");
        }

        int backgroundRes = dark ? R.drawable.widget_background_dark : R.drawable.widget_background_light;
        int itemBackgroundRes = dark ? R.drawable.widget_item_background_dark : R.drawable.widget_item_background_light;
        int filterIdleRes = dark ? R.drawable.widget_filter_pill_idle_dark : R.drawable.widget_filter_pill_idle_light;

        return new PhraseWidgetTheme(
                dark, accent, backgroundRes, itemBackgroundRes, chipRes, fabRes, speakerFillRes, speakerOutlineRes,
                badgeRes, filterIdleRes, filterActiveRes, filterActiveInk);
    }

    private static boolean resolveDark(Context context) {
        String override = PhraseWidgetThemePrefs.getTheme(context);
        if ("dark".equals(override)) return true;
        if ("light".equals(override)) return false;
        int nightMode = context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return nightMode == Configuration.UI_MODE_NIGHT_YES;
    }

    /** Java port of App.tsx#readableTextOn - keep in sync. */
    private static int readableTextOn(int color) {
        double yiq = (Color.red(color) * 299 + Color.green(color) * 587 + Color.blue(color) * 114) / 1000.0;
        return yiq >= 128 ? Color.BLACK : Color.WHITE;
    }
}
