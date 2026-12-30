# The online Tape Deck

Lets the station owner, or a guest the owner invites, go live on ONUS Radio from a browser. Songs never depend on any of this: every listener's player keeps the song list by itself, and the live stream only comes in over it while somebody is on.

| Part | Where | What |
|---|---|---|
| The desk and the guest booth | `deck/index.html`, `public/deck-files/`, `src/deck/` | `/deck/` for the owner, `/live/<show>` for one guest |
| Bookings and who may connect | `supabase/migrations/*_onus_live_shows.sql` | one row per show; `live_pass()` decides, as the signed-in person |
| The front door | `onus-live/worker` | Cloudflare Worker `onus-live` at live.onus.social: checks `live_pass()`, hands out a key that works once for a minute, passes the sound socket on, keeps the station's files |
| The station | `onus-live/station` | the machine that mixes a show: a container that is off unless somebody needs it |
| The rules of a show | `public/deck-files/showclock.js` | one file, used by the station and shown by the pages |
| A guest's own streaming app | `onus-live/worker/src/ingest.js`, `onus-live/station/src/feed.mjs` | an address and key per show (Cloudflare Stream, RTMPS, nothing recorded there), made when the guest asks in the green room and deleted when the show is over; the station pulls the sound only |
| What listeners load | `onus-live/radio-stream-worker.js` | the `onus-radio-stream` Worker at radio.onus.social, now able to hand out the online deck's stream too |

Tests: `cd onus-live/station && npm install && npm test` (about 4 minutes, needs ffmpeg), `node --test onus-live/worker/test/*.test.mjs`, `bash scripts/live-shows-db-test.sh`.

## Going live, in this order

1. The migration. Way back: `supabase/tests/live_shows_undo.sql`.
2. The Worker `onus-live` with its container: the "Deploy the online deck" action, started by hand. Needs Workers Paid. The secret `STATION_TOKEN` is made by the action the first time and is never shown. For guests with a streaming app it also needs the Stream plan and the secret `STREAM_TOKEN`; without them the guest page still works.
3. `onus-live/radio-stream-worker.js` to the Worker `onus-radio-stream`. Until `air_source` is moved to `online` it behaves exactly like the one before it.
4. The website.

`radio_settings.air_source` says whose stream listeners get (`songs`, `online`, `windows`), and `stream_enabled` whether they get one at all. Both are switches on the desk.
