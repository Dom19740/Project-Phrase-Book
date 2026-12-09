package com.dpbcreative.travelchatter.widget;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;
import com.dpbcreative.travelchatter.R;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Supplies each row of one widget instance's phrase list, re-querying the database whenever the host calls onDataSetChanged (after a language/filter switch, a tap-to-speak, or an explicit widget refresh). */
final class PhraseRemoteViewsFactory implements RemoteViewsService.RemoteViewsFactory {

    /** One row to render - either a category header or a phrase, mirroring PhraseList.tsx's
     * grouped rendering (a header per Group, then its sorted items) flattened into a single list
     * since a RemoteViews ListView has no concept of nested sections. */
    private static final class Entry {
        final boolean header;
        final String headerName;
        final PhraseWidgetDb.PhraseRow phrase;

        private Entry(boolean header, String headerName, PhraseWidgetDb.PhraseRow phrase) {
            this.header = header;
            this.headerName = headerName;
            this.phrase = phrase;
        }

        static Entry header(String name) {
            return new Entry(true, name, null);
        }

        static Entry phrase(PhraseWidgetDb.PhraseRow phrase) {
            return new Entry(false, null, phrase);
        }
    }

    private final Context context;
    private final int appWidgetId;
    private List<Entry> entries = new ArrayList<>();
    private String filter = PhraseWidgetPrefs.FILTER_ALL;
    private String languageCode;
    private boolean displayPhonetics;
    private PhraseWidgetTheme theme;

    PhraseRemoteViewsFactory(Context context, Intent intent) {
        this.context = context;
        this.appWidgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
    }

    @Override
    public void onCreate() {}

    @Override
    public void onDataSetChanged() {
        theme = PhraseWidgetTheme.resolve(context);
        List<PhraseWidgetDb.LanguageRow> languages = PhraseWidgetDb.getLanguages(context);
        if (languages.isEmpty()) {
            entries = new ArrayList<>();
            return;
        }
        // The RemoteViewsService intent this factory was constructed with carries the language code
        // as an extra, but Android keys that service binding by Intent.filterEquals() - which ignores
        // extras and only compares the (constant, per-widget) data URI - so the system reuses this
        // same factory instance across language switches and never re-delivers a fresh intent. Reading
        // the language fresh here (same lookup the phrase query below already needs) is what keeps
        // tap-to-speak using the language that's actually on screen instead of whatever was first bound.
        int languageId = PhraseWidgetPrefs.getLanguageId(context, appWidgetId, languages.get(0).id);
        languageCode = languages.get(0).code;
        boolean phoneticsEnabled = languages.get(0).phoneticsEnabled;
        for (PhraseWidgetDb.LanguageRow language : languages) {
            if (language.id == languageId) {
                languageCode = language.code;
                phoneticsEnabled = language.phoneticsEnabled;
                break;
            }
        }
        displayPhonetics = phoneticsEnabled && PhraseWidgetPhoneticsPrefs.get(context);
        filter = PhraseWidgetPrefs.getFilter(context, appWidgetId);

        List<PhraseWidgetDb.PhraseRow> phrases = PhraseWidgetDb.getPhrases(context, languageId, filter);
        boolean groupByCategory = PhraseWidgetGroupByCategoryPrefs.get(context);
        boolean favoritesOnTop = PhraseWidgetFavoritesOnTopPrefs.get(context);
        String sortMode = PhraseWidgetSortPrefs.get(context);
        List<String> categoryOrder = groupByCategory ? PhraseWidgetDb.getCategoryNames(context) : null;
        entries = buildEntries(phrases, categoryOrder, sortMode, favoritesOnTop, displayPhonetics);
    }

    @Override
    public void onDestroy() {
        entries = new ArrayList<>();
    }

    @Override
    public int getCount() {
        return entries.size();
    }

