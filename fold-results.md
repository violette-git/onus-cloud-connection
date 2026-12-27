# Fold check, run 79 (c5251d2e2147c0fcf61cacb4baa128a9707cb653)

## book-newest: sdk_gphone64_x86_64, Android 17, web view 149.0.7827.5

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|---|
| open | 841 x 701 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 20 s) | pass (2208x1840) | pass |
| half-folded | 841 x 701 at 2.625 | wide, side | half-vertical 420.57px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 29 s, 2 ms lost) | pass (2208x1840) | pass |
| open-again | 841 x 701 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 37 s, 3 ms lost) | pass (2208x1840) | pass |
| closed | 411 x 797 at 2.625 | phone, bottom | none  | 42 0 24 0 | 0 0 1080 2092 | pass | pass (at 46 s, -3 ms lost) | pass (1080x2092) | pass |
| closed-on-its-side | 797 x 411 at 2.625 | side, side | none  | 29 0 24 42 | 0 0 2092 1080 | pass | pass (at 51 s, -4 ms lost) | pass (2092x1080) | pass |
| opened-while-playing | 841 x 701 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 60 s, 22 ms lost) | pass (2208x1840) | pass |
| open-turned | 701 x 841 at 2.625 | wide, bottom | flat-horizontal 0px 420.57px 700.95px 0px | 29 0 32 0 | 0 0 1840 2208 | pass | pass (at 65 s, -5 ms lost) | pass (1840x2208) | pass |
| half-turned | 701 x 841 at 2.625 | wide, bottom | half-horizontal 0px 420.57px 700.95px 0px | 29 0 32 0 | 0 0 1840 2208 | pass | pass (at 73 s, 215 ms lost) | pass (1840x2208) | pass |
| two-folds | 841 x 701 at 2.625 | wide, side | half-vertical 560.76px 0px 0px 700.95px | 29 0 32 0 | 0 0 2208 1840 | pass | pass (at 82 s, 0 ms lost) | pass (2208x1840) | pass |

Notes:

- with nothing happening for 8 s the song lost 28 ms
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
| half-folded | 842 x 613 at 2.625 | wide, side | half-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 28 s, 2 ms lost) | pass (2208x1840) | pass |
| open-again | 842 x 613 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 37 s, -2 ms lost) | pass (2208x1840) | pass |
| closed | 412 x 732 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 110 1080 2029 | pass | pass (at 46 s, -2 ms lost) | pass (1080x2092) | pass |
| closed-on-its-side | 756 x 360 at 2.625 | side, side | none  | 0 0 0 0 | 110 74 2092 1017 | pass | pass (at 52 s, 168 ms lost) | pass (2092x1080) | pass |
| opened-while-playing | 842 x 613 at 2.625 | wide, side | flat-vertical 420.57px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 61 s, 47 ms lost) | pass (2208x1840) | pass |
| open-turned | 701 x 753 at 2.625 | wide, bottom | flat-horizontal 0px 392.38px 700.95px 0px | 0 0 0 0 | 0 74 1840 2050 | pass | pass (at 67 s, -8 ms lost) | pass (1840x2208) | pass |
| half-turned | 701 x 753 at 2.625 | wide, bottom | half-horizontal 0px 392.38px 700.95px 0px | 0 0 0 0 | 0 74 1840 2050 | pass | pass (at 75 s, 187 ms lost) | pass (1840x2208) | pass |
| two-folds | 842 x 613 at 2.625 | wide, side | half-vertical 560.76px 0px 0px 612.57px | 0 0 0 0 | 0 74 2208 1682 | pass | pass (at 84 s, -4 ms lost) | pass (2208x1840) | pass |

Notes:

