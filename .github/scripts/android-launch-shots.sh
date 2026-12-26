#!/usr/bin/env bash
# Pictures of the launch screen and the home screen icon, for the last published test build and for this branch.
# Usage: android-launch-shots.sh <before apk> <after apk> <out dir>
set -u
OUT="$3"
PKG="com.spottventures.onus"
mkdir -p "$OUT"
FAILED=0
sleep 20
shoot() {
  local apk="$1" name="$2"
  adb uninstall "$PKG" > /dev/null 2>&1
  adb install -r "$apk" > /dev/null || { echo "$name did not install"; FAILED=1; return; }
  for round in 1 2 3; do
    adb shell am force-stop "$PKG"; adb shell input keyevent KEYCODE_HOME; sleep 3
    adb shell "rm -f /sdcard/s*.png; for i in 01 02 03 04 05 06 07 08 09 10 11 12 13 14; do screencap -p /sdcard/s\$i.png; done" &
    # Android 12 and newer show the logo to a start from the home screen; this flag asks for the same here.
    adb shell am start --splashscreen-show-icon -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n "$PKG/.MainActivity" > /dev/null 2>&1 \
      || adb shell am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n "$PKG/.MainActivity" > /dev/null
    wait
    for i in 01 02 03 04 05 06 07 08 09 10 11 12 13 14; do adb pull "/sdcard/s$i.png" "$OUT/$name-$round-$i.png" > /dev/null 2>&1; done
  done
  adb shell pidof "$PKG" > /dev/null || { echo "$name is not running after its start"; FAILED=1; }
  # The phone's own page about the app shows its icon big.
  adb shell am start -a android.settings.APPLICATION_DETAILS_SETTINGS -d "package:$PKG" > /dev/null; sleep 5
  adb exec-out screencap -p > "$OUT/$name-icon.png"
}
adb shell getprop ro.build.version.release; adb shell wm size; adb shell wm density
shoot "$1" before
shoot "$2" after
exit $FAILED
