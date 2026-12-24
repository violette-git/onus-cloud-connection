## sizes: sdk_gphone64_x86_64, Android 16, web view 134.0.6998.135

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|---|
| phone | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 0 0 | 0 0 1080 2400 | pass | pass (at 21 s) | pass (1080x2400) | pass |
| phone-on-its-side | 914 x 411 at 2.625 | side, side | none  | 0 0 0 49 | 0 0 2400 1080 | pass | pass (at 32 s, 197 ms lost) | pass (2400x1080) | pass |
| flip-outside | 474 x 524 at 2 | mini, bottom | none  | 28 0 0 0 | 0 0 948 1048 | pass | pass (at 40 s, -11 ms lost) | pass (948x1048) | pass |
| flip-outside-turned | 524 x 474 at 2 | mini, bottom | none  | 0 0 0 28 | 0 0 1048 948 | pass | pass (at 47 s, 40 ms lost) | pass (1048x948) | pass |
| iphone-duo-closed | 466 x 678 at 2 | phone, bottom | none  | 36 0 0 0 | 0 0 932 1356 | pass | pass (at 53 s, 121 ms lost) | pass (932x1356) | pass |
| iphone-duo-open | 669 x 951 at 2 | wide, bottom | none  | 51 0 0 0 | 0 0 1338 1902 | pass | pass (at 63 s, 301 ms lost) | pass (1338x1902) | pass |
| iphone-duo-open-turned | 951 x 669 at 2 | wide, side | none  | 0 0 0 51 | 0 0 1902 1338 | pass | pass (at 71 s, 62 ms lost) | pass (1902x1338) | pass |
| fold7-open | 656 x 728 at 2 | wide, bottom | none  | 39 0 0 0 | 0 0 1312 1456 | pass | pass (at 80 s, 15 ms lost) | pass (1312x1456) | pass |
| phone-again | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 0 0 | 0 0 1080 2400 | pass | pass (at 93 s, 189 ms lost) | pass (1080x2400) | pass |
| phone-larger-text | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 0 0 | 0 0 1080 2400 | pass | pass (at 104 s, -6 ms lost) | pass (1080x2400) | pass |
| phone-normal-text | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 0 0 | 0 0 1080 2400 | pass | pass (at 111 s, 4 ms lost) | pass (1080x2400) | pass |

Notes:

- what this phone can be: Supported states: [   DeviceState{identifier=0, name='DEFAULT', app_accessible=true, cancel_when_requester_not_on_top=false}, ] 
- with nothing happening for 8 s the song lost 211 ms
- width of the same words: 288 px with larger text, 221 px after
- the player never stopped or waited, from the first step to the last
