# Zord Chat

Chats, calls, stories and reels. Live at https://zord-chat.github.io

- `main` is the published site, made by a build. `source` is the code.
- `npm install`, then `npm run dev`. `.env.production.local` holds the public
  address and public key of the database (`.env.example` lists the names).
- To publish: `npm run publish-site -- <folder with main checked out>`, then
  commit and push that folder.
- Zord Chat and the Social section of [My Zord](https://github.com/lordzsx/lordzsx.github.io)
  share one database, so both are always in step. They also share their pages
  and engine as identical files: `npm run shared -- check ../lordzsx.github.io`
  compares them, `push` and `pull` copy them. The database rules and the server
  function live in My Zord's `supabase` folder.
- `android/` is the Android app.
