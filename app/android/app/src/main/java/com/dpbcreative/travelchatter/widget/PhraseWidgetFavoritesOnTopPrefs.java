package com.dpbcreative.travelchatter.widget;

import android.content.Context;
import android.content.SharedPreferences;

/**
 * The app's "favorites at top" toggle (PhraseList.tsx's "phrasebook-favorites-on-top" persisted
 * state - a Sort panel option, not always on), pushed from JS via
 * WidgetRefreshPlugin#syncFavoritesOnTop whenever the user flips it, so the widget only pins
 * favorites to the top of each list/group when the app is actually doing that too.
 */
final class PhraseWidgetFavoritesOnTopPrefs {

    private static final String PREFS_NAME = "phrase_widget_favorites_on_top_prefs";
    private static final String KEY_FAVORITES_ON_TOP = "favorites_on_top";

    private PhraseWidgetFavoritesOnTopPrefs() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    static void set(Context context, boolean favoritesOnTop) {
        prefs(context).edit().putBoolean(KEY_FAVORITES_ON_TOP, favoritesOnTop).apply();
    }

    /** Nothing synced yet means the app hasn't pushed its toggle - default to off, same as the app's own default. */
    static boolean get(Context context) {
        return prefs(context).getBoolean(KEY_FAVORITES_ON_TOP, false);
    }
}
