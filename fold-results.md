# Fold check, run 121 (35619d684d62ac360d7511249ba7c94b6b321abf)

## book-newest: sdk_gphone64_x86_64, Android 17, web view 149.0.7827.5

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|---|
| open | 841 x 701 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 19 s) | pass (2208x1840) | pass |
| half-folded | 841 x 701 at 2.625 | wide, side | half-vertical 420.57px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 31 s, 26 ms lost) | pass (2208x1840) | pass |
| open-again | 841 x 701 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 42 s, 3 ms lost) | pass (2208x1840) | pass |
| closed | 411 x 797 at 2.625 | phone, bottom | none  | 42 0 24 0 | 0 0 1080 2092 | pass | pass (at 54 s, 57 ms lost) | pass (1080x2092) | pass |
| closed-on-its-side | 797 x 411 at 2.625 | side, side | none  | 29 0 24 42 | 0 0 2092 1080 | pass | pass (at 61 s, 1 ms lost) | pass (2092x1080) | pass |
| opened-while-playing | 841 x 701 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 71 s, 331 ms lost) | pass (2208x1840) | pass |
| open-turned | 701 x 841 at 2.625 | wide, bottom | flat-horizontal 0px 420.57px 700.95px 0px | 29 0 32 0 | 0 0 1840 2208 | pass | pass (at 78 s, 112 ms lost) | pass (1840x2208) | pass |
| half-turned | 701 x 841 at 2.625 | wide, bottom | half-horizontal 0px 420.57px 700.95px 0px | 29 0 32 0 | 0 0 1840 2208 | pass | pass (at 87 s, 198 ms lost) | pass (1840x2208) | pass |
| two-folds | 841 x 701 at 2.625 | wide, side | half-vertical 560.76px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 98 s, 0 ms lost) | pass (2208x1840) | pass |

Notes:

- with nothing happening for 8 s the song lost 5 ms
- folded with the emulator's hinge: posture 2 gave HALF_OPENED
- folded with the emulator's hinge: unfold gave OPENED
- folded with the emulator's hinge: fold gave CLOSED
- folded with the emulator's hinge: unfold gave OPENED
- folded with the emulator's hinge: posture 2 gave HALF_OPENED
- folded with the emulator's hinge: unfold gave OPENED
- the player never stopped or waited, from the first step to the last

## book: sdk_gphone64_x86_64, Android 14, web view 113.0.5672.136

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|---|
| open | 842 x 613 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 19 s) | pass (2208x1840) | pass |
| half-folded | 842 x 613 at 2.625 | wide, side | half-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 29 s, 9 ms lost) | pass (2208x1840) | pass |
| open-again | 842 x 613 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 38 s, -4 ms lost) | pass (2208x1840) | pass |
| closed | 412 x 732 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 110 1080 2029 | pass | pass (at 48 s, 20 ms lost) | pass (1080x2092) | pass |
| closed-on-its-side | 756 x 360 at 2.625 | side, side | none  | 0 0 0 0 | 110 74 2092 1017 | pass | pass (at 53 s, 181 ms lost) | pass (2092x1080) | pass |
| opened-while-playing | 842 x 613 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 62 s, 237 ms lost) | pass (2208x1840) | pass |
| open-turned | 701 x 753 at 2.625 | wide, bottom | flat-horizontal 0px 392.38px 700.95px 0px | 0 0 0 0 | 0 74 1840 2050 | pass | pass (at 68 s, 31 ms lost) | pass (1840x2208) | pass |
| half-turned | 701 x 753 at 2.625 | wide, bottom | half-horizontal 0px 392.38px 700.95px 0px | 0 0 0 0 | 0 74 1840 2050 | pass | pass (at 77 s, 108 ms lost) | pass (1840x2208) | pass |
| two-folds | 842 x 613 at 2.625 | wide, side | half-vertical 560.76px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 86 s, 8 ms lost) | pass (2208x1840) | pass |

Notes:

