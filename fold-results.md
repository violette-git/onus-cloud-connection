# Fold check, run 124 (4e7b02fe379625a60ebe220535c8006a0e7fcfa3)

## book-newest: sdk_gphone64_x86_64, Android 17, web view 149.0.7827.5

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|---|
| open | 841 x 701 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 23 s) | pass (2208x1840) | pass |
| half-folded | 841 x 701 at 2.625 | wide, side | half-vertical 420.57px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 37 s, 4 ms lost) | pass (2208x1840) | pass |
| open-again | 841 x 701 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 50 s, 224 ms lost) | pass (2208x1840) | pass |
| closed | 411 x 797 at 2.625 | phone, bottom | none  | 42 0 24 0 | 0 0 1080 2092 | pass | pass (at 62 s, 140 ms lost) | pass (1080x2092) | pass |
| closed-on-its-side | 797 x 411 at 2.625 | side, side | none  | 29 0 24 42 | 0 0 2092 1080 | pass | pass (at 71 s, 389 ms lost) | pass (2092x1080) | pass |
| opened-while-playing | 841 x 701 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 85 s, 535 ms lost) | pass (2208x1840) | pass |
| open-turned | 701 x 841 at 2.625 | wide, bottom | flat-horizontal 0px 420.57px 700.95px 0px | 29 0 32 0 | 0 0 1840 2208 | pass | pass (at 97 s, 368 ms lost) | pass (1840x2208) | pass |
| half-turned | 701 x 841 at 2.625 | wide, bottom | half-horizontal 0px 420.57px 700.95px 0px | 29 0 32 0 | 0 0 1840 2208 | pass | pass (at 109 s, 423 ms lost) | pass (1840x2208) | pass |
| two-folds | 841 x 701 at 2.625 | wide, side | half-vertical 560.76px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 120 s, 77 ms lost) | pass (2208x1840) | pass |

Notes:

- with nothing happening for 8 s the song lost 192 ms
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
| half-folded | 842 x 613 at 2.625 | wide, side | half-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 28 s, 6 ms lost) | pass (2208x1840) | pass |
| open-again | 842 x 613 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 38 s, -3 ms lost) | pass (2208x1840) | pass |
| closed | 412 x 732 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 110 1080 2029 | pass | pass (at 46 s, 4 ms lost) | pass (1080x2092) | pass |
| closed-on-its-side | 756 x 360 at 2.625 | side, side | none  | 0 0 0 0 | 110 74 2092 1017 | pass | pass (at 51 s, -5 ms lost) | pass (2092x1080) | pass |
| opened-while-playing | 842 x 613 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 60 s, 1 ms lost) | pass (2208x1840) | pass |
| open-turned | 701 x 753 at 2.625 | wide, bottom | flat-horizontal 0px 392.38px 700.95px 0px | 0 0 0 0 | 0 74 1840 2050 | pass | pass (at 66 s, 1 ms lost) | pass (1840x2208) | pass |
| half-turned | 701 x 753 at 2.625 | wide, bottom | half-horizontal 0px 392.38px 700.95px 0px | 0 0 0 0 | 0 74 1840 2050 | pass | pass (at 74 s, 1 ms lost) | pass (1840x2208) | pass |
| two-folds | 842 x 613 at 2.625 | wide, side | half-vertical 560.76px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 83 s, -5 ms lost) | pass (2208x1840) | pass |

Notes:

