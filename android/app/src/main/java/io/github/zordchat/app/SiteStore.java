package io.github.zordchat.app;

import android.content.Context;
import android.content.SharedPreferences;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * The copy of the site kept in internal storage. It starts as the one in the APK and an
 * update can replace it, so a change to the pages does not need a new install.
 */
final class SiteStore {
    private static final String DIR = "site";
    private static final String PREFS = "ota";
    private static final Map<String, String> TYPES = new HashMap<>();

    static {
        TYPES.put("html", "text/html");
        TYPES.put("js", "text/javascript");
        TYPES.put("mjs", "text/javascript");
        TYPES.put("css", "text/css");
        TYPES.put("json", "application/json");
        TYPES.put("webmanifest", "application/manifest+json");
        TYPES.put("svg", "image/svg+xml");
        TYPES.put("png", "image/png");
        TYPES.put("jpg", "image/jpeg");
        TYPES.put("jpeg", "image/jpeg");
        TYPES.put("webp", "image/webp");
        TYPES.put("gif", "image/gif");
        TYPES.put("ico", "image/x-icon");
        TYPES.put("woff", "font/woff");
        TYPES.put("woff2", "font/woff2");
        TYPES.put("ttf", "font/ttf");
        TYPES.put("mp3", "audio/mpeg");
        TYPES.put("ogg", "audio/ogg");
        TYPES.put("txt", "text/plain");
    }

    private SiteStore() {
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /** The folder an update wrote, or null while the copy inside the APK is still in use. */
    static File dir(Context context) {
        File dir = new File(context.getFilesDir(), DIR);
        return new File(dir, "index.html").isFile() ? dir : null;
    }

    /** The page to open: the updated one when it exists, the APK copy when it does not. */
    static InputStream index(Context context) throws IOException {
        File dir = dir(context);
        if (dir != null) {
            File file = new File(dir, "index.html");
            if (file.isFile()) return new FileInputStream(file);
        }
        return context.getAssets().open("site/index.html");
    }

    static String build(Context context) {
        return prefs(context).getString("build", "");
    }

    /** Unpacks beside the live folder and only then swaps, so a broken download never wins. */
    static void install(Context context, File zip) throws IOException {
        File root = context.getFilesDir();
        File live = new File(root, DIR);
        File next = new File(root, DIR + "-next");
        File old = new File(root, DIR + "-old");
        delete(next);
        delete(old);
        if (!next.mkdirs()) throw new IOException("cannot create " + next);
        unzip(zip, next);
        if (!new File(next, "index.html").isFile()) throw new IOException("the update has no index.html");
        if (live.exists() && !live.renameTo(old)) throw new IOException("cannot set the old site aside");
        if (!next.renameTo(live)) {
            if (old.exists()) old.renameTo(live);
            throw new IOException("cannot move the new site in");
        }
        delete(old);
    }

    static void remember(Context context, String build) {
        prefs(context).edit().putString("build", build).putLong("at", System.currentTimeMillis()).apply();
    }

    static void touched(Context context) {
        prefs(context).edit().putLong("at", System.currentTimeMillis()).apply();
    }

    static long checked(Context context) {
        return prefs(context).getLong("at", 0);
    }

    static String type(String path) {
        int dot = path.lastIndexOf('.');
        String ext = dot < 0 ? "" : path.substring(dot + 1).toLowerCase(Locale.ROOT);
        String type = TYPES.get(ext);
        return type == null ? "application/octet-stream" : type;
    }

    private static void unzip(File zip, File into) throws IOException {
        ZipInputStream in = new ZipInputStream(new BufferedInputStream(new FileInputStream(zip)));
        try {
            for (ZipEntry entry; (entry = in.getNextEntry()) != null; ) {
                String name = entry.getName();
                if (name.startsWith("/") || name.contains("..")) continue;
                File out = new File(into, name);
                if (entry.isDirectory()) {
                    out.mkdirs();
                    continue;
                }
                File parent = out.getParentFile();
                if (parent != null && !parent.exists() && !parent.mkdirs()) continue;
                OutputStream stream = new BufferedOutputStream(new FileOutputStream(out));
                try {
                    copy(in, stream);
                } finally {
                    stream.close();
                }
            }
        } finally {
            in.close();
        }
    }

    static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] buffer = new byte[8192];
        for (int read; (read = in.read(buffer)) > 0; ) out.write(buffer, 0, read);
    }

    static void delete(File file) {
        if (file == null || !file.exists()) return;
        File[] kids = file.listFiles();
        if (kids != null) for (File kid : kids) delete(kid);
        file.delete();
    }
}
