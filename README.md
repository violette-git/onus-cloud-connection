# ONUS Tape Deck for Windows, test build 0.1.12 (new: heartbeat carries the ONUS admin switch for a cheaper live check; 0.1.11 kept: plays by ONUS shows; 0.1.10 kept: RESET & SHUFFLE, keeps the PC awake, starts with Windows)

This branch holds only the Windows build. GitHub does not take files over 100 MB, so the zip is split into 3 parts.

Put them back together on Windows (PowerShell, in the folder with the parts):

    cmd /c copy /b ONUS-Tape-Deck-0.1.12-win-x64.zip.part00+ONUS-Tape-Deck-0.1.12-win-x64.zip.part01+ONUS-Tape-Deck-0.1.12-win-x64.zip.part02 ONUS-Tape-Deck-0.1.12-win-x64.zip
    Get-FileHash ONUS-Tape-Deck-0.1.12-win-x64.zip   # should match SHA256.txt

Then unzip and run "ONUS Tape Deck.exe". It is unsigned, so Windows SmartScreen may warn: More info, then Run anyway.

0.1.12 notes
- RESET & SHUFFLE (Deck tab, Upcoming log; Mic tab, Up next): the song on air keeps playing, everything after it is dealt again at random (hand-placed songs too). Undo puts the old queue back until the song changes.
- While the deck is playing, Windows will not go to sleep on its own. Paused or stopped, it can.
- The deck adds itself to Windows startup and goes on air mid-song when it starts. Turn it off in Windows Settings, Apps, Startup.
- After the PC wakes from sleep it rejoins the station clock. Errors it kept running through go to data\deck-errors.log.

0.1.12 notes
- Reads the ONUS lineup (radio_lineup) at start and every 10 minutes, keeps a copy in data\lineup.json, and uses the built-in five shows until ONUS has them: Late Night 12-6 AM, First Light 6-10 AM, Daytime 10 AM-3 PM, Drive Time 3-7 PM, Prime Time 7 PM-12 AM (Central).
- Song picks lean toward the show's genres (70% of picks when matching songs exist). The mic, inserts and songs placed by hand still win.
- Now playing (now.json) names the channel and the show; the first AI host break of a show opens it by name.
- The Deck and Mic tabs show what's on now and next.

0.1.12 notes
- heartbeat.json adds admin_on (the ONUS admin radio switch, read every 30 s) and live_ok; heartbeat.json and now.json are cached 4 s at the edge. Players can use them in place of the /now check (see the LIVE-CHECK note); old players keep working.
