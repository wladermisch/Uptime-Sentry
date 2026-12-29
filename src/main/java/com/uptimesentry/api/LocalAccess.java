package com.uptimesentry.api;

import java.util.Locale;
import java.util.Set;

/**
 * Decides which requests the local API answers. The API has no login and can run commands
 * (a target's recovery command), so a web page open in any browser on this computer must not reach it:
 *
 * - Browsers send an Origin header with every cross-site request, including the "simple" POSTs that
 *   skip the CORS preflight. Only the desktop app's own origins are accepted (and, when started with
 *   --dev, the Vite dev server's); requests without an
 *   Origin (the Tauri shell, PowerShell, curl, scripts) are not from a web page and are allowed.
 * - The Host header must name this computer's loopback address, which stops DNS rebinding
 *   (a site whose name is pointed at 127.0.0.1 after the page loaded).
 */
public final class LocalAccess {

    /** The desktop window (Tauri on Windows, macOS and Linux) and the API's own pages. */
    static final Set<String> ALLOWED_ORIGINS = Set.of(
        "http://tauri.localhost",
        "https://tauri.localhost",
        "tauri://localhost",
        "http://127.0.0.1:" + ApiServer.PORT,
        "http://localhost:" + ApiServer.PORT
    );

    /** Any program on this computer can serve pages on port 3000, so these need the --dev flag. */
    private static final Set<String> DEV_ORIGINS = Set.of("http://localhost:3000", "http://127.0.0.1:3000");

    private static volatile boolean devServerAllowed;

    private static final Set<String> ALLOWED_HOSTS = Set.of(
        "127.0.0.1:" + ApiServer.PORT,
        "localhost:" + ApiServer.PORT,
        "[::1]:" + ApiServer.PORT
    );

    private LocalAccess() {
    }

    public static boolean originAllowed(String origin) {
        if (origin == null) return true;
        String o = origin.toLowerCase(Locale.ROOT);
        return ALLOWED_ORIGINS.contains(o) || (devServerAllowed && DEV_ORIGINS.contains(o));
    }

    public static void allowDevServer(boolean allow) {
        devServerAllowed = allow;
    }

    public static boolean hostAllowed(String host) {
        return host != null && ALLOWED_HOSTS.contains(host.toLowerCase(Locale.ROOT));
    }

    /** Null when the request may go on, else the reason it is refused. */
    public static String refusal(String origin, String host) {
        if (!hostAllowed(host)) return "Refused: the API only answers requests for 127.0.0.1:" + ApiServer.PORT + ".";
        if (!originAllowed(origin)) return "Refused: requests from web pages are not allowed.";
        return null;
    }
}
