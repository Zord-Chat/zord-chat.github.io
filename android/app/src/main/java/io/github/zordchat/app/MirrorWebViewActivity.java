package io.github.zordchat.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Keeps the original zord-chat.github.io origin inside the app while every file is fetched
 * from the reachable mirror. The page believes it runs on the original domain, so the
 * existing login session and Supabase origin checks keep working, but the network only
 * talks to raw.githack, which this phone can reach.
 */
public class MirrorWebViewActivity extends Activity {
    private static final String ORIGIN = "https://zord-chat.github.io/";
    private static final String MIRROR = "https://raw.githack.com/Zord-Chat/zord-chat.github.io/main/cdn/";
    private WebView web;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (!"zord-chat.github.io".equals(url.getHost())) return null;
                String path = url.getPath();
                if (path == null || path.isEmpty()) path = "/";
                String target;
                if (request.isForMainFrame() || "/".equals(path) || "/index.html".equals(path)) {
                    target = MIRROR + "index.html";
                } else {
                    target = MIRROR + (path.startsWith("/") ? path.substring(1) : path);
                }
                if (url.getQuery() != null) target += "?" + url.getQuery();
                try {
                    HttpURLConnection connection = (HttpURLConnection) new URL(target).openConnection();
                    connection.setInstanceFollowRedirects(true);
                    connection.setConnectTimeout(15000);
                    connection.setReadTimeout(20000);
                    connection.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) ZordChat/1.1.5");
                    int code = connection.getResponseCode();
                    if (code < 200 || code >= 400) return null;
                    String type = connection.getContentType();
                    if (type == null) type = "application/octet-stream";
                    return new WebResourceResponse(type.split(";")[0].trim(), "utf-8", connection.getInputStream());
                } catch (Exception ignored) {
                    return null;
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) view.loadUrl(MIRROR);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                String host = url.getHost();
                if (host != null && (host.endsWith("zord-chat.github.io") || host.endsWith("raw.githack.com"))) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, url));
                } catch (Exception ignored) {
                }
                return true;
            }
        });
        setContentView(web);
        web.loadUrl(ORIGIN);
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
}
