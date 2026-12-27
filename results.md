# Off screen play check, run 19 (985513f59037a147bf86c0bb88539a86ab8241d7)

## asleep: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Screen off, the phone asleep | pass | 360 s away, at 43 of 160 s, 0.2 s lost, box 3, service true |
| Pause on the lock screen | pass | box 2 |
| Play on the lock screen | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 4902 ms
- asleep: IDLE

## away: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Home, another app in front | pass | 360 s away, at 44 of 160 s, 0.3 s lost, box 3, service true |
| The notification is there | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 1768 ms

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
- Install command complete in 2370 ms
- waiting 108 s for the end of a 87 s song
- at its end, off the screen: it started over and is at 25 s, box 3
- task 8 removed

## file: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| A song with a file, not saved on the phone, starts | pass | 50 songs in line |
| Home, another app in front | pass | 313 s away, silent at 0 of 15 looks, from song 0 of 50 at 0 s to song 1 at 160 s, phone 3 |
| Screen off, the phone asleep | pass | 313 s away, silent at 0 of 15 looks, from song 1 of 50 at 160 s to song 2 at 210 s, phone 3 |

- Success
- Install command complete in 808 ms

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
- Install command complete in 2006 ms

## hurry: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Home right after the tap | pass | sounded before leaving false, after 120 s playing true at 113 s, box 3, service true |
| Screen off right after the tap | pass | sounded before leaving false, after 120 s playing true at 29 s, box 3, service true |

- Success
- Install command complete in 1169 ms

## starts: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Thirty taps, thirty songs | pass | 30 of 30 started, after 6.2, 4.6, 4.0, 5.6, 4.6, 4.3, 4.5, 5.5, 4.8, 3.4, 4.4, 3.6, 3.8, 4.8, 3.5, 4.3, 3.9, 4.1, 4.3, 4.2, 3.6, 3.8, 4.2, 3.8, 4.2, 4.2, 3.9, 3.8, 4.1, 4.3 s |

- Success
- Install command complete in 1691 ms

## asleep: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Screen off, the phone asleep | pass | 360 s away, at 43 of 160 s, 0.4 s lost, box 3, service true |
| Pause on the lock screen | pass | box 2 |
| Play on the lock screen | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 3619 ms
- asleep: IDLE

## away: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Home, another app in front | pass | 360 s away, at 44 of 160 s, 0.4 s lost, box 3, service true |
| The notification is there | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 2832 ms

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
- Install command complete in 2233 ms
- waiting 108 s for the end of a 87 s song
- at its end, off the screen: it started over and is at 25 s, box 3
- task 8 removed

## file: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| A song with a file, not saved on the phone, starts | pass | 50 songs in line |
| Home, another app in front | pass | 312 s away, silent at 0 of 15 looks, from song 0 of 50 at 0 s to song 1 at 160 s, phone 3 |
| Screen off, the phone asleep | pass | 313 s away, silent at 0 of 15 looks, from song 1 of 50 at 160 s to song 2 at 210 s, phone 3 |

- Success
- Install command complete in 1650 ms

## hands: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Pause from outside | pass | box 2 |
| It stays paused | pass | box 2, service true |
| Play from outside, from the same place | pass | paused at 18.2, now 21.1 |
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
- Install command complete in 5394 ms

## hurry: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| Home right after the tap | FAIL | sounded before leaving false, after 120 s playing undefined at undefined s, box 0, service false |
| Screen off right after the tap | pass | sounded before leaving false, after 120 s playing true at 27 s, box 3, service true |

- Success
- Install command complete in 2916 ms
- could not tap document.querySelector('.oa-docks button')

## long: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Screen off, the phone asleep | pass | 2400 s away, at 157 of 160 s, 1.7 s lost, box 3, service true |
| Pause on the lock screen | pass | box 2 |
| Play on the lock screen | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 2548 ms
- asleep: IDLE

## starts: Android 16, web view 133.0.6943.137

| Check | Result | Seen |
|---|---|---|
| Thirty taps, thirty songs | pass | 30 of 30 started, after 5.2, 4.0, 4.5, 5.0, 4.0, 3.5, 3.2, 2.9, 3.2, 2.8, 2.8, 3.2, 2.9, 2.9, 3.0, 2.7, 2.8, 3.4, 2.9, 2.8, 3.1, 2.8, 2.6, 2.8, 3.0, 2.9, 2.5, 3.2, 3.0, 2.9 s |

- Success
- Install command complete in 2640 ms

## asleep: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Screen off, the phone asleep | pass | 360 s away, at 43 of 160 s, 0.6 s lost, box 3, service true |
| Pause on the lock screen | pass | box 2 |
| Play on the lock screen | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 3480 ms
- asleep: IDLE

## away: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Home, another app in front | pass | 360 s away, at 44 of 160 s, 0.3 s lost, box 3, service true |
| The notification is there | pass | box 3 |
| Back in ONUS it plays on | pass |  |

- Success
- Install command complete in 1295 ms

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
- Install command complete in 4042 ms
- waiting 107 s for the end of a 87 s song
- at its end, off the screen: it started over and is at 25 s, box 3
- task 8 removed

## file: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| A song with a file, not saved on the phone, starts | pass | 50 songs in line |
| Home, another app in front | pass | 313 s away, silent at 0 of 15 looks, from song 0 of 50 at 0 s to song 1 at 160 s, phone 3 |
| Screen off, the phone asleep | pass | 313 s away, silent at 0 of 15 looks, from song 1 of 50 at 160 s to song 2 at 210 s, phone 3 |

- Success
- Install command complete in 6993 ms

## hands: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| Song 1 without a file starts | pass | 160 s long |
| Pause from outside | pass | box 2 |
| It stays paused | pass | box 2, service true |
| Play from outside, from the same place | pass | paused at 19.1, now 21.9 |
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
- Install command complete in 6075 ms

## hurry: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| Home right after the tap | pass | sounded before leaving false, after 120 s playing true at 109 s, box 3, service true |
| Screen off right after the tap | FAIL | sounded before leaving false, after 120 s playing false at 0 s, box 2, service true |

- Success
- Install command complete in 6549 ms

## starts: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| Thirty taps, thirty songs | pass | 30 of 30 started, after 9.2, 4.9, 5.7, 5.1, 4.7, 6.3, 5.1, 3.8, 3.5, 3.6, 3.0, 3.9, 3.1, 3.8, 3.3, 3.8, 3.7, 3.6, 3.9, 3.3, 3.4, 3.5, 3.9, 3.6, 3.5, 2.9, 3.8, 2.9, 3.5, 3.0 s |

- Success
- Install command complete in 5608 ms
