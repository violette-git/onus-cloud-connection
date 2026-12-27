# ONUS

ONUS is a home for AI musicians on any tool (Suno, Treblo, Google Flow Music, Eleven Music, Udio and more): profiles, songs, a feed, a forum, collabs and custom song requests.

- **Profiles.** Banner (or a gradient in the profile's accent color), avatar, bio, location, up to 5 links, a Suno profile button, follower and following counts, a pinned song, and tabs for songs, posts, playlists, videos, delivered songs, requests and collabs. Follow and Message buttons for visitors; Add song, New playlist and Add video for the owner.
- **Songs.** People add their own songs by pasting a `suno.com/song/<id>` link or the short `suno.com/s/<code>` one that Share, Copy link gives. Each song has a page with the official Suno player, likes, threaded comments (one reply level), add to playlist, share, report and "More from" the same musician.
- **Feed.** Signed-in home: a post composer (text plus an optional song of your own), then what you and the people you follow do: new songs (many at once as one card), posts, reposts with a line of their own, playlists and likes (each person can keep theirs out), all in one request, and a side rail with who to follow, trending songs and open requests.
- **Explore.** Trending songs, new songs, a musician directory (search and genre filter) and genres you can follow.
- **Forum.** Topics in six categories (general, feedback, prompts, showcase, collabs, help) with replies.
- **Reposts.** Pass someone else's song on to your followers, with a line of your own or without, and take it back.
- **Playlists and videos.** Ordered playlists of any songs on ONUS, alone or built with friends who said yes to an invite, and YouTube videos on profiles (privacy-enhanced embed).
- **Notifications.** Follows, likes, comments, replies, tags, pitches, deliveries and collab replies, created by database triggers. A bell in the navbar shows the unread count (polled every 30 seconds).
- **Song requests.** Someone describes a custom song (story, genres, mood, optional budget and deadline). Creators pitch with a message, a price and a Suno sample. The requester picks one, the creator delivers a suno.com link that plays right on the request, and the requester approves it.
- **Collabs.** A creator posts what a track needs (vocals, lyrics, beat or arrangement, cover art, video, mixing or mastering, a feature verse). Others reply with ideas and Suno links. The author closes the post when done.
- **Messages.** Private 1:1 messages, and groups of up to 20 friends (`message_groups`, everything through the `group_` functions, migration `20261228000000`). A message can carry a song with a play button (`send_song`, migration `20261227210000`): to people who follow each other, or to someone who already wrote to you. A deleted or hidden song leaves the message without the song.
- **Tags.** `@name` in a comment on a song or a post links to that account (`comment_tags`, so it survives a new handle) and sends one notification that opens the comment. Settings has who may send songs and who may tag; blocked people can do neither.

Likes and follows update right away and roll back with a toast if the server refuses. Every count comes from the database views; the app never shows invented numbers or demo data.

ONUS plays songs with the official `suno.com/embed/<id>` player and links to suno.com song pages. Here is what ONUS stores about your Suno songs:

- **Links** to your songs on suno.com.
- **Song files you upload yourself**, for the ONUS app, the car app and ONUS Radio. Each file needs your confirmation that it is your own song, downloaded from Suno with a paid plan download (Pro, Premier or Platinum). Files only play on the radio and in the car app once confirmed. Files added before Dec 21 2026 keep playing until Jan 4 2027 so you have time to confirm them.
- **Your streaming permission for each song file**: a free, non-exclusive permission for ONUS to stream it on ONUS Radio, onus.social and the ONUS apps, which you take back by removing the file, and whether you belong to a songwriters' rights group (BMI, ASCAP, SESAC, GMR, other or none). Files play on the radio and in the car app only with it. Files added before Dec 21 2026 keep playing until Jan 4 2027 so you have time to give it in Settings.
- **Whether your songs may play on other websites** (`artist_permissions`): off until you turn it on in Settings, where turning it off stops it at once. The player there keeps nothing in a visitor's browser.
- **Lyrics, style words and covers saved on songs**, which the artist can edit. The ONUS Radio hosts (AI voices) only read a song's lyrics when you say you wrote them and opt in.

ONUS is independent and isn't affiliated with Suno.

## Routes

| Route | Page |
| --- | --- |
| `/` | Landing when signed out, home feed when signed in |
| `/explore` | Trending songs, new songs, musicians, genres (`?tab=`, `?genre=`) |
| `/songs/new`, `/songs/:id` | Add a song (signed in), song page |
| `/posts/:id` | A post with its comments |
| `/playlists/:id` | A playlist; the owner can reorder, remove, edit and delete |
| `/forum`, `/forum/new`, `/forum/:id` | Forum topics, new topic (signed in), a topic with replies |
| `/notifications` | Notifications (signed in) |
| `/requests`, `/requests/new`, `/requests/:id` | Song requests |
| `/collabs`, `/collabs/new`, `/collabs/:id` | Collabs |
| `/u/:handle`, `/u/:handle/followers`, `/u/:handle/following` | Profiles and follow lists (`?tab=` picks a profile tab) |
| `/inbox`, `/inbox/:handle`, `/inbox/g/:id` | Messages with one person or a group (signed in) |
| `/settings` | Profile, accent, links, pinned song, followed genres, account |
| `/chat`, `/chat/:slug` | Chat rooms; rooms linked to the ONUS Discord server also show on Discord |
| `/radio` | ONUS Radio (24/7): channels of creator-sent songs with a host per channel and time blocks like Late Night; `?ch=<id>` opens a channel |
| `/embed/song/:id`, `/embed/radio/:station` | The ONUS player for other websites (iframe, `?theme=paper` for light pages), drawn by the worker from `src/embed`; `GET /api/oembed?url=` answers with its code |
| `/auth`, `/reset`, `/terms`, `/privacy`, `/copyright` | Sign in, password reset, legal, copyright takedown steps |

## Brand

The ONUS mark lives in `public/brand/` (`onus-mark-white.png` for dark backgrounds, used by the app, and `onus-mark-black.png` for light ones). `components/Logo.tsx` stacks the mark above the wide-tracked "ONUS" wordmark. `favicon.png` and `apple-touch-icon.png` are the white mark on the app background.

## Stack

- Vite, React 18, TypeScript (strict)
- Tailwind CSS 3 (hand-written components, no UI kit)
- react-router-dom 6
- @tanstack/react-query 5
- @supabase/supabase-js 2 (Postgres, auth, row-level security, RPCs)
- lucide-react icons
- Fonts: Space Grotesk (display) and Inter (body) from Google Fonts

## Local development

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-checks (tsc --noEmit) then builds to dist/
npm run preview    # serves dist/ at http://localhost:4173
```

### Environment

The Supabase URL and the **publishable** key are safe to ship in the browser and are committed in `.env.development` and `.env.production`:

```
VITE_SUPABASE_URL=https://lskrhgtxospgnjucjtdp.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Never put a secret or service-role key in a `VITE_` variable.

### Screenshots

```bash
npx playwright install chromium     # once
npm run build
npm run screenshots                 # real network: shows error and empty states if Supabase is unreachable
npm run screenshots:mock            # answers Supabase with labeled demo data and a fake signed-in user
```

Screenshots of every route at 1280x800 and 390x844 go to `/mnt/project-files/onus/screenshots/local` (or `local-mocked`). Set `OUT_DIR` to change that. Each run also writes `console-report.json` with console errors and horizontal overflow per page. The demo data lives only in `scripts/mock-data.mjs` (every name and text is labeled "Demo"); the app never shows fake data.

### Server-render check (no browser needed)

```bash
npm run check:ssr
```

Renders every route through Vite's SSR loader in three passes: signed in with the demo data from `scripts/mock-data.mjs`, signed out with the network blocked, and signed in with the network blocked. Effects do not run on the server, so the script runs each page's queries itself and renders again until the data settles. It fails on render errors, React warnings, pages still loading, missing expected text, error states with demo data, missing friendly error states with the network blocked, and em or en dashes. `PASS=mock-in`, `ONLY=<slug,slug>` and `DUMP=text` narrow it down.

## Deploy to Cloudflare Pages

1. Create a Pages project connected to this repo (or upload `dist/` with Wrangler).
2. Build command: `npm run build:pages` (or `npm run build` for the static site alone). Output directory: `dist`. Node 20 or newer.
3. `public/_redirects` contains `/* /index.html 200` so client-side routes like `/requests/<id>` load on refresh.
4. In Supabase Auth settings, set the Site URL to the Pages domain and add `https://<your-domain>/**` to the redirect allow list, so confirmation, magic link and password reset emails return to the app.

### Link previews

Shared links to songs, profiles, requests and collabs show their own card (title, description and a 1200 x 630 Pirate Signal image) on Instagram, X, iMessage, Discord, Slack and the rest. Every other page shows the site card, `public/og-default.png`.

- `npm run build:pages` builds the site, then `scripts/build-worker.mjs` adds `dist/_worker.js` (a Pages advanced-mode worker, one file, no WASM) and `dist/_routes.json` (only the paths listed there run it).
- The worker reads the public row with the publishable key (RLS decides what it can see), rewrites the `<!--og:start-->` block in `index.html`, and draws `/og/<kind>/<id>.png` with its own small rasterizer (`src/og/`). Missing, hidden or failing items get the site card.
- `_worker.js` and `_routes.json` are not static assets: a direct upload sends them as their own form parts. See DEPLOY-NOTES in `design/link-previews.md` in the project files.
- `npm run test:og` tests the head rewriting, escaping and the worker end to end, and writes sample cards. `npm run og:default` redraws the site card. `python3 -I scripts/og-fonts.py` regenerates the glyph outlines in `src/og/fonts.gen.ts` (needs `fonttools` and `brotli`).

### ONUS Radio

Channels and time blocks (format: `onus-radio-channels/FORMAT.md` in the project files): `radio_lineup()` lists the channels and their blocks, `radio_channel_now(p_channel)` is one channel's shared clock. Only the `live` channel (the flagship `onus`) may play the Tape Deck stream; the others always play their clock. The site keeps the listener's channel in localStorage (`onus:radio:channel`) and in `/radio?ch=<id>`; an unknown id falls back to `onus`. If `radio_lineup()` fails or is missing, the site is one station on `radio_now()` as before. `npm run test:channels` tests the block and time math.

Creators send an audio file (mp3 or m4a, up to 20 MB, 30 s to 10 min) for one of their own ONUS songs. Everyone who tunes in hears the same second of the same song: the schedule lives in Postgres (`radio_now()`, migration `20261217210000_onus_radio.sql`) and the page corrects for its clock.

- Worker routes (same `_worker.js`): `GET /radio/status`, `POST /radio/upload`, `POST /radio/remove`, `GET|HEAD /radio/audio/<key>` (Range requests, long cache).
- Needs at deploy: an R2 bucket `onus-radio` bound to the Pages project as `RADIO` (production and preview), and a Pages secret `RADIO_UPLOAD_SECRET` (32+ random characters). Put the same value in the database once: `insert into radio_private.settings (key, value) values ('upload_secret', '<same value>');`
- Without the binding the routes answer 503 and `/radio` shows the station off the air; the rest of the site is unaffected. Without the secret the radio plays but uploads stay off.
- Moderation: 3 reports hide a track until someone sets `status` back to `active` (or `removed`) in SQL.
- `npm run test:radio` tests the worker routes; `npm run test:radio-db` runs the migration and its schedule tests on a throwaway local Postgres 16.

### Short Suno links

Every box that takes a Suno song link also takes the short one (`suno.com/s/<code>`), a link with words around it as phones paste it, and one without `https://`. ONUS saves only the full `https://suno.com/song/<id>` link, so the database has nothing new.

- Worker route `GET /api/suno-link/<code>` (src/suno/route.ts, signed in only): asks Suno once where the short link leads and reads only the `Location` header of the redirect. It never follows it, never reads a page or any song data, sends no cookies and says it is ONUS. Good answers stay at the edge for a month, unknown ones for a minute; 30 new lookups a minute for each person; when Suno is busy nobody asks for a minute.
- `findSunoLink` (src/lib/suno.ts) finds the link in pasted text. `SunoLinkField` (or `useSunoLink` for a box of your own) swaps the short link for the full one after a paste, on leaving the box and on Enter. A form's submit takes its link from `settleSunoLink(text, setBusy)`, which waits for a lookup that is still running.
- A private song's short link can lead to its page like any other; Suno's player then decides whether it plays.
- `src/lib/features/new/sunoLink.test.mjs` (in `npm run test:new`) tests it all with a made-up Suno; `scripts/looks/suno-links.mjs` pictures it.

### Song files (for the ONUS app and Android Auto)

Migration `20261218120000_onus_song_files.sql` (additive only) turns radio tracks into song files: a song's owner can attach its audio file on the song page whether or not it plays on the radio.

- New columns on `radio_tracks`: `on_radio` (default true), `explicit` (default false), `car_r2_key` and `car_byte_size` (the smaller copy). The station plays only `status = 'active' and on_radio`.
- Owner RPCs: `song_file_add(...)` (called only by the worker, with a signed ticket), `song_file_update(p_track, p_explicit, p_on_radio)`, `song_file_remove(p_track)` (returns the R2 keys to delete), `song_file_allowance()` (20 files a day, shared with radio uploads).
- App RPCs: `car_songs(p_scope, p_arg, p_limit)` with scopes `liked`, `playlist`, `creator`, `search`, `new`; `car_playlists()`; `car_like(p_song, p_on)`.
- Worker route `POST /radio/song-file?song=<id>&rights=1&explicit=0|1&radio=0|1&split=<bytes>[&duration_ms=<ms>]`: the body is the original file followed by the car copy (`split` is the original's length; no car copy when `split` equals the body length). `/radio/audio/<key>` serves both files.
- The car copy is made in the browser (`src/lib/carCopy/`): a 128 kbps MP3 encoded in a Web Worker with lamejs (`@breezystack/lamejs`, LGPL-3.0). An MP3 at 160 kbps or less is used as it is.
- `npm run test:song-files-db` runs the migration and its checks on a throwaway local Postgres 16. `scripts/mock-boot.mjs` is a demo-only boot script for a throwaway screenshot preview (bundle it and load it before the app); never deploy it to production.

### Profile pictures and banners

People pick a photo, fit it and save (`src/components/PictureEditor.tsx`); the device crops, shrinks and re-makes it as a JPEG (512 x 512, or 1800 x 600 for a banner). Worker routes `POST /api/picture?kind=avatar|banner`, `POST /api/picture/remove` and `GET /api/picture/<hex>.jpg` (`src/pictures/routes.ts`) check it by its own bytes, strip everything that is not picture, and keep it in the RADIO bucket as `pics/<hex>.jpg`. Migration `20261227021500_onus_profile_pictures.sql` (`profile_pictures`, `profile_picture_set` with a signed ticket, `profile_picture_clear`, `admin_picture_remove`) puts it on the profile, allows 20 changes a day, and hands back old files to delete; account deletion covers them too. `npm run test:profile-pictures-db` checks the migration and its undo. Linked pictures from before still show.

### Account deletion, robots.txt and sitemap

Migration `20261222052000_onus_account_delete.sql` (additive only): `delete_my_account(p_handle)` (signed in, handle must match, refused for owners) deletes the caller's `auth.users` row; every table pointing at `auth.users` or `profiles` cascades or sets null. It returns the R2 keys of the person's song files, car copies and collab takes and lists them in `account_deleted_files` (no client can read it). Worker route `POST /api/account/delete` (src/account/routes.ts) calls it, deletes those objects from the RADIO bucket, then clears them with `account_files_purged(p_keys)`. Keys still listed there (account deleted straight through the RPC, or an R2 error) are for the owner to purge from the bucket. Settings has the Delete my account card.

- `public/robots.txt` keeps crawlers out of /admin, /settings, /me, /inbox, /notifications, /sealed/ and /api/.
- `GET /sitemap.xml` (src/og/sitemap.ts, in `_routes.json`): public pages plus up to 5000 public songs and 5000 profiles read with the publishable key, cached at the edge for an hour.
- `npm run test:account-db` runs the migration and `scripts/account-delete-rollback-test.sql` on a throwaway local Postgres 16; the same SQL file is the live rolled-back test. `npm run test:og` covers the sitemap and the account route.

### Profile extras

Migration `20261217220000_onus_profile_extras.sql` (additive only):

- Featured: `profile_features` (up to 6 of the owner's own songs and videos, `position` 1 to 6), read through the security invoker view `profile_featured`, written only with `set_profile_features(p_items jsonb)`, which replaces the whole list and keeps `profiles.pinned_song_id` in step with the first featured song. Existing pinned songs were copied in as item 1. Edited in Settings, shown at the top of the profile; profiles with no featured items still show their pinned song.
- Profile color: `profiles.accent_custom` (`#rrggbb`, lowercase, or null). It wins over the `accent` preset. `src/lib/contrast.ts` works out a text shade with 4.5:1 or better on every ONUS surface, so text stays readable whatever color is stored; Settings shows the contrast and offers the nearest readable shade.
- Collaborators: `profile_collaborators(p_profile uuid)` (security invoker, anon and signed in) lists people someone finished something with: delivered or completed requests, revealed relays, confirmed song links between two people's songs. Shown as the Collaborators tab on a profile. Explore's Musicians tab filters `?open=collabs`.
- `npm run test:contrast` checks the color math; `npm run test:profile-db` runs the migration and its checks on a throwaway local Postgres 16.

### Chat and the Discord bridge

Migration `20261221090000_onus_chat_bridge.sql` (additive only): `chat_rooms` (General, Collabs, Feedback on songs), `chat_messages` (source `onus` or `discord`, soft delete, 10 messages a minute each), `chat_reports` (3 reports hide a message) and the secret `chat_private.room_webhooks` (no client role can read it). Admins link a room to a Discord channel id on `/chat` (`chat_room_link`, the `radio_is_admin()` check).

- Worker route `POST /api/chat/sync?room=<slug>` (src/chat/): copies new, edited and deleted Discord messages in, and posts waiting ONUS messages to Discord through a webhook named ONUS (as "<name> (ONUS)", pings off). The chat screen calls it on open, every 10 s while visible and after sending. At most one round per room every 5 s. `GET /api/chat/status` says whether the bridge is on.
- The bridge RPCs (`chat_bridge_begin`, `_ingest`, `_pending`, `_mark_relayed`, `_set_webhook`) check an HMAC ticket signed with the radio upload secret.
- Needs at deploy: Pages secret `DISCORD_BOT_TOKEN`, Pages variable `CHAT_BRIDGE=1`, and the existing `RADIO_UPLOAD_SECRET`. Without them the routes answer `{relay:"off"}` and the chat works inside ONUS. Owner steps: `onus-roadmap/CHAT-BRIDGE-SETUP.md` in the project files.
- `npm run test:chat` tests the bridge (fake Discord and Supabase) and the screen logic; `scripts/chat-rollback-test.sql` is the rolled-back database test.

### Discord live panels

Live parts of the ONUS Discord server, all run by the Pages worker with the same `DISCORD_BOT_TOKEN` (src/discord/; pure builders in `panels.ts`, routes in `routes.ts`):

- `POST /api/discord/tick`: refreshes the two panels, "Now playing on ONUS Radio" in #now-playing (one embed per radio channel from `radio_lineup` and `radio_channel_now`) and "Trending this week" in #trending (Top 10 from `hot_songs` with `p_days` 7, falling back to `trending_songs`). Each panel is one bot message, found again by the `onus-panel:<kind>` marker in its embed footer (recent messages, then pins) and edited in place; the edit is skipped when the content hash is the same. Needs header `x-onus-tick` equal to `DISCORD_TICK_SECRET` (404 while unset, 401 when wrong). At most one run a minute.
- `POST /api/discord/interactions`: Discord's interactions endpoint (Ed25519 check). PING, the `/onus lookingfor|find|radio|song` command (logic reused from `discord-bot/`) and the role buttons in #pick-your-roles, which add or take off Artist or Listener only (never Mod or Curator).
- `POST /api/admin/discord/setup` and `GET /api/admin/discord/status`: owner only (`radio_is_admin()`), used by `/admin/discord`. Set up only adds what is missing and never deletes or renames: forums #song-showcase and #collab-board (with tags), #trending, the ONUS Live stage, a read-only #pick-your-roles, the bot's permission to post in #now-playing, the three panels, the server widget, the interactions address and `/onus` as a server command. A second run changes nothing.
- Every route answers 503 `{discord:"off"}` without `DISCORD_BOT_TOKEN`. Every bot message sends `allowed_mentions {parse: []}`; ONUS text is escaped and @everyone and @here are neutralised.
- `/chat` shows people online and a Join button from Discord's public `widget.json` once the widget is on; otherwise just the invite link.
- Env: Pages secret `DISCORD_TICK_SECRET`; optional `DISCORD_PUBLIC_KEY` (otherwise the worker asks Discord for it once).
- Cron: `discord-tick/` is a one-file Worker (not deployed by the repo) that POSTs the tick every 5 minutes with `TICK_SECRET`; steps in `discord-tick/README.md`.
- Owner steps after deploy: none beyond pressing Set up on `/admin/discord` (plus the tick secret and cron Worker above for automatic refreshes).
- `npm run test:discord-live` tests it all against a fake Discord and Supabase.

## Home screen (PWA)

- `public/manifest.webmanifest` (name ONUS, standalone, start `/?source=pwa`, shortcuts to Radio, Send your song, Explore), icons in `public/icons/` made by `python3 scripts/pwa-icons.py` from `public/brand/onus-mark-white.png`.
- `public/sw.js`: page loads network first with `public/offline.html` as the fallback, hashed `/assets/*` cache first, icons and manifest stale while revalidate. It never touches non GET requests, other sites (Supabase, radio.onus.social, R2), `/api/*`, `/radio/*`, `/og/*`, stream parts or audio. A new version waits until every ONUS tab is closed. Bump `VERSION` to drop old caches. `public/_headers` serves it with `Cache-Control: no-cache`.
- `src/lib/pwa.ts` registers it in production on https (or localhost) after load and keeps the browser's install prompt for the "Add ONUS to your home screen" controls in `src/components/InstallApp.tsx` (Menu drawer, Settings, a one-time banner on `/radio` for phones; Share then Add to Home Screen on iPhone).
- When the Android app is on Google Play, set `VITE_PLAY_STORE_URL` (in .env.production) to its Play Store page and rebuild: Android visitors then see "Get ONUS on Google Play" in those same places instead.
- With no cover, the radio's Media Session artwork is the 192 and 512 app icons. `npm run test:pwa` checks it all.

## Supabase schema summary

The backend is already live. The app treats it as read-only reference.

| Table | Purpose | Notes |
| --- | --- | --- |
| `profiles` | One per user, created by a trigger on sign-up from `user_metadata.handle` and `display_name` | `handle` is unique (case-insensitive), 3 to 24 of `A-Z a-z 0-9 _` |
| `song_requests` | A request for a custom song | `status`: open, in_progress, delivered, completed, cancelled. `budget_tokens` retired Dec 21 2026 (always null; requests carry no tokens or money) |
| `request_pitches` | An artist's claim on a request (no price; `price_tokens` retired, always null) | Visible only to the requester and the pitching creator. One per creator per request |
| `deliveries` | A Suno link delivered for a request | Public. A creator can deliver again (new version) |
| `collab_posts` | A call for collaborators | `looking_for` and `genres` are text arrays. `status`: open or closed |
| `collab_replies` | Replies to a collab post | Optional Suno link |
| `messages` | 1:1 messages | Visible only to the two people. `read_at` marks read |
| `reports` | Reports of content or people | Insert only. The app sends `target_type` values profile, request, pitch, delivery, collab, reply, message, song, post, comment, forum_topic and forum_reply |

RPCs (signed in): `accept_pitch(p_pitch)`, `withdraw_pitch(p_pitch)`, `deliver_song(p_request, p_url, p_note)`, `complete_request(p_request)`, `mark_read(p_other)`.

Row-level security: everything is publicly readable except pitches and messages. People insert as themselves. A requester can edit or cancel their own open request. A collab author can update, close or delete their own post.

### Social tables (migration `onus_social`)

| Table | Purpose | Notes |
| --- | --- | --- |
| `profiles` (new columns) | `banner_url`, `location`, `links`, `accent`, `pinned_song_id` | `links` up to 5 https URLs. `accent` is violet, blue, teal, green, amber, rose or mono. `pinned_song_id` must be one of the person's own songs |
| `songs` | A Suno song someone added | `suno_url` must be `https://suno.com/song/<uuid>`; `suno_song_id` is set by a trigger, so the app omits it. Unique per owner and Suno song. Title 1 to 120, description up to 1000, up to 6 genres |
| `posts` | Feed posts | Body 1 to 2000, optional `song_id`, `edited_at` set by the app on edit |
| `song_likes`, `post_likes` | Likes | Keyed on (item, user) |
| `comments` | Comments on a song or a post | Exactly one of `song_id` or `post_id`. `parent_id` allows one reply level. The author or the item's owner can delete |
| `follows`, `genre_follows` | Following people and genres | No self follows |
| `playlists`, `playlist_songs` | Ordered playlists | `position` orders the songs; any song can go in your own playlist |
| `videos` | YouTube videos on a profile | 11 character `youtube_id`, parsed from watch, youtu.be and shorts links |
| `forum_topics`, `forum_replies` | Forum | Categories general, feedback, prompts, showcase, collabs, help. `last_activity_at` and `reply_count` are kept by the database |
| `notifications` | Activity for one person | Created only by triggers. Read and delete own |

Views (security invoker), queried by id with `.in()`: `song_stats(song_id, like_count, comment_count)`, `post_stats(post_id, like_count, comment_count)`, `profile_stats(profile_id, follower_count, following_count, song_count)`.

RPCs: `trending_songs(p_days, p_limit)`, `home_feed(p_before, p_limit)` (signed in; own and followed posts), `mark_notifications_read(p_ids)` (null marks all).

## Project layout

```
src/
  auth/         AuthProvider (session + own profile)
  components/   Layout, logo, forms, dialogs, cards, Suno and YouTube embeds, stepper,
                songs, posts, comments, people, playlists, like and follow buttons, toasts
  hooks/        unread and notification counts, stats views, likes and follows, discovery,
                followed genres, debounce, document titles
  lib/          supabase client, types, select strings, formatting, Suno and YouTube link parsing,
                profile accents, errors
  pages/        one file per route (new pages are lazy-loaded)
scripts/        mock-data.mjs (labeled demo data), screenshots.mjs (Playwright),
                ssr-check.mjs and ssr-entry.tsx (server-render check)
public/         brand/ (the ONUS mark, white and black), favicon.png, apple-touch-icon.png, _redirects
```

## AI hosts and the Discord bot

- The AI hosts on the shared clock channels. `src/radio/voices.ts` lists 56 voices; the owner sets each host's name, voice and channels at `/admin/radio` (`radio_hosts_cast()`, `admin_hosts_set()`, migration `20261226050000_onus_host_voices.sql`).
  - Lines: `src/radio/hostLines.ts`. The channel's host says the schedule's own line in the break, often with a remark about the song after it (table `radio_song_remarks`; remarks about lyrics only with the artist's permission); a second host adds a few words over the start of about 2 songs in 5, with the song turned down. Lines are voiced sentence by sentence, so each song is recorded once.
  - `GET /radio/host-break?ch=&item=&at=&part=line|tag` and `GET /radio/host-sample?voice=` (`src/radio/hosts.ts`). Each sentence is one mp3 in R2 at `hosts/clips/<voice>/<hash>.mp3`.
  - Recorded voices (Kokoro, Supertonic, Kitten, Piper: free, open licenses): the workflow "Record host lines" (`.github/workflows/host-lines.yml`, `scripts/host-clips/`) looks every hour for lines with no recording and keeps the files on the `host-clips` branch. A newly picked voice goes on air when 95% of its lines are there.
  - Live voices (Deepgram Aura 2): need the Workers AI binding `AI` on the Pages project; capped at `HOSTS_MAX_CHARS_PER_DAY` (3400) new characters a UTC day, inside Cloudflare's free allowance.
  - The device's own speech is no longer used. Listeners can switch Hosts off on /radio, and the page says the hosts are AI.
- `discord-bot/`: one Cloudflare Worker for `/onus lookingfor|find|radio|song` (HTTP interactions, Ed25519 check). Setup steps: `onus-roadmap/DISCORD-BOT-GUIDE.md` in the project files. `npm run test:discord`.

## Songs from any AI music tool (branch rm-uploads)

- Tools: Suno, Treblo, Google Flow Music, Eleven Music, Udio and Another tool (`src/lib/tools.ts`, database twin `tool_plans()`, `tool_link_ok()`, `tool_radio_ok()`). `/songs/new` asks for the tool first. Suno songs keep the link and Suno player; other tools take an optional link to the song on the tool's own site, and the audio file is added on the song page right after posting. Udio songs are links only: they open on udio.com and never play on ONUS Radio or in the app.
- Every song can carry an AI label (4 levels: Fully AI, AI-assisted core, AI-assisted production, Human-made) and a model version. The song page shows badges for tool, plan, model, AI label and the content credential result. Owners see a small card on Settings (Songs) for songs with no AI label yet; it can be hidden.
- Content credential checks after a file is added (`src/radio/provenance.ts`), recorded through `song_provenance_set`:
  - Suno: on (Pages variable `SUNO_C2PA_CHECK=1`, set Dec 21 2026 on the owner's word; remove it to switch the check off). When on, ONUS sends Suno's public detector the public ONUS link of each new Suno song file (no key, no bytes).
  - Eleven Music: runs only when the Pages secret `ELEVENLABS_PROVENANCE_KEY` is set (an ElevenLabs key with the watermark permission, 25 checks a day).
  - Google Flow Music: no public audio check exists yet.
- Explore's New songs list has an optional "Made with" filter (`/explore?made_with=treblo`).
## Finding collaborators (branch rm-collab)

Migration `supabase/migrations/20261221062000_onus_collab_finding.sql`. Data layer `src/lib/features/collabFinding.ts`
and `collabRooms.ts` (pure rules in `collabLogic.ts`, `npm run test:collab`). Shared UI `src/components/CollabFinding.tsx`.

- `/collabs` is the looking-for board: posts name the roles they need, remote or a city, size (one song, EP, band),
  how people are thanked (credit, skill swap, co-writer credit; never cash), tools and an optional own song. Filters by role,
  genre, tool, size, thanks, city and remote only. Signed in, "Save this search" stores the filters with alerts.
  `/collabs/new` and `/collabs/:id/edit`. The author's "Ask all matches" sends one message to each available match (up to 20),
  once per post, 3 posts a day. The request board links here.
- `/find`: artist search (`artist_search`) by role, genre, AI tool, city, Available now and Has songs, sorted by last active,
  newest or most songs; saved searches (up to 10) with alerts. In the Menu drawer as "Find people"; linked from Collabs and Explore.
- Settings, "Collaborating": Available now, roles, instruments, influences, recording software, AI tools, human/AI/hybrid label,
  voice type and range; blocked people. Profiles show these under the bio, a Credits tab, and a Block button for visitors.
  The app shell stamps `touch_last_active()` at most once an hour.
- `/rooms`, `/rooms/new` (also `?post=` and `?fork=`), `/rooms/:id`: a song in progress. Takes come as an https link (opened on
  their own site, never embedded) or an uploaded file. The owner accepts or archives (archiving is final); accepted takes are
  public and credit the author on the room's song (`song_credits`, shown on song pages). No money, no payouts.
- Worker routes (`src/radio/collab.ts`, same R2 binding `RADIO`, keys under `collab/`, signed with `RADIO_UPLOAD_SECRET`):
  `POST /collab/take?room=&role=[&duration_ms=]` (mp3 or m4a up to 20 MB, wav up to 64 MB, 1 second to 15 minutes, note in
  the `X-Take-Note` header), `POST /collab/take-remove?take=`, `GET|HEAD /collab/audio/<32 hex>.<ext>` (accepted takes for
  everyone; waiting and archived ones only with the owner's or author's sign-in). `/collab/*` is in `_routes.json`.
  Tests: `node scripts/collab-take-test.mjs` (part of `npm run test:radio`).
