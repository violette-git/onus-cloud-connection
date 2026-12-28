# Fold check, run 111 (02ac5ad1c25fe974f1193571eabfd7afd060a0a9)

## book-newest: sdk_gphone64_x86_64, Android 17, web view 149.0.7827.5

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|---|
| open | 841 x 701 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 20 s) | pass (2208x1840) | pass |
| half-folded | 841 x 701 at 2.625 | wide, side | half-vertical 420.57px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 33 s, 160 ms lost) | pass (2208x1840) | pass |
| open-again | 841 x 701 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 45 s, 99 ms lost) | pass (2208x1840) | pass |
| closed | 411 x 797 at 2.625 | phone, bottom | none  | 42 0 24 0 | 0 0 1080 2092 | pass | pass (at 54 s, 31 ms lost) | pass (1080x2092) | pass |
| closed-on-its-side | 797 x 411 at 2.625 | side, side | none  | 29 0 24 42 | 0 0 2092 1080 | pass | pass (at 59 s, -8 ms lost) | pass (2092x1080) | pass |
| opened-while-playing | 841 x 701 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 68 s, 46 ms lost) | pass (2208x1840) | pass |
| open-turned | 701 x 841 at 2.625 | wide, bottom | flat-horizontal 0px 420.57px 700.95px 0px | 29 0 32 0 | 0 0 1840 2208 | pass | pass (at 74 s, 19 ms lost) | pass (1840x2208) | pass |
| half-turned | 701 x 841 at 2.625 | wide, bottom | half-horizontal 0px 420.57px 700.95px 0px | 29 0 32 0 | 0 0 1840 2208 | pass | pass (at 83 s, -1 ms lost) | pass (1840x2208) | pass |
| two-folds | 841 x 701 at 2.625 | wide, side | half-vertical 560.76px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 92 s, 142 ms lost) | pass (2208x1840) | pass |

Notes:

- with nothing happening for 8 s the song lost 30 ms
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
| open | 842 x 613 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 20 s) | pass (2208x1840) | pass |
| half-folded | 842 x 613 at 2.625 | wide, side | half-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 29 s, 7 ms lost) | pass (2208x1840) | pass |
| open-again | 842 x 613 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 40 s, -5 ms lost) | pass (2208x1840) | pass |
| closed | 412 x 732 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 110 1080 2029 | pass | pass (at 49 s, 4 ms lost) | pass (1080x2092) | pass |
| closed-on-its-side | 756 x 360 at 2.625 | side, side | none  | 0 0 0 0 | 110 74 2092 1017 | pass | pass (at 55 s, 1 ms lost) | pass (2092x1080) | pass |
| opened-while-playing | 842 x 613 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 64 s, 166 ms lost) | pass (2208x1840) | pass |
| open-turned | 701 x 753 at 2.625 | wide, bottom | flat-horizontal 0px 392.38px 700.95px 0px | 0 0 0 0 | 0 74 1840 2050 | pass | pass (at 69 s, 5 ms lost) | pass (1840x2208) | pass |
| half-turned | 701 x 753 at 2.625 | wide, bottom | half-horizontal 0px 392.38px 700.95px 0px | 0 0 0 0 | 0 74 1840 2050 | pass | pass (at 78 s, 0 ms lost) | pass (1840x2208) | pass |
| two-folds | 842 x 613 at 2.625 | wide, side | half-vertical 560.76px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 87 s, 16 ms lost) | pass (2208x1840) | pass |

Notes:

