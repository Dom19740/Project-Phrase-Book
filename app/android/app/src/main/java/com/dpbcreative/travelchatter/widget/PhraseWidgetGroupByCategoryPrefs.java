package com.dpbcreative.travelchatter.widget;

import android.content.Context;
import android.content.SharedPreferences;

/**
 * The app's "group by category" toggle (PhraseList.tsx's "phrasebook-group-by-category" persisted
 * state), pushed from JS via WidgetRefreshPlugin#syncGroupByCategory whenever the user flips it,
 * so the widget's phrase list is grouped under the same category headers as the app - or flat,
 * when the app is showing it flat.
 */
final class PhraseWidgetGroupByCategoryPrefs {

    private static final String PREFS_NAME = "phrase_widget_group_by_category_prefs";
    private static final String KEY_GROUP_BY_CATEGORY = "group_by_category";

    private PhraseWidgetGroupByCategoryPrefs() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    static void set(Context context, boolean groupByCategory) {
        prefs(context).edit().putBoolean(KEY_GROUP_BY_CATEGORY, groupByCategory).apply();
    }

    /** Nothing synced yet means the app hasn't pushed its toggle - default to grouped, same as the app's own default. */
    static boolean get(Context context) {
        return prefs(context).getBoolean(KEY_GROUP_BY_CATEGORY, true);
    }
}
