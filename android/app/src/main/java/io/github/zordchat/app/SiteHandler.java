package io.github.zordchat.app;

import android.content.Context;
import android.webkit.WebResourceResponse;
import androidx.webkit.WebViewAssetLoader;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;

/** Serves /assets/site from the folder an update wrote, and from the APK when there is none. */
final class SiteHandler implements WebViewAssetLoader.PathHandler {
    private static final String PREFIX = "site/";
    private final Context context;

    SiteHandler(Context context) {
        this.context = context.getApplicationContext();
    }

    @Override
    public WebResourceResponse handle(String path) {
        if (path == null) return null;
        if (path.startsWith(PREFIX)) {
            String name = path.substring(PREFIX.length());
            File dir = SiteStore.dir(context);
            if (dir != null) {
                File file = new File(dir, name);
                if (file.isFile()) {
                    try {
                        InputStream in = new FileInputStream(file);
                        return new WebResourceResponse(SiteStore.type(name), "utf-8", in);
                    } catch (IOException ignored) {
                        // Fall through to the copy in the APK.
                    }
                }
            }
        }
        try {
            return new WebResourceResponse(SiteStore.type(path), "utf-8", context.getAssets().open(path));
        } catch (IOException e) {
            return null;
        }
    }
}
