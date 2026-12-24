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
