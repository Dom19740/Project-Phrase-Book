package com.dpbcreative.travelchatter.widget;

import android.content.Context;
import android.content.SharedPreferences;

/**
 * Per-widget-instance collapse/expand state for the phrase list's section headers (Not
 * learned/Learned, or Favorites/Others, or All) and, within each, its category sub-headers -
 * mirrors PhraseList.tsx's primaryExpanded/secondaryExpanded/collapsed/secondaryCollapsed state,
 * but persisted (keyed by appWidgetId) since a homescreen widget has no "mount" to reset back to
 * on every view the way the in-app component's useState does.
 */
final class PhraseWidgetCollapsePrefs {

    private static final String PREFS_NAME = "phrase_widget_collapse_prefs";
    static final String SECTION_PRIMARY = "primary";
    static final String SECTION_SECONDARY = "secondary";

    private PhraseWidgetCollapsePrefs() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    private static String sectionKey(int appWidgetId, String section) {
        return "sec_" + appWidgetId + "_" + section;
    }

    private static String categoryKey(int appWidgetId, String section, String categoryName) {
        return "cat_" + appWidgetId + "_" + section + "_" + categoryName;
    }

    /** Matches PhraseList.tsx's primaryExpanded/secondaryExpanded initial useState values -
     * primary starts open, secondary starts collapsed. */
    static boolean isSectionExpanded(Context context, int appWidgetId, String section) {
        boolean defaultValue = SECTION_PRIMARY.equals(section);
        return prefs(context).getBoolean(sectionKey(appWidgetId, section), defaultValue);
    }

    static void toggleSection(Context context, int appWidgetId, String section) {
        boolean next = !isSectionExpanded(context, appWidgetId, section);
        prefs(context).edit().putBoolean(sectionKey(appWidgetId, section), next).apply();
    }

    /** Matches PhraseList.tsx's collapsed/secondaryCollapsed maps - a category absent from them
     * (the common case) reads as expanded. */
    static boolean isCategoryCollapsed(Context context, int appWidgetId, String section, String categoryName) {
        return prefs(context).getBoolean(categoryKey(appWidgetId, section, categoryName), false);
    }

    static void toggleCategory(Context context, int appWidgetId, String section, String categoryName) {
        boolean next = !isCategoryCollapsed(context, appWidgetId, section, categoryName);
        prefs(context).edit().putBoolean(categoryKey(appWidgetId, section, categoryName), next).apply();
    }

    static void clear(Context context, int appWidgetId) {
        SharedPreferences all = prefs(context);
        String secPrefix = "sec_" + appWidgetId + "_";
        String catPrefix = "cat_" + appWidgetId + "_";
        SharedPreferences.Editor editor = all.edit();
        for (String key : all.getAll().keySet()) {
            if (key.startsWith(secPrefix) || key.startsWith(catPrefix)) editor.remove(key);
        }
        editor.apply();
    }
}
