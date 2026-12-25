## sizes: Android 17, web view 149.0.7827.5

| Check | Result | Seen |
|---|---|---|
| Tap a song in a list | pass | one tap, sound after 6.0 s |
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

- the app's page answered after 5 s
- start: box plays at 5.8 s; Android said [["start",true],[1798233865518,true,false]]; clock 1798233869222
- after Android's pause: box is quiet at 7.2 s; Android said []; clock 1798233873065
- after giving it back: box plays at 10.3 s; Android said []; clock 1798233876989
- after Android's pause: box is quiet at 11.4 s; Android said []; clock 1798233880743
- after giving it back: box plays at 14.5 s; Android said []; clock 1798233884919
- after Android's pause: box is quiet at 15.9 s; Android said []; clock 1798233888715
- after giving it back: box plays at 19.1 s; Android said []; clock 1798233893072
- after pause in the box: box is quiet at 21.2 s; Android said [[1798233894775,true,false]]; clock 1798233900443
- then: box is quiet at 21.2 s; Android said []; clock 1798233903999
- a pause and play from Android while the box is paused by hand: false
- after play in the box: box plays at 24.3 s; Android said []; clock 1798233907061
- then: box plays at 27.3 s; Android said []; clock 1798233912168
- then: box plays at 30.3 s; Android said [[1798233922212,true,true],[1798233924506,false,true],[1798233929509,false,true],[1798233932193,false,true],[1798233977266,false,false],[1798233977266,false,false],[1798233977266,true,false]]; clock 1798233980274
- AudioPlaybackConfiguration piid:63 deviceIds:[] type:android.media.SoundPool u/pid:1000/658 state:idle attr:AudioAttributes: usage=USAGE_ASSISTANCE_SONIFICATION content=CONTENT_TYPE_SONIFICATION flags=0x800(FLAG_MUTE_HAP
- (not logged)  AudioPlaybackConfiguration piid:71 deviceIds:[] type:android.media.SoundPool u/pid:1000/658 state:idle attr:AudioAttributes: usage=USAGE_ASSISTANCE_SONIFICATION content=CONTENT_TYPE_SONIFICATION flags=0x800
- AudioPlaybackConfiguration piid:79 deviceIds:[] type:android.media.SoundPool u/pid:10197/1153 state:idle attr:AudioAttributes: usage=USAGE_ASSISTANCE_SONIFICATION content=CONTENT_TYPE_SONIFICATION flags=0x800(FLAG_MUTE_H
- AudioPlaybackConfiguration piid:111 deviceIds:[2] type:AAudio u/pid:10237/2743 state:started attr:AudioAttributes: usage=USAGE_MEDIA content=CONTENT_TYPE_UNKNOWN source=DEFAULT flags=0x400(FLAG_NO_MEDIA_PROJECTION)  tags
- 12-25 21:24:00:682 abandonAudioFocus() from uid/pid 10237/2743 clientId=android.media.AudioManager@b6a51d3com.spottventures.onus.player.OnusOtherPlugin$$ExternalSyntheticLambda2@d655110 callingPack=com.spottventures.onus
- 12-25 21:24:22:964 requestAudioFocus() from uid/pid 10237/2743 AA=USAGE_MEDIA/CONTENT_TYPE_UNKNOWN clientId=android.media.AudioManager@d6535adorg.chromium.content.browser.AudioFocusDelegate@b40c0e2 callingPack=com.spottv
- 12-25 21:24:29:782 requestAudioFocus() from uid/pid 10237/2743 AA=USAGE_MEDIA/CONTENT_TYPE_MUSIC clientId=android.media.AudioManager@67a1ccfcom.spottventures.onus.player.OnusOtherPlugin$$ExternalSyntheticLambda2@ddf865c 
- 12-25 21:24:29:783 focus owner: android.media.AudioManager@d6535adorg.chromium.content.browser.AudioFocusDelegate@b40c0e2 in uid: 10237 pack: com.spottventures.onus code: -2 event: handleLoss
- 12-25 21:24:33:434 abandonAudioFocus() from uid/pid 10237/2743 clientId=android.media.AudioManager@67a1ccfcom.spottventures.onus.player.OnusOtherPlugin$$ExternalSyntheticLambda2@ddf865c callingPack=com.spottventures.onus
- 12-25 21:24:33:436 focus owner: android.media.AudioManager@d6535adorg.chromium.content.browser.AudioFocusDelegate@b40c0e2 in uid: 10237 pack: com.spottventures.onus code: 1 event: handleGain
- 12-25 21:24:37:559 requestAudioFocus() from uid/pid 10237/2743 AA=USAGE_MEDIA/CONTENT_TYPE_MUSIC clientId=android.media.AudioManager@67a1ccfcom.spottventures.onus.player.OnusOtherPlugin$$ExternalSyntheticLambda2@ddf865c 
- 12-25 21:24:37:568 focus owner: android.media.AudioManager@d6535adorg.chromium.content.browser.AudioFocusDelegate@b40c0e2 in uid: 10237 pack: com.spottventures.onus code: -2 event: handleLoss
