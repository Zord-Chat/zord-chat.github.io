package io.github.zordchat.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.core.content.FileProvider;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewClientCompat;

import java.io.File;
import java.io.IOException;

/**
 * Serves the site from inside the APK. Sign-in round trips come back to the same local page,
 * so a Google sign-in finishes in the app instead of the browser. The pages on disk win over
 * the ones packed in the APK, which is what lets them change without a new install.
 */
public class MirrorWebViewActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/assets/site/index.html";
    private static final String[] SITE_HOSTS = {"zord-chat.github.io", "rawcdn.githack.com", "raw.githack.com", "cdn.jsdelivr.net"};
    private WebView web;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new SiteHandler(this))
                .build();
        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportMultipleWindows(true);
        // Google refuses its sign-in page to a WebView user agent, so present a plain Chrome one.
        settings.setUserAgentString(settings.getUserAgentString().replace("; wv", ""));
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClientCompat() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                WebResourceResponse found = loader.shouldInterceptRequest(url);
                if (found == null && HOST.equals(url.getHost()) && request.isForMainFrame()) found = page();
                return found;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                String scheme = url.getScheme() == null ? "" : url.getScheme();
                if (!scheme.startsWith("http")) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, url));
                    } catch (Exception ignored) {
                    }
                    return true;
                }
                if (isSiteHost(url.getHost())) {
                    view.loadUrl(local(url));
                    return true;
                }
                return false;
            }
        });
        setContentView(web);
        web.loadUrl(HOME);
        Ota.site(this, updated -> {
            if (updated && web != null) web.reload();
        });
        Ota.app(this, this::offerUpdate);
    }

    private boolean isSiteHost(String host) {
        if (host == null) return false;
        for (String site : SITE_HOSTS) if (host.equals(site) || host.endsWith("." + site)) return true;
        return false;
    }

    private String local(Uri url) {
        String query = url.getEncodedQuery(), hash = url.getEncodedFragment();
        return HOME + (query == null ? "" : "?" + query) + (hash == null ? "" : "#" + hash);
    }

    private WebResourceResponse page() {
        try {
            return new WebResourceResponse("text/html", "utf-8", SiteStore.index(this));
        } catch (IOException e) {
            return null;
        }
    }

    /** A newer shell exists: the download is checked, then the system installer takes over. */
    private void offerUpdate(String url, String sha, String version) {
        if (isFinishing() || isDestroyed()) return;
        new AlertDialog.Builder(this)
                .setTitle(R.string.update_title)
                .setMessage(getString(R.string.update_note, version == null || version.isEmpty() ? "" : version))
                .setPositiveButton(R.string.update_now, (dialog, which) -> fetchUpdate(url, sha))
                .setNegativeButton(R.string.update_later, null)
                .show();
    }

    private void fetchUpdate(String url, String sha) {
        Toast.makeText(this, R.string.update_started, Toast.LENGTH_SHORT).show();
        new Thread(() -> {
            try {
                File apk = Ota.apk(getApplicationContext(), url, sha);
                runOnUiThread(() -> install(apk));
            } catch (Exception e) {
                runOnUiThread(() -> Toast.makeText(this, R.string.update_failed, Toast.LENGTH_LONG).show());
            }
        }, "ota-download").start();
    }

    private void install(File apk) {
        if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
            Toast.makeText(this, R.string.update_permission, Toast.LENGTH_LONG).show();
            try {
                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
            } catch (Exception ignored) {
            }
            return;
        }
        Uri uri = FileProvider.getUriForFile(this, getPackageName() + ".files", apk);
        Intent intent = new Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            startActivity(intent);
        } catch (Exception e) {
            Toast.makeText(this, R.string.update_failed, Toast.LENGTH_LONG).show();
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
}
