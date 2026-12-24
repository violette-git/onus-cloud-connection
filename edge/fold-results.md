## sizes: sdk_gphone64_x86_64, Android 16, web view 134.0.6998.135

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|---|
| phone | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 0 0 | 0 0 1080 2400 | pass | pass (at 11 s) | pass (1080x2400) | pass |
| phone-on-its-side | 914 x 411 at 2.625 | side, side | none  | 0 0 0 49 | 0 0 2400 1080 | pass | pass (at 18 s, -1 ms lost) | pass (2400x1080) | pass |
| flip-outside | 474 x 524 at 2 | mini, bottom | none  | 28 0 0 0 | 0 0 948 1048 | pass | pass (at 24 s, 138 ms lost) | pass (948x1048) | pass |
| flip-outside-turned | 524 x 474 at 2 | mini, bottom | none  | 0 0 0 28 | 0 0 1048 948 | pass | pass (at 30 s, 5 ms lost) | pass (1048x948) | pass |
| iphone-duo-closed | 466 x 678 at 2 | phone, bottom | none  | 36 0 0 0 | 0 0 932 1356 | pass | pass (at 36 s, -8 ms lost) | pass (932x1356) | pass |
| iphone-duo-open | 669 x 951 at 2 | wide, bottom | none  | 51 0 0 0 | 0 0 1338 1902 | pass | pass (at 42 s, 5 ms lost) | pass (1338x1902) | pass |
| iphone-duo-open-turned | 951 x 669 at 2 | wide, side | none  | 0 0 0 51 | 0 0 1902 1338 | pass | pass (at 49 s, 1 ms lost) | pass (1902x1338) | pass |
| fold7-open | 656 x 728 at 2 | wide, bottom | none  | 39 0 0 0 | 0 0 1312 1456 | pass | pass (at 55 s, 36 ms lost) | pass (1312x1456) | pass |
| phone-again | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 0 0 | 0 0 1080 2400 | pass | pass (at 61 s, 17 ms lost) | pass (1080x2400) | pass |
| phone-larger-text | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 0 0 | 0 0 1080 2400 | pass | pass (at 68 s, 186 ms lost) | pass (1080x2400) | pass |
| phone-normal-text | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 0 0 | 0 0 1080 2400 | pass | pass (at 75 s, 141 ms lost) | pass (1080x2400) | pass |
| camera-hole-on-the-side | 914 x 411 at 2.625 | side, side | none  | 0 0 0 0 | 0 0 2400 1080 | FAIL | FAIL | pass (2400x1080) | pass |

Notes:

- what this phone can be: Supported states: [   DeviceState{identifier=0, name='DEFAULT', app_accessible=true, cancel_when_requester_not_on_top=false}, ] 
- width of the same words: 288 px with larger text, 221 px after
- FAIL: camera-hole-on-the-side: the page was loaded again
- FAIL: camera-hole-on-the-side: the song lost 1167 ms
