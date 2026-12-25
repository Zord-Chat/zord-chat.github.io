package io.github.zordchat.app;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.browser.customtabs.CustomTabsCallback;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/**
 * The library's LauncherActivity installs QualityEnforcer, which deliberately throws on the
 * main thread when the browser reports a TWA quality violation (for example when Digital Asset
 * Links cannot be verified and the page is shown with a URL bar). That turns a degraded launch
 * into a hard crash. Zord Chat keeps a plain callback so the browser can show its own UI and the
 * app stays usable.
 */
public class ZordLauncherActivity extends LauncherActivity {
    @NonNull
    @Override
    protected CustomTabsCallback getCustomTabsCallback() {
        return new CustomTabsCallback() {};
    }
}
