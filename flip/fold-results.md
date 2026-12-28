## flip: sdk_gphone64_x86_64, Android 14, web view 113.0.5672.136

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|---|
| open | 360 x 831 at 3 | phone, bottom | flat-horizontal 0px 415.33px 360px 0px | 0 0 0 0 | 0 72 1080 2564 | pass | pass (at 18 s) | pass (1080x2636) | pass |
| half-folded | 360 x 831 at 3 | phone, bottom | half-horizontal 0px 415.33px 360px 0px | 0 0 0 0 | 0 72 1080 2564 | pass | pass (at 26 s, 10 ms lost) | pass (1080x2636) | pass |
| half-on-its-side | 879 x 312 at 3 | side, side | half-vertical 439.33px 0px 0px 312px | 0 0 0 0 | 0 72 2636 1008 | pass | pass (at 35 s, 248 ms lost) | pass (2636x1080) | pass |
| closed-outside-screen | 474 x 476 at 2 | mini, bottom | none  | 0 0 0 0 | 0 48 948 1000 | pass | pass (at 45 s, 203 ms lost) | pass (948x1048) | pass |
| open-again | 360 x 831 at 3 | phone, bottom | flat-horizontal 0px 415.33px 360px 0px | 0 0 0 0 | 0 72 1080 2564 | pass | pass (at 56 s, 114 ms lost) | pass (1080x2636) | pass |
| on-its-side | 879 x 312 at 3 | side, side | flat-vertical 439.33px 0px 0px 312px | 0 0 0 0 | 0 72 2636 1008 | pass | pass (at 64 s, 170 ms lost) | pass (2636x1080) | pass |

Notes:

- with nothing happening for 8 s the song lost 49 ms
- closed-outside-screen: still black after 4 s, looked again until 7 s: none
- the player never stopped or waited, from the first step to the last
