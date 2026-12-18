#!/usr/bin/env bash
# Installs the ONUS test APK in the running emulator, opens a few pages, starts test playback
# through the debug-only hook and saves screenshots. Exits non-zero when the emulator loses the
# device or a screenshot is empty, so CI cannot pass with empty files.
# Usage: android-emulator-shots.sh <apk> <out-dir>
set -u
APK="$1"
OUT="$2"
PKG="com.spottventures.onus"
FAILED=0
mkdir -p "$OUT"
: > "$OUT/run-notes.txt"

note() { echo "$*" | tee -a "$OUT/run-notes.txt"; }
fail() { note "FAIL: $*"; FAILED=1; }

# Wait up to 60 s for adb to see a ready device. Returns 1 if it never comes back.
device_ok() {
  timeout 60 adb wait-for-device >/dev/null 2>&1 || return 1
  for _ in 1 2 3 4 5 6; do
    [ "$(timeout 10 adb get-state 2>/dev/null)" = "device" ] && \
      [ "$(timeout 10 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && return 0
    sleep 5
  done
  return 1
}

shot() {
  local f="$OUT/$1.png"
  for attempt in 1 2; do
    if ! device_ok; then
      fail "device lost before screenshot $1 (attempt $attempt)"
      continue
    fi
    # Close any system "isn't responding" dialog from the slow emulator so it does not cover the app.
    timeout 10 adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1 || true
    sleep 1
    timeout 30 adb exec-out screencap -p > "$f" 2>/dev/null || true
    if [ -s "$f" ]; then
      echo "saved $f ($(stat -c %s "$f") bytes)"
      return 0
    fi
    note "screenshot $1 empty (attempt $attempt)"
    sleep 5
  done
  rm -f "$f"
  fail "screenshot $1 is empty"
  return 1
}

open_path() {
  note "open $1"
  timeout 20 adb shell am start -a android.intent.action.VIEW -d "onus://open$1" "$PKG" >> "$OUT/run-notes.txt" 2>&1 || note "deep link start timed out"
}

launch_app() {
  for attempt in 1 2 3; do
    device_ok || { note "device not ready for launch (attempt $attempt)"; sleep 10; continue; }
    if timeout 45 adb shell am start -W -n "$PKG/.MainActivity" >> "$OUT/run-notes.txt" 2>&1; then
      return 0
    fi
    note "launch attempt $attempt failed"
    sleep 10
  done
  fail "app did not launch"
  return 1
}

finish() {
  timeout 30 adb logcat -d 2>/dev/null | grep -iE "capacitor|chromium|onus|media3|ExoPlayer|MediaSession|AndroidRuntime|FATAL" | tail -400 > "$OUT/logcat.txt" || true
  if grep -q "FATAL EXCEPTION" "$OUT/logcat.txt" 2>/dev/null; then
    note "logcat has a FATAL EXCEPTION:"
    grep -A12 "FATAL EXCEPTION" "$OUT/logcat.txt" | head -40 | tee -a "$OUT/run-notes.txt"
  fi
  ls -la "$OUT"
  if [ "$FAILED" -ne 0 ]; then
    echo "Emulator run FAILED, see run-notes.txt"
    exit 1
  fi
  echo "Emulator run passed"
  exit 0
}

device_ok || { fail "emulator never became ready"; finish; }
adb shell settings put global window_animation_scale 0 || true
# Do not show "app isn't responding" dialogs for the emulator's own launcher.
adb shell settings put global hide_error_dialogs 1 || true
adb shell settings put secure anr_show_background 0 || true
sleep 15
INSTALLED=0
for attempt in 1 2 3; do
  device_ok || { note "device not ready for install (attempt $attempt)"; sleep 10; continue; }
  if timeout 180 adb install -r "$APK" >> "$OUT/run-notes.txt" 2>&1; then INSTALLED=1; break; fi
  note "install attempt $attempt failed"
  sleep 10
done
[ "$INSTALLED" = 1 ] || { fail "install failed 3 times"; finish; }
# Media notifications do not need this on Android 13+, but grant it so nothing hides the shade entry.
timeout 15 adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS >/dev/null 2>&1 || true

adb logcat -c || true
launch_app || finish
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

# Playback test through the debug-only hook (src/debug, absent from release builds).
AUDIO=""
if [ -n "$URL" ] && [ -n "$KEY" ]; then
  AKEY=$(curl -s --max-time 15 -X POST "$URL/rest/v1/rpc/radio_now" -H "apikey: $KEY" -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" -d '{}' \
    | jq -r '[.. | objects | .audio_key? // empty | select(type == "string" and length > 0)] | first // empty' 2>/dev/null)
  if [ -n "$AKEY" ]; then
    CAND="https://onus-2rv.pages.dev/radio/audio/${AKEY#radio/}"
    CODE=$(curl -s -o /dev/null -w '%{http_code}' --max-time 15 -r 0-1023 "$CAND")
    note "radio file check: HTTP $CODE"
    case "$CODE" in 200|206) AUDIO="$CAND" ;; esac
  else
    note "radio_now gave no audio key"
  fi
fi
if [ -z "$AUDIO" ]; then
  # Public domain sample from Wikimedia Commons.
  AUDIO="https://upload.wikimedia.org/wikipedia/commons/c/c8/Example.ogg"
  note "using public domain sample instead of an ONUS radio file"
else
  note "using an ONUS radio file from onus-2rv.pages.dev"
fi
device_ok || fail "device lost before playback test"
timeout 20 adb shell am broadcast -a com.spottventures.onus.DEBUG_PLAY \
  -n "$PKG/.player.DebugPlayReceiver" --es url "$AUDIO" --es title "ONUS test" >> "$OUT/run-notes.txt" 2>&1 \
  || fail "debug play broadcast failed"
sleep 8
PLAYING=0
for _ in 1 2 3 4; do
  timeout 20 adb shell dumpsys media_session > "$OUT/media-session.txt" 2>&1 || true
  if grep -q "state=PlaybackState {state=3" "$OUT/media-session.txt"; then PLAYING=1; break; fi
  sleep 4
done
if [ "$PLAYING" = 1 ]; then
  note "playback state: PLAYING (state=3)"
else
  STATE=$(grep -o "state=PlaybackState {state=[0-9]*" "$OUT/media-session.txt" | head -3 | tr '\n' ' ')
  fail "playback state not PLAYING (found: ${STATE:-none})"
fi
timeout 15 adb shell cmd statusbar expand-notifications >/dev/null 2>&1 || true
sleep 3
shot 05-notification
timeout 15 adb shell dumpsys notification --noredact 2>/dev/null | grep -iE "pkg=$PKG|android.title|MediaStyle|category=transport" | head -30 > "$OUT/notification.txt" || true
if grep -q "pkg=$PKG" "$OUT/notification.txt"; then note "ONUS notification present"; else note "no ONUS notification found in dumpsys"; fi
timeout 15 adb shell cmd statusbar collapse >/dev/null 2>&1 || true

# Offline page: turn the network off and relaunch.
adb shell svc wifi disable || true
adb shell svc data disable || true
adb shell am force-stop "$PKG"
launch_app || true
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
} > "$OUT/media-services.txt" 2>&1

finish
