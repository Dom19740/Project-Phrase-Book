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

/** Supplies each row of one widget instance's phrase list, re-querying the database whenever the host calls onDataSetChanged (after a language/filter switch, a collapse/expand tap, a tap-to-speak, or an explicit widget refresh). */
final class PhraseRemoteViewsFactory implements RemoteViewsService.RemoteViewsFactory {

    /** One row to render - a section header (PhraseList.tsx's "Not learned"/"Learned"/etc. bucket,
     * with its item count), a category sub-header within that section, or a phrase - mirroring
     * PhraseList.tsx's primary/secondary split and its renderGroups() grouping, both flattened into
     * a single list since a RemoteViews ListView has no concept of nested, independently collapsible
     * sections. */
    private static final class Entry {
        enum Kind { SECTION_HEADER, CATEGORY_HEADER, PHRASE }

        final Kind kind;
        /** PhraseWidgetCollapsePrefs.SECTION_PRIMARY/SECONDARY - set for SECTION_HEADER and CATEGORY_HEADER. */
        final String sectionKey;
        /** Section label (SECTION_HEADER) or category name (CATEGORY_HEADER). */
        final String label;
        /** Section item count - SECTION_HEADER only. */
        final int count;
        /** Whether this header's own content is currently shown - the section's items (SECTION_HEADER) or the category's items (CATEGORY_HEADER). */
        final boolean expanded;
        final PhraseWidgetDb.PhraseRow phrase;

        private Entry(Kind kind, String sectionKey, String label, int count, boolean expanded, PhraseWidgetDb.PhraseRow phrase) {
            this.kind = kind;
            this.sectionKey = sectionKey;
            this.label = label;
            this.count = count;
            this.expanded = expanded;
            this.phrase = phrase;
        }

        static Entry sectionHeader(String sectionKey, String label, int count, boolean expanded) {
            return new Entry(Kind.SECTION_HEADER, sectionKey, label, count, expanded, null);
        }

        static Entry categoryHeader(String sectionKey, String name, boolean expanded) {
            return new Entry(Kind.CATEGORY_HEADER, sectionKey, name, 0, expanded, null);
        }

        static Entry phrase(PhraseWidgetDb.PhraseRow phrase) {
            return new Entry(Kind.PHRASE, null, null, 0, false, phrase);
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

        List<PhraseWidgetDb.PhraseRow> phrases = PhraseWidgetDb.getPhrases(context, languageId);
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
        switch (entry.kind) {
            case SECTION_HEADER:
                return buildSectionHeaderView(entry);
            case CATEGORY_HEADER:
                return buildCategoryHeaderView(entry);
            default:
                return buildPhraseView(entry.phrase);
        }
    }

    private RemoteViews buildSectionHeaderView(Entry entry) {
        RemoteViews header = new RemoteViews(context.getPackageName(), R.layout.widget_section_header);
        header.setTextViewText(R.id.section_header_label, entry.label);
        header.setTextColor(R.id.section_header_label, theme.ink);
        header.setTextViewText(R.id.section_header_count, String.valueOf(entry.count));
        header.setTextColor(R.id.section_header_count, theme.accent);
        header.setImageViewResource(
                R.id.section_header_chevron, entry.expanded ? R.drawable.ic_widget_chevron_down : R.drawable.ic_widget_chevron_right);
        header.setInt(R.id.section_header_chevron, "setColorFilter", theme.accent);

        Intent fillInIntent = new Intent();
        fillInIntent.putExtra(PhraseWidgetProvider.EXTRA_TOGGLE_SECTION, entry.sectionKey);
        header.setOnClickFillInIntent(R.id.section_header_root, fillInIntent);
        return header;
    }

    private RemoteViews buildCategoryHeaderView(Entry entry) {
        RemoteViews header = new RemoteViews(context.getPackageName(), R.layout.widget_category_header);
        header.setTextViewText(R.id.category_header_text, entry.label);
        header.setTextColor(R.id.category_header_text, theme.muted);
        header.setImageViewResource(
                R.id.category_header_chevron, entry.expanded ? R.drawable.ic_widget_chevron_down : R.drawable.ic_widget_chevron_right);
        header.setInt(R.id.category_header_chevron, "setColorFilter", theme.muted);

        Intent fillInIntent = new Intent();
        fillInIntent.putExtra(PhraseWidgetProvider.EXTRA_TOGGLE_CATEGORY_SECTION, entry.sectionKey);
        fillInIntent.putExtra(PhraseWidgetProvider.EXTRA_TOGGLE_CATEGORY_NAME, entry.label);
        header.setOnClickFillInIntent(R.id.category_header_root, fillInIntent);
        return header;
    }

