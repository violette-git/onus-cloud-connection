## book: sdk_gphone64_x86_64, Android 14, web view 113.0.5672.136

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|---|
| open | 842 x 613 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 19 s) | pass (2208x1840) | pass |
| half-folded | 842 x 613 at 2.625 | wide, side | half-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 28 s, 6 ms lost) | pass (2208x1840) | pass |
| open-again | 842 x 613 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 38 s, -3 ms lost) | pass (2208x1840) | pass |
| closed | 412 x 732 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 110 1080 2029 | pass | pass (at 47 s, -3 ms lost) | pass (1080x2092) | pass |
| closed-on-its-side | 756 x 360 at 2.625 | side, side | none  | 0 0 0 0 | 110 74 2092 1017 | pass | pass (at 52 s, 123 ms lost) | pass (2092x1080) | pass |
| opened-while-playing | 842 x 613 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 62 s, 3 ms lost) | pass (2208x1840) | pass |
| open-turned | 701 x 753 at 2.625 | wide, bottom | flat-horizontal 0px 392.38px 700.95px 0px | 0 0 0 0 | 0 74 1840 2050 | pass | pass (at 70 s, 229 ms lost) | pass (1840x2208) | not checked |
| half-turned | 701 x 753 at 2.625 | wide, bottom | half-horizontal 0px 392.38px 700.95px 0px | 0 0 0 0 | 0 74 1840 2050 | pass | pass (at 79 s, 18 ms lost) | pass (1840x2208) | not checked |
| two-folds | 842 x 613 at 2.625 | wide, side | half-vertical 560.76px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 88 s, -4 ms lost) | pass (2208x1840) | pass |

Notes:

- what this phone can be: Supported states: [   DeviceState{identifier=0, name='CLOSED', app_accessible=true, cancel_when_requester_not_on_top=false},   DeviceState{identifier=1, name='HALF_OPENED', app_accessible=true, cancel_when_requester_not_on_top=false},   DeviceState{identifier=2, name='OPENED', app_accessible=true, cancel_when_requester_not_on_top=false},   DeviceState{identifier=3, name='REAR_DISPLAY_MODE', app_accessible=true, cancel_when_requester_not_on_top=false}, ] 
- with nothing happening for 8 s the song lost 55 ms
- folded with the emulator's hinge: posture 2 gave HALF_OPENED
- folded with the emulator's hinge: unfold gave OPENED
- folded with the emulator's hinge: fold gave CLOSED
- folded with the emulator's hinge: unfold gave OPENED
- folded with the emulator's hinge: posture 2 gave HALF_OPENED
- folded with the emulator's hinge: unfold gave OPENED
- the player never stopped or waited, from the first step to the last
