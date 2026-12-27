# Off screen play check, run 23 (7d144b666c06b1d25dc24d0defb1b72132d43aa1)

## asleep: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | FAIL |  |
| Screen off, the phone asleep | FAIL | 360 s away, at 0 of 0 s, NaN s lost, box 2, service false, silent at 20 s |
| Back in ONUS it plays on | FAIL |  |

- Success
- Install command complete in 3441 ms
- pressed Wait on another app's box
- asleep: IDLE

## away: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Home, another app in front | pass | 360 s away, at 43 of 160 s, 0.5 s lost, box 3, service true |
| The notification is there | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 412 ms
- pressed Wait on another app's box

## end: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Song 2 without a file starts | pass | 87 s long |
| At the end the phone and the player agree | pass | player true, box 3 |
| Song 9 without a file starts | pass | 181 s long |
| ONUS swiped away: the song stops, nothing left | pass | sounded before true, after false, service false, box 0 |
| ONUS opens again | pass |  |

- Success
- Install command complete in 1721 ms
- waiting 108 s for the end of a 87 s song
- at its end, off the screen: it started over and is at 25 s, box 3
- task 8 removed

## file: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| A song with a file, not saved on the phone, starts | pass | 4 songs in line |
| Home, another app in front | pass | 312 s away, silent at 0 of 15 looks, from song 0 of 4 at 0 s to song 1 at 110 s, phone 3 |
| Screen off, the phone asleep | pass | 313 s away, silent at 0 of 15 looks, from song 1 of 4 at 110 s to song 2 at 120 s, phone 3 |

- Success
- Install command complete in 1027 ms
- pressed Wait on another app's box

## hands: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Pause from outside | pass | box 2 |
| It stays paused | pass | box 2, service true |
| Play from outside, from the same place | pass | paused at 18.8, now 21.7 |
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
- Install command complete in 2352 ms

## hurry: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Home right after the tap | pass | sounded before leaving false, after 120 s playing true at 110 s, box 3, service true |
| Screen off right after the tap | pass | sounded before leaving false, after 120 s playing true at 28 s, box 3, service true |
| Screen off right after the tap, again | pass | sounded before leaving false, after 120 s playing true at 114 s, box 3, service true |

- Success
- Install command complete in 927 ms
- pressed Wait on another app's box

## starts: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Thirty taps, thirty songs | pass | 30 of 30 started, after 5.4, 4.5, 5.9, 6.2, 5.8, 5.6, 5.9, 4.6, 4.7, 4.4, 5.8, 4.1, 3.8, 5.4, 4.7, 4.9, 4.7, 4.0, 4.5, 5.0, 3.8, 4.1, 4.8, 3.7, 4.4, 4.1, 4.3, 3.3, 4.6, 4.2 s |

- Success
- Install command complete in 2082 ms

## asleep: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Screen off, the phone asleep | pass | 360 s away, at 43 of 160 s, 0.9 s lost, box 3, service true |
| Pause on the lock screen | pass | box 2 |
| Play on the lock screen | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 1106 ms
- asleep: IDLE

## away: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | FAIL |  |
| Home, another app in front | FAIL | 360 s away, no answer from the page, box 0, service false, silent at 20 s |
| The notification is there | FAIL | box 0 |
| Back in ONUS it plays on | FAIL |  |

- Success
- Install command complete in 2635 ms
- finger 1 missed song 1
- finger 2 missed song 1
- finger 3 missed song 1
- finger 4 missed song 1

## end: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | FAIL |  |
| the check itself | FAIL | TypeError: Cannot read properties of null (reading 'd') |

- Success
- Install command complete in 1632 ms
- finger 1 missed song 1
- finger 2 missed song 1
- finger 3 missed song 1
- finger 4 missed song 1

## file: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| A song with a file, not saved on the phone, starts | pass | 50 songs in line |
| Home, another app in front | pass | 313 s away, silent at 0 of 15 looks, from song 0 of 50 at 0 s to song 1 at 160 s, phone 3 |
| Screen off, the phone asleep | pass | 313 s away, silent at 0 of 15 looks, from song 1 of 50 at 160 s to song 2 at 210 s, phone 3 |

- Success
- Install command complete in 3402 ms

