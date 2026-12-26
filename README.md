# Zord Chat

The published site: https://zord-chat.github.io

Its code is in the `source` branch.

## Rebuilding

```sh
npm install
npm run build          # both copies, plus the in-app update
node scripts/build.mjs --site   # the web copy only: root, 404.html and cdn/
node scripts/build.mjs --app    # the copy the APK serves, and cdn/ota/site-*.zip
```

`index.source.html` is the page as written; `index.html` is what the build makes
of it. Edit the source file, never the built one.