- with nothing happening for 8 s the song lost -6 ms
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
| open | 360 x 831 at 3 | phone, bottom | flat-horizontal 0px 415.33px 360px 0px | 0 0 0 0 | 0 72 1080 2564 | pass | pass (at 17 s) | pass (1080x2636) | pass |
| half-folded | 360 x 831 at 3 | phone, bottom | half-horizontal 0px 415.33px 360px 0px | 0 0 0 0 | 0 72 1080 2564 | pass | pass (at 23 s, 4 ms lost) | pass (1080x2636) | pass |
| half-on-its-side | 879 x 312 at 3 | side, side | half-vertical 439.33px 0px 0px 312px | 0 0 0 0 | 0 72 2636 1008 | pass | pass (at 29 s, -1 ms lost) | pass (2636x1080) | pass |
| closed-outside-screen | 474 x 476 at 2 | mini, bottom | none  | 0 0 0 0 | 0 48 948 1000 | pass | pass (at 34 s, 18 ms lost) | pass (948x1048) | pass |
| open-again | 360 x 831 at 3 | phone, bottom | flat-horizontal 0px 415.33px 360px 0px | 0 0 0 0 | 0 72 1080 2564 | pass | pass (at 41 s, 31 ms lost) | pass (1080x2636) | pass |
| on-its-side | 879 x 312 at 3 | side, side | flat-vertical 439.33px 0px 0px 312px | 0 0 0 0 | 0 72 2636 1008 | pass | pass (at 47 s, 3 ms lost) | pass (2636x1080) | pass |

Notes:

