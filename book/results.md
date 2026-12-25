## book: Android 14, web view 113.0.5672.136

| Check | Result | Seen |
|---|---|---|
| Tap a song in a list | pass | one tap, sound after 6.7 s |
| Android's pause stops the box (1) | pass |  |
| Giving the sound back starts it again (1) | pass |  |
| Android's pause stops the box (2) | pass |  |
| Giving the sound back starts it again (2) | pass |  |
| Android's pause stops the box (3) | pass |  |
| Giving the sound back starts it again (3) | pass |  |
| Pause in the box | pass |  |
| Play in the box | pass |  |
| Play in the box while Android holds it | pass |  |
| Goes on after a minute's pause | pass |  |

- the app's page answered after 6 s
- start: box plays at 5.8 s; Android said [["start",true],[1798233834398,true,false]]; clock 1798233837414
- after Android's pause: box is quiet at 7.0 s; Android said []; clock 1798233841087
- after giving it back: box plays at 10.0 s; Android said []; clock 1798233844953
- after Android's pause: box is quiet at 10.8 s; Android said []; clock 1798233848514
- after giving it back: box plays at 13.9 s; Android said []; clock 1798233852585
- after Android's pause: box is quiet at 15.1 s; Android said []; clock 1798233856221
- after giving it back: box plays at 18.1 s; Android said []; clock 1798233860211
- after pause in the box: box is quiet at 20.0 s; Android said [[1798233861880,true,false]]; clock 1798233867604
- then: box is quiet at 20.0 s; Android said []; clock 1798233871161
- a pause and play from Android while the box is paused by hand: false
- after play in the box: box plays at 23.0 s; Android said []; clock 1798233874233
- then: box plays at 26.1 s; Android said []; clock 1798233879391
- then: box plays at 29.1 s; Android said [[1798233889489,true,true],[1798233891694,false,true],[1798233897695,false,true],[1798233900410,false,true],[1798233944487,false,false],[1798233944487,true,false]]; clock 1798233947514
- 12-25 21:23:50:855 requestAudioFocus() from uid/pid 10192/4058 AA=USAGE_MEDIA/CONTENT_TYPE_UNKNOWN clientId=android.media.AudioManager@d93b866org.chromium.content.browser.AudioFocusDelegate@ef8c7a7 callingPack=com.spottv
- 12-25 21:23:57:854 requestAudioFocus() from uid/pid 10192/4058 AA=USAGE_MEDIA/CONTENT_TYPE_MUSIC clientId=android.media.AudioManager@eec1454com.spottventures.onus.player.OnusOtherPlugin$$ExternalSyntheticLambda2@5ae6ffd 
- 12-25 21:24:01:505 abandonAudioFocus() from uid/pid 10192/4058 clientId=android.media.AudioManager@eec1454com.spottventures.onus.player.OnusOtherPlugin$$ExternalSyntheticLambda2@5ae6ffd
- 12-25 21:24:05:201 requestAudioFocus() from uid/pid 10192/4058 AA=USAGE_MEDIA/CONTENT_TYPE_MUSIC clientId=android.media.AudioManager@eec1454com.spottventures.onus.player.OnusOtherPlugin$$ExternalSyntheticLambda2@5ae6ffd 
- 12-25 21:24:09:073 abandonAudioFocus() from uid/pid 10192/4058 clientId=android.media.AudioManager@eec1454com.spottventures.onus.player.OnusOtherPlugin$$ExternalSyntheticLambda2@5ae6ffd
- 12-25 21:24:13:050 requestAudioFocus() from uid/pid 10192/4058 AA=USAGE_MEDIA/CONTENT_TYPE_MUSIC clientId=android.media.AudioManager@eec1454com.spottventures.onus.player.OnusOtherPlugin$$ExternalSyntheticLambda2@5ae6ffd 
- 12-25 21:24:16:766 abandonAudioFocus() from uid/pid 10192/4058 clientId=android.media.AudioManager@eec1454com.spottventures.onus.player.OnusOtherPlugin$$ExternalSyntheticLambda2@5ae6ffd
- 12-25 21:24:27:608 requestAudioFocus() from uid/pid 10192/4058 AA=USAGE_MEDIA/CONTENT_TYPE_MUSIC clientId=android.media.AudioManager@eec1454com.spottventures.onus.player.OnusOtherPlugin$$ExternalSyntheticLambda2@5ae6ffd 
- 12-25 21:24:28:152 abandonAudioFocus() from uid/pid 10192/4058 clientId=android.media.AudioManager@eec1454com.spottventures.onus.player.OnusOtherPlugin$$ExternalSyntheticLambda2@5ae6ffd
- 12-25 21:24:31:206 requestAudioFocus() from uid/pid 10192/4058 AA=USAGE_MEDIA/CONTENT_TYPE_UNKNOWN clientId=android.media.AudioManager@d93b866org.chromium.content.browser.AudioFocusDelegate@ef8c7a7 callingPack=com.spottv
- 12-25 21:24:34:237 requestAudioFocus() from uid/pid 10192/4058 AA=USAGE_MEDIA/CONTENT_TYPE_MUSIC clientId=android.media.AudioManager@eec1454com.spottventures.onus.player.OnusOtherPlugin$$ExternalSyntheticLambda2@5ae6ffd 
- 12-25 21:24:36:368 requestAudioFocus() from uid/pid 10192/4058 AA=USAGE_MEDIA/CONTENT_TYPE_UNKNOWN clientId=android.media.AudioManager@d93b866org.chromium.content.browser.AudioFocusDelegate@ef8c7a7 callingPack=com.spottv