    @Override
    public RemoteViews getViewAt(int position) {
        Entry entry = entries.get(position);
        if (entry.header) {
            RemoteViews header = new RemoteViews(context.getPackageName(), R.layout.widget_category_header);
            header.setTextViewText(R.id.category_header_text, entry.headerName);
            header.setTextColor(R.id.category_header_text, theme.muted);
            return header;
        }

        RemoteViews item = new RemoteViews(context.getPackageName(), R.layout.widget_phrase_item);
        PhraseWidgetDb.PhraseRow phrase = entry.phrase;
        item.setInt(R.id.item_root, "setBackgroundResource", theme.itemBackgroundRes);
        item.setTextViewText(R.id.english_text, phrase.english);
        item.setTextColor(R.id.english_text, theme.muted);
        String displayedTranslation = displayPhonetics && phrase.phonetic != null && !phrase.phonetic.isEmpty() ? phrase.phonetic : phrase.text;
        item.setTextViewText(R.id.translation_text, displayedTranslation == null || displayedTranslation.isEmpty() ? context.getString(R.string.widget_needs_translation) : displayedTranslation);
        item.setTextColor(R.id.translation_text, theme.ink);

        int statusIconRes = statusIconFor(filter, phrase);
        if (statusIconRes != 0) {
            item.setViewVisibility(R.id.status_icon, View.VISIBLE);
            item.setImageViewResource(R.id.status_icon, statusIconRes);
            item.setInt(R.id.status_icon, "setColorFilter", theme.accent);
        } else {
            item.setViewVisibility(R.id.status_icon, View.GONE);
        }

        // The speaker button itself "lights up" (switches to the accent color) while this phrase is
        // playing, same as the app's speaker button turning pink - it's always visible rather than a
        // separate transient overlay, since it's now also the tap target that starts playback.
        boolean speakingThisRow = phrase.id == PhraseWidgetTts.getSpeakingTranslationId() && appWidgetId == PhraseWidgetTts.getSpeakingWidgetId();
        item.setInt(R.id.speaker_button, "setColorFilter", speakingThisRow ? theme.accent : theme.muted);

        // Only the speaker button is a tap target - the body (english/translation text) does
        // nothing when tapped, since there's no RemoteViews-friendly way to show a reliable mini
        // menu from a widget row (see PhraseWidgetProvider's history before this was removed).
        Intent speakFillInIntent = new Intent();
        speakFillInIntent.putExtra(PhraseWidgetProvider.EXTRA_TRANSLATION_ID, phrase.id);
        speakFillInIntent.putExtra(PhraseWidgetProvider.EXTRA_TEXT, phrase.text);
        speakFillInIntent.putExtra(PhraseWidgetProvider.EXTRA_LANGUAGE_CODE, languageCode);
        item.setOnClickFillInIntent(R.id.speaker_button, speakFillInIntent);
        return item;
    }

    /**
     * Mirrors PhraseList.tsx's groupByCategory()/sortItems(): with grouping on, buckets phrases by
     * category name (null -> "Uncategorized"), orders the buckets the same way the app's
     * categoryOrderIndex does (the categories table's own sort_order/name order, unlisted names -
     * i.e. "Uncategorized" - sorting last), and flattens each bucket into a header entry followed
     * by its sorted phrase entries. With grouping off, it's just one sorted bucket and no headers.
     */
    private static List<Entry> buildEntries(List<PhraseWidgetDb.PhraseRow> phrases, List<String> categoryOrder, String sortMode, boolean favoritesOnTop, boolean displayPhonetics) {
        List<Entry> result = new ArrayList<>();
        if (categoryOrder == null) {
            for (PhraseWidgetDb.PhraseRow phrase : sortItems(phrases, sortMode, favoritesOnTop, displayPhonetics)) result.add(Entry.phrase(phrase));
            return result;
        }

        Map<String, List<PhraseWidgetDb.PhraseRow>> byCategory = new LinkedHashMap<>();
        for (PhraseWidgetDb.PhraseRow phrase : phrases) {
            String key = phrase.categoryName != null ? phrase.categoryName : "Uncategorized";
            List<PhraseWidgetDb.PhraseRow> bucket = byCategory.get(key);
            if (bucket == null) {
                bucket = new ArrayList<>();
                byCategory.put(key, bucket);
            }
            bucket.add(phrase);
        }

        Map<String, Integer> orderIndex = new HashMap<>();
        for (int i = 0; i < categoryOrder.size(); i++) orderIndex.put(categoryOrder.get(i), i);

        List<String> keys = new ArrayList<>(byCategory.keySet());
        Collections.sort(keys, (a, b) -> {
            int ia = orderIndex.containsKey(a) ? orderIndex.get(a) : Integer.MAX_VALUE;
            int ib = orderIndex.containsKey(b) ? orderIndex.get(b) : Integer.MAX_VALUE;
            if (ia != ib) return Integer.compare(ia, ib);
            return a.compareToIgnoreCase(b);
        });

        for (String key : keys) {
            result.add(Entry.header(key));
            for (PhraseWidgetDb.PhraseRow phrase : sortItems(byCategory.get(key), sortMode, favoritesOnTop, displayPhonetics)) result.add(Entry.phrase(phrase));
        }
        return result;
    }

