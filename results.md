# Off screen play check, run 8 (ee8c1830fa1e20537327ea9a3df4dbfef86e928a)

## asleep: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Screen off, the phone asleep | pass | 360 s away, at 44 of 160 s, 0.1 s lost, box 3, service true |
| Pause on the lock screen | pass | box 2 |
| Play on the lock screen | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 2780 ms
- asleep: IDLE

## away: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Home, another app in front | pass | 360 s away, at 44 of 160 s, 0.2 s lost, box 3, service true |
| The notification is there | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 1266 ms
- pressed Wait on another app's box

## end: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Song 2 without a file starts | FAIL |  |
| Song 3 without a file starts | pass | 161 s long |
| Song 4 without a file starts | pass | 257 s long |
| Song 5 without a file starts | pass | 97 s long |
| At the end the phone and the player agree | pass | player true, box 3 |
| Song 9 without a file starts | pass | 181 s long |
| ONUS swiped away: the song stops, nothing left | pass | sounded before true, after false, service false, box 0 |
| ONUS opens again | pass |  |

- Success
- Install command complete in 1591 ms
- waiting 118 s for the end of a 97 s song
- at its end, off the screen: it started over and is at 25 s, box 3
- task 8 removed

## file: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| A song with a file, not saved on the phone, starts | pass |  |
| Home, another app in front | pass | 313 s away, silent at 0 of 15 looks, from song 0 of 1 at 0 s to song 0 at 310 s, phone 3 |
| Screen off, the phone asleep | FAIL | 313 s away, silent at 13 of 15 looks, from song 0 of 1 at 0 s to song 0 at 365 s, phone 1 |

- Success
- Install command complete in 3793 ms

## hands: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Pause from outside | pass | box 2 |
| It stays paused | pass | box 2, service true |
| Play from outside, from the same place | pass | paused at 19.3, now 22.2 |
| Headphones out: it pauses | pass | box 2 |
| and plays again when asked | FAIL |  |
| A call: quiet during it, on again after | FAIL | ringing false, talking false, after false, box 2, service true |
| Another app speaks for a moment: on again after | FAIL | during false, after false, box 2 |
| Paused during another app's chirp, played again after | FAIL | paused true, after false, box 2 |
| Paused outside, played again in the box | pass | box 3 |
| Paused in the box: the phone hears of it | FAIL | box 3 |
| Played in the box: the phone hears of it | pass | box 3 |
| Another app's music: ONUS gives way and lets go | pass | box 2, service false |
| Back in ONUS, play in the box works | pass | box 3, service true |
| Stop from outside: silent, box closed, nothing left | pass | boxes 0, box 0, service false, sounds false |
| Song 2 without a file starts | pass | 87 s long |
| The next song plays on too | pass |  |
| A song with a file takes over | pass | file 3, box 0 |

- Success
- Install command complete in 2575 ms
