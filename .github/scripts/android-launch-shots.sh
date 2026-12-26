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
  adb uninstall "$PKG" > /dev/null 2>&1; adb logcat -b all -c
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
  if ! adb shell pidof "$PKG" > /dev/null; then
    echo "$name is not running after its start. What Android says about it:"
    adb logcat -d -b all | grep -E "Killing [0-9]+:$PKG|DEPENDENCY DIED|am_kill.*$PKG|am_proc_died.*$PKG|Process: $PKG" | tail -8
    # The simulated phones update Google Play services while they run, and Android then closes the apps that use it.
    # That is the phone's doing. An app that crashed by itself fails the check.
    adb logcat -d -b all | grep -qE "Killing [0-9]+:$PKG.*(depends on provider|DEPENDENCY DIED)" || FAILED=1
  fi
  # The phone's own page about the app shows its icon big.
  adb shell am start -a android.settings.APPLICATION_DETAILS_SETTINGS -d "package:$PKG" > /dev/null; sleep 5
  adb shell screencap -p /sdcard/icon.png 2> /dev/null; adb pull /sdcard/icon.png "$OUT/$name-icon.png" > /dev/null
}
adb shell getprop ro.build.version.release; adb shell wm size; adb shell wm density
shoot "$1" before
shoot "$2" after
exit $FAILED