- with nothing happening for 8 s the song lost 9 ms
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
| half-folded | 360 x 831 at 3 | phone, bottom | half-horizontal 0px 415.33px 360px 0px | 0 0 0 0 | 0 72 1080 2564 | pass | pass (at 23 s, -5 ms lost) | pass (1080x2636) | pass |
| half-on-its-side | 879 x 312 at 3 | side, side | half-vertical 439.33px 0px 0px 312px | 0 0 0 0 | 0 72 2636 1008 | pass | pass (at 28 s, 2 ms lost) | pass (2636x1080) | pass |
| closed-outside-screen | 474 x 476 at 2 | mini, bottom | none  | 0 0 0 0 | 0 48 948 1000 | pass | pass (at 33 s, 34 ms lost) | pass (948x1048) | pass |
| open-again | 360 x 831 at 3 | phone, bottom | flat-horizontal 0px 415.33px 360px 0px | 0 0 0 0 | 0 72 1080 2564 | pass | pass (at 39 s, -2 ms lost) | pass (1080x2636) | pass |
| on-its-side | 879 x 312 at 3 | side, side | flat-vertical 439.33px 0px 0px 312px | 0 0 0 0 | 0 72 2636 1008 | pass | pass (at 44 s, 1 ms lost) | pass (2636x1080) | pass |

Notes:

