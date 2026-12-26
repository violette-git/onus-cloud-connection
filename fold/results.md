## book: sdk_gphone64_x86_64, Android 14

| Check | Result | Detail |
|---|---|---|
| installs | pass | Android 14 |
| is the version asked for | pass | versionCode=1004 minSdk=26 targetSdk=37 |
| is not a test version | pass | flags=[ HAS_CODE ALLOW_CLEAR_USER_DATA ] |
| opens | pass | TotalTime: 3727 ms |
| the ONUS screens load | pass | 4 things on screen |
| radio plays when Tune in is pressed | FAIL | pressed None, asked about notifications: False, (0, 0, '') |
| radio keeps playing in the background | FAIL |  |
| ONUS controls are in the notification area | FAIL |  |
| radio keeps playing with the screen off | FAIL |  |
| pause from the controls works | pass | state 0 |
| a song plays on one tap | FAIL | pressed None, playing (0, 0, '') |
| it keeps playing on another page | FAIL |  |
| the sign-in page shows | FAIL |  |
| open | FAIL | screen 2208x1840, app (0, 0, 2208, 1840), black edges: none, player state 0 |
| closed | FAIL | screen 1080x2092, app (0, 0, 1080, 2092), black edges: none, player state 0 |
| open-again | FAIL | screen 2208x1840, app (0, 0, 2208, 1840), black edges: none, player state 0 |
| half-folded | FAIL | screen 2208x1840, app (0, 0, 2208, 1840), black edges: none, player state 0 |
| on-its-side | FAIL | screen 1840x2208, app (0, 0, 1840, 2208), black edges: none, player state 0 |
| opens without a connection | pass |  |
| comes back by itself when the connection does | pass |  |
| never crashed | pass |  |
