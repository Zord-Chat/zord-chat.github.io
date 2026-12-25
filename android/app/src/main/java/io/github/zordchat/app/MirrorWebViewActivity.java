package io.github.zordchat.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewClientCompat;
import java.io.IOException;

/**
 * Serves the site from inside the APK. Sign-in round trips come back to the same
 * local page, so a Google sign-in finishes in the app instead of the browser.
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
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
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
            return new WebResourceResponse("text/html", "utf-8", getAssets().open("site/index.html"));
        } catch (IOException e) {
            return null;
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
}
