# Zord Chat for Android

A Trusted Web Activity: it opens https://zord-chat.github.io full screen in the
phone's own browser engine, so calls, notifications and Google sign-in work, and
site updates reach the app by themselves.

- `public/.well-known/assetlinks.json` holds the fingerprint of the signing key.
  If it is missing or wrong, the app opens with a browser bar on top.
- The signing key is **not** in this repository. Every update must be signed with
  the same key, or phones refuse to install it over the old version.
- To release: raise `versionCode` and `versionName` in `app/build.gradle`, then
  `ZORDCHAT_KEYSTORE_PROPERTIES=/path/to/keystore.properties ./gradlew assembleRelease`

`CallService` turns the site's call notification into a real incoming call: the
phone's own call card, Zord's tune (`res/raw/zord_ring.ogg`, the tune of `TUNE`
in `src/lib/social/call.js`) and `CallActivity` over the lock screen.