- with nothing happening for 8 s the song lost 8 ms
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
- PASS Back goes to the page from before: /, then /
- FAIL opened again from the recent apps, an old share doesn't come back: /
- PASS Demo Lantern.mp3 (0.6 MB) opens in the box with the title inside it:  Demo Lantern Tagged Ready Open details
- PASS Demo Lantern.mp3: nothing added by itself, and the copy is gone from the phone
- PASS Demo Big.wav (28.6 MB) opens in the box with the title inside it:  Demo Big Tagged Ready Open details
- PASS Demo Big.wav: nothing added by itself, and the copy is gone from the phone
- PASS Demo songs.zip (0.9 MB) opens in the box with the title inside it:  Demo Zip One Ready Open details / Demo Zip Two Ready Open details
- PASS Demo songs.zip: nothing added by itself, and the copy is gone from the phone
- PASS ONUS's own files can't be shared in: Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 
- PASS a file path can't be shared in: Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 
- PASS signed out, it asks to sign in first, and the song waits: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 1798497502437-787b7e36
- PASS after signing in the song is in the box:  Demo Waits For Me Ready, as a link Open details
- PASS an older site opens its own page for adding songs: OLDER SITE /songs/new
- PASS and again while it is open
- PASS once the site is new, both are still there:  Demo Newer App Ready, as a link Open details / Demo Newer App Two Ready, as a link Open details
- PASS Choose files opens the phone's picker: topResumedActivity=ActivityRecord{b7d9668 u0 com.google.android.documentsui/com.android.documentsui.picker.PickActivity t21}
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
- PASS Back goes to the page from before: /, then /
- PASS opened again from the recent apps, an old share doesn't come back: /
- PASS Demo Lantern.mp3 (0.6 MB) opens in the box with the title inside it:  Demo Lantern Tagged Ready Open details
- PASS Demo Lantern.mp3: nothing added by itself, and the copy is gone from the phone
- PASS Demo Big.wav (28.6 MB) opens in the box with the title inside it:  Demo Big Tagged Ready Open details
- PASS Demo Big.wav: nothing added by itself, and the copy is gone from the phone
- PASS Demo songs.zip (0.9 MB) opens in the box with the title inside it:  Demo Zip One Ready Open details / Demo Zip Two Ready Open details
- PASS Demo songs.zip: nothing added by itself, and the copy is gone from the phone
- PASS ONUS's own files can't be shared in: Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. Or paste Suno links In the Suno app you can also press Share on a 
- PASS a file path can't be shared in: Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. Or paste Suno links In the Suno app you can also press Share on a 
- PASS signed out, it asks to sign in first, and the song waits: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 1798496966312-2f3075b6
- PASS after signing in the song is in the box:  Demo Waits For Me Ready, as a link Open details
- PASS an older site opens its own page for adding songs: OLDER SITE /songs/new
- PASS and again while it is open
- PASS once the site is new, both are still there:  Demo Newer App Ready, as a link Open details / Demo Newer App Two Ready, as a link Open details
- PASS Choose files opens the phone's picker: topResumedActivity=ActivityRecord{222512923 u0 com.google.android.documentsui/com.android.documentsui.picker.PickActivity t22}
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
- PASS a Suno link shared from cold opens in the box, with its name:  Demo Porch Light Finding the song on Suno Open details
- PASS and nothing is added by itself
- PASS the phone let go of it
- PASS the button waits for the person
- PASS a second share joins the open list, without loading the page again:  Demo Porch Light Ready, as a link Open details / Demo Second One Ready, as a link Open details
- PASS a share while ONUS shows another page goes to the box, without loading the page again:  Demo From Elsewhere Ready, as a link Open details
- PASS Back goes to the page from before: /, then /
- PASS opened again from the recent apps, an old share doesn't come back: /
- PASS Demo Lantern.mp3 (0.6 MB) opens in the box with the title inside it:  Demo Lantern Tagged Ready Open details
- PASS Demo Lantern.mp3: nothing added by itself, and the copy is gone from the phone
- PASS Demo Big.wav (28.6 MB) opens in the box with the title inside it:  Demo Big Tagged Ready Open details
- PASS Demo Big.wav: nothing added by itself, and the copy is gone from the phone
- PASS Demo songs.zip (0.9 MB) opens in the box with the title inside it:  Demo Zip One Ready Open details / Demo Zip Two Ready Open details
- PASS Demo songs.zip: nothing added by itself, and the copy is gone from the phone
- PASS ONUS's own files can't be shared in: Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 
- PASS a file path can't be shared in: Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 
- PASS signed out, it asks to sign in first, and the song waits: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 1798496905996-c44e2e60
- PASS after signing in the song is in the box:  Demo Waits For Me Ready, as a link Open details
- PASS an older site opens its own page for adding songs: OLDER SITE /songs/new
- PASS and again while it is open
- PASS once the site is new, both are still there:  Demo Newer App Ready, as a link Open details / Demo Newer App Two Ready, as a link Open details
- PASS Choose files opens the phone's picker: topResumedActivity=ActivityRecord{d6b75ad u0 com.google.android.documentsui/com.android.documentsui.picker.PickActivity t21}
- PASS a song and a ZIP picked together are both read:  Demo Kettle Tagged Ready Open details / Demo Zip One Ready Open details / Demo Zip Two Ready Open details
- PASS two files shared from the phone's own Files app open in the box:  Demo Kettle Tagged Ready Open details / Demo Big Tagged Ready Open details
- PASS no crash: 12-28 22:28:56.816 8227 8243 E AndroidRuntime: FATAL EXCEPTION: UiAutomation 12-28 22:28:56.816 8227 8243 E AndroidRuntime: java.lang.RuntimeException: Bad file descriptor 12-28 22:28:56.816 8227 8243 E AndroidRuntime: java.lang.RuntimeException: Bad file descriptor 12-28 22:28:56.816 8227 8243 E AndroidRuntime: at com.android.internal.os.RuntimeInit$KillApplicationHandler.uncaughtException(Runtim

## sizes-newest: sdk_gphone64_x86_64, Android 17, web view 149.0.7827.5

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|---|
| phone | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 24 0 | 0 0 1080 2400 | pass | pass (at 20 s) | pass (1080x2400) | pass |
| phone-on-its-side | 914 x 411 at 2.625 | side, side | none  | 24 0 24 49 | 0 0 2400 1080 | pass | pass (at 27 s, 6 ms lost) | pass (2400x1080) | pass |
| flip-outside | 474 x 524 at 2 | mini, bottom | none  | 28 0 24 0 | 0 0 948 1048 | pass | pass (at 33 s, 107 ms lost) | pass (948x1048) | pass |
| flip-outside-turned | 524 x 474 at 2 | mini, bottom | none  | 24 0 24 28 | 0 0 1048 948 | pass | pass (at 38 s, 108 ms lost) | pass (1048x948) | pass |
| iphone-duo-closed | 466 x 678 at 2 | phone, bottom | none  | 36 0 24 0 | 0 0 932 1356 | pass | pass (at 43 s, 28 ms lost) | pass (932x1356) | pass |
| iphone-duo-open | 669 x 951 at 2 | wide, bottom | none  | 51 0 32 0 | 0 0 1338 1902 | pass | pass (at 48 s, -2 ms lost) | pass (1338x1902) | pass |
| iphone-duo-open-turned | 951 x 669 at 2 | wide, side | none  | 24 0 32 51 | 0 0 1902 1338 | pass | pass (at 53 s, 5 ms lost) | pass (1902x1338) | pass |
| fold7-open | 656 x 728 at 2 | wide, bottom | none  | 39 0 32 0 | 0 0 1312 1456 | pass | pass (at 59 s, 1 ms lost) | pass (1312x1456) | pass |
| phone-again | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 24 0 | 0 0 1080 2400 | pass | pass (at 64 s, 129 ms lost) | pass (1080x2400) | pass |
| phone-larger-text | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 24 0 | 0 0 1080 2400 | pass | pass (at 69 s, 0 ms lost) | pass (1080x2400) | pass |
| phone-normal-text | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 24 0 | 0 0 1080 2400 | pass | pass (at 74 s, 60 ms lost) | pass (1080x2400) | pass |

Notes:

- with nothing happening for 8 s the song lost 32 ms
- width of the same words: 288 px with larger text, 221 px after
- the player never stopped or waited, from the first step to the last

## sizes: sdk_gphone64_x86_64, Android 14, web view 113.0.5672.136

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|---|
| phone | 412 x 842 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 128 1080 2337 | pass | pass (at 18 s) | pass (1080x2400) | pass |
| phone-on-its-side | 866 x 364 at 2.625 | side, side | none  | 0 0 0 0 | 128 63 2400 1017 | pass | pass (at 24 s, 98 ms lost) | pass (2400x1080) | pass |
| flip-outside | 474 x 472 at 2 | mini, bottom | none  | 0 0 0 0 | 0 56 948 1000 | pass | pass (at 30 s, -6 ms lost) | pass (948x1048) | pass |
| flip-outside-turned | 496 x 426 at 2 | mini, bottom | none  | 0 0 0 0 | 56 48 1048 900 | pass | pass (at 35 s, 19 ms lost) | pass (1048x948) | pass |
| iphone-duo-closed | 466 x 618 at 2 | phone, bottom | none  | 0 0 0 0 | 0 72 932 1308 | pass | pass (at 40 s, 4 ms lost) | pass (932x1356) | pass |
| iphone-duo-open | 669 x 841 at 2 | wide, bottom | none  | 0 0 0 0 | 0 101 1338 1782 | pass | pass (at 47 s, 5 ms lost) | pass (1338x1902) | pass |
| iphone-duo-open-turned | 901 x 585 at 2 | wide, side | none  | 0 0 0 0 | 101 48 1902 1218 | pass | pass (at 53 s, 171 ms lost) | pass (1902x1338) | pass |
| fold7-open | 656 x 629 at 2 | wide, bottom | none  | 0 0 0 0 | 0 78 1312 1336 | pass | pass (at 58 s, 0 ms lost) | pass (1312x1456) | pass |
| phone-again | 412 x 842 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 128 1080 2337 | pass | pass (at 66 s, -1 ms lost) | pass (1080x2400) | pass |
| phone-larger-text | 412 x 842 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 128 1080 2337 | pass | pass (at 71 s, 7 ms lost) | pass (1080x2400) | pass |
| phone-normal-text | 412 x 842 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 128 1080 2337 | pass | pass (at 76 s, 8 ms lost) | pass (1080x2400) | pass |

Notes:

- with nothing happening for 8 s the song lost 24 ms
- phone-again: still black after 4 s, looked again until 7 s: none
- width of the same words: 288 px with larger text, 221 px after
- the player never stopped or waited, from the first step to the last
