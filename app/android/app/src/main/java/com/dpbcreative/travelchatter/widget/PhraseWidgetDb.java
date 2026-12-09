package com.dpbcreative.travelchatter.widget;

import android.content.Context;
import android.database.Cursor;
import android.util.Log;
import java.util.ArrayList;
import java.util.List;
import net.zetetic.database.sqlcipher.SQLiteDatabase;

/**
 * Read-only access to the same on-device SQLite file the web/JS layer writes through
 * @capacitor-community/sqlite (see app/src/db/client.ts - DB_NAME "phrasebook" becomes
 * "phrasebookSQLite.db" under the app's standard databases directory). The widget runs in the
 * app's own process, so it reads this file directly rather than round-tripping through the
 * WebView/JS bridge, which isn't available while the widget's host process is idle.
 *
 * Despite the database being unencrypted, the plugin opens this file through SQLCipher
 * (net.zetetic.database.sqlcipher.SQLiteDatabase - see node_modules/@capacitor-community/sqlite's
 * Database.java#open, called with an empty-string password), not android.database.sqlite. Opening
 * through this same class, the same way the app does, is what keeps this reading in a way that's
 * properly consistent with the app's own connection.
 */
final class PhraseWidgetDb {

    private static final String TAG = "PhraseWidgetDb";
    private static final String DB_FILE_NAME = "phrasebookSQLite.db";
    /** The app never configures encryption (see capacitor.config), so this is always an empty password - matches Database.java#open's own `password = ""` default. */
    private static final String DB_PASSWORD = "";
    private static volatile boolean nativeLibraryLoaded = false;

    private PhraseWidgetDb() {}

    /** Database.java#open calls this itself before every SQLiteDatabase.open* call (see
     * UtilsSQLCipher.java too) - it's cheap/idempotent to call again (the JVM no-ops a repeat
     * System.loadLibrary for an already-loaded library), but skipping it entirely would leave this
     * widget code relying on the app's own connection having already loaded it first in this
     * process, which doesn't hold if a widget is tapped (e.g. right after a device reboot, via the
     * system's automatic widget-update broadcast) before the app itself has ever run. */
    private static void ensureNativeLibraryLoaded() {
        if (nativeLibraryLoaded) return;
        synchronized (PhraseWidgetDb.class) {
            if (nativeLibraryLoaded) return;
            System.loadLibrary("sqlcipher");
            nativeLibraryLoaded = true;
        }
    }

    static final class LanguageRow {
        final int id;
        final String name;
        final String code;
        final boolean phoneticsEnabled;

        LanguageRow(int id, String name, String code, boolean phoneticsEnabled) {
            this.id = id;
            this.name = name;
            this.code = code;
            this.phoneticsEnabled = phoneticsEnabled;
        }
    }

    static final class PhraseRow {
        final long id;
        final long phraseConceptId;
        final String english;
        final String text;
        final String phonetic;
        final boolean favorite;
        final boolean learned;
        final int sortOrder;
        /** Null means uncategorized - callers map that to "Uncategorized" the same way PhraseList.tsx does. */
        final String categoryName;

        PhraseRow(long id, long phraseConceptId, String english, String text, String phonetic, boolean favorite, boolean learned, int sortOrder, String categoryName) {
            this.id = id;
            this.phraseConceptId = phraseConceptId;
            this.english = english;
            this.text = text;
            this.phonetic = phonetic;
            this.favorite = favorite;
            this.learned = learned;
            this.sortOrder = sortOrder;
            this.categoryName = categoryName;
        }
    }

    /** Matches Database.java#open's own read-only path: SQLiteDatabase.openDatabase(path, password, factory, flags, hook). */
    private static SQLiteDatabase openReadOnly(Context context) {
        ensureNativeLibraryLoaded();
        String path = context.getDatabasePath(DB_FILE_NAME).getPath();
        return SQLiteDatabase.openDatabase(path, DB_PASSWORD, null, SQLiteDatabase.OPEN_READONLY, null);
    }

    static List<LanguageRow> getLanguages(Context context) {
        List<LanguageRow> result = new ArrayList<>();
        try (SQLiteDatabase db = openReadOnly(context);
             Cursor c = db.query("SELECT id, name, code, phonetics_enabled FROM languages ORDER BY sort_order, id", new Object[0])) {
            while (c.moveToNext()) {
                result.add(new LanguageRow(c.getInt(0), c.getString(1), c.getString(2), c.getInt(3) != 0));
            }
        } catch (Throwable e) {
            // No languages added yet, or the app is mid-write and briefly holds the file lock -
            // either way the widget just falls back to its empty state rather than crashing.
            Log.e(TAG, "getLanguages failed", e);
        }
        return result;
    }

    /** Raw rows for the active language/filter, in no particular order - PhraseRemoteViewsFactory
     * does the actual grouping/sorting in Java (mirroring PhraseList.tsx's groupByCategory/sortItems)
     * since it also needs the live favorites-on-top and group-by-category toggles, not just a fixed
     * SQL ORDER BY. */
    static List<PhraseRow> getPhrases(Context context, int languageId, String filter) {
        List<PhraseRow> result = new ArrayList<>();
        String condition = conditionForFilter(filter);
        String sql = "SELECT t.id, pc.id, pc.english, t.text, t.phonetic, t.favorite, t.learned, t.sort_order, c.name FROM translations t "
                + "JOIN phrase_concepts pc ON pc.id = t.phrase_concept_id "
                + "LEFT JOIN categories c ON c.id = pc.category_id "
                + "WHERE t.language_id = ? AND " + condition + " "
                + "ORDER BY t.id";
        try (SQLiteDatabase db = openReadOnly(context);
             Cursor c = db.query(sql, new Object[] { languageId })) {
            while (c.moveToNext()) {
                result.add(new PhraseRow(
                        c.getLong(0), c.getLong(1), c.getString(2), c.getString(3), c.getString(4),
                        c.getInt(5) != 0, c.getInt(6) != 0, c.getInt(7), c.getString(8)));
            }
        } catch (Throwable e) {
            Log.e(TAG, "getPhrases(" + languageId + ", " + filter + ") failed", e);
        }
        return result;
    }

    /** Mirrors PhraseList.tsx#VIEW_FILTER_ORDER's four view filters. */
    private static String conditionForFilter(String filter) {
        if (PhraseWidgetPrefs.FILTER_FAVORITES.equals(filter)) return "t.favorite = 1";
        if (PhraseWidgetPrefs.FILTER_LEARNED.equals(filter)) return "t.learned = 1";
        if (PhraseWidgetPrefs.FILTER_ALL.equals(filter)) return "1 = 1";
        return "t.learned = 0"; // unlearned - also the fallback for any unrecognized/legacy value.
    }

    /** Category names in the app's own order (sort_order, then name) - mirrors the order
     * PhraseList.tsx#categoryOrderIndex builds its index from. */
    static List<String> getCategoryNames(Context context) {
        List<String> result = new ArrayList<>();
        try (SQLiteDatabase db = openReadOnly(context);
             Cursor c = db.query("SELECT name FROM categories ORDER BY sort_order, name", new Object[0])) {
            while (c.moveToNext()) result.add(c.getString(0));
        } catch (Throwable e) {
            Log.e(TAG, "getCategoryNames failed", e);
        }
        return result;
    }
}
