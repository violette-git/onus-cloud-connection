# ONUS station

Keeps an online radio stream on the air while a live guest or the owner's mic is on, and puts the song list back whenever they are not. One Node 22 process plus a few ffmpeg children. The only package is `ws`.

## Run it

    npm install
    STATION_ADMIN_TOKEN=... STATION_ORIGINS=https://onus.social STATION_SCHEDULE=./schedule.json node station.mjs
    npm test          # about 4 minutes

Needs ffmpeg with libopus, aac and libmp3lame. In a container, copy `public/deck-files/showclock.js` to `rules/showclock.cjs` (the show rules are looked for there first, then in `public/deck-files`). Keep `dataDir` on a disk that survives a restart: a show goes on after one. Put it behind HTTPS (a page needs `wss://`). SIGTERM is a clean stop: the last piece, the recording and a final heartbeat are written.

One station runs one stream. Only one thing may write to a bucket at a time: do not run this and the Windows deck's stream into the same bucket together. The station writes nothing while it is idle.

## Settings

`station.config.json` (or the file named in `STATION_CONFIG`), then the environment. Secrets belong in the environment.

| Setting | Default | What it does |
|---|---|---|
| `port` / PORT | 8080 | HTTP and WebSocket |
| `dataDir` / STATION_DATA | ./station-data | `stream/` (HLS, now.json, heartbeat.json), `recordings/`, `shows.json` |
| `ffmpeg` / FFMPEG | ffmpeg | path to it |
| `adminToken` / STATION_ADMIN_TOKEN | none | for `/api`; without it `/api` is off |
| `origins` / STATION_ORIGINS | [] | pages that may open a socket. Nothing else gets in |
| `scheduleFile` / STATION_SCHEDULE | none | song list JSON, read again when it changes |
| `scheduleModule` | none | a .mjs whose default export is `(fromMs, toMs) => items` (must answer at once, so keep a copy in memory) |
| `fallbackFile` | none | sound file that plays round if there is no song to play. Set one |
| `dumpClip` | none | short clip played after a dump, songs follow |
| `delaySec` / STATION_DELAY_SEC | 10 | the delay you can drop from |
| `jitterMs` | 1500 | waiting buffer for the guest's internet |
| `ownerJitterMs` | 300 | the same for the owner's mic |
| `leadMs` / STATION_LEAD_MS | 12000 | how far behind the station a listener is (HLS). See "The clock" |
| `preRollSec`, `tailSec` | 30, 30 | stream on before a show, and after |
| `bitrate`, `segSeconds`, `windowSegments` | 192k, 4, 8 | the stream |
| `showDefaults` | {} | any show rule: `fadeSec`, `dropSec`, `silenceSec`, `silenceDb`, `giveUpMin`, `openMin`, `warn`, `autoStart` |
| `trustProxy` | false | read the visitor's address from the proxy's header. Only behind a proxy you run |
| `sink` | folder | `{kind:"s3", endpoint, bucket, accessKeyId, secret, prefix}`, or S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_PREFIX |

Song list: `{"items":[{"id","title","artist","starts_ms","ends_ms","url" or "file","song_id"?,"gain_db"?}]}` in wall clock ms, or `{"loop":true,"epoch_ms":0,"items":[{...,"duration_ms"}]}`.

## The clock

- Every piece of the stream has a time stamp (EXT-X-PROGRAM-DATE-TIME) = the wall time it was mixed. The song under stamp `p` is the song list at `p + lead_ms`.
- So a player that plays the sound stamped `now - lead_ms` hears the song list on the same second as everyone on the ordinary song list, and can move between the two with no jump. `lead_ms` is in now.json and heartbeat.json. `starts_ms`, `ends_ms` and `history[].started_at` are on the stream's own clock (compare them with the stamp, not with the wall clock).
- The Windows deck sends `lead_ms: 0`. Check what the site and app players do with another value before going live.
- A guest is heard `to_air_ms = jitterMs + delaySec + leadMs` after they speak (23.5 s with the defaults). The show's rules run that much early, so listeners hear the guest start at the start time and hear the last of the fade at the end time. `left_ms` is how long the guest can still talk; `air_left_ms` is how long listeners still have them.
- Nothing said before "on air" goes out: sound sent up to that moment is thrown away.
- After the show the stream carries the song list for `tailSec`. `on_stream` turns false once listeners have heard the end, then the playlist is closed with EXT-X-ENDLIST.

## HTTP

`GET /health` (503 when something is wrong). `GET /hls/master.m3u8`, `/hls/hi/index.m3u8`, `/now`: the folder, for tests and small set ups.

For the site's own server only, header `Authorization: Bearer <admin token>`, JSON in and out, errors `{error}`:

- `POST /api/shows` `{id?, guest, user, title?, start_at (ms), minutes, fadeSec?, dropSec?, silenceSec?, openMin?, giveUpMin?, warn?, autoStart?}` gives `{show}`. Shows may not overlap.
- `GET /api/shows`, `GET /api/state`
- `POST /api/keys` `{show, user, role:"guest"}` or `{user, role:"owner"}` gives `{key, expires_ms}`. The site must already have checked who this is, **including that an owner really is the owner**. 409 with a plain reason when the door is not open. 403 when the show is someone else's.
- `POST /api/withdraw` `{show}` ends a show and closes its socket.
- `POST /api/admin-switch` `{on: true|false|null}` fills `admin_on` and `live_ok` in heartbeat.json.
- `POST /api/listeners` `{count}` fills `listeners` on the desk.

## Keys

32 random bytes, only the SHA-256 is kept (in memory). One show, one person, one role, one use, 60 seconds. A new key cancels the older unused one, a new connection closes the older one, the end of a show cancels all. Fetch a key right before every connect and every reconnect. It goes in the first message, never in an address.