- with nothing happening for 8 s the song lost -24 ms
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
- FAIL a Suno link shared from cold opens in the box, with its name: /songs/new?shared=1 Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the f
- PASS and nothing is added by itself
- FAIL the phone let go of it: 1798361725518-948ee6fc,1798361725590-7cadc6f1
- FAIL the button waits for the person
- FAIL a second share joins the open list, without loading the page again: /songs/new?shared=1 Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the f
- FAIL a share while ONUS shows another page goes to the box, without loading the page again: /songs/new?shared=1 Skip to content Back Listen Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the fu
- FAIL Back goes to the page from before: /songs/new?shared=1
- FAIL opened again from the recent apps, an old share doesn't come back: /songs/new?shared=1
- FAIL Demo Lantern.mp3 (0.6 MB) opens in the box with the title inside it: /songs/new?shared=1 Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the f
- FAIL Demo Lantern.mp3: nothing added by itself, and the copy is gone from the phone: 1798361725518-948ee6fc,1798361725590-7cadc6f1,1798361761863-7071a313,1798361797538-948daea4,1798361826713-d895dcbf,1798361845352-061e0e29,1798361845488-5742b690
- FAIL Demo Big.wav (28.6 MB) opens in the box with the title inside it: /songs/new?shared=1 Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the f
- FAIL Demo Big.wav: nothing added by itself, and the copy is gone from the phone: 1798361725518-948ee6fc,1798361725590-7cadc6f1,1798361761863-7071a313,1798361797538-948daea4,1798361826713-d895dcbf,1798361845352-061e0e29,1798361845488-5742b690,1798361877409-d8ad5dfb,1798361877573-b1877513
- FAIL Demo songs.zip (0.9 MB) opens in the box with the title inside it: /songs/new?shared=1 Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the f
- FAIL Demo songs.zip: nothing added by itself, and the copy is gone from the phone: 1798361725590-7cadc6f1,1798361761863-7071a313,1798361797538-948daea4,1798361826713-d895dcbf,1798361845352-061e0e29,1798361845488-5742b690,1798361877409-d8ad5dfb,1798361877573-b1877513,1798361909206-b51f4976,1798361909413-a563869e
- PASS ONUS's own files can't be shared in: Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 
- PASS a file path can't be shared in: Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 
- FAIL signed out, it asks to sign in first, and the song waits: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 1798361877409-d8ad5dfb,1798361877573-b1877513,1798361909206-b51f4976,1798361909413-a563869e,1798361941345-21c76df5,1798361941387-fdb00bbc,1798361952438-19325139,1798361952483-7ffa0e78,1798361963798-2363fdfc,1798361963806-ccff8c14
- FAIL after signing in the song is in the box: /songs/new?shared=1 Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the f
- PASS an older site opens its own page for adding songs: OLDER SITE /songs/new
- PASS and again while it is open
- FAIL once the site is new, both are still there: /songs/new?shared=1 Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the f
- FAIL Choose files opens the phone's picker: topResumedActivity=ActivityRecord{4c09d05 u0 com.spottventures.onus/.MainActivity t19}
- FAIL a song and a ZIP picked together are both read: /songs/new Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the f
- FAIL the phone's Files app shows the songs: topResumedActivity=ActivityRecord{c238b03 u0 com.google.android.documentsui/com.android.documentsui.files.FilesActivity t20}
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
- FAIL a Suno link shared from cold opens in the box, with its name: /songs/new?shared=1 Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the full form Listen Explore Library Community You 
- PASS and nothing is added by itself
- FAIL the phone let go of it: 1798361730602-fbc64f0e,1798361730632-ae5c0e50
- FAIL the button waits for the person
- FAIL a second share joins the open list, without loading the page again: /songs/new?shared=1 Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the full form Listen Explore Library Community You 
- FAIL a share while ONUS shows another page goes to the box, without loading the page again: /songs/new?shared=1 Skip to content Back Listen Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the full form Listen Explore Library Community You ,
- FAIL Back goes to the page from before: /songs/new?shared=1
- FAIL opened again from the recent apps, an old share doesn't come back: /songs/new?shared=1
- FAIL Demo Lantern.mp3 (0.6 MB) opens in the box with the title inside it: /songs/new?shared=1 Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the full form Listen Explore Library Community You 
- FAIL Demo Lantern.mp3: nothing added by itself, and the copy is gone from the phone: 1798361730602-fbc64f0e,1798361730632-ae5c0e50,1798361764186-d6605fa2,1798361798166-360b93cd,1798361826390-f64690ef,1798361843381-d8f8a098,1798361843431-b4453a82
- FAIL Demo Big.wav (28.6 MB) opens in the box with the title inside it: /songs/new?shared=1 Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the full form Listen Explore Library Community You 
- FAIL Demo Big.wav: nothing added by itself, and the copy is gone from the phone: 1798361730602-fbc64f0e,1798361730632-ae5c0e50,1798361764186-d6605fa2,1798361798166-360b93cd,1798361826390-f64690ef,1798361843381-d8f8a098,1798361843431-b4453a82,1798361873797-c0a3289d,1798361873966-c026b0a2
- FAIL Demo songs.zip (0.9 MB) opens in the box with the title inside it: /songs/new?shared=1 Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the full form Listen Explore Library Community You 
- FAIL Demo songs.zip: nothing added by itself, and the copy is gone from the phone: 1798361730632-ae5c0e50,1798361764186-d6605fa2,1798361798166-360b93cd,1798361826390-f64690ef,1798361843381-d8f8a098,1798361843431-b4453a82,1798361873797-c0a3289d,1798361873966-c026b0a2,1798361904870-37ce46e3,1798361904932-2684545c
- PASS ONUS's own files can't be shared in: Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. Or paste Suno links 1 song on your page has no file yet Made with 
- PASS a file path can't be shared in: Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. Or paste Suno links 1 song on your page has no file yet Made with 
- FAIL signed out, it asks to sign in first, and the song waits: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 1798361873797-c0a3289d,1798361873966-c026b0a2,1798361904870-37ce46e3,1798361904932-2684545c,1798361935167-bbd2f13c,1798361935205-7c735a9a,1798361945466-c021c70c,1798361945509-c61e64ae,1798361956006-6e482330,1798361956024-0cd16bd0
- FAIL after signing in the song is in the box: /songs/new?shared=1 Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the full form Listen Explore Library Community You 
- PASS an older site opens its own page for adding songs: OLDER SITE /songs/new
- PASS and again while it is open
- FAIL once the site is new, both are still there: /songs/new?shared=1 Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the full form Listen Explore Library Community You 
- PASS Choose files opens the phone's picker: topResumedActivity=ActivityRecord{240875854 u0 com.google.android.documentsui/com.android.documentsui.picker.PickActivity t19}
- FAIL a song and a ZIP picked together are both read: /songs/new Demo Zip One Ready Open details / Demo Zip Two Ready Open details
- FAIL the phone's Files app shows the songs: topResumedActivity=ActivityRecord{240092167 u0 com.google.android.documentsui/com.android.documentsui.files.FilesActivity t20}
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
- FAIL a Suno link shared from cold opens in the box, with its name: /songs/new?shared=1 Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the f
- PASS and nothing is added by itself
- FAIL the phone let go of it: 1798361695894-cb9bd7a2,1798361695902-2e803ced
- FAIL the button waits for the person
- FAIL a second share joins the open list, without loading the page again: /songs/new?shared=1 Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the f
- FAIL a share while ONUS shows another page goes to the box, without loading the page again: /songs/new?shared=1 Skip to content Back Listen Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the fu
- FAIL Back goes to the page from before: /songs/new?shared=1
- FAIL opened again from the recent apps, an old share doesn't come back: /songs/new?shared=1
- FAIL Demo Lantern.mp3 (0.6 MB) opens in the box with the title inside it: /songs/new?shared=1 Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the f
- FAIL Demo Lantern.mp3: nothing added by itself, and the copy is gone from the phone: 1798361695894-cb9bd7a2,1798361695902-2e803ced,1798361727538-045e3fdd,1798361761653-72c87fe9,1798361789912-c0b98f9a,1798361807172-d4197abd,1798361807188-a15be1be
- FAIL Demo Big.wav (28.6 MB) opens in the box with the title inside it: /songs/new?shared=1 Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the f
- FAIL Demo Big.wav: nothing added by itself, and the copy is gone from the phone: 1798361695894-cb9bd7a2,1798361695902-2e803ced,1798361727538-045e3fdd,1798361761653-72c87fe9,1798361789912-c0b98f9a,1798361807172-d4197abd,1798361807188-a15be1be,1798361837408-43c1f5e7,1798361837563-31413299
- FAIL Demo songs.zip (0.9 MB) opens in the box with the title inside it: /songs/new?shared=1 Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the f
- FAIL Demo songs.zip: nothing added by itself, and the copy is gone from the phone: 1798361695902-2e803ced,1798361727538-045e3fdd,1798361761653-72c87fe9,1798361789912-c0b98f9a,1798361807172-d4197abd,1798361807188-a15be1be,1798361837408-43c1f5e7,1798361837563-31413299,1798361868043-0b4444f6,1798361868073-95799e63
- PASS ONUS's own files can't be shared in: Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 
- PASS a file path can't be shared in: Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 
- FAIL signed out, it asks to sign in first, and the song waits: /auth?next=%2Fsongs%2Fnew%3Fshared%3D1 1798361837408-43c1f5e7,1798361837563-31413299,1798361868043-0b4444f6,1798361868073-95799e63,1798361899092-27d663c3,1798361899100-053d1161,1798361909161-5aa76a48,1798361909174-b5564c19,1798361919626-a928ba5b,1798361919637-950b74f5
- FAIL after signing in the song is in the box: /songs/new?shared=1 Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the f
- PASS an older site opens its own page for adding songs: OLDER SITE /songs/new
- PASS and again while it is open
- FAIL once the site is new, both are still there: /songs/new?shared=1 Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the f
- FAIL Choose files opens the phone's picker: topResumedActivity=ActivityRecord{4b72c68 u0 com.spottventures.onus/.MainActivity t19}
- FAIL a song and a ZIP picked together are both read: /songs/new Skip to content Back Explore Add songs PUT YOUR SONG FILES IN HERE CHOOSE FILES MP3, WAV or M4A, or the ZIP from Suno's Download All. You can also drop them anywhere on this page. Or paste Suno links 1 song on your page has no file yet Made with another tool, or want to fill in everything? Use the f
- FAIL the phone's Files app shows the songs: topResumedActivity=ActivityRecord{4cbae67 u0 com.google.android.documentsui/com.android.documentsui.files.FilesActivity t20}
- PASS no crash

