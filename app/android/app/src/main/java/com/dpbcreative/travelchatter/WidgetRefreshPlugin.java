package com.dpbcreative.travelchatter;

import com.dpbcreative.travelchatter.widget.PhraseWidgetProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Lets the JS layer nudge the homescreen widget to re-read the database after a write, so it doesn't sit stale until the next time someone taps it - and push its theme/accent and sort mode so the widget's colors and phrase order match the app. */
@CapacitorPlugin(name = "WidgetRefresh")
public class WidgetRefreshPlugin extends Plugin {

    @PluginMethod
    public void refresh(PluginCall call) {
        PhraseWidgetProvider.updateAllWidgets(getContext());
        call.resolve();
    }

    @PluginMethod
    public void syncTheme(PluginCall call) {
        PhraseWidgetProvider.syncTheme(getContext(), call.getString("theme"), call.getString("accent"));
        call.resolve();
    }

    @PluginMethod
    public void syncSortMode(PluginCall call) {
        PhraseWidgetProvider.syncSortMode(getContext(), call.getString("sortMode"));
        call.resolve();
    }

    @PluginMethod
    public void syncShowPhonetics(PluginCall call) {
        PhraseWidgetProvider.syncShowPhonetics(getContext(), call.getBoolean("showPhonetics", false));
        call.resolve();
    }

    @PluginMethod
    public void syncGroupByCategory(PluginCall call) {
        PhraseWidgetProvider.syncGroupByCategory(getContext(), call.getBoolean("groupByCategory", true));
        call.resolve();
    }

    @PluginMethod
    public void syncFavoritesOnTop(PluginCall call) {
        PhraseWidgetProvider.syncFavoritesOnTop(getContext(), call.getBoolean("favoritesOnTop", false));
        call.resolve();
    }
}
