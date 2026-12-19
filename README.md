# ONUS Tape Deck for Windows, test build 0.1.7 (fixes: now playing names the ONUS song, so the website shows likes, dislikes and comments on the live stream; version in the title bar; 0.1.6 features kept)

This branch holds only the Windows build. GitHub does not take files over 100 MB, so the zip is split into 3 parts.

Put them back together on Windows (PowerShell, in the folder with the parts):

    cmd /c copy /b ONUS-Tape-Deck-0.1.7-win-x64.zip.part00+ONUS-Tape-Deck-0.1.7-win-x64.zip.part01+ONUS-Tape-Deck-0.1.7-win-x64.zip.part02 ONUS-Tape-Deck-0.1.7-win-x64.zip
    Get-FileHash ONUS-Tape-Deck-0.1.7-win-x64.zip   # should match SHA256.txt

Then unzip and run "ONUS Tape Deck.exe". It is unsigned, so Windows SmartScreen may warn: More info, then Run anyway.
Test with folders under C:\ONUS-test. The stream stays on the test folder until go-live.