## sizes-newest: sdk_gphone64_x86_64, Android 17, web view 149.0.7827.5

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|---|
| phone | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 24 0 | 0 0 1080 2400 | pass | pass (at 19 s) | pass (1080x2400) | pass |
| phone-on-its-side | 914 x 411 at 2.625 | side, side | none  | 24 0 24 49 | 0 0 2400 1080 | pass | pass (at 25 s, 4 ms lost) | pass (2400x1080) | pass |
| flip-outside | 474 x 524 at 2 | mini, bottom | none  | 28 0 24 0 | 0 0 948 1048 | pass | pass (at 30 s, 0 ms lost) | pass (948x1048) | pass |
| flip-outside-turned | 524 x 474 at 2 | mini, bottom | none  | 24 0 24 28 | 0 0 1048 948 | pass | pass (at 35 s, 85 ms lost) | pass (1048x948) | pass |
| iphone-duo-closed | 466 x 678 at 2 | phone, bottom | none  | 36 0 24 0 | 0 0 932 1356 | pass | pass (at 40 s, 2 ms lost) | pass (932x1356) | pass |
| iphone-duo-open | 669 x 951 at 2 | wide, bottom | none  | 51 0 32 0 | 0 0 1338 1902 | pass | pass (at 45 s, -2 ms lost) | pass (1338x1902) | pass |
| iphone-duo-open-turned | 951 x 669 at 2 | wide, side | none  | 24 0 32 51 | 0 0 1902 1338 | pass | pass (at 50 s, 8 ms lost) | pass (1902x1338) | pass |
| fold7-open | 656 x 728 at 2 | wide, bottom | none  | 39 0 32 0 | 0 0 1312 1456 | pass | pass (at 56 s, -7 ms lost) | pass (1312x1456) | pass |
| phone-again | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 24 0 | 0 0 1080 2400 | pass | pass (at 61 s, 1 ms lost) | pass (1080x2400) | pass |
| phone-larger-text | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 24 0 | 0 0 1080 2400 | pass | pass (at 66 s, 0 ms lost) | pass (1080x2400) | pass |
| phone-normal-text | 411 x 914 at 2.625 | phone, bottom | none  | 49 0 24 0 | 0 0 1080 2400 | pass | pass (at 71 s, 53 ms lost) | pass (1080x2400) | pass |

