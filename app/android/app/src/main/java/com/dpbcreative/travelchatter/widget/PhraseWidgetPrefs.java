package com.dpbcreative.travelchatter.widget;

import android.content.Context;
import android.content.SharedPreferences;

/** Per-widget-instance state (which language and filter each homescreen widget is showing), keyed by appWidgetId so multiple widgets can each track their own selection independently. */
final class PhraseWidgetPrefs {

    private static final String PREFS_NAME = "phrase_widget_prefs";
    static final String FILTER_FAVORITES = "favorites";
    static final String FILTER_UNLEARNED = "unlearned";
    static final String FILTER_LEARNED = "learned";
    static final String FILTER_ALL = "all";

    /** Same cycle order as the app's View pill (PhraseList.tsx#VIEW_FILTER_ORDER). */
    private static final String[] FILTER_ORDER = { FILTER_ALL, FILTER_FAVORITES, FILTER_UNLEARNED, FILTER_LEARNED };

    private PhraseWidgetPrefs() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    static int getLanguageId(Context context, int appWidgetId, int fallback) {
        return prefs(context).getInt("lang_" + appWidgetId, fallback);
    }

    static void setLanguageId(Context context, int appWidgetId, int languageId) {
        prefs(context).edit().putInt("lang_" + appWidgetId, languageId).apply();
    }

    /** A freshly-placed widget (nothing saved for this appWidgetId yet) starts on "All", same as a first-time user would otherwise expect to see everything. */
    static String getFilter(Context context, int appWidgetId) {
        return prefs(context).getString("filter_" + appWidgetId, FILTER_ALL);
    }

    static void setFilter(Context context, int appWidgetId, String filter) {
        prefs(context).edit().putString("filter_" + appWidgetId, filter).apply();
    }

    /** Cycles the filter pill through all four states, in the same order as the app's View pill, and returns the new value. */
    static String toggleFilter(Context context, int appWidgetId) {
        int currentIndex = 0;
        String current = getFilter(context, appWidgetId);
        for (int i = 0; i < FILTER_ORDER.length; i++) {
            if (FILTER_ORDER[i].equals(current)) {
                currentIndex = i;
                break;
            }
        }
        String next = FILTER_ORDER[(currentIndex + 1) % FILTER_ORDER.length];
        setFilter(context, appWidgetId, next);
        return next;
    }

    static void clear(Context context, int appWidgetId) {
        prefs(context).edit().remove("lang_" + appWidgetId).remove("filter_" + appWidgetId).apply();
    }
}
