# PC song scan (owner only)

A tool for the ONUS owner's own PC. It is not part of the website and nothing on onus.social calls it.
It looks through every drive for audio files and writes one result file that says what they are, so the
list can be compared with the songs on ONUS.

**It only reads.** It never moves, renames, changes, deletes, uploads or downloads anything, and it never
goes online. It writes only its own results, in the `--out` folder.

```
node scan.mjs --out "C:\ONUS-test\pc-song-search"
```

Needs Node 18.17 or newer. It uses ffmpeg and ffprobe from the song import tool when that is on the PC
(`tools/suno-import`), or `--ffmpeg` and `--ffprobe`, or the ones on the PATH.

- Every local and plugged-in drive. Left out and counted: Windows and program folders, developer folders,
  temporary files, network drives, other people's Windows accounts (`--also-user <name>` adds one).
- Files OneDrive, Dropbox or Google Drive keep online only are listed by name, never opened (opening one
  downloads it).
- Songs inside zip files are listed by name from the zip's table of contents.
- The same recording saved twice (also as MP3 and WAV) is found by sound (`fingerprint.mjs`).
- A Suno song id is taken from the link inside the file, or from the note Windows keeps on downloads.
- It runs at low priority, two files at a time. Stop it any time; the same command carries on. `--again`
  looks through the drives from the start.
- `progress.txt` in the out folder has the latest line, `summary.json` the counts, and
  `pc-songs-result.json.gz` everything.

Then `node compare.mjs "C:\ONUS-test\pc-song-search"` compares the result with ONUS (`onus-songs.json`, the public song
list and which songs have audio) without going online. `songs-to-pick.txt` has what is worth a decision, `songs-full.txt`
everything. `match.mjs` is a copy of the import tool's matcher.

`node pick.mjs <scan folder> <new folder>` copies the songs he picked into a new folder with a plan for the import tool
(`tools/suno-import`, `--plan`), which does the uploading. `node phone.mjs <plan> <out folder>` lists, by name only, which of
the plan's songs Windows shows from his phone over Wi-Fi.

The result files hold file names and folders from a private PC. Never commit them: this repository is public.

Tests: `npm test` (made-up music; checks that no file is changed).
