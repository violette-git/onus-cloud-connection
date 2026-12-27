# Off screen play check, run 6 (f83adab2184c0e1ca2aa4593dec2c5af1e9badfc)

## asleep: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Screen off, the phone asleep | FAIL | 368 s away, no answer from the page, box 0, service false, silent at 20 s |
| Back in ONUS it plays on | FAIL |  |

- Success
- Install command complete in 1644 ms
- asleep: IDLE

## away: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Home, another app in front | FAIL | 368 s away, no answer from the page, box 0, service false, silent at 40 s |
| The notification is there | FAIL | box 0 |
| Back in ONUS it plays on | FAIL |  |

- Success
- Install command complete in 2091 ms

## end: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Song 2 without a file starts | FAIL |  |
| the check itself | FAIL | TypeError: Cannot read properties of null (reading 'd') |

- Success
- Install command complete in 1400 ms

## file: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| A song with a file, not saved on the phone, starts | FAIL |  |
| Home, another app in front | FAIL | 373 s away, silent at 18 of 18 looks, from song undefined of undefined at 0 s to song undefined at 0 s, phone 0 |
| Screen off, the phone asleep | FAIL | 373 s away, silent at 18 of 18 looks, from song undefined of undefined at 0 s to song undefined at 0 s, phone 0 |

- Success
- Install command complete in 1281 ms
- pressed Wait on another app's box

## hands: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Pause from outside | pass | box 2 |
| It stays paused | pass | box 2, service true |
| Play from outside, from the same place | pass | paused at 19.5, now 22.2 |
| Headphones out: it pauses | pass | box 2 |
| and plays again when asked | pass |  |
| A call: quiet during it, on again after | pass | ringing false, talking false, after true, box 3, service true |
| Another app speaks for a moment: on again after | pass | during false, after true, box 3 |
| Paused during another app's chirp, played again after | pass | paused true, after true, box 3 |
| Paused outside, played again in the box | pass | box 3 |
| Paused in the box: the phone hears of it | pass | box 2 |
| Played in the box: the phone hears of it | pass | box 3 |
| Another app's music: ONUS gives way and lets go | pass | box 2, service false |
| Back in ONUS, play in the box works | pass | box 3, service true |
| Stop from outside: silent, box closed, nothing left | pass | boxes 0, box 0, service false, sounds false |
| Song 2 without a file starts | pass | 87 s long |
| The next song plays on too | pass |  |
| A song with a file takes over | pass | file 3, box 0 |

- Success
- Install command complete in 1858 ms

## asleep: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Screen off, the phone asleep | pass | 360 s away, at 44 of 160 s, 0.1 s lost, box 3, service true |
| Pause on the lock screen | pass | box 2 |
| Play on the lock screen | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 2303 ms
- asleep: IDLE

## away: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Home, another app in front | pass | 360 s away, at 45 of 160 s, 0.4 s lost, box 3, service true |
| The notification is there | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 3795 ms

## end: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Song 2 without a file starts | pass | 87 s long |
| At the end the phone and the player agree | pass | player true, box 3 |
| Song 9 without a file starts | pass | 181 s long |
| ONUS swiped away: the song stops, nothing left | pass | sounded before true, after false, service false, box 0 |
| ONUS opens again | pass |  |

- Success
- Install command complete in 3763 ms
- waiting 108 s for the end of a 87 s song
- at its end, off the screen: it started over and is at 25 s, box 3
- task 8 removed

## file: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| A song with a file, not saved on the phone, starts | pass |  |
| Home, another app in front | pass | 372 s away, silent at 0 of 18 looks, from song 0 of 1 at 0 s to song 0 at 365 s, phone 3 |
| Screen off, the phone asleep | FAIL | 373 s away, silent at 18 of 18 looks, from song 0 of 1 at 365 s to song 0 at 365 s, phone 1 |

- Success
- Install command complete in 2519 ms

## hands: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Pause from outside | pass | box 2 |
| It stays paused | pass | box 2, service true |
| Play from outside, from the same place | pass | paused at 19.0, now 21.9 |
| Headphones out: it pauses | pass | box 2 |
| and plays again when asked | pass |  |
| A call: quiet during it, on again after | pass | ringing false, talking false, after true, box 3, service true |
| Another app speaks for a moment: on again after | pass | during false, after true, box 3 |
| Paused during another app's chirp, played again after | pass | paused true, after true, box 3 |
| Paused outside, played again in the box | pass | box 3 |
| Paused in the box: the phone hears of it | pass | box 2 |
| Played in the box: the phone hears of it | pass | box 3 |
| Another app's music: ONUS gives way and lets go | pass | box 2, service false |
| Back in ONUS, play in the box works | pass | box 3, service true |
| Stop from outside: silent, box closed, nothing left | pass | boxes 0, box 0, service false, sounds false |
| Song 2 without a file starts | pass | 87 s long |
| The next song plays on too | pass |  |
| A song with a file takes over | pass | file 3, box 0 |

- Success
- Install command complete in 4256 ms

## long: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Screen off, the phone asleep | pass | 2400 s away, at 157 of 160 s, 1.6 s lost, box 3, service true |
| Pause on the lock screen | pass | box 2 |
| Play on the lock screen | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 4689 ms
- asleep: IDLE

## asleep: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Screen off, the phone asleep | pass | 360 s away, at 44 of 160 s, 0.8 s lost, box 3, service true |
| Pause on the lock screen | pass | box 2 |
| Play on the lock screen | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 3473 ms
- asleep: IDLE

## away: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Home, another app in front | pass | 360 s away, at 44 of 160 s, 0.7 s lost, box 3, service true |
| The notification is there | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 1589 ms

## end: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Song 2 without a file starts | pass | 87 s long |
| At the end the phone and the player agree | pass | player true, box 3 |
| Song 9 without a file starts | pass | 181 s long |
| ONUS swiped away: the song stops, nothing left | pass | sounded before true, after false, service false, box 0 |
| ONUS opens again | pass |  |

- Success
- Install command complete in 4422 ms
- waiting 108 s for the end of a 87 s song
- at its end, off the screen: it started over and is at 25 s, box 3
- task 9 removed

## file: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| A song with a file, not saved on the phone, starts | pass |  |
| Home, another app in front | pass | 373 s away, silent at 0 of 18 looks, from song 0 of 17 at 0 s to song 2 at 100 s, phone 3 |
| Screen off, the phone asleep | pass | 373 s away, silent at 0 of 18 looks, from song 2 of 17 at 100 s to song 3 at 110 s, phone 3 |

- Success
- Install command complete in 2735 ms

## hands: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | FAIL |  |
| Pause from outside | pass | box 2 |
| It stays paused | pass | box 2, service true |
| Play from outside, from the same place | FAIL | paused at 0.0, now 0.0 |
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
- Install command complete in 2574 ms