- with nothing happening for 8 s the song lost -1 ms
- folded with the emulator's hinge: posture 2 gave HALF_OPENED
- folded with the emulator's hinge: unfold gave OPENED
- folded with the emulator's hinge: fold gave CLOSED
- folded with the emulator's hinge: unfold gave OPENED
- folded with the emulator's hinge: posture 2 gave HALF_OPENED
- folded with the emulator's hinge: unfold gave OPENED
- the player never stopped or waited, from the first step to the last

## flip: sdk_gphone64_x86_64, Android 14, web view 113.0.5672.136

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|---|
| open | 360 x 831 at 3 | phone, bottom | flat-horizontal 0px 415.33px 360px 0px | 0 0 0 0 | 0 72 1080 2564 | pass | pass (at 19 s) | pass (1080x2636) | pass |
| half-folded | 360 x 831 at 3 | phone, bottom | half-horizontal 0px 415.33px 360px 0px | 0 0 0 0 | 0 72 1080 2564 | pass | pass (at 25 s, 59 ms lost) | pass (1080x2636) | pass |
| half-on-its-side | 879 x 312 at 3 | side, side | half-vertical 439.33px 0px 0px 312px | 0 0 0 0 | 0 72 2636 1008 | pass | pass (at 31 s, 72 ms lost) | pass (2636x1080) | pass |
| closed-outside-screen | 474 x 476 at 2 | mini, bottom | none  | 0 0 0 0 | 0 48 948 1000 | pass | pass (at 38 s, 4 ms lost) | pass (948x1048) | pass |
| open-again | 360 x 831 at 3 | phone, bottom | flat-horizontal 0px 415.33px 360px 0px | 0 0 0 0 | 0 72 1080 2564 | pass | pass (at 47 s, 204 ms lost) | pass (1080x2636) | pass |
| on-its-side | 879 x 312 at 3 | side, side | flat-vertical 439.33px 0px 0px 312px | 0 0 0 0 | 0 72 2636 1008 | pass | pass (at 53 s, 220 ms lost) | pass (2636x1080) | pass |

Notes:

- with nothing happening for 8 s the song lost -4 ms
- the player never stopped or waited, from the first step to the last

## Share menu: sdk_gphone64_x86_64, Android 14

