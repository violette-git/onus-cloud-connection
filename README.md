# ONUS Tape Deck for Windows, test build 0.1.3 (adds: R2 upload errors on the Deck and a Test R2 connection button, starts on air mid-song at launch, safe defaults on a new install, live mic channel, AI hosts with ElevenLabs, lyrics for the hosts; earlier fixes kept)

This branch holds only the Windows build. GitHub does not take files over 100 MB, so the zip is split into 3 parts.

Put them back together on Windows (PowerShell, in the folder with the parts):

    cmd /c copy /b ONUS-Tape-Deck-0.1.3-win-x64.zip.part00+ONUS-Tape-Deck-0.1.3-win-x64.zip.part01+ONUS-Tape-Deck-0.1.3-win-x64.zip.part02 ONUS-Tape-Deck-0.1.3-win-x64.zip
    Get-FileHash ONUS-Tape-Deck-0.1.3-win-x64.zip   # should match SHA256.txt

Then unzip and run "ONUS Tape Deck.exe". It is unsigned, so Windows SmartScreen may warn: More info, then Run anyway.
Test with folders under C:\ONUS-test. The stream stays on the test folder until go-live.
