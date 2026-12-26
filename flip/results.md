## flip: sdk_gphone64_x86_64, Android 14

| Check | Result | Detail |
|---|---|---|
| installs | pass | Android 14 |
| is the version asked for | pass | versionCode=1003 minSdk=26 targetSdk=37 |
| is not a test version | pass | flags=[ HAS_CODE ALLOW_CLEAR_USER_DATA ] |
| opens | pass | TotalTime: 2687 ms |
| the ONUS screens load | FAIL | 5 things on screen |
| radio plays when Tune in is pressed | FAIL | pressed None, asked about notifications: False, (0, 0, '') |
| radio keeps playing in the background | FAIL |  |
| ONUS controls are in the notification area | FAIL |  |
| radio keeps playing with the screen off | FAIL |  |
| pause from the controls works | pass | state 0 |
| a song plays on one tap | FAIL | pressed None, playing (0, 0, '') |
| it keeps playing on another page | FAIL |  |
| the sign-in page shows | pass |  |
| open | FAIL | screen 1080x2636, app (0, 0, 1080, 2636), black edges: none, player state 0 |
| closed-outside-screen | FAIL | screen 948x1048, app (0, 0, 948, 1048), black edges: none, player state 0 |
| open-again | FAIL | screen 1080x2636, app (0, 0, 1080, 2636), black edges: none, player state 0 |
| on-its-side | FAIL | screen 2636x1080, app (0, 0, 2636, 1080), black edges: none, player state 0 |
| opens without a connection | pass |  |
| never crashed | pass |  |
