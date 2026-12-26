package io.github.zordchat.app;

import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageInfo;
import android.os.Build;

import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;

/**
 * Two updates that need no store. The pages come down as a zip and are swapped in place,
 * keeping the same origin so nothing is lost; the APK comes down when the shell itself
 * changes and is handed to the installer.
 */
final class Ota {
    /** raw.githubusercontent is reachable where github.io is not; githack passes it through. */
    private static final String BASE = "https://rawcdn.githack.com/zord-browser/zord-browser.github.io/main/";
    private static final int TIMEOUT = 20000;
    private static final long LIMIT = 32L * 1024 * 1024;

    private Ota() {
    }

    interface Ready {
        void run(boolean updated);
    }

    interface Found {
        void run(String url, String sha, String version);
    }

    /** Checks for newer pages in the background and answers on the calling thread. */
    static void site(final Activity activity, final Ready ready) {
        final Context context = activity.getApplicationContext();
        new Thread(() -> {
            boolean updated = false;
            try {
                JSONObject about = json(BASE + "ota/site.json");
                String build = about.optString("build");
                if (!build.isEmpty() && !build.equals(SiteStore.build(context))) {
                    File zip = new File(context.getCacheDir(), "site-" + build + ".zip");
                    download(BASE + about.getString("zip"), zip, about.optString("sha256"));
                    SiteStore.install(context, zip);
                    SiteStore.remember(context, build);
                    zip.delete();
                    updated = true;
                } else {
                    SiteStore.touched(context);
                }
            } catch (Exception ignored) {
                // No connection, a stale manifest or a broken zip: the copy in hand stays.
            }
            final boolean done = updated;
            activity.runOnUiThread(() -> ready.run(done));
        }, "ota-site").start();
    }

    /** Asks whether the shell itself is behind. Answers on the calling thread. */
    static void app(final Activity activity, final Found found) {
        new Thread(() -> {
            String url = null, sha = null, version = null;
            try {
                JSONObject about = json(BASE + "ota/app.json");
                if (about.optInt("code") > versionCode(activity)) {
                    url = about.getString("url");
                    sha = about.optString("sha256");
                    version = about.optString("version");
                }
            } catch (Exception ignored) {
                return;
            }
            final String at = url, hash = sha, name = version;
            if (at == null) return;
            activity.runOnUiThread(() -> found.run(at, hash, name));
        }, "ota-app").start();
    }

    /** Downloads the APK next to the cache and checks it before the installer sees it. */
    static File apk(Context context, String url, String sha) throws IOException {
        File dir = new File(context.getCacheDir(), "ota");
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("no cache folder");
        File file = new File(dir, "update.apk");
        download(url, file, sha);
        return file;
    }

    static int versionCode(Context context) {
        try {
            PackageInfo info = context.getPackageManager().getPackageInfo(context.getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? (int) info.getLongVersionCode() : info.versionCode;
        } catch (Exception e) {
            return Integer.MAX_VALUE;
        }
    }

    private static JSONObject json(String where) throws IOException {
        HttpURLConnection link = open(where);
        try (InputStream in = new BufferedInputStream(link.getInputStream())) {
            StringBuilder text = new StringBuilder();
            byte[] buffer = new byte[4096];
            for (int read; (read = in.read(buffer)) > 0; ) text.append(new String(buffer, 0, read, "UTF-8"));
            return new JSONObject(text.toString());
        } catch (org.json.JSONException e) {
            throw new IOException("bad manifest");
        } finally {
            link.disconnect();
        }
    }

    private static void download(String where, File into, String sha) throws IOException {
        HttpURLConnection link = open(where);
        try (InputStream in = new BufferedInputStream(link.getInputStream());
             OutputStream out = new FileOutputStream(into)) {
            byte[] buffer = new byte[16384];
            long total = 0;
            for (int read; (read = in.read(buffer)) > 0; ) {
                total += read;
                if (total > LIMIT) throw new IOException("too large");
                out.write(buffer, 0, read);
            }
        } finally {
            link.disconnect();
        }
        if (sha != null && !sha.isEmpty() && !sha.equalsIgnoreCase(digest(into))) {
            into.delete();
            throw new IOException("checksum mismatch");
        }
    }

    private static HttpURLConnection open(String where) throws IOException {
        // A fresh query keeps githack's long cache from answering with yesterday's file.
        String url = where + (where.contains("?") ? "&" : "?") + "t=" + System.currentTimeMillis();
        HttpURLConnection link = (HttpURLConnection) new URL(url).openConnection();
        link.setConnectTimeout(TIMEOUT);
        link.setReadTimeout(TIMEOUT);
        link.setInstanceFollowRedirects(true);
        link.setRequestProperty("Cache-Control", "no-cache");
        link.setRequestProperty("User-Agent", "ZordWeb-OTA");
        int code = link.getResponseCode();
        if (code != 200) {
            link.disconnect();
            throw new IOException("http " + code);
        }
        return link;
    }

    private static String digest(File file) throws IOException {
        try (InputStream in = new BufferedInputStream(new java.io.FileInputStream(file))) {
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            byte[] buffer = new byte[16384];
            for (int read; (read = in.read(buffer)) > 0; ) sha.update(buffer, 0, read);
            StringBuilder hex = new StringBuilder();
            for (byte b : sha.digest()) hex.append(String.format(Locale.ROOT, "%02x", b));
            return hex.toString();
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IOException("no sha-256");
        }
    }
}