    private RemoteViews buildPhraseView(PhraseWidgetDb.PhraseRow phrase) {
        RemoteViews item = new RemoteViews(context.getPackageName(), R.layout.widget_phrase_item);
        item.setInt(R.id.item_root, "setBackgroundResource", theme.itemBackgroundRes);

        String displayedTranslation = displayPhonetics && phrase.phonetic != null && !phrase.phonetic.isEmpty() ? phrase.phonetic : phrase.text;
        item.setTextViewText(
                R.id.translation_text,
                displayedTranslation == null || displayedTranslation.isEmpty() ? context.getString(R.string.widget_needs_translation) : displayedTranslation);
        item.setTextColor(R.id.translation_text, theme.ink);

        item.setTextViewText(R.id.english_text, phrase.english);
        item.setTextColor(R.id.english_text, theme.muted);

        // Favorite and learned are shown independently, same as PhraseRow.tsx - a phrase can be
        // both, and neither display depends on which filter is currently selected.
        if (phrase.favorite) {
            item.setViewVisibility(R.id.favorite_icon, View.VISIBLE);
            item.setInt(R.id.favorite_icon, "setColorFilter", theme.accent);
        } else {
            item.setViewVisibility(R.id.favorite_icon, View.GONE);
        }

        if (phrase.learned) {
            item.setViewVisibility(R.id.learned_badge, View.VISIBLE);
            item.setInt(R.id.learned_badge, "setBackgroundResource", theme.badgeRes);
            item.setInt(R.id.learned_badge, "setColorFilter", theme.onAccent);
        } else {
            item.setViewVisibility(R.id.learned_badge, View.GONE);
        }

        // The speaker button itself switches from filled (default) to outline (while this phrase
        // is playing), same as PhraseRow.tsx's speaker button swapping fill for its pink outline -
        // it's always visible rather than a separate transient overlay, since it's also the tap
        // target that starts playback.
        boolean speakingThisRow = phrase.id == PhraseWidgetTts.getSpeakingTranslationId() && appWidgetId == PhraseWidgetTts.getSpeakingWidgetId();
        item.setInt(R.id.speaker_button, "setBackgroundResource", speakingThisRow ? theme.speakerOutlineRes : theme.speakerFillRes);
        item.setInt(R.id.speaker_button, "setColorFilter", speakingThisRow ? theme.accent : theme.onAccent);

        Intent speakFillInIntent = new Intent();
        speakFillInIntent.putExtra(PhraseWidgetProvider.EXTRA_TRANSLATION_ID, phrase.id);
        speakFillInIntent.putExtra(PhraseWidgetProvider.EXTRA_TEXT, phrase.text);
        speakFillInIntent.putExtra(PhraseWidgetProvider.EXTRA_LANGUAGE_CODE, languageCode);
        item.setOnClickFillInIntent(R.id.speaker_button, speakFillInIntent);

        // Tapping the row's body (anywhere but the speaker button) opens this phrase in the app's
        // own edit panel - mirrors PhraseRow.tsx's press-and-hold action sheet's "Edit" entry.
        Intent editFillInIntent = new Intent();
        editFillInIntent.putExtra(PhraseWidgetProvider.EXTRA_EDIT_TRANSLATION_ID, phrase.id);
        editFillInIntent.putExtra(PhraseWidgetProvider.EXTRA_LANGUAGE_CODE, languageCode);
        item.setOnClickFillInIntent(R.id.item_body, editFillInIntent);

        return item;
    }

