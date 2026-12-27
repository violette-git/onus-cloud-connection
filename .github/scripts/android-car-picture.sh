#!/usr/bin/env bash
# The pictures the car, the lock screen and the notification get, on a simulated phone.
# Usage: android-car-picture.sh <app apk> <test apk> <out-dir>
set -u
PKG=com.spottventures.onus
OUT="$3"; mkdir -p "$OUT"
adb install -r -g "$1" && adb install -r "$2" || exit 1
adb logcat -c
timeout 360 adb shell am instrument -w -r -e class com.spottventures.onus.player.SongArtTest "$PKG.test/androidx.test.runner.AndroidJUnitRunner" | tee "$OUT/tests.txt"
adb root >/dev/null 2>&1; sleep 3; adb wait-for-device
adb pull "/sdcard/Android/data/$PKG/files/art" "$OUT/" || true
cat "$OUT/art/notes.txt" || true
# The notification and the lock screen, with the radio on.
adb shell locksettings set-disabled false || true
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
sleep 8
adb shell am broadcast -a "$PKG.DEBUG_RADIO" -n "$PKG/.player.DebugPlayReceiver"
sleep 14
adb shell cmd statusbar expand-notifications; sleep 3
adb exec-out screencap -p > "$OUT/notification.png"
adb shell cmd statusbar collapse; adb shell input keyevent SLEEP; sleep 2; adb shell input keyevent WAKEUP; sleep 3
adb exec-out screencap -p > "$OUT/lock-screen.png"
adb logcat -d -s OnusSongArt OnusCoverArt OnusRadio OnusPlayer SongArtTest AndroidRuntime:E > "$OUT/log.txt"
grep -q "^OK (2 tests)" "$OUT/tests.txt"