## Socket: `/live`

Text messages are JSON with `t`. Say hello within 5 seconds. Biggest message 8 KB. The browser's Origin must be on the list.

First message: `{"t":"hello","key":"...","show":"<id>","role":"guest"|"owner","codec":"opus"|"pcm","monitor":"opus"|"pcm"|"none"}` (owner: `show` is not needed, `monitor` is for guests).

Answer: `{"t":"welcome","role","user","codec","now_ms","delay_ms","jitter_ms","lead_ms","to_air_ms","show":{...}}` (owner: `shows` and `log` in place of `show`), or `{"t":"refused","why","text"}` and the socket closes. `why`: bad_key, too_many_tries, no_show, door_shut, hello_first, bad_message, bad_audio, too_much, not_allowed (this last one does not close).

### Sound frames (binary, big endian)

| Bytes | What |
|---|---|
| 0 | type: 1 opus up, 2 pcm up, 3 opus down, 4 pcm down |
| 1 to 4 | seq, unsigned 32 bit, one more for each 20 ms, also for pieces you skip |
| 5 to 12 | capture time, ms since 1970, unsigned 64 bit whole number |
| 13 on | payload |

- opus: exactly one 20 ms packet, 48 kHz (stereo or mono). WebCodecs: `{codec:'opus', sampleRate:48000, numberOfChannels:2, bitrate:128000, opus:{frameDuration:20000}}`. Up to 400 kbit/s.
- pcm: s16 little endian, stereo, 48 kHz, exactly 960 samples per side (3840 bytes).
- Start seq at 0 on each connection. Keep sending while muted (silence), a page that sends nothing counts as gone from the air.

### Guest sends

- `{"t":"join"}` go into the green room. Send sound after `joined`.
- `{"t":"check"}` ask for a sound check after 2 to 3 seconds of sound. The station listens for itself: `{"t":"check","ok","db","loss","text"}`. No passed check, no air.
- `{"t":"leave","done":true}` finish now: keep sending until `bye`, it fades over `fadeSec`. Without `done` it is a plain hang up.
- `{"t":"chat","text"}` up to 500 letters, about one a second. `{"t":"ping","at"}`.
- Anything else is answered with `refused` / `not_allowed`.

### Guest gets

- `{"t":"joined","show"}`; `{"t":"state",...}` twice a second: `id, title, guest, phase (booked door green live ending over), checked, on_air, holding (null, "dropped", "silent"), starts_in_ms, left_ms, minutes, talkback, db, buffered_ms`
- `{"t":"warn","minutes"}`, `{"t":"talkback","on"}`, `{"t":"chat","from":"station","text","at"}`, `{"t":"pong","at","now_ms"}`
- `{"t":"bye","why"}` then close. why: time, finished, stopped, dropped, no_show, replaced, left, station_restart.
- Sound type 3 or 4: the song list (it fades out when they go live) and the owner's mic and talkback, without their own sound.
- Close codes: 4001 show over, 4002 replaced by a newer connection (do not reconnect), 4003 refused, 4008 too much data, 1012 station restarting (reconnect with a new key).

### Owner sends

Every one is answered with `{"t":"done","cmd","id","ok","text"?}`; `id` is yours to choose. `show` may be left out: the live one is meant, or else the next one.

- `{"t":"approve","show"}`, `{"t":"extend","show","minutes":15}` (minus takes off), `{"t":"stop","show","hard":true?}`
- `{"t":"approve","show","early":true}` start before the planned time; the show keeps its full length.
- `{"t":"listen","to":"guest"|"air"|"off"}` the owner's own headphones: the guest as they sound right now, or the program (`monitor` in the hello picks opus or pcm).
- `{"t":"dump"}` throw away all that is waiting. Songs play while the delay fills again.
- `{"t":"mic","open":true|false,"mode":"talkover"|"break"|"cutin","duckDb"?,"gainDb"?,"gateDb"?}`. talkover: music or guest goes down under you. cutin: it goes away until you close the mic. break: the song that is on finishes first.
- `{"t":"talkback","on":true|false}` your mic goes to the guest only.
- `{"t":"air","to":"songs"|"guest"|"auto"}` songs over the guest without ending the show, and back.
- `{"t":"panic"}` everything off, songs at once.
- `{"t":"chat","show","text"}`

The mic is the owner's own sound frames on the same socket, and goes through the same delay as the guest, so the voice is on the air `delaySec` later. Closing the page closes the mic.

### Owner gets

- `{"t":"state",...}` ten times a second: `now_ms, air (songs guest mic hold), on_air {kind,id,title,artist}, covering, forced, streaming, on_stream, show {all the rules' fields, ends_at, left_ms, air_left_ms}, levels {program, songs, guest, guest_peak, mic} in dB, delay {sec, fill 0..1, rebuilding_ms}, guest_line {got, lost, late, slips, rebuilds, buffered_ms}, mic {open, mode, hold, talkback, duckDb, gainDb}, recording, listeners, now, next`
- `{"t":"notice","level","text","show"}`, `{"t":"warn","minutes","show"}`, `{"t":"chat","show","from","text","at"}`

## Files

`src/app.mjs` shows, sockets, the 20 ms loop. `mixer.mjs` near side, delay line, program, guest's return sound. `audioin.mjs` waiting buffer and decoding. `songs.mjs` song list on the clock. `hls.mjs` stream. `sink.mjs` folder and bucket. `recorder.mjs`, `now.mjs`, `keys.mjs`, `monitor.mjs`, `ogg.mjs`, `proto.mjs`, `dsp.mjs`.