    /** Mirrors PhraseList.tsx's sortItems(). */
    private static List<PhraseWidgetDb.PhraseRow> sortItems(List<PhraseWidgetDb.PhraseRow> items, String sortMode, boolean favoritesOnTop, boolean displayPhonetics) {
        List<PhraseWidgetDb.PhraseRow> sorted = new ArrayList<>(items);
        String mode = sortMode == null ? "custom" : sortMode;
        int dir = mode.endsWith("asc") ? 1 : -1;
        Comparator<PhraseWidgetDb.PhraseRow> comparator = (a, b) -> {
            if (favoritesOnTop && a.favorite != b.favorite) return a.favorite ? -1 : 1;
            if ("custom".equals(mode)) return Integer.compare(a.sortOrder, b.sortOrder);
            // Phrase concept ids are assigned in insertion order, so they double as a "date added"
            // sort without needing a dedicated timestamp column - mirrors sortItems() exactly.
            if (mode.startsWith("date")) return dir * Long.compare(a.phraseConceptId, b.phraseConceptId);
            return dir * sortKey(a, mode, displayPhonetics).compareToIgnoreCase(sortKey(b, mode, displayPhonetics));
        };
        Collections.sort(sorted, comparator);
        return sorted;
    }

    private static String sortKey(PhraseWidgetDb.PhraseRow phrase, String mode, boolean displayPhonetics) {
        if (mode.startsWith("translation")) {
            return displayPhonetics && phrase.phonetic != null && !phrase.phonetic.isEmpty() ? phrase.phonetic : phrase.text;
        }
        return phrase.english;
    }

    /**
     * Picks the one status badge worth showing for a row, given the active filter already implies
     * one of favorite/learned for every row it's showing - skips re-displaying that implied status,
     * the same idea as PhraseRow.tsx's badges but collapsed to a single icon since a widget row only
     * has room for one. In the "all" view, where neither is implied, favorite takes priority over
     * learnt - matching PhraseRow.tsx's filled star for a phrase that's both.
     */
    private static int statusIconFor(String filter, PhraseWidgetDb.PhraseRow phrase) {
        if (PhraseWidgetPrefs.FILTER_FAVORITES.equals(filter)) {
            return phrase.learned ? R.drawable.ic_widget_check : 0;
        }
        if (PhraseWidgetPrefs.FILTER_LEARNED.equals(filter)) {
            return phrase.favorite ? R.drawable.ic_widget_star : 0;
        }
        if (PhraseWidgetPrefs.FILTER_ALL.equals(filter)) {
            if (phrase.favorite) return R.drawable.ic_widget_star;
            if (phrase.learned) return R.drawable.ic_widget_check;
            return 0;
        }
        return phrase.favorite ? R.drawable.ic_widget_star : 0; // unlearned
    }

    @Override
    public RemoteViews getLoadingView() {
        return null;
    }

    // RemoteViewsFactory has no getItemViewType - the widget host infers each position's view type
    // from the layout resource id the RemoteViews returned by getViewAt() wraps, so getViewTypeCount()
    // just needs to cover both layouts (widget_phrase_item and widget_category_header) we ever return.
    @Override
    public int getViewTypeCount() {
        return 2;
    }

    @Override
    public long getItemId(int position) {
        return position;
    }

    @Override
    public boolean hasStableIds() {
        return false;
    }
}