Notes:

- with nothing happening for 8 s the song lost 1 ms
- width of the same words: 288 px with larger text, 221 px after
- the player never stopped or waited, from the first step to the last

## sizes: sdk_gphone64_x86_64, Android 14, web view 113.0.5672.136

| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |
|---|---|---|---|---|---|---|---|---|---|
| phone | 412 x 842 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 128 1080 2337 | pass | pass (at 19 s) | pass (1080x2400) | pass |
| phone-on-its-side | 866 x 364 at 2.625 | side, side | none  | 0 0 0 0 | 128 63 2400 1017 | pass | pass (at 26 s, 22 ms lost) | pass (2400x1080) | pass |
| flip-outside | 474 x 472 at 2 | mini, bottom | none  | 0 0 0 0 | 0 56 948 1000 | pass | pass (at 32 s, 75 ms lost) | pass (948x1048) | pass |
| flip-outside-turned | 496 x 426 at 2 | mini, bottom | none  | 0 0 0 0 | 56 48 1048 900 | pass | pass (at 38 s, 1 ms lost) | pass (1048x948) | pass |
| iphone-duo-closed | 466 x 618 at 2 | phone, bottom | none  | 0 0 0 0 | 0 72 932 1308 | pass | pass (at 45 s, 30 ms lost) | pass (932x1356) | pass |
| iphone-duo-open | 669 x 841 at 2 | wide, bottom | none  | 0 0 0 0 | 0 101 1338 1782 | pass | pass (at 51 s, 116 ms lost) | pass (1338x1902) | pass |
| iphone-duo-open-turned | 901 x 585 at 2 | wide, side | none  | 0 0 0 0 | 101 48 1902 1218 | pass | pass (at 57 s, 153 ms lost) | pass (1902x1338) | pass |
| fold7-open | 656 x 629 at 2 | wide, bottom | none  | 0 0 0 0 | 0 78 1312 1336 | pass | pass (at 63 s, 12 ms lost) | pass (1312x1456) | pass |
| phone-again | 412 x 842 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 128 1080 2337 | pass | pass (at 70 s, 1 ms lost) | pass (1080x2400) | pass |
| phone-larger-text | 412 x 842 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 128 1080 2337 | pass | pass (at 75 s, -4 ms lost) | pass (1080x2400) | pass |
| phone-normal-text | 412 x 842 at 2.625 | phone, bottom | none  | 0 0 0 0 | 0 128 1080 2337 | pass | pass (at 81 s, 50 ms lost) | pass (1080x2400) | pass |

Notes:

- with nothing happening for 8 s the song lost 45 ms
- width of the same words: 288 px with larger text, 221 px after
- the player never stopped or waited, from the first step to the last
