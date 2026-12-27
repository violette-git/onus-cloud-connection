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
