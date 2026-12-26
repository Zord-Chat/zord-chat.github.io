package io.github.zordchat.app;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

/**
 * Starts the WebView that keeps the original zord-chat.github.io origin while it fetches
 * the same files from the reachable mirror. The TWA launcher is not used because it would
 * hand the original (blocked) URL to Chrome.
 */
public class ZordLauncherActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        startActivity(new Intent(this, MirrorWebViewActivity.class));
        finish();
    }
}
