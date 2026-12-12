package com.accupro.app;

import android.app.Activity;
import android.content.Context;
import android.view.WindowManager;

/**
 * Blokir screenshot dan rekaman layar (FLAG_SECURE). Aktif secara default.
 * Pengguna boleh mematikannya di Keamanan, misalnya untuk mengambil screenshot laporan.
 */
final class ScreenshotPolicy {
    private static final String PREFS = "accupro_security";
    private static final String KEY = "screenshot_blocked";

    private ScreenshotPolicy() {}

    static boolean isBlocked(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY, true);
    }

    static void setBlocked(Context context, boolean blocked) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY, blocked).apply();
    }

    /** Terapkan FLAG_SECURE ke jendela activity. Dipanggil di UI thread. */
    static void apply(Activity activity, boolean blocked) {
        if (blocked) {
            activity.getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
        } else {
            activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        }
    }
}
