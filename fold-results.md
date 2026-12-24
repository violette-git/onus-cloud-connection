# Fold check, run 3 (308332bf612f74b101812899823d7f7ae9dd67bd)

## book: sdk_gphone64_x86_64, Android 14, web view 113.0.5672.136

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|
| open | 842 x 613 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | pass | pass (at 12 s) | pass (2208x1840) | pass |
| half-folded | 842 x 613 at 2.625 | wide, side | half-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | pass | pass (at 20 s, 1 ms lost) | pass (2208x1840) | pass |
| open-again | 842 x 613 at 2.625 | wide, side | half-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | pass | pass (at 29 s, 14 ms lost) | pass (2208x1840) | FAIL |
| closed | 412 x 732 at 2.625 | phone, bottom | none  | 0 0 0 0 | pass | pass (at 37 s, 4 ms lost) | pass (1080x2092) | pass |
| closed-on-its-side | 756 x 360 at 2.625 | side, side | none  | 0 0 0 0 | pass | pass (at 43 s, 336 ms lost) | pass (2092x1080) | pass |
| opened-while-playing | 842 x 613 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | pass | pass (at 52 s, 286 ms lost) | pass (2208x1840) | pass |
| open-turned | 701 x 753 at 2.625 | wide, bottom | flat-horizontal 0px 392.38px 700.95px 0px | 0 0 0 0 | pass | pass (at 58 s, 97 ms lost) | pass (1840x2208) | not checked |
| half-turned | 701 x 753 at 2.625 | wide, bottom | half-horizontal 0px 392.38px 700.95px 0px | 0 0 0 0 | pass | pass (at 66 s, 53 ms lost) | pass (1840x2208) | not checked |

Notes:

- what this phone can be: Supported states: [   DeviceState{identifier=0, name='CLOSED', app_accessible=true, cancel_when_requester_not_on_top=false},   DeviceState{identifier=1, name='HALF_OPENED', app_accessible=true, cancel_when_requester_not_on_top=false},   DeviceState{identifier=2, name='OPENED', app_accessible=true, cancel_when_requester_not_on_top=false},   DeviceState{identifier=3, name='REAR_DISPLAY_MODE', app_accessible=true, cancel_when_requester_not_on_top=false}, ] 
- the console did not get to HALF_OPENED, asked Android for state 1
- FAIL: open-again: the page has fold half-vertical, should be flat-vertical
- the console did not get to CLOSED, asked Android for state 0
- the console did not get to OPENED, asked Android for state 2
- the console did not get to HALF_OPENED, asked Android for state 1
- the console did not get to OPENED, asked Android for state 2

## flip: sdk_gphone64_x86_64, Android 14, web view 113.0.5672.136

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|
| open | 360 x 831 at 3 | phone, bottom | none  | 0 0 0 0 | pass | pass (at 10 s) | pass (1080x2636) | FAIL |
| half-folded | 360 x 831 at 3 | phone, bottom | flat-horizontal 0px 415.33px 360px 0.33px | 0 0 0 0 | pass | pass (at 19 s, 2 ms lost) | pass (1080x2636) | FAIL |
| half-on-its-side | 879 x 312 at 3 | side, side | flat-vertical 439.33px 0px 0.33px 312px | 0 0 0 0 | pass | pass (at 27 s, -1 ms lost) | pass (2636x1080) | FAIL |
| open-again | 360 x 831 at 3 | phone, bottom | none  | 0 0 0 0 | pass | pass (at 37 s, 398 ms lost) | pass (1080x2636) | FAIL |
| on-its-side | 879 x 312 at 3 | side, side | none  | 0 0 0 0 | pass | pass (at 45 s, 292 ms lost) | pass (2636x1080) | FAIL |

Notes:

- what this phone can be: Supported states: [   DeviceState{identifier=1, name='CLOSED', app_accessible=true, cancel_when_requester_not_on_top=false},   DeviceState{identifier=2, name='HALF_OPENED', app_accessible=true, cancel_when_requester_not_on_top=false},   DeviceState{identifier=3, name='OPENED', app_accessible=true, cancel_when_requester_not_on_top=false}, ] 
- FAIL: open: the page has fold none, should be flat-horizontal
- the console did not get to HALF_OPENED, asked Android for state 2
- FAIL: half-folded: the page has fold flat-horizontal, should be half-horizontal
- FAIL: half-on-its-side: the page has fold flat-vertical, should be half-vertical
- the console did not get to OPENED, asked Android for state 3
- FAIL: open-again: the page has fold none, should be flat-horizontal
- FAIL: on-its-side: the page has fold none, should be flat-vertical

## sizes: sdk_gphone64_x86_64, Android 16, web view 134.0.6998.135

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|

Notes:

- what this phone can be: Supported states: [   DeviceState{identifier=0, name='DEFAULT', app_accessible=true, cancel_when_requester_not_on_top=false}, ] 
- FAIL: the tapped song did not start

## sizes: sdk_gphone64_x86_64, Android 14, web view 113.0.5672.136

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|

Notes:

- what this phone can be: Supported states: [   DeviceState{identifier=0, name='DEFAULT', app_accessible=true, cancel_when_requester_not_on_top=false}, ] 
- FAIL: the tapped song did not start
