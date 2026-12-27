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
