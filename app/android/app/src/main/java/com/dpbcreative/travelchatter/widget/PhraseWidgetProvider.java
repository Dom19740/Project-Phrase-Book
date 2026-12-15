package com.dpbcreative.travelchatter.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;
import com.dpbcreative.travelchatter.MainActivity;
import com.dpbcreative.travelchatter.R;
import java.util.List;

/**
 * Homescreen widget: shows one language's phrase list, grouped by category and split into the
 * same Not Learnt/Learnt/Favorites/All sections as the app's own PhraseList, each independently
 * collapsible. Buttons on the widget itself cycle the language, cycle that filter, and speak a
 * phrase aloud; tapping a phrase row opens it in the app's own edit panel. State for each placed
 * widget (which language, which filter) lives in PhraseWidgetPrefs, and each section/category's
 * collapsed state in PhraseWidgetCollapsePrefs, both keyed by appWidgetId so multiple widgets can
 * each show something different.
 */
public class PhraseWidgetProvider extends AppWidgetProvider {

    private static final String ACTION_CYCLE_LANGUAGE = "com.dpbcreative.travelchatter.widget.CYCLE_LANGUAGE";
    private static final String ACTION_TOGGLE_FILTER = "com.dpbcreative.travelchatter.widget.TOGGLE_FILTER";
    /** Single broadcast action behind every tap inside the phrase list - a RemoteViews collection
     * only ever gets one setPendingIntentTemplate, shared by every clickable view in every row, so
     * speaking a phrase, opening one for editing, and collapsing a section/category header are all
     * told apart here by which extras are actually present on the row's fillInIntent. */
    static final String ACTION_LIST_ITEM_CLICK = "com.dpbcreative.travelchatter.widget.LIST_ITEM_CLICK";
    static final String EXTRA_TRANSLATION_ID = "translation_id";
    static final String EXTRA_TEXT = "text";
    static final String EXTRA_LANGUAGE_CODE = "language_code";
    /** Tapping a phrase row's body (not its speaker button) opens it in the app's edit panel. */
    static final String EXTRA_EDIT_TRANSLATION_ID = "edit_translation_id";
    /** PhraseWidgetCollapsePrefs.SECTION_PRIMARY or SECTION_SECONDARY. */
    static final String EXTRA_TOGGLE_SECTION = "toggle_section";
    static final String EXTRA_TOGGLE_CATEGORY_SECTION = "toggle_category_section";
    static final String EXTRA_TOGGLE_CATEGORY_NAME = "toggle_category_name";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId);
        }
    }

    @Override
    public void onDeleted(Context context, int[] appWidgetIds) {
        for (int appWidgetId : appWidgetIds) {
            PhraseWidgetPrefs.clear(context, appWidgetId);
            PhraseWidgetCollapsePrefs.clear(context, appWidgetId);
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        int appWidgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        if (appWidgetId == AppWidgetManager.INVALID_APPWIDGET_ID) return;

        if (ACTION_LIST_ITEM_CLICK.equals(action)) {
            handleListItemClick(context, intent, appWidgetId);
            return;
        }

        if (!ACTION_CYCLE_LANGUAGE.equals(action) && !ACTION_TOGGLE_FILTER.equals(action)) return;

        if (ACTION_CYCLE_LANGUAGE.equals(action)) {
            cycleLanguage(context, appWidgetId);
        } else {
            PhraseWidgetPrefs.toggleFilter(context, appWidgetId);
        }
        updateWidget(context, AppWidgetManager.getInstance(context), appWidgetId);
    }

    private static void handleListItemClick(Context context, Intent intent, int appWidgetId) {
        if (intent.hasExtra(EXTRA_EDIT_TRANSLATION_ID)) {
            long translationId = intent.getLongExtra(EXTRA_EDIT_TRANSLATION_ID, -1);
            String languageCode = intent.getStringExtra(EXTRA_LANGUAGE_CODE);
            if (translationId != -1 && languageCode != null) {
                context.startActivity(editPhraseIntent(context, languageCode, translationId));
            }
            return;
        }

        if (intent.hasExtra(EXTRA_TRANSLATION_ID)) {
            long translationId = intent.getLongExtra(EXTRA_TRANSLATION_ID, -1);
            String text = intent.getStringExtra(EXTRA_TEXT);
            String languageCode = intent.getStringExtra(EXTRA_LANGUAGE_CODE);
            if (translationId != -1 && text != null) {
                PhraseWidgetTts.get(context).speak(translationId, text, languageCode, appWidgetId);
            }
            return;
        }

        if (intent.hasExtra(EXTRA_TOGGLE_SECTION)) {
            String section = intent.getStringExtra(EXTRA_TOGGLE_SECTION);
            PhraseWidgetCollapsePrefs.toggleSection(context, appWidgetId, section);
            AppWidgetManager.getInstance(context).notifyAppWidgetViewDataChanged(appWidgetId, R.id.phrase_list_view);
            return;
        }

        if (intent.hasExtra(EXTRA_TOGGLE_CATEGORY_NAME)) {
            String section = intent.getStringExtra(EXTRA_TOGGLE_CATEGORY_SECTION);
            String categoryName = intent.getStringExtra(EXTRA_TOGGLE_CATEGORY_NAME);
            PhraseWidgetCollapsePrefs.toggleCategory(context, appWidgetId, section, categoryName);
            AppWidgetManager.getInstance(context).notifyAppWidgetViewDataChanged(appWidgetId, R.id.phrase_list_view);
        }
    }

    /** Opens the app straight into a specific phrase's edit panel - same explicit-component
     * approach as quickAddPendingIntent below (see its own comment for why that sidesteps needing
     * a manifest intent-filter for this custom scheme). */
    private static Intent editPhraseIntent(Context context, String languageCode, long translationId) {
        Intent intent = new Intent(
                Intent.ACTION_VIEW,
                Uri.parse("phrasewidget://edit-phrase?languageCode=" + Uri.encode(languageCode) + "&translationId=" + translationId));
        intent.setClass(context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return intent;
    }

    private static void cycleLanguage(Context context, int appWidgetId) {
        List<PhraseWidgetDb.LanguageRow> languages = PhraseWidgetDb.getLanguages(context);
        if (languages.isEmpty()) return;

        int currentId = PhraseWidgetPrefs.getLanguageId(context, appWidgetId, languages.get(0).id);
        int currentIndex = 0;
        for (int i = 0; i < languages.size(); i++) {
            if (languages.get(i).id == currentId) {
                currentIndex = i;
                break;
            }
        }
        int nextIndex = (currentIndex + 1) % languages.size();
        PhraseWidgetPrefs.setLanguageId(context, appWidgetId, languages.get(nextIndex).id);
    }

    static void updateWidget(Context context, AppWidgetManager appWidgetManager, int appWidgetId) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_phrase_review);
        PhraseWidgetTheme theme = PhraseWidgetTheme.resolve(context);
        applyTheme(views, theme);

        List<PhraseWidgetDb.LanguageRow> languages = PhraseWidgetDb.getLanguages(context);

        if (languages.isEmpty()) {
            views.setTextViewText(R.id.language_chip, context.getString(R.string.widget_no_language));
            views.setViewVisibility(R.id.filter_pill, View.GONE);
            views.setOnClickPendingIntent(R.id.language_chip, null);
            views.setViewVisibility(R.id.quick_add_button, View.GONE);
            views.setOnClickPendingIntent(R.id.quick_add_button, null);
        } else {
            views.setViewVisibility(R.id.filter_pill, View.VISIBLE);

            PhraseWidgetDb.LanguageRow activeLanguage = resolveActiveLanguage(context, appWidgetId, languages);
            views.setTextViewText(R.id.language_chip, PhraseWidgetFlags.getLanguageFlag(activeLanguage.code));
            views.setOnClickPendingIntent(R.id.language_chip, cycleLanguagePendingIntent(context, appWidgetId));

            views.setViewVisibility(R.id.quick_add_button, View.VISIBLE);
            views.setOnClickPendingIntent(R.id.quick_add_button, quickAddPendingIntent(context, appWidgetId, activeLanguage.code));

            String filter = PhraseWidgetPrefs.getFilter(context, appWidgetId);
            views.setTextViewText(R.id.filter_pill_text, context.getString(filterLabelRes(filter)));
            views.setOnClickPendingIntent(R.id.filter_pill, togglePendingIntent(context, appWidgetId));
            applyFilterPillTheme(views, theme, filter);

            Intent listIntent = new Intent(context, PhraseWidgetService.class);
            listIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
            // Distinct data URIs per widget so the widget host doesn't reuse one factory/cache for every
            // instance - but it's still constant across language switches for a given widget, which is
            // why PhraseRemoteViewsFactory re-resolves the language itself in onDataSetChanged rather
            // than trusting an extra on this intent (the system won't redeliver it on reuse).
            listIntent.setData(Uri.parse("phrasewidget://widget/" + appWidgetId));
            views.setRemoteAdapter(R.id.phrase_list_view, listIntent);
            views.setEmptyView(R.id.phrase_list_view, R.id.empty_view);
            views.setPendingIntentTemplate(R.id.phrase_list_view, listItemPendingIntentTemplate(context, appWidgetId));
        }

        Intent openAppIntent = new Intent(context, MainActivity.class);
        PendingIntent openAppPendingIntent = PendingIntent.getActivity(
                context, 0, openAppIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.open_app_button, openAppPendingIntent);

        appWidgetManager.updateAppWidget(appWidgetId, views);
        appWidgetManager.notifyAppWidgetViewDataChanged(appWidgetId, R.id.phrase_list_view);
    }

    private static void applyTheme(RemoteViews views, PhraseWidgetTheme theme) {
        views.setInt(R.id.widget_root, "setBackgroundResource", theme.backgroundRes);
        views.setInt(R.id.language_chip, "setBackgroundResource", theme.languageChipRes);
        views.setTextColor(R.id.empty_view, theme.muted);
        views.setInt(R.id.quick_add_button, "setBackgroundResource", theme.fabRes);
        views.setInt(R.id.quick_add_button, "setColorFilter", theme.onAccent);
    }

    /** Mirrors PhraseList.tsx#triggerPillClass(learnedFilter === 'all' ? 'idle' : 'toggleOn') and
     * its LearnedFilterIcon - "All" gets the neutral bordered look, every other filter gets the
     * accent-tinted "on" look, each with its own icon. */
    private static void applyFilterPillTheme(RemoteViews views, PhraseWidgetTheme theme, String filter) {
        boolean active = !PhraseWidgetPrefs.FILTER_ALL.equals(filter);
        int ink = active ? theme.filterActiveInk : theme.filterIdleInk;
        views.setInt(R.id.filter_pill, "setBackgroundResource", active ? theme.filterActiveRes : theme.filterIdleRes);
        views.setTextColor(R.id.filter_pill_text, ink);
        views.setImageViewResource(R.id.filter_pill_icon, filterIconRes(filter));
        views.setInt(R.id.filter_pill_icon, "setColorFilter", ink);
    }

    /** Mirrors PhraseList.tsx#LEARNED_FILTER_LABEL's four labels. */
    private static int filterLabelRes(String filter) {
        if (PhraseWidgetPrefs.FILTER_FAVORITES.equals(filter)) return R.string.widget_filter_favorites;
        if (PhraseWidgetPrefs.FILTER_LEARNED.equals(filter)) return R.string.widget_filter_learned;
        if (PhraseWidgetPrefs.FILTER_ALL.equals(filter)) return R.string.widget_filter_all;
        return R.string.widget_filter_unlearned;
    }

    /** Mirrors PhraseList.tsx#LearnedFilterIcon's four icons (GraduationCap/Check/Star/Eye). */
    private static int filterIconRes(String filter) {
        if (PhraseWidgetPrefs.FILTER_FAVORITES.equals(filter)) return R.drawable.ic_widget_star;
        if (PhraseWidgetPrefs.FILTER_LEARNED.equals(filter)) return R.drawable.ic_widget_check;
        if (PhraseWidgetPrefs.FILTER_ALL.equals(filter)) return R.drawable.ic_widget_filter_eye;
        return R.drawable.ic_widget_filter_cap;
    }

    private static PhraseWidgetDb.LanguageRow resolveActiveLanguage(Context context, int appWidgetId, List<PhraseWidgetDb.LanguageRow> languages) {
        int languageId = PhraseWidgetPrefs.getLanguageId(context, appWidgetId, languages.get(0).id);
        for (PhraseWidgetDb.LanguageRow language : languages) {
            if (language.id == languageId) return language;
        }
        // The remembered language was deleted since - fall back to the first one and remember that instead.
        PhraseWidgetDb.LanguageRow fallback = languages.get(0);
        PhraseWidgetPrefs.setLanguageId(context, appWidgetId, fallback.id);
        return fallback;
    }

    private static PendingIntent cycleLanguagePendingIntent(Context context, int appWidgetId) {
        Intent intent = new Intent(context, PhraseWidgetProvider.class);
        intent.setAction(ACTION_CYCLE_LANGUAGE);
        intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
        return PendingIntent.getBroadcast(
                context, appWidgetId * 10, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Opens the app straight into the add-phrase dialog for the widget's currently selected
     * language - MainActivity is targeted explicitly, so the custom scheme doesn't need its own
     * manifest intent-filter, but ACTION_VIEW + a non-null data Uri is still required for
     * Capacitor's App plugin to surface it as an appUrlOpen event in JS (see deepLink.ts). */
    private static PendingIntent quickAddPendingIntent(Context context, int appWidgetId, String languageCode) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("phrasewidget://add-phrase?languageCode=" + Uri.encode(languageCode)));
        intent.setClass(context, MainActivity.class);
        return PendingIntent.getActivity(
                context, appWidgetId * 10 + 3, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent togglePendingIntent(Context context, int appWidgetId) {
        Intent intent = new Intent(context, PhraseWidgetProvider.class);
        intent.setAction(ACTION_TOGGLE_FILTER);
        intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
        return PendingIntent.getBroadcast(
                context, appWidgetId * 10 + 1, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Template for every clickable view inside the phrase list's rows and headers - each one
     * supplies its own extras via its fillInIntent (see handleListItemClick above). */
    private static PendingIntent listItemPendingIntentTemplate(Context context, int appWidgetId) {
        Intent intent = new Intent(context, PhraseWidgetProvider.class);
        intent.setAction(ACTION_LIST_ITEM_CLICK);
        intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
        return PendingIntent.getBroadcast(
                context, appWidgetId * 10 + 2, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE);
    }

    /** Called from WidgetRefreshPlugin whenever the app writes to the database (or its theme/accent changes), so every placed widget picks up the change right away. */
    public static void updateAllWidgets(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName component = new ComponentName(context, PhraseWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(component);
        for (int id : ids) {
            updateWidget(context, manager, id);
        }
    }

    /** Bridges WidgetRefreshPlugin#syncTheme (JS can't see PhraseWidgetThemePrefs directly since it's package-private). */
    public static void syncTheme(Context context, String theme, String accentHex) {
        PhraseWidgetThemePrefs.set(context, theme, accentHex);
        updateAllWidgets(context);
    }

    /** Bridges WidgetRefreshPlugin#syncSortMode (JS can't see PhraseWidgetSortPrefs directly since it's package-private). */
    public static void syncSortMode(Context context, String sortMode) {
        PhraseWidgetSortPrefs.set(context, sortMode);
        updateAllWidgets(context);
    }

    /** Bridges WidgetRefreshPlugin#syncShowPhonetics (JS can't see PhraseWidgetPhoneticsPrefs directly since it's package-private). */
    public static void syncShowPhonetics(Context context, boolean showPhonetics) {
        PhraseWidgetPhoneticsPrefs.set(context, showPhonetics);
        updateAllWidgets(context);
    }

    /** Bridges WidgetRefreshPlugin#syncGroupByCategory (JS can't see PhraseWidgetGroupByCategoryPrefs directly since it's package-private). */
    public static void syncGroupByCategory(Context context, boolean groupByCategory) {
        PhraseWidgetGroupByCategoryPrefs.set(context, groupByCategory);
        updateAllWidgets(context);
    }

    /** Bridges WidgetRefreshPlugin#syncFavoritesOnTop (JS can't see PhraseWidgetFavoritesOnTopPrefs directly since it's package-private). */
    public static void syncFavoritesOnTop(Context context, boolean favoritesOnTop) {
        PhraseWidgetFavoritesOnTopPrefs.set(context, favoritesOnTop);
        updateAllWidgets(context);
    }
}
