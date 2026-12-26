# Zord Chat

The published site: https://zord-chat.github.io

Its code is in the `source` branch.

## Standing on its own

Zordia used to run as the `/social` section inside My Zord, on My Zord's database.
It no longer does. The section is gone from My Zord, and Zordia keeps its own
Supabase project, its own accounts, its own pictures and clips.

To finish the split (once, and only by the project owner):

1. Make a new Supabase project, for Zordia alone.
2. Open its SQL editor, paste all of `supabase/zordia.sql`, run it.
3. Authentication → Providers: switch on the ones you want. Email is already on.
4. Authentication → URL configuration: add `https://zord-chat.github.io` and the
   mirror as redirect URLs, or sign-in links will not come back.
5. Put that project's URL and anon key in `.env.production` (see `.env.example`),
   run `npm run build`, publish.

Nothing is copied across: the new database starts empty, which is what "separate"
means. Keep the old project as the archive of what My Zord members wrote.

## Rebuilding

```sh
npm install
npm run build          # both copies, plus the in-app update
node scripts/build.mjs --site   # the web copy only: root, 404.html and cdn/
node scripts/build.mjs --app    # the copy the APK serves, and cdn/ota/site-*.zip
```

`index.source.html` is the page as written; `index.html` is what the build makes
of it. Edit the source file, never the built one.
