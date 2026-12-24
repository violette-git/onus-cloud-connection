# Fold check, run 4 (c0785944aefb10920958ec09110a87b7806e835a)

## book: sdk_gphone64_x86_64, Android 14, web view 113.0.5672.136

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|---|
| open | 842 x 613 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 11 s) | pass (2208x1840) | pass |
| half-folded | 842 x 613 at 2.625 | wide, side | half-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 24 s, 0 ms lost) | pass (2208x1840) | pass |
| open-again | 842 x 613 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 35 s, 17 ms lost) | pass (2208x1840) | pass |
| closed | 412 x 732 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 110 1080 2029 | pass | pass (at 45 s, 229 ms lost) | pass (1080x2092) | pass |
| closed-on-its-side | 756 x 360 at 2.625 | side, side | none  | 0 0 0 0 | 110 74 2092 1017 | pass | pass (at 53 s, 334 ms lost) | pass (2092x1080) | pass |
| opened-while-playing | 842 x 613 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 62 s, 61 ms lost) | FAIL (2208x1840) | pass |
| open-turned | 701 x 753 at 2.625 | wide, bottom | flat-horizontal 0px 392.38px 700.95px 0px | 0 0 0 0 | 0 74 1840 2050 | pass | pass (at 69 s, 157 ms lost) | pass (1840x2208) | not checked |
| half-turned | 701 x 753 at 2.625 | wide, bottom | half-horizontal 0px 392.38px 700.95px 0px | 0 0 0 0 | 0 74 1840 2050 | pass | pass (at 80 s, 121 ms lost) | pass (1840x2208) | not checked |
| two-folds | 842 x 613 at 2.625 | wide, side | half-vertical 560.76px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 90 s, 7 ms lost) | pass (2208x1840) | pass |

Notes:

- what this phone can be: Supported states: [   DeviceState{identifier=0, name='CLOSED', app_accessible=true, cancel_when_requester_not_on_top=false},   DeviceState{identifier=1, name='HALF_OPENED', app_accessible=true, cancel_when_requester_not_on_top=false},   DeviceState{identifier=2, name='OPENED', app_accessible=true, cancel_when_requester_not_on_top=false},   DeviceState{identifier=3, name='REAR_DISPLAY_MODE', app_accessible=true, cancel_when_requester_not_on_top=false}, ] 
- folded with the emulator's hinge: posture 2 gave HALF_OPENED
- folded with the emulator's hinge: unfold gave OPENED
- folded with the emulator's hinge: fold gave CLOSED
- folded with the emulator's hinge: unfold gave OPENED
- FAIL: opened-while-playing: plain black on: left,right,top {'left': 0.92, 'right': 0.92, 'top': 1.0, 'bottom': 0.0}
- folded with the emulator's hinge: posture 2 gave HALF_OPENED
- folded with the emulator's hinge: unfold gave OPENED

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

## flip: sdk_gphone64_x86_64, Android 14, web view 113.0.5672.136

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|---|
| open | 360 x 831 at 3 | phone, bottom | flat-horizontal 0px 415.33px 360px 0px | 0 0 0 0 | 0 72 1080 2564 | pass | pass (at 14 s) | pass (1080x2636) | pass |
| half-folded | 360 x 831 at 3 | phone, bottom | half-horizontal 0px 415.33px 360px 0px | 0 0 0 0 | 0 72 1080 2564 | pass | pass (at 22 s, 6 ms lost) | pass (1080x2636) | pass |
| half-on-its-side | 879 x 312 at 3 | side, side | half-vertical 439.33px 0px 0px 312px | 0 0 0 0 | 0 72 2636 1008 | pass | pass (at 32 s, 113 ms lost) | pass (2636x1080) | pass |
| closed-outside-screen | 474 x 476 at 2 | mini, bottom | none  | 0 0 0 0 | 0 48 948 1000 | pass | pass (at 39 s, 41 ms lost) | pass (948x1048) | pass |
| open-again | 360 x 831 at 3 | phone, bottom | flat-horizontal 0px 415.33px 360px 0px | 0 0 0 0 | 0 72 1080 2564 | pass | FAIL | pass (1080x2636) | pass |
| on-its-side | 879 x 312 at 3 | side, side | flat-vertical 439.33px 0px 0px 312px | 0 0 0 0 | 0 72 2636 1008 | pass | pass (at 62 s, 222 ms lost) | pass (2636x1080) | pass |

Notes:

- what this phone can be: Supported states: [   DeviceState{identifier=1, name='CLOSED', app_accessible=true, cancel_when_requester_not_on_top=false},   DeviceState{identifier=2, name='HALF_OPENED', app_accessible=true, cancel_when_requester_not_on_top=false},   DeviceState{identifier=3, name='OPENED', app_accessible=true, cancel_when_requester_not_on_top=false}, ] 
- FAIL: open-again: the song lost 1007 ms

## sizes: sdk_gphone64_x86_64, Android 14, web view 113.0.5672.136

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|---|
| phone | 412 x 842 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 128 1080 2337 | pass | pass (at 12 s) | pass (1080x2400) | pass |
| phone-on-its-side | 866 x 364 at 2.625 | side, side | none  | 0 0 0 0 | 128 63 2400 1017 | pass | pass (at 20 s, 4 ms lost) | pass (2400x1080) | pass |
| flip-outside | 474 x 472 at 2 | mini, bottom | none  | 0 0 0 0 | 0 56 948 1000 | pass | pass (at 27 s, 93 ms lost) | pass (948x1048) | pass |
| flip-outside-turned | 496 x 426 at 2 | mini, bottom | none  | 0 0 0 0 | 56 48 1048 900 | pass | pass (at 32 s, 215 ms lost) | pass (1048x948) | pass |
| iphone-duo-closed | 466 x 618 at 2 | phone, bottom | none  | 0 0 0 0 | 0 72 932 1308 | pass | pass (at 38 s, -4 ms lost) | pass (932x1356) | pass |
| iphone-duo-open | 669 x 841 at 2 | wide, bottom | none  | 0 0 0 0 | 0 101 1338 1782 | pass | pass (at 46 s, 250 ms lost) | pass (1338x1902) | pass |
| iphone-duo-open-turned | 901 x 585 at 2 | wide, side | none  | 0 0 0 0 | 101 48 1902 1218 | pass | pass (at 52 s, 148 ms lost) | pass (1902x1338) | pass |
| fold7-open | 656 x 629 at 2 | wide, bottom | none  | 0 0 0 0 | 0 78 1312 1336 | pass | pass (at 60 s, 2 ms lost) | pass (1312x1456) | pass |
| phone-again | 412 x 842 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 128 1080 2337 | pass | pass (at 76 s, 330 ms lost) | pass (1080x2400) | pass |
| phone-larger-text | 412 x 842 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 128 1080 2337 | pass | pass (at 86 s, 336 ms lost) | pass (1080x2400) | pass |
| phone-normal-text | 412 x 842 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 128 1080 2337 | pass | pass (at 94 s, 180 ms lost) | pass (1080x2400) | pass |
| camera-hole-on-the-side | 866 x 364 at 2.625 | side, side | none  | 0 0 0 0 | 128 63 2400 1017 | FAIL | pass (at 104 s, 281 ms lost) | pass (2400x1080) | pass |

Notes:

- what this phone can be: Supported states: [   DeviceState{identifier=0, name='DEFAULT', app_accessible=true, cancel_when_requester_not_on_top=false}, ] 
- width of the same words: 288 px with larger text, 221 px after
- FAIL: camera-hole-on-the-side: the page was loaded again
