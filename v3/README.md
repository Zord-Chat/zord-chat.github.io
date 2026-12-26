# Zordia v3

A clean rebuild. Nothing from v1 is reused except the logo, redrawn in
`src/Logo.jsx`.

## Phases

1. Shell: design tokens, navigation, PWA, build and tests.  ← started here
2. Chats: text, photos, voice notes, groups, delivery state, blocking, search.
3. Reels and video: record, upload, vertical feed, player, comments, saves.
4. Notifications and calls: Web Push (service worker + VAPID function on
   Supabase) and WebRTC calls with Supabase signalling and a TURN server.
5. Filters and voice: face landmarks (MediaPipe) with a canvas mask, and a
   Web Audio voice changer.
6. Stories, settings, polish, new Android build.

## Run

    cd v3
    npm install
    npm run dev
