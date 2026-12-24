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