- with nothing happening for 8 s the song lost 4 ms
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
- FAIL a Suno link shared from cold opens in the box, with its name: undefined 
- PASS and nothing is added by itself
- FAIL the phone let go of it: 1798794376256-0168722c
- FAIL the button waits for the person
- FAIL a second share joins the open list, without loading the page again: undefined 
- FAIL a share while ONUS shows another page goes to the box, without loading the page again: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 Skip to content Back Listen THE RADIO'S ON. COME ON IN. SIGN IN CREATE ACCOUNT Welcome back Continue with Google GitHub Discord or use your email Email Password Show password SIGN IN Forgot password? Email me a link Can't get in? By creating an account, you agree to the Terms and Privacy notice. Lis
- PASS Back goes to the page from before: /challenges/52225014-41c7-4cbf-9dc8-d32fc699d323, then /challenges/52225014-41c7-4cbf-9dc8-d32fc699d323
- FAIL opened again from the recent apps, an old share doesn't come back: /
- FAIL Demo Lantern.mp3 (0.6 MB) opens in the box with the title inside it: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 Skip to content Back You THE RADIO'S ON. COME ON IN. SIGN IN CREATE ACCOUNT Welcome back Continue with Google GitHub Discord or use your email Email Password Show password SIGN IN Forgot password? Email me a link Can't get in? By creating an account, you agree to the Terms and Privacy notice. Listen
- FAIL Demo Lantern.mp3: nothing added by itself, and the copy is gone from the phone: 1798794376256-0168722c,1798794543586-e35654a3,1798795107440-d32c0fb1,1798795136242-4f4d6d4a,1798795201346-6ff8ed3f
- FAIL Demo Big.wav (28.6 MB) opens in the box with the title inside it: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 Skip to content Back You THE RADIO'S ON. COME ON IN. SIGN IN CREATE ACCOUNT Welcome back Continue with Google GitHub Discord or use your email Email Password Show password SIGN IN Forgot password? Email me a link Can't get in? By creating an account, you agree to the Terms and Privacy notice. Listen
- FAIL Demo Big.wav: nothing added by itself, and the copy is gone from the phone: 1798794376256-0168722c,1798794543586-e35654a3,1798795107440-d32c0fb1,1798795136242-4f4d6d4a,1798795201346-6ff8ed3f,1798795233148-13aebf8a
- FAIL Demo songs.zip (0.9 MB) opens in the box with the title inside it: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 Skip to content Back You THE RADIO'S ON. COME ON IN. SIGN IN CREATE ACCOUNT Welcome back Continue with Google GitHub Discord or use your email Email Password Show password SIGN IN Forgot password? Email me a link Can't get in? By creating an account, you agree to the Terms and Privacy notice. Listen
- FAIL Demo songs.zip: nothing added by itself, and the copy is gone from the phone: 1798794376256-0168722c,1798794543586-e35654a3,1798795107440-d32c0fb1,1798795136242-4f4d6d4a,1798795201346-6ff8ed3f,1798795233148-13aebf8a,1798795264853-988f6339
- PASS ONUS's own files can't be shared in: Skip to content Back You THE RADIO'S ON. COME ON IN. SIGN IN CREATE ACCOUNT Welcome back Continue with Google GitHub Discord or use your email Email Password Show password SIGN IN Forgot password? Ema
- PASS a file path can't be shared in: Skip to content Back You THE RADIO'S ON. COME ON IN. SIGN IN CREATE ACCOUNT Welcome back Continue with Google GitHub Discord or use your email Email Password Show password SIGN IN Forgot password? Ema
- FAIL signed out, it asks to sign in first, and the song waits: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 1798794376256-0168722c,1798794543586-e35654a3,1798795107440-d32c0fb1,1798795136242-4f4d6d4a,1798795201346-6ff8ed3f,1798795233148-13aebf8a,1798795264853-988f6339,1798795296079-11796db1,1798795307230-cf25cfc5,1798795318628-bf6196fb
- FAIL after signing in the song is in the box: /songs/new Skip to content Back Explore Add songs Something went wrong No suitable key or wrong key type. TRY AGAIN Listen Explore Library Community You
- PASS an older site opens its own page for adding songs: OLDER SITE /songs/new
- PASS and again while it is open
- FAIL once the site is new, both are still there: /songs/new Skip to content Back Explore Add songs Something went wrong No suitable key or wrong key type. TRY AGAIN Listen Explore Library Community You
- FAIL Choose files is on the page: Skip to content Back Explore Add songs Something went wrong No suitable key or wrong key type. TRY AGAIN Listen Explore Library Community You
- FAIL two files shared from the phone's own Files app open in the box: /songs/new Skip to content Back Explore Add songs Something went wrong No suitable key or wrong key type. TRY AGAIN Listen Explore Library Community You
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
- FAIL a Suno link shared from cold opens in the box, with its name: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 Skip to content Back You SIGN IN CREATE ACCOUNT Welcome back Continue with Google GitHub Discord or use your email Email Password Show password SIGN IN Forgot password? Email me a link Can't get in? By creating an account, you agree to the Terms and Privacy notice. Listen Explore Library Community Y
- PASS and nothing is added by itself
- FAIL the phone let go of it: 1798794407096-d56fdd8b
- FAIL the button waits for the person
- FAIL a second share joins the open list, without loading the page again: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 Skip to content Back You SIGN IN CREATE ACCOUNT Welcome back Continue with Google GitHub Discord or use your email Email Password Show password SIGN IN Forgot password? Email me a link Can't get in? By creating an account, you agree to the Terms and Privacy notice. Listen Explore Library Community Y
- FAIL a share while ONUS shows another page goes to the box, without loading the page again: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 Skip to content Back Listen SIGN IN CREATE ACCOUNT Welcome back Continue with Google GitHub Discord or use your email Email Password Show password SIGN IN Forgot password? Email me a link Can't get in? By creating an account, you agree to the Terms and Privacy notice. Listen Explore Library Communit
- PASS Back goes to the page from before: /challenges/52225014-41c7-4cbf-9dc8-d32fc699d323, then /challenges/52225014-41c7-4cbf-9dc8-d32fc699d323
- FAIL opened again from the recent apps, an old share doesn't come back: /
- FAIL Demo Lantern.mp3 (0.6 MB) opens in the box with the title inside it: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 Skip to content Back You SIGN IN CREATE ACCOUNT Welcome back Continue with Google GitHub Discord or use your email Email Password Show password SIGN IN Forgot password? Email me a link Can't get in? By creating an account, you agree to the Terms and Privacy notice. Listen Explore Library Community Y
- FAIL Demo Lantern.mp3: nothing added by itself, and the copy is gone from the phone: 1798794407096-d56fdd8b,1798794445328-6b8c4879,1798794482652-64185d4d,1798794511508-9161d345,1798794577095-eaf15dca
- FAIL Demo Big.wav (28.6 MB) opens in the box with the title inside it: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 Skip to content Back You SIGN IN CREATE ACCOUNT Welcome back Continue with Google GitHub Discord or use your email Email Password Show password SIGN IN Forgot password? Email me a link Can't get in? By creating an account, you agree to the Terms and Privacy notice. Listen Explore Library Community Y
- FAIL Demo Big.wav: nothing added by itself, and the copy is gone from the phone: 1798794407096-d56fdd8b,1798794445328-6b8c4879,1798794482652-64185d4d,1798794511508-9161d345,1798794577095-eaf15dca,1798794609193-4f519cf8
- FAIL Demo songs.zip (0.9 MB) opens in the box with the title inside it: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 Skip to content Back You SIGN IN CREATE ACCOUNT Welcome back Continue with Google GitHub Discord or use your email Email Password Show password SIGN IN Forgot password? Email me a link Can't get in? By creating an account, you agree to the Terms and Privacy notice. Listen Explore Library Community Y
- FAIL Demo songs.zip: nothing added by itself, and the copy is gone from the phone: 1798794407096-d56fdd8b,1798794445328-6b8c4879,1798794482652-64185d4d,1798794511508-9161d345,1798794577095-eaf15dca,1798794609193-4f519cf8,1798794641166-529ac887
- PASS ONUS's own files can't be shared in: Skip to content Back You SIGN IN CREATE ACCOUNT Welcome back Continue with Google GitHub Discord or use your email Email Password Show password SIGN IN Forgot password? Email me a link Can't get in? B
- PASS a file path can't be shared in: Skip to content Back You SIGN IN CREATE ACCOUNT Welcome back Continue with Google GitHub Discord or use your email Email Password Show password SIGN IN Forgot password? Email me a link Can't get in? B
- FAIL signed out, it asks to sign in first, and the song waits: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 1798794407096-d56fdd8b,1798794445328-6b8c4879,1798794482652-64185d4d,1798794511508-9161d345,1798794577095-eaf15dca,1798794609193-4f519cf8,1798794641166-529ac887,1798794674101-a73b5d50,1798794685879-9d88992c,1798794697149-85b8e697
- FAIL after signing in the song is in the box: /songs/new Skip to content Back Explore Add songs Something went wrong No suitable key or wrong key type. TRY AGAIN Listen Explore Library Community You
- PASS an older site opens its own page for adding songs: OLDER SITE /songs/new
- PASS and again while it is open
- FAIL once the site is new, both are still there: /songs/new Skip to content Back Explore Add songs Something went wrong No suitable key or wrong key type. TRY AGAIN Listen Explore Library Community You
- FAIL Choose files is on the page: Skip to content Back Explore Add songs Something went wrong No suitable key or wrong key type. TRY AGAIN Listen Explore Library Community You
- FAIL two files shared from the phone's own Files app open in the box: /songs/new Skip to content Back Explore Add songs Something went wrong No suitable key or wrong key type. TRY AGAIN Listen Explore Library Community You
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
- FAIL a Suno link shared from cold opens in the box, with its name: undefined 
- PASS and nothing is added by itself
- FAIL the phone let go of it: 1798794351266-b3cce094
- FAIL the button waits for the person
- FAIL a second share joins the open list, without loading the page again: undefined 
- FAIL a share while ONUS shows another page goes to the box, without loading the page again: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 Skip to content Back Listen SIGN IN CREATE ACCOUNT Welcome back Continue with Google GitHub Discord or use your email Email Password Show password SIGN IN Forgot password? Email me a link Can't get in? By creating an account, you agree to the Terms and Privacy notice. Listen Explore Library Communit
- PASS Back goes to the page from before: /challenges/52225014-41c7-4cbf-9dc8-d32fc699d323, then /challenges/52225014-41c7-4cbf-9dc8-d32fc699d323
- FAIL opened again from the recent apps, an old share doesn't come back: /
- FAIL Demo Lantern.mp3 (0.6 MB) opens in the box with the title inside it: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 Skip to content Back You SIGN IN CREATE ACCOUNT Welcome back Continue with Google GitHub Discord or use your email Email Password Show password SIGN IN Forgot password? Email me a link Can't get in? By creating an account, you agree to the Terms and Privacy notice. Listen Explore Library Community Y
- FAIL Demo Lantern.mp3: nothing added by itself, and the copy is gone from the phone: 1798794351266-b3cce094,1798794589735-0ee3dfbf,1798795152283-446f5662,1798795180462-21ff3cc9,1798795239800-a7b94efc
- FAIL Demo Big.wav (28.6 MB) opens in the box with the title inside it: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 Skip to content Back You SIGN IN CREATE ACCOUNT Welcome back Continue with Google GitHub Discord or use your email Email Password Show password SIGN IN Forgot password? Email me a link Can't get in? By creating an account, you agree to the Terms and Privacy notice. Listen Explore Library Community Y
- FAIL Demo Big.wav: nothing added by itself, and the copy is gone from the phone: 1798794351266-b3cce094,1798794589735-0ee3dfbf,1798795152283-446f5662,1798795180462-21ff3cc9,1798795239800-a7b94efc,1798795269891-72a62f06
- FAIL Demo songs.zip (0.9 MB) opens in the box with the title inside it: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 Skip to content Back You SIGN IN CREATE ACCOUNT Welcome back Continue with Google GitHub Discord or use your email Email Password Show password SIGN IN Forgot password? Email me a link Can't get in? By creating an account, you agree to the Terms and Privacy notice. Listen Explore Library Community Y
- FAIL Demo songs.zip: nothing added by itself, and the copy is gone from the phone: 1798794351266-b3cce094,1798794589735-0ee3dfbf,1798795152283-446f5662,1798795180462-21ff3cc9,1798795239800-a7b94efc,1798795269891-72a62f06,1798795300146-47f715b5
- PASS ONUS's own files can't be shared in: Skip to content Back You SIGN IN CREATE ACCOUNT Welcome back Continue with Google GitHub Discord or use your email Email Password Show password SIGN IN Forgot password? Email me a link Can't get in? B
- PASS a file path can't be shared in: Skip to content Back You SIGN IN CREATE ACCOUNT Welcome back Continue with Google GitHub Discord or use your email Email Password Show password SIGN IN Forgot password? Email me a link Can't get in? B
- FAIL signed out, it asks to sign in first, and the song waits: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 1798794351266-b3cce094,1798794589735-0ee3dfbf,1798795152283-446f5662,1798795180462-21ff3cc9,1798795239800-a7b94efc,1798795269891-72a62f06,1798795300146-47f715b5,1798795330539-e994c914,1798795340645-8e3a054f,1798795350548-7c9b2821
- FAIL after signing in the song is in the box: /songs/new Skip to content Back Explore Add songs Something went wrong No suitable key or wrong key type. TRY AGAIN Listen Explore Library Community You
- PASS an older site opens its own page for adding songs: OLDER SITE /songs/new
- PASS and again while it is open
- FAIL once the site is new, both are still there: /songs/new Skip to content Back Explore Add songs Something went wrong No suitable key or wrong key type. TRY AGAIN Listen Explore Library Community You
- FAIL Choose files is on the page: Skip to content Back Explore Add songs Something went wrong No suitable key or wrong key type. TRY AGAIN Listen Explore Library Community You
- FAIL two files shared from the phone's own Files app open in the box: /songs/new Skip to content Back Explore Add songs Something went wrong No suitable key or wrong key type. TRY AGAIN Listen Explore Library Community You
- PASS no crash