## hands: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Pause from outside | pass | box 2 |
| It stays paused | pass | box 2, service true |
| Play from outside, from the same place | pass | paused at 19.3, now 22.1 |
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
- Install command complete in 4466 ms

## hurry: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| Home right after the tap | pass | sounded before leaving false, after 120 s playing true at 109 s, box 3, service true |
| Screen off right after the tap | pass | sounded before leaving false, after 120 s playing true at 28 s, box 3, service true |
| Screen off right after the tap, again | pass | sounded before leaving false, after 120 s playing true at 116 s, box 3, service true |

- Success
- Install command complete in 2600 ms

## long: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | FAIL |  |
| Screen off, the phone asleep | FAIL | 2400 s away, no answer from the page, box 0, service false, silent at 20 s |
| Back in ONUS it plays on | FAIL |  |

- Success
- Install command complete in 2590 ms
- finger 1 missed song 1
- finger 2 missed song 1
- finger 3 missed song 1
- finger 4 missed song 1
- asleep: IDLE

## starts: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| Thirty taps, thirty songs | pass | 30 of 30 started, after 6.1, 4.7, 4.0, 3.6, 4.0, 3.6, 3.2, 3.3, 2.6, 3.3, 3.6, 3.6, 3.0, 2.5, 2.9, 3.1, 3.1, 2.3, 2.9, 2.6, 2.9, 3.2, 3.1, 2.6, 2.5, 3.0, 3.1, 2.7, 2.4, 2.8 s |

- Success
- Install command complete in 2677 ms

## asleep: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Screen off, the phone asleep | pass | 360 s away, at 44 of 160 s, 0.3 s lost, box 3, service true |
| Pause on the lock screen | pass | box 2 |
| Play on the lock screen | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 1688 ms
- asleep: IDLE

## away: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Home, another app in front | pass | 360 s away, at 44 of 160 s, 0.3 s lost, box 3, service true |
| The notification is there | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 3000 ms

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
- Install command complete in 2705 ms
- waiting 108 s for the end of a 87 s song
- at its end, off the screen: it started over and is at 25 s, box 3
- task 8 removed

## file: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| A song with a file, not saved on the phone, starts | pass | 51 songs in line |
| Home, another app in front | pass | 313 s away, silent at 0 of 15 looks, from song 0 of 51 at 0 s to song 1 at 165 s, phone 3 |
| Screen off, the phone asleep | pass | 313 s away, silent at 0 of 15 looks, from song 1 of 51 at 165 s to song 2 at 210 s, phone 3 |

- Success
- Install command complete in 1954 ms

## hands: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | FAIL |  |
| Pause from outside | FAIL | box 0 |
| It stays paused | FAIL | box 0, service false |
| Play from outside, from the same place | FAIL | paused at undefined, now undefined |
| Headphones out: it pauses | FAIL | box 0 |
| and plays again when asked | FAIL |  |
| A call: quiet during it, on again after | FAIL | ringing undefined, talking undefined, after undefined, box 0, service false |
| Another app speaks for a moment: on again after | FAIL | during undefined, after undefined, box 0 |
| Paused during another app's chirp, played again after | FAIL | paused false, after undefined, box 0 |
| the check itself | FAIL | TypeError: Cannot read properties of undefined (reading '0') |

- Success
- Install command complete in 2782 ms
- finger 1 missed song 1
- finger 2 missed song 1
- finger 3 missed song 1
- finger 4 missed song 1

## hurry: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| Home right after the tap | pass | sounded before leaving false, after 120 s playing true at 113 s, box 3, service true |
| Screen off right after the tap | pass | sounded before leaving false, after 120 s playing true at 29 s, box 3, service true |
| Screen off right after the tap, again | pass | sounded before leaving false, after 120 s playing true at 116 s, box 3, service true |

- Success
- Install command complete in 1891 ms

## starts: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| Thirty taps, thirty songs | pass | 30 of 30 started, after 7.9, 4.8, 4.6, 5.5, 6.8, 4.4, 5.6, 5.1, 3.5, 3.0, 4.3, 4.2, 3.9, 3.8, 3.1, 3.9, 3.0, 4.1, 4.0, 3.6, 3.6, 3.2, 4.1, 3.3, 3.4, 8.9, 3.6, 3.9, 3.3, 3.2 s |

- Success
- Install command complete in 3096 ms