    /**
     * Mirrors PhraseList.tsx's primary/secondary split (its useMemo deriving primaryItems/
     * primaryLabel/secondaryItems/secondaryLabel from learnedFilter): the active filter decides
     * which bucket of phrases leads (expanded by default) and which trails (collapsed by default,
     * and omitted entirely for "all", which has no secondary bucket). Each bucket is then grouped
     * by category - mirroring groupByCategory()/sortItems() - and both the section and its
     * categories collapse independently, per PhraseWidgetCollapsePrefs.
     */
    private List<Entry> buildEntries(
            List<PhraseWidgetDb.PhraseRow> phrases, List<String> categoryOrder, String sortMode, boolean favoritesOnTop, boolean displayPhonetics) {
        List<PhraseWidgetDb.PhraseRow> unlearned = new ArrayList<>();
        List<PhraseWidgetDb.PhraseRow> learned = new ArrayList<>();
        List<PhraseWidgetDb.PhraseRow> favorites = new ArrayList<>();
        List<PhraseWidgetDb.PhraseRow> others = new ArrayList<>();
        for (PhraseWidgetDb.PhraseRow p : phrases) {
            if (p.learned) learned.add(p);
            else unlearned.add(p);
            if (p.favorite) favorites.add(p);
            else others.add(p);
        }

        List<PhraseWidgetDb.PhraseRow> primaryItems;
        String primaryLabel;
        List<PhraseWidgetDb.PhraseRow> secondaryItems;
        String secondaryLabel;

        if (PhraseWidgetPrefs.FILTER_LEARNED.equals(filter)) {
            primaryItems = learned;
            primaryLabel = context.getString(R.string.widget_section_learned);
            secondaryItems = unlearned;
            secondaryLabel = context.getString(R.string.widget_section_not_learned);
        } else if (PhraseWidgetPrefs.FILTER_ALL.equals(filter)) {
            primaryItems = phrases;
            primaryLabel = context.getString(R.string.widget_section_all);
            secondaryItems = Collections.emptyList();
            secondaryLabel = "";
        } else if (PhraseWidgetPrefs.FILTER_FAVORITES.equals(filter)) {
            primaryItems = favorites;
            primaryLabel = context.getString(R.string.widget_section_favorites);
            secondaryItems = others;
            secondaryLabel = context.getString(R.string.widget_section_others);
        } else {
            primaryItems = unlearned;
            primaryLabel = context.getString(R.string.widget_section_not_learned);
            secondaryItems = learned;
            secondaryLabel = context.getString(R.string.widget_section_learned);
        }

        List<Entry> result = new ArrayList<>();
        appendSection(result, PhraseWidgetCollapsePrefs.SECTION_PRIMARY, primaryLabel, primaryItems, categoryOrder, sortMode, favoritesOnTop, displayPhonetics);
        if (!secondaryItems.isEmpty()) {
            appendSection(
                    result, PhraseWidgetCollapsePrefs.SECTION_SECONDARY, secondaryLabel, secondaryItems, categoryOrder, sortMode, favoritesOnTop, displayPhonetics);
        }
        return result;
    }

    /** Appends one section's header, and - only while it's expanded - its (optionally
     * category-grouped) phrase entries, each category collapsible on its own. */
    private void appendSection(
            List<Entry> result,
            String sectionKey,
            String label,
            List<PhraseWidgetDb.PhraseRow> items,
            List<String> categoryOrder,
            String sortMode,
            boolean favoritesOnTop,
            boolean displayPhonetics) {
        boolean expanded = PhraseWidgetCollapsePrefs.isSectionExpanded(context, appWidgetId, sectionKey);
        result.add(Entry.sectionHeader(sectionKey, label, items.size(), expanded));
        if (!expanded) return;

        if (categoryOrder == null) {
            for (PhraseWidgetDb.PhraseRow phrase : sortItems(items, sortMode, favoritesOnTop, displayPhonetics)) result.add(Entry.phrase(phrase));
            return;
        }

        Map<String, List<PhraseWidgetDb.PhraseRow>> byCategory = new LinkedHashMap<>();
        for (PhraseWidgetDb.PhraseRow phrase : items) {
            String key = phrase.categoryName != null ? phrase.categoryName : "Uncategorized";
            byCategory.computeIfAbsent(key, k -> new ArrayList<>()).add(phrase);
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
            boolean categoryExpanded = !PhraseWidgetCollapsePrefs.isCategoryCollapsed(context, appWidgetId, sectionKey, key);
            result.add(Entry.categoryHeader(sectionKey, key, categoryExpanded));
            if (!categoryExpanded) continue;
            for (PhraseWidgetDb.PhraseRow phrase : sortItems(byCategory.get(key), sortMode, favoritesOnTop, displayPhonetics)) result.add(Entry.phrase(phrase));
        }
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

    @Override
    public RemoteViews getLoadingView() {
        return null;
    }

    // RemoteViewsFactory has no getItemViewType - the widget host infers each position's view type
    // from the layout resource id the RemoteViews returned by getViewAt() wraps, so getViewTypeCount()
    // just needs to cover every layout (widget_phrase_item, widget_category_header and
    // widget_section_header) we ever return.
    @Override
    public int getViewTypeCount() {
        return 3;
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