## sizes-newest: sdk_gphone64_x86_64, Android 17, web view 149.0.7827.5

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|---|
| phone | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 24 0 | 0 0 1080 2400 | pass | pass (at 19 s) | pass (1080x2400) | pass |
| phone-on-its-side | 914 x 411 at 2.625 | side, side | none  | 24 0 24 49 | 0 0 2400 1080 | pass | pass (at 25 s, 0 ms lost) | pass (2400x1080) | pass |
| flip-outside | 474 x 524 at 2 | mini, bottom | none  | 28 0 24 0 | 0 0 948 1048 | pass | pass (at 30 s, 2 ms lost) | pass (948x1048) | pass |
| flip-outside-turned | 524 x 474 at 2 | mini, bottom | none  | 24 0 24 28 | 0 0 1048 948 | pass | pass (at 35 s, 66 ms lost) | pass (1048x948) | pass |
| iphone-duo-closed | 466 x 678 at 2 | phone, bottom | none  | 36 0 24 0 | 0 0 932 1356 | pass | pass (at 40 s, -3 ms lost) | pass (932x1356) | pass |
| iphone-duo-open | 669 x 951 at 2 | wide, bottom | none  | 51 0 32 0 | 0 0 1338 1902 | pass | pass (at 45 s, 31 ms lost) | pass (1338x1902) | pass |
| iphone-duo-open-turned | 951 x 669 at 2 | wide, side | none  | 24 0 32 51 | 0 0 1902 1338 | pass | pass (at 50 s, 6 ms lost) | pass (1902x1338) | pass |
| fold7-open | 656 x 728 at 2 | wide, bottom | none  | 39 0 32 0 | 0 0 1312 1456 | pass | pass (at 56 s, -2 ms lost) | pass (1312x1456) | pass |
| phone-again | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 24 0 | 0 0 1080 2400 | pass | pass (at 61 s, 32 ms lost) | pass (1080x2400) | pass |
| phone-larger-text | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 24 0 | 0 0 1080 2400 | pass | pass (at 66 s, -2 ms lost) | pass (1080x2400) | pass |
| phone-normal-text | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 24 0 | 0 0 1080 2400 | pass | pass (at 72 s, 2 ms lost) | pass (1080x2400) | pass |

