## book-newest: sdk_gphone64_x86_64, Android 17, web view 149.0.7827.5

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|---|
| open | 841 x 701 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 22 s) | pass (2208x1840) | pass |
| half-folded | 841 x 701 at 2.625 | wide, side | half-vertical 420.57px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 35 s, 100 ms lost) | pass (2208x1840) | pass |
| open-again | 841 x 701 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 49 s, 81 ms lost) | pass (2208x1840) | pass |
| closed | 411 x 797 at 2.625 | phone, bottom | none  | 42 0 24 0 | 0 0 1080 2092 | pass | pass (at 61 s, 125 ms lost) | pass (1080x2092) | pass |
| closed-on-its-side | 797 x 411 at 2.625 | side, side | none  | 29 0 24 42 | 0 0 2092 1080 | pass | pass (at 66 s, 9 ms lost) | pass (2092x1080) | pass |
| opened-while-playing | 841 x 701 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 76 s, 106 ms lost) | pass (2208x1840) | pass |
| open-turned | 701 x 841 at 2.625 | wide, bottom | flat-horizontal 0px 420.57px 700.95px 0px | 29 0 32 0 | 0 0 1840 2208 | pass | pass (at 84 s, 151 ms lost) | pass (1840x2208) | pass |
| half-turned | 701 x 841 at 2.625 | wide, bottom | half-horizontal 0px 420.57px 700.95px 0px | 29 0 32 0 | 0 0 1840 2208 | pass | pass (at 93 s, 445 ms lost) | pass (1840x2208) | pass |
| two-folds | 841 x 701 at 2.625 | wide, side | half-vertical 560.76px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 103 s, 208 ms lost) | pass (2208x1840) | pass |

Notes:

- with nothing happening for 8 s the song lost 6 ms
- folded with the emulator's hinge: posture 2 gave HALF_OPENED
- folded with the emulator's hinge: unfold gave OPENED
- folded with the emulator's hinge: fold gave CLOSED
- folded with the emulator's hinge: unfold gave OPENED
- folded with the emulator's hinge: posture 2 gave HALF_OPENED
- folded with the emulator's hinge: unfold gave OPENED
- the player never stopped or waited, from the first step to the last
