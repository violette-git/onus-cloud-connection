# Off screen play check, run 4 (b4eaebb7d955bc2aeac2f48c1034ebe4007ffcc2)

## asleep: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Screen off, the phone asleep | pass | 360 s away, at 45 of 160 s, 0.3 s lost, box 3, service true |
| Pause on the lock screen | pass | box 2 |
| Play on the lock screen | FAIL | box 3 |
| Back in ONUS it plays on | FAIL |  |

- Success
- Install command complete in 3315 ms
- asleep: IDLE

## away: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Home, another app in front | pass | 360 s away, at 44 of 160 s, 0.4 s lost, box 3, service true |
| The notification is there | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 1870 ms

## end: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Song 2 without a file starts | pass | 160 s long |
| At the end the phone and the player agree | pass | player true, box 3 |
| Song 9 without a file starts | pass | 181 s long |
| ONUS swiped away: the song stops, nothing left | pass | sounded before true, after false, service false, box 0 |
| ONUS opens again | pass |  |

- Success
- Install command complete in 1965 ms
- waiting 25 s for the end of a 0 s song
- at its end, off the screen: it started over and is at 21 s, box 3
- task 8 removed

## file: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| A song with a file, not saved on the phone, starts | pass |  |
| Home, another app in front | pass | 360 s away, silent at 0 of 18 looks, from song 0 at 0 s to song 0 at 300 s, phone 3 |
| Screen off, the phone asleep | FAIL | 361 s away, silent at 18 of 18 looks, from song 0 at 361 s to song 0 at 365 s, phone 1 |

- Success
- Install command complete in 2945 ms

## asleep: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Screen off, the phone asleep | pass | 360 s away, at 44 of 160 s, 0.4 s lost, box 3, service true |
| Pause on the lock screen | pass | box 2 |
| Play on the lock screen | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 1791 ms
- asleep: IDLE

## away: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Home, another app in front | pass | 360 s away, at 44 of 160 s, 0.3 s lost, box 3, service true |
| The notification is there | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 3764 ms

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
- Install command complete in 1017 ms
- waiting 108 s for the end of a 87 s song
- at its end, off the screen: it started over and is at 25 s, box 3
- task 7 removed

## file: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| A song with a file, not saved on the phone, starts | pass |  |
| Home, another app in front | pass | 361 s away, silent at 0 of 18 looks, from song 0 at 0 s to song 0 at 300 s, phone 3 |
| Screen off, the phone asleep | FAIL | 361 s away, silent at 18 of 18 looks, from song 0 at 361 s to song 0 at 365 s, phone 1 |

- Success
- Install command complete in 4178 ms

## hands: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Pause from outside | pass | box 2 |
| It stays paused | pass | box 2, service true |
| Play from outside, from the same place | pass | paused at 19.4, now 22.4 |
| Headphones out: it pauses | pass | box 2 |
| and plays again when asked | pass |  |
| A call: quiet during it, on again after | pass | ringing false, talking false, after true, box 3, service true |
| Another app speaks for a moment: on again after | pass | during false, after true, box 2 |
| Paused outside, played again in the box | FAIL | box 3 |
| Paused in the box: the phone hears of it | FAIL | box 3 |
| Played in the box: the phone hears of it | FAIL | box 3 |
| Another app's music: ONUS gives way and lets go | pass | box 2, service false |
| Back in ONUS, play in the box works | pass | box 3, service true |
| Stop from outside: silent, box closed, nothing left | pass | boxes 0, box 0, service false, sounds false |
| Song 2 without a file starts | pass | 87 s long |
| The next song plays on too | pass |  |
| A song with a file takes over | pass | file 3, box 0 |

- Success
- Install command complete in 3046 ms

## asleep: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Screen off, the phone asleep | pass | 360 s away, at 43 of 160 s, 0.4 s lost, box 3, service true |
| Pause on the lock screen | pass | box 2 |
| Play on the lock screen | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 4338 ms
- asleep: IDLE

## away: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Home, another app in front | pass | 360 s away, at 44 of 160 s, 0.3 s lost, box 3, service true |
| The notification is there | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 4553 ms

## end: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Song 2 without a file starts | pass | 160 s long |
| At the end the phone and the player agree | pass | player true, box 3 |
| Song 9 without a file starts | pass | 181 s long |
| ONUS swiped away: the song stops, nothing left | pass | sounded before true, after false, service false, box 0 |
| ONUS opens again | pass |  |

- Success
- Install command complete in 2785 ms
- waiting 25 s for the end of a 0 s song
- at its end, off the screen: it started over and is at 23 s, box 3
- task 9 removed

## file: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| A song with a file, not saved on the phone, starts | pass |  |
| Home, another app in front | FAIL | 361 s away, silent at 0 of 18 looks, from song 0 at 0 s to song 0 at 60 s, phone 3 |
| Screen off, the phone asleep | FAIL | 361 s away, silent at 18 of 18 looks, from song 0 at 360 s to song 0 at 365 s, phone 1 |

- Success
- Install command complete in 3060 ms

## hands: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Pause from outside | pass | box 2 |
| It stays paused | pass | box 2, service true |
| Play from outside, from the same place | pass | paused at 19.0, now 21.7 |
| Headphones out: it pauses | pass | box 2 |
| and plays again when asked | pass |  |
| A call: quiet during it, on again after | pass | ringing false, talking false, after true, box 3, service true |
| Another app speaks for a moment: on again after | pass | during false, after true, box 3 |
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
- Install command complete in 2852 ms