Notes:

- with nothing happening for 8 s the song lost 10 ms
- width of the same words: 288 px with larger text, 221 px after
- the player never stopped or waited, from the first step to the last

## sizes: sdk_gphone64_x86_64, Android 14, web view 113.0.5672.136

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|---|
| phone | 412 x 842 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 128 1080 2337 | pass | pass (at 19 s) | pass (1080x2400) | pass |
| phone-on-its-side | 866 x 364 at 2.625 | side, side | none  | 0 0 0 0 | 128 63 2400 1017 | pass | pass (at 24 s, 0 ms lost) | pass (2400x1080) | pass |
| flip-outside | 474 x 472 at 2 | mini, bottom | none  | 0 0 0 0 | 0 56 948 1000 | pass | pass (at 30 s, -2 ms lost) | pass (948x1048) | pass |
| flip-outside-turned | 496 x 426 at 2 | mini, bottom | none  | 0 0 0 0 | 56 48 1048 900 | pass | pass (at 35 s, 27 ms lost) | pass (1048x948) | pass |
| iphone-duo-closed | 466 x 618 at 2 | phone, bottom | none  | 0 0 0 0 | 0 72 932 1308 | pass | pass (at 40 s, 13 ms lost) | pass (932x1356) | pass |
| iphone-duo-open | 669 x 841 at 2 | wide, bottom | none  | 0 0 0 0 | 0 101 1338 1782 | pass | pass (at 46 s, 45 ms lost) | pass (1338x1902) | pass |
| iphone-duo-open-turned | 901 x 585 at 2 | wide, side | none  | 0 0 0 0 | 101 48 1902 1218 | pass | pass (at 51 s, -11 ms lost) | pass (1902x1338) | pass |
| fold7-open | 656 x 629 at 2 | wide, bottom | none  | 0 0 0 0 | 0 78 1312 1336 | pass | pass (at 56 s, 18 ms lost) | pass (1312x1456) | pass |
| phone-again | 412 x 842 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 128 1080 2337 | pass | pass (at 62 s, 21 ms lost) | pass (1080x2400) | pass |
| phone-larger-text | 412 x 842 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 128 1080 2337 | pass | pass (at 67 s, 13 ms lost) | pass (1080x2400) | pass |
| phone-normal-text | 412 x 842 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 128 1080 2337 | pass | pass (at 72 s, 1 ms lost) | pass (1080x2400) | pass |

Notes:

- with nothing happening for 8 s the song lost 64 ms
- width of the same words: 288 px with larger text, 221 px after
- the player never stopped or waited, from the first step to the last
