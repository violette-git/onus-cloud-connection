# ONUS radio station (server stream)

This folder runs the ONUS radio as one shared stream. It follows the same schedule the app
already uses (Supabase `radio_now`), turns it into HLS (small audio files plus playlists),
and uploads them to Cloudflare R2. The Worker `onus-radio-stream` serves them to phones.
If the station is off, phones fall back to today's shared clock mode, so nothing breaks.

Stream address (once the station is running):
- Playlist: https://onus-radio-stream.boss-agent-office.workers.dev/hls/master.m3u8
- Now playing: https://onus-radio-stream.boss-agent-office.workers.dev/now (`fresh: true` while the station is alive)

## Why ffmpeg plus a small Python script (not Liquidsoap)

- ffmpeg is one well-known package that installs the same way on Windows Docker and Linux.
- The station must follow the `radio_now` schedule to the second (so stream and shared clock
  agree). A 200-line script that reads the schedule and feeds ffmpeg is easier to keep exact
  than Liquidsoap's own scheduling, and much smaller to debug.
- Liquidsoap stays a later option if we want crossfades and voice ducking for the AI host.

## Run it on a Windows PC

1. Install Docker Desktop from docker.com and start it (it needs WSL 2, the installer offers it).
2. Get this repo onto the PC (GitHub Desktop or `git clone`), branch `radio-stream`.
3. Make the R2 key (below), then in the `station` folder copy `.env.example` to `.env`
   and fill in the values. Keep `.env` private; it is ignored by git.
4. Open PowerShell in the `station` folder and run:
   `docker compose up -d --build`
5. Check it: `docker compose logs -f` should show "now playing ...". After about 30 seconds,
   the Now playing link above should say `"fresh": true`.
6. Stop it: `docker compose down`. It restarts by itself after a reboot once Docker Desktop
   starts (turn on "Start Docker Desktop when you sign in" in Docker settings).

Linux is the same: install Docker Engine and the compose plugin, then steps 2 to 6.

## Make the R2 key yourself (Cloudflare dashboard)

1. Cloudflare dashboard, R2 Object Storage, "Manage API tokens" (top right of the R2 page).
2. Create API token. Permission: Object Read and Write. Bucket: only `onus-radio-stream`.
   TTL: as you like.
3. Copy the Access Key ID and Secret Access Key into `.env` (`R2_ACCESS_KEY_ID`,
   `R2_SECRET_ACCESS_KEY`). The secret is shown once. `R2_ACCOUNT_ID` is your account id
   (shown on the R2 page).
4. Never paste these keys into a chat or a file in the repo.

## Settings worth knowing

- `LEAD_MS` (default 18000): the station plays 18 s ahead of the shared clock, because HLS
  players start a few segments behind live. Then a listener on the stream and one on the
  shared clock hear the same moment, give or take a few seconds. Tune it after a real test.
- `SEG_SECONDS` (6): segment length. `KEEP_SECONDS` (300): old segments are deleted from R2
  after 5 minutes.
- `LO_CODEC`: the 64 kbps rendition uses plain AAC by default. True HE-AAC needs an ffmpeg
  built with libfdk_aac (not in Debian's ffmpeg); set `LO_CODEC=libfdk_aac` only if you use one.
- Host lines (Vesper) are silence in the stream for now; the phone can still speak them, or
  the AI host clips get mixed in later.

## Files written

- `hls/master.m3u8`, `hls/hi/index.m3u8` (128 kbps), `hls/lo/index.m3u8` (64 kbps), `hls/*/seg_*.ts`
- `now.json` (song_id, title, handle, starts_ms, ends_ms, lead_ms, updated_ms), each new song
- `heartbeat.json` (updated_ms) every 5 s

## Test it without Docker or R2

`TEST_SCHEDULE=sched.json OUT_DIR=./out LEAD_MS=0 RUN_SECONDS=30 python3 station.py`
with a schedule file shaped like `radio_now` (see `test/sched.json`; times are relative to start
when `"relative": true`; `audio_key` may be `file:/path/to/song.mp3`).
