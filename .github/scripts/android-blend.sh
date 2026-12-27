#!/usr/bin/env bash
# Two songs in a row in the phone app's own player: does the second come in under the first, on the beat, and is it
# alone at full loudness afterwards? Reads the app's log. Usage: android-blend.sh <apk> <out dir>
set -u
PKG=com.spottventures.onus
OUT=$2; mkdir -p "$OUT"; R="$OUT/results.md"; : > "$R"; BAD=0
say() { if [ "$1" = ok ]; then echo "- pass: $2" >> "$R"; else echo "- FAIL: $2" >> "$R"; BAD=1; fi; }
AUDIO=https://onus-2rv.pages.dev/radio/audio
for _ in 1 2 3; do timeout 180 adb install -r "$1" > "$OUT/install.txt" 2>&1 && break; sleep 10; done
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS
adb logcat -G 4M; adb logcat -c
adb shell am start -W -n $PKG/.MainActivity >> "$OUT/install.txt"; sleep 8
adb shell "am broadcast -a $PKG.DEBUG_BLEND -n $PKG/.player.DebugPlayReceiver --es one acdea49e-9471-4e11-b6d7-640f15aa0adb --es two c9b555dc-a8c1-4028-b847-63d15a321d58 --es urls '$AUDIO/c599b586a8b0c30776bbdb7229be9909.wav $AUDIO/ff9c2318dbbba8927adbefa12482069f.mp3' --ei from 146000" >> "$OUT/install.txt"
log() { adb logcat -d -s OnusBlend:I OnusDebugPlay:I OnusRadio:I AndroidRuntime:E; }
for _ in $(seq 1 30); do sleep 3; log | grep -q "blend: done" && break; done
log > "$OUT/log.txt"
grep -q "blend: .* beats true" "$OUT/log.txt" && say ok "the next song comes in on the beat's plan" || say no "the next song comes in on the beat's plan"
OFF=$(grep -oE "beats -?[0-9]+ ms apart" "$OUT/log.txt" | grep -oE "\-?[0-9]+" | head -1)
[ -n "$OFF" ] && [ "${OFF#-}" -le 60 ] && say ok "the beats are $OFF ms apart" || say no "the beats are ${OFF:-?} ms apart"
grep -q "blend: done, c9b555dc.*playing true" "$OUT/log.txt" && say ok "the second song goes on alone" || say no "the second song goes on alone"
adb shell dumpsys media_session | grep -A25 "$PKG" > "$OUT/session.txt"
grep -q "Test 2" "$OUT/session.txt" && say ok "the lock screen shows the second song" || say no "the lock screen shows the second song"
grep -q "FATAL" "$OUT/log.txt" && say no "no crash" || say ok "no crash"
cat "$R"; grep "OnusBlend" "$OUT/log.txt"
exit $BAD
