# ONUS Tape Deck for Windows, test build 0.1.17

This branch holds only the Windows build. GitHub does not take files over 100 MB, so files are split into parts.

The installer, ONUS-Tape-Deck-Setup-0.1.17.exe (3 parts). Put it back together on Windows (PowerShell, in the folder with the parts):

    cmd /c copy /b ONUS-Tape-Deck-Setup-0.1.17.exe.part00+ONUS-Tape-Deck-Setup-0.1.17.exe.part01+ONUS-Tape-Deck-Setup-0.1.17.exe.part02 ONUS-Tape-Deck-Setup-0.1.17.exe
    Get-FileHash ONUS-Tape-Deck-Setup-0.1.17.exe   # should match SHA256.txt

Close the deck first, then run the setup. It installs for your Windows user only (no admin prompt) into %LOCALAPPDATA%\Programs\ONUS Tape Deck, adds an "ONUS Tape Deck" icon on the desktop and in the Start menu, lists it in Settings > Apps, and starts the deck. Later setups install over it and keep the icons. Settings, keys, library and base.txt are not touched. It is unsigned, so SmartScreen may warn: More info, then Run anyway. Silent: ONUS-Tape-Deck-Setup-0.1.17.exe /S (add /NOLAUNCH to not start it).

The zip is still here too (3 parts, same files): join ONUS-Tape-Deck-0.1.17-win-x64.zip.part00..02 the same way.

0.1.17
- The ONUS logo (white, see-through) is the icon of the program, its window and taskbar button, the desktop and Start menu shortcuts, the installer and the Apps list.
- After an update or a new install the deck always comes back on air mid-song; a PAUSE or STOP pressed in an older version is not kept. A PAUSE still holds across a normal restart of the same version.

0.1.16
- Real per-user installer with desktop and Start menu icons and an uninstaller.
- The deck keeps a desktop shortcut and a Start menu entry named ONUS Tape Deck pointed at the copy that is running, like its start-with-Windows entry. It makes each one once; if you delete one, it stays deleted.

0.1.15
- Each time the stream encoder starts, its audio pieces get a new tag in their names (seg_<tag>-00000.ts). Before this, a restart reused names like seg_00156.ts, and Cloudflare and browsers, which keep those pieces for a year, could play an old copy while now playing showed the right song.

0.1.14
- The Tape Deck never reads from Suno. The old lyrics fallback (a call to Suno's servers) is gone, and lyrics an older version had cached from Suno are cleared on first start.
- The AI hosts only read lyrics the artist opted in to on ONUS (lyrics shared and "AI hosts may use my lyrics" on). Without that, the hosts talk about the title, genre and artist only.
- Paid-plan radio check: a song plays on the radio only when its owner confirmed it was a paid plan download, or while it is in its grace period. The 16 current songs are in grace until Jan 4, 2027, 12:00 AM Central. When a grace period ends, the song is marked off the radio on the next ONUS check.

0.1.13
- The deck remembers its base folder. Start it once with ONUS_DECK_BASE set (for example C:\ONUS-test); it writes that folder to base.txt in its app data folder (%APPDATA%\ONUS Tape Deck). Later starts without it, including Windows starting it at sign-in, use the same folder. If that folder is gone, it falls back to the app data folder and says so in its log.
- The start-with-Windows entry is named "ONUS Tape Deck" (it was "Electron"), and the exe's own name and version say ONUS Tape Deck.

0.1.12
- heartbeat.json adds admin_on (the ONUS admin radio switch, read every 30 s) and live_ok; heartbeat.json and now.json are cached 4 s at the edge.

0.1.11
- Plays by the ONUS shows (radio_lineup, read every 10 minutes, built-in five shows until ONUS has them). Song picks lean toward the show's genres. Now playing names the channel and show. Deck and Mic tabs show what's on now and next.

0.1.10
- RESET & SHUFFLE with Undo. Keeps the PC awake while playing, starts with Windows, rejoins the station clock after sleep, logs errors it kept running through to data\deck-errors.log.
