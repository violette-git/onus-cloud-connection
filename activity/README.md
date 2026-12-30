# ONUS Radio inside Discord (Discord Activity)

The ONUS Radio player as a Discord Activity: a small web page Discord opens inside the server, with
every ONUS Radio station, on the same shared clock as onus.social/radio. Everyone in the Activity hears
the same second as the site. Radio rules as on the site and the app: no skipping, no scrubbing, no
seeking; volume and mute only. Nothing plays until someone taps Tune in.

- Stations come from `radio_lineup()` when the page opens and every 10 minutes, so a new station (like
  ONUS Rush) shows up with no new build.
- Clock stations use the site's own functions (`src/lib/features/radioClock.ts`: `itemAt`,
  `offsetSeconds`, `readSync`; `radioChannels.ts` for the station list and the show blocks).
- The live station (the flagship) plays the Tape Deck HLS stream while its `/now` says fresh, else its
  shared clock, as on the site.
- Left out for now: the host voice during host breaks (the site speaks it with the browser's own
  voice; here the break is quiet with a note) and the cloud hosts (ElevenLabs, off on the site too).

## Build and test

```
npm run build:activity                         # dist-activity/index.html, one self-contained file
ONUS_DISCORD_CLIENT_ID=<application id> npm run build:activity
node scripts/build-activity.mjs --split        # index.html + app.js + app.css + fonts/ (see "If Discord refuses inline code")
npm run test:activity
```

Open `dist-activity/index.html?mock=1` in any browser for sample data (no network, no sound). Without
`frame_id` in the address the page runs in preview mode: it calls the real hosts directly and shows a
"Preview outside Discord" tag.

The Discord client id is the application id of the ONUS bot app (Developer Portal > the app > General
Information > Application ID). It is not in the repo; the build uses `ONUS_DISCORD_CLIENT_ID`, and
without it the page sends a placeholder and Discord will not finish the handshake (the player still
plays; only "Open on ONUS" falls back to a plain link).

## Deploy (not done: needs the owner's yes)

1. Make a new Cloudflare Pages project (for example `onus-discord-player`) and upload `dist-activity/`.
   It is separate from the main site; nothing in `dist/` changes.
2. Developer Portal > the ONUS app > Activities > Settings: turn Activities on, and tick the phone
   platforms (iOS, Android) so it opens on phones too.
3. Developer Portal > Activities > URL Mappings: enter the table below.
4. Set `DISCORD_ACTIVITY=1` on the main site's Pages project and run Set up on /admin/discord (or wait
   for the next tick): the #now-playing panel gets an "Open player in Discord" button. Without it the
   panel is exactly as before and the button (if pressed from an old message) answers privately "The
   player is not switched on yet."

## URL mappings

Inside Discord the page lives at `https://<application id>.discordsays.com/` and may only call that
origin. The player asks for `/.proxy/<prefix>/<path>` and Discord fetches `https://<target>/<path>`.
Type the PREFIX and TARGET columns exactly (no `https://`, no trailing slash):

| Prefix | Target | What goes through it |
| --- | --- | --- |
| `/` | `<the Pages project host, e.g. onus-discord-player.pages.dev>` | The player page itself |
| `/onus` | `onus.social` | Song audio files (/radio/audio/...) and covers artists uploaded (/api/picture/...) from the ONUS Pages worker (Cloudflare R2 behind it) |
| `/sb` | `lskrhgtxospgnjucjtdp.supabase.co` | Station list and shared clock (Supabase RPCs radio_lineup, radio_channel_now, radio_now) |
| `/stream` | `radio.onus.social` | The Tape Deck live stream: /now and the HLS playlist and segments |
| `/cover0` | `cdn.suno.ai` | Cover art stored on a song (Suno image host) |
| `/cover1` | `cdn1.suno.ai` | Cover art stored on a song (Suno image host) |
| `/cover2` | `cdn2.suno.ai` | Cover art stored on a song (Suno image host) |

The table is the same as `URL_MAPPINGS` in `activity/src/proxy.ts` (the test checks that they match).
No prefix is the start of another, so Discord cannot pick the wrong one. If Discord ever serves mapped
paths without the `/.proxy` part, change `PROXY_ROOT` in `proxy.ts`; nothing else changes.

## The Discord handshake (hand-written, no SDK package)

`activity/src/discord.ts` follows `@discord/embedded-app-sdk` 2.5.0: it reads `frame_id`,
`instance_id`, `platform`, `channel_id` and `guild_id` from the address, posts
`[0, { v: 1, encoding: "json", client_id, frame_id }]` to `window.parent.opener ?? window.parent` at the
referrer's origin, reads only messages from Discord's origins, waits for
`[1, { cmd: "DISPATCH", evt: "READY" }]`, then sends `OPEN_EXTERNAL_LINK` as
`[1, { cmd, args: { url }, nonce }]` for "Open on ONUS". It does not send `sdk_version`, and it never
asks for sign-in (`authorize`) because the player needs no Discord account data.

## If Discord refuses inline code

The default build puts the script, the styles and the two fonts (as `data:` addresses) in the one page.
If Discord's Content Security Policy refuses inline scripts or `data:` fonts, build with `--split` and
upload that folder instead: the page then loads `app.js`, `app.css` and `fonts/*.woff2` from its own
origin. Fonts that are refused fall back to the system font.

## Phones

The layout fits a small portrait frame (stations wrap, never scroll sideways), a wide desktop frame (cover
left, controls right) and Discord's short picture-in-picture view. Discord on phones may pause the
Activity's sound when the app goes to the background; that is Discord's choice, not the player's.
