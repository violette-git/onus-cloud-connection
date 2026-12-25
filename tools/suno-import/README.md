# ONUS song import (owner only)

A tool for the ONUS owner's own PC. It is not part of the website and nothing on onus.social calls it.
It takes a folder of his downloaded song files, matches each file name to a clip on his two Suno
profiles (funkfuture, xperimentalist), uploads the matched files to the ONUS song file bucket in R2
(`onus-radio`, keys `radio/<32 hex>.<ext>`, the same kind of keys the site's own uploads use) and
writes a manifest. The database then adds each file to the right ONUS account with its Suno link.

## Run it

```
cd tools/suno-import
npm ci
node import.mjs "C:\Users\<you>\Desktop\music to be sorted" --dry-run
node import.mjs "C:\Users\<you>\Desktop\music to be sorted"
```

Options: `--dry-run` (match and plan only; converts and uploads nothing), `--limit N` (only the first N
matched files), `--only funkfuture|xperimentalist`, `--refresh-suno` (read the Suno profiles again
instead of the 12 hour cache), `--manifest-all` (put every uploaded file in the next manifest again).

### With a plan (phone downloads, Dec 2026)

`node import.mjs "<folder>" --plan plans/phone-songs.json` works from a list made ahead of time: each
song on ONUS is marked `wants` (needs a file), `has` (already has one) or `hold` (waits for him). Suno
is not read, songs that already have audio and repeats are left out, a file whose length does not fit
its song is left out, and an upload that fails is tried again for about 40 minutes before the tool
moves on, so a dropped connection is waited out. Every file left out is in `skipped.txt` (with why) or
`unmatched.txt`. Names in the plan's `leave_out` are files he said to leave out: they never go up.
Songs in its `first` list go up first, and a manifest is written after them and after every 8 more songs, so
there are several manifests to apply. A wav over 20 MB is stored as an MP3 at up to 320 kbps, because wrangler
gives up on an upload after 3 minutes and bigger files never make it on a slow line.

Needs Node 18.17 or newer and wrangler signed in to the ONUS Cloudflare account (`wrangler login`).
ffmpeg and ffprobe come from npm (`ffmpeg-static`, `ffprobe-static`).

## What it does

- Finds mp3, m4a, wav, flac and aiff files in the folder and its sub folders. Skips files that can't be
  read as audio, are under 30 seconds or over 4 hours (`skipped.txt`).
- Reads both Suno profiles' public clip lists (`studio-api.prod.suno.com/api/profiles/<handle>?page=N`,
  one page every 0.7 s, cached in `.state/suno/`).
- Matching (`match.mjs`, same normalizing as the site's `src/lib/fileMatch.ts`): the song's Suno link
  inside the file (Suno's MP3 downloads carry it, so a renamed song still matches); a Suno clip id in the
  file name; else the exact normalized title (case, accents, punctuation, emoji and spaces ignored;
  " (1)" and " - Copy" left off); else the same with a trailing group like "(Remastered)" or a " v2"
  tail left off one side. When several clips share a title it picks the one about as long as the file
  (within 2 s or 2 percent), then the most plays, and writes the pick down (`tie`). Two files for one
  clip: the first keeps it. Not matched: `unmatched.txt`.
- Stored file: mp3 or m4a up to 20 MB and wav up to 64 MB are kept as they are. Anything else (flac,
  aiff, bigger or longer files) becomes an MP3 at the highest bitrate that fits 20 MB (320 kbps down to
  96). A song too long for that (over about 29 minutes) is kept as it is if it is an mp3 or m4a up to
  64 MB, otherwise becomes an MP3 of up to 160 kbps within 64 MB: the import-only limit
  (`radio_tracks.import_batch` set).
- Car copy (phones, cars, web radio): an MP3 at 128 kbps, lower for long songs so it fits 20 MB (down
  to 48 kbps; past about 55 minutes it uses the import-only limit). An MP3 at about 160 kbps or less
  and within 20 MB is its own car copy, as on the site.
- Uploads with `wrangler r2 object put onus-radio/<key> --remote`, then writes the manifest to
  `onus-radio/imports/<time>.json` (local copy in `.state/manifests/`).
- Resumable: uploaded files are listed in `.state/done.json` and are not uploaded again. Run the same
  command after a stop.

## Applying a manifest

The manifest is applied by the service role (for example the Supabase connector), never by the site:

```sql
select public.admin_import_manifest('<the manifest JSON>'::jsonb);
```

For each entry it finds the account's song with that Suno clip id or makes it (tool Suno, the Suno
link, the clip title), skips songs that already have a file, and adds the file. xperimentalist has the
standing rights setting on, so its files record those rights and play on the radio; funkfuture has
none, so its files go in with the radio off (flagged in the results). It returns counts, per-entry
results and `orphan_keys`: R2 objects of entries that were not added, to delete with
`wrangler r2 object delete onus-radio/<key> --remote`. Applying the same manifest twice adds nothing.

To find a whole batch later: `select * from radio_tracks where import_batch = 'imports/<time>.json'`.

## Tests

`npm test`: the matcher with real titles from his Suno profiles, the size plans, and an end-to-end run
with made-up audio and a stand-in for wrangler (nothing is uploaded).