- PASS in the Share menu for one text/plain
- PASS in the Share menu for one audio/mpeg
- PASS in the Share menu for one audio/x-wav
- PASS in the Share menu for one application/zip
- PASS in the Share menu for many audio/*
- PASS not in the Share menu for one image/png
- PASS not in the Share menu for one video/mp4
- PASS not in the Share menu for many image/*
- PASS a Suno link shared from cold opens in the box, with its name:  Demo Porch Light Finding the song on Suno Open details
- PASS and nothing is added by itself
- PASS the phone let go of it
- PASS the button waits for the person
- PASS a second share joins the open list, without loading the page again:  Demo Porch Light Ready, as a link Open details / Demo Second One Ready, as a link Open details
- PASS a share while ONUS shows another page goes to the box, without loading the page again:  Demo From Elsewhere Ready, as a link Open details
- PASS Back goes to the page from before: /challenges/00000000-0000-4000-8000-000000003101, then /challenges/00000000-0000-4000-8000-000000003101
- PASS opened again from the recent apps, an old share doesn't come back: /
- PASS Demo Lantern.mp3 (0.6 MB) opens in the box with the title inside it:  Demo Lantern Tagged Ready Open details
- PASS Demo Lantern.mp3: nothing added by itself, and the copy is gone from the phone
- PASS Demo Big.wav (28.6 MB) opens in the box with the title inside it:  Demo Big Tagged Ready Open details
- PASS Demo Big.wav: nothing added by itself, and the copy is gone from the phone
- PASS Demo songs.zip (0.9 MB) opens in the box with the title inside it:  Demo Zip One Ready Open details / Demo Zip Two Ready Open details
- PASS Demo songs.zip: nothing added by itself, and the copy is gone from the phone
- PASS ONUS's own files can't be shared in: Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A from any tool, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or pas
- PASS a file path can't be shared in: Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A from any tool, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or pas
- PASS signed out, it asks to sign in first, and the song waits: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 1798738950225-ee67ea41
- PASS after signing in the song is in the box:  Demo Waits For Me Ready, as a link Open details
- PASS an older site opens its own page for adding songs: OLDER SITE /songs/new
- PASS and again while it is open
- PASS once the site is new, both are still there:  Demo Newer App Ready, as a link Open details / Demo Newer App Two Ready, as a link Open details
- PASS Choose files opens the phone's picker: topResumedActivity=ActivityRecord{4658a5e u0 com.google.android.documentsui/com.android.documentsui.picker.PickActivity t21}
- PASS a song and a ZIP picked together are both read:  Demo Kettle Tagged Ready Open details / Demo Zip One Ready Open details / Demo Zip Two Ready Open details
- PASS two files shared from the phone's own Files app open in the box:  Demo Kettle Tagged Ready Open details / Demo Big Tagged Ready Open details
- PASS no crash

## Share menu: sdk_gphone64_x86_64, Android 17

- PASS in the Share menu for one text/plain
- PASS in the Share menu for one audio/mpeg
- PASS in the Share menu for one audio/x-wav
- PASS in the Share menu for one application/zip
- PASS in the Share menu for many audio/*
- PASS not in the Share menu for one image/png
- PASS not in the Share menu for one video/mp4
- PASS not in the Share menu for many image/*
- PASS a Suno link shared from cold opens in the box, with its name:  Demo Porch Light Ready, as a link Open details
- PASS and nothing is added by itself
- PASS the phone let go of it
- PASS the button waits for the person
- PASS a second share joins the open list, without loading the page again:  Demo Porch Light Ready, as a link Open details / Demo Second One Ready, as a link Open details
- PASS a share while ONUS shows another page goes to the box, without loading the page again:  Demo From Elsewhere Ready, as a link Open details
- PASS Back goes to the page from before: /challenges/00000000-0000-4000-8000-000000003101, then /challenges/00000000-0000-4000-8000-000000003101
- PASS opened again from the recent apps, an old share doesn't come back: /
- PASS Demo Lantern.mp3 (0.6 MB) opens in the box with the title inside it:  Demo Lantern Tagged Ready Open details
- PASS Demo Lantern.mp3: nothing added by itself, and the copy is gone from the phone
- PASS Demo Big.wav (28.6 MB) opens in the box with the title inside it:  Demo Big Tagged Ready Open details
- PASS Demo Big.wav: nothing added by itself, and the copy is gone from the phone
- PASS Demo songs.zip (0.9 MB) opens in the box with the title inside it:  Demo Zip One Ready Open details / Demo Zip Two Ready Open details
- PASS Demo songs.zip: nothing added by itself, and the copy is gone from the phone
- PASS ONUS's own files can't be shared in: Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A from any tool, or the ZIP from Suno's Download All. Or paste song links In the Suno app you can also pre
- PASS a file path can't be shared in: Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A from any tool, or the ZIP from Suno's Download All. Or paste song links In the Suno app you can also pre
- PASS signed out, it asks to sign in first, and the song waits: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 1798738981591-6dd9f76e
- PASS after signing in the song is in the box:  Demo Waits For Me Ready, as a link Open details
- PASS an older site opens its own page for adding songs: OLDER SITE /songs/new
- PASS and again while it is open
- PASS once the site is new, both are still there:  Demo Newer App Ready, as a link Open details / Demo Newer App Two Ready, as a link Open details
- PASS Choose files opens the phone's picker: topResumedActivity=ActivityRecord{234510361 u0 com.google.android.documentsui/com.android.documentsui.picker.PickActivity t21}
- PASS a song and a ZIP picked together are both read:  Demo Kettle Tagged Ready Open details / Demo Zip One Ready Open details / Demo Zip Two Ready Open details
- PASS two files shared from the phone's own Files app open in the box:  Demo Kettle Tagged Ready Open details / Demo Big Tagged Ready Open details
- PASS no crash

## Share menu: sdk_gphone64_x86_64, Android 14

- PASS in the Share menu for one text/plain
- PASS in the Share menu for one audio/mpeg
- PASS in the Share menu for one audio/x-wav
- PASS in the Share menu for one application/zip
- PASS in the Share menu for many audio/*
- PASS not in the Share menu for one image/png
- PASS not in the Share menu for one video/mp4
- PASS not in the Share menu for many image/*
- PASS a Suno link shared from cold opens in the box, with its name:  Demo Porch Light Ready, as a link Open details
- PASS and nothing is added by itself
- PASS the phone let go of it
- PASS the button waits for the person
- PASS a second share joins the open list, without loading the page again:  Demo Porch Light Ready, as a link Open details / Demo Second One Ready, as a link Open details
- PASS a share while ONUS shows another page goes to the box, without loading the page again:  Demo From Elsewhere Ready, as a link Open details
- PASS Back goes to the page from before: /challenges/00000000-0000-4000-8000-000000003101, then /challenges/00000000-0000-4000-8000-000000003101
- PASS opened again from the recent apps, an old share doesn't come back: /
- PASS Demo Lantern.mp3 (0.6 MB) opens in the box with the title inside it:  Demo Lantern Tagged Ready Open details
- PASS Demo Lantern.mp3: nothing added by itself, and the copy is gone from the phone
- PASS Demo Big.wav (28.6 MB) opens in the box with the title inside it:  Demo Big Tagged Ready Open details
- PASS Demo Big.wav: nothing added by itself, and the copy is gone from the phone
- PASS Demo songs.zip (0.9 MB) opens in the box with the title inside it:  Demo Zip One Ready Open details / Demo Zip Two Ready Open details
- PASS Demo songs.zip: nothing added by itself, and the copy is gone from the phone
- PASS ONUS's own files can't be shared in: Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A from any tool, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or pas
- PASS a file path can't be shared in: Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A from any tool, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or pas
- PASS signed out, it asks to sign in first, and the song waits: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 1798738914098-5ce9cdad
- PASS after signing in the song is in the box:  Demo Waits For Me Ready, as a link Open details
- PASS an older site opens its own page for adding songs: OLDER SITE /songs/new
- PASS and again while it is open
- PASS once the site is new, both are still there:  Demo Newer App Ready, as a link Open details / Demo Newer App Two Ready, as a link Open details
- PASS Choose files opens the phone's picker: topResumedActivity=ActivityRecord{6a7da01 u0 com.google.android.documentsui/com.android.documentsui.picker.PickActivity t21}
- PASS a song and a ZIP picked together are both read:  Demo Kettle Tagged Ready Open details / Demo Zip One Ready Open details / Demo Zip Two Ready Open details
- PASS two files shared from the phone's own Files app open in the box:  Demo Kettle Tagged Ready Open details / Demo Big Tagged Ready Open details
- PASS no crash

## sizes-newest: sdk_gphone64_x86_64, Android 17, web view 149.0.7827.5

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|---|
| phone | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 24 0 | 0 0 1080 2400 | pass | pass (at 17 s) | pass (1080x2400) | pass |
| phone-on-its-side | 914 x 411 at 2.625 | side, side | none  | 24 0 24 49 | 0 0 2400 1080 | pass | pass (at 22 s, 16 ms lost) | pass (2400x1080) | pass |
| flip-outside | 474 x 524 at 2 | mini, bottom | none  | 28 0 24 0 | 0 0 948 1048 | pass | pass (at 27 s, 5 ms lost) | pass (948x1048) | pass |
| flip-outside-turned | 524 x 474 at 2 | mini, bottom | none  | 24 0 24 28 | 0 0 1048 948 | pass | pass (at 32 s, 20 ms lost) | pass (1048x948) | pass |
| iphone-duo-closed | 466 x 678 at 2 | phone, bottom | none  | 36 0 24 0 | 0 0 932 1356 | pass | pass (at 37 s, 4 ms lost) | pass (932x1356) | pass |
| iphone-duo-open | 669 x 951 at 2 | wide, bottom | none  | 51 0 32 0 | 0 0 1338 1902 | pass | pass (at 42 s, 68 ms lost) | pass (1338x1902) | pass |
| iphone-duo-open-turned | 951 x 669 at 2 | wide, side | none  | 24 0 32 51 | 0 0 1902 1338 | pass | pass (at 47 s, -2 ms lost) | pass (1902x1338) | pass |
| fold7-open | 656 x 728 at 2 | wide, bottom | none  | 39 0 32 0 | 0 0 1312 1456 | pass | pass (at 52 s, 6 ms lost) | pass (1312x1456) | pass |
| phone-again | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 24 0 | 0 0 1080 2400 | pass | pass (at 58 s, -4 ms lost) | pass (1080x2400) | pass |
| phone-larger-text | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 24 0 | 0 0 1080 2400 | pass | pass (at 63 s, 1 ms lost) | pass (1080x2400) | pass |
| phone-normal-text | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 24 0 | 0 0 1080 2400 | pass | pass (at 68 s, 2 ms lost) | pass (1080x2400) | pass |

Notes:

- with nothing happening for 8 s the song lost 42 ms
- width of the same words: 288 px with larger text, 221 px after
- the player never stopped or waited, from the first step to the last

## sizes: sdk_gphone64_x86_64, Android 14, web view 113.0.5672.136

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|---|
| phone | 412 x 842 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 128 1080 2337 | pass | pass (at 18 s) | pass (1080x2400) | pass |
| phone-on-its-side | 866 x 364 at 2.625 | side, side | none  | 0 0 0 0 | 128 63 2400 1017 | pass | pass (at 25 s, 34 ms lost) | pass (2400x1080) | pass |
| flip-outside | 474 x 472 at 2 | mini, bottom | none  | 0 0 0 0 | 0 56 948 1000 | pass | pass (at 33 s, 120 ms lost) | pass (948x1048) | pass |
| flip-outside-turned | 496 x 426 at 2 | mini, bottom | none  | 0 0 0 0 | 56 48 1048 900 | pass | pass (at 39 s, 7 ms lost) | pass (1048x948) | pass |
| iphone-duo-closed | 466 x 618 at 2 | phone, bottom | none  | 0 0 0 0 | 0 72 932 1308 | pass | pass (at 46 s, -3 ms lost) | pass (932x1356) | pass |
| iphone-duo-open | 669 x 841 at 2 | wide, bottom | none  | 0 0 0 0 | 0 101 1338 1782 | pass | pass (at 54 s, 127 ms lost) | pass (1338x1902) | pass |
| iphone-duo-open-turned | 901 x 585 at 2 | wide, side | none  | 0 0 0 0 | 101 48 1902 1218 | pass | pass (at 60 s, 7 ms lost) | pass (1902x1338) | pass |
| fold7-open | 656 x 629 at 2 | wide, bottom | none  | 0 0 0 0 | 0 78 1312 1336 | pass | pass (at 66 s, -2 ms lost) | pass (1312x1456) | pass |
| phone-again | 412 x 842 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 128 1080 2337 | pass | pass (at 75 s, 172 ms lost) | pass (1080x2400) | pass |
| phone-larger-text | 412 x 842 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 128 1080 2337 | pass | pass (at 81 s, 8 ms lost) | pass (1080x2400) | pass |
| phone-normal-text | 412 x 842 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 128 1080 2337 | pass | pass (at 87 s, 5 ms lost) | pass (1080x2400) | pass |

Notes:

- with nothing happening for 8 s the song lost -8 ms
- width of the same words: 288 px with larger text, 221 px after
- the player never stopped or waited, from the first step to the last
