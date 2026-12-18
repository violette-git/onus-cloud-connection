#!/usr/bin/env bash
# Installs the ONUS test APK in the running emulator, opens a few pages and saves screenshots.
# Usage: android-emulator-shots.sh <apk> <out-dir>
set -u
APK="$1"
OUT="$2"
PKG="com.spottventures.onus"
mkdir -p "$OUT"

shot() {
  # Close any system "isn't responding" dialog from the slow emulator so it does not cover the app.
  timeout 10 adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1 || true
  sleep 1
  timeout 30 adb exec-out screencap -p > "$OUT/$1.png" || echo "screencap $1 timed out" >> "$OUT/run-notes.txt"
  echo "saved $OUT/$1.png ($(stat -c %s "$OUT/$1.png") bytes)"
}

open_path() {
  echo "open $1" >> "$OUT/run-notes.txt"
  timeout 20 adb shell am start -a android.intent.action.VIEW -d "onus://open$1" "$PKG" >> "$OUT/run-notes.txt" 2>&1 || echo "deep link start timed out" >> "$OUT/run-notes.txt"
}

adb wait-for-device
adb shell settings put global window_animation_scale 0 || true
# Do not show "app isn't responding" dialogs for the emulator's own launcher.
adb shell settings put global hide_error_dialogs 1 || true
adb shell settings put secure anr_show_background 0 || true
sleep 15
timeout 180 adb install -r "$APK" || { echo "install failed"; exit 1; }

adb logcat -c || true
timeout 30 adb shell am start -W -n "$PKG/.MainActivity" || true
sleep 4
shot 00-launch
sleep 20
shot 01-home

open_path /radio
sleep 18
shot 02-radio

# Find a recent public song with the publishable key, to show a song page.
URL=$(grep '^VITE_SUPABASE_URL=' .env.production | cut -d= -f2- | tr -d '"')
KEY=$(grep '^VITE_SUPABASE_PUBLISHABLE_KEY=' .env.production | cut -d= -f2- | tr -d '"')
SONG=""
if [ -n "$URL" ] && [ -n "$KEY" ]; then
  SONG=$(curl -s --max-time 15 "$URL/rest/v1/songs?select=id&order=created_at.desc&limit=1" -H "apikey: $KEY" -H "Authorization: Bearer $KEY" | sed -n 's/.*"id":"\([^"]*\)".*/\1/p')
fi
if [ -n "$SONG" ]; then
  echo "song page: $SONG" | tee -a "$OUT/run-notes.txt"
  open_path "/songs/$SONG"
else
  echo "no song id found, showing explore" | tee -a "$OUT/run-notes.txt"
  open_path /explore
fi
sleep 18
shot 03-song

# Offline page: turn the network off and relaunch.
adb shell svc wifi disable || true
adb shell svc data disable || true
adb shell am force-stop "$PKG"
timeout 30 adb shell am start -W -n "$PKG/.MainActivity" || true
sleep 12
shot 04-offline
adb shell svc wifi enable || true
adb shell svc data enable || true

# Media service: can Android Auto and other players find ONUS's playback service?
{
  echo "=== services answering androidx.media3.session.MediaLibraryService ==="
  timeout 20 adb shell cmd package query-services -a androidx.media3.session.MediaLibraryService || true
  echo "=== services answering android.media.browse.MediaBrowserService (Android Auto) ==="
  timeout 20 adb shell cmd package query-services -a android.media.browse.MediaBrowserService | grep -A3 -i onus || true
  echo "=== car meta-data in the app's manifest ==="
  timeout 20 adb shell dumpsys package "$PKG" | grep -iE "PlaybackService|mediaPlayback|POST_NOTIFICATIONS" || true
  echo "=== dumpsys media_session ==="
  timeout 20 adb shell dumpsys media_session | head -120 || true
  echo "=== running services of the app ==="
  timeout 20 adb shell dumpsys activity services "$PKG" | head -40 || true
} > "$OUT/media-session.txt" 2>&1

timeout 30 adb logcat -d | grep -iE "capacitor|chromium|onus|media3|ExoPlayer|MediaSession|AndroidRuntime" | tail -300 > "$OUT/logcat.txt" || true
ls -la "$OUT"
