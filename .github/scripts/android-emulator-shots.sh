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
# Once the device is gone for good (emulator process dead or no answer for 60 s), every later
# call returns at once, so a lost emulator ends the run in seconds instead of minutes.
GONE=0
device_ok() {
  [ "$GONE" = 1 ] && return 1
  if ! pgrep -f qemu-system >/dev/null 2>&1; then
    note "emulator process is not running"
    gone_diag
    return 1
  fi
  timeout 60 adb wait-for-device >/dev/null 2>&1 || { gone_diag; return 1; }
  for _ in 1 2 3 4 5 6; do
    [ "$(timeout 10 adb get-state 2>/dev/null)" = "device" ] && \
      [ "$(timeout 10 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ] && return 0
    sleep 5
  done
  gone_diag
  return 1
}

# Record why the device went away (host side), once.
gone_diag() {
  GONE=1
  {
    echo "=== device gone at $(date -u +%H:%M:%S) ==="
    timeout 10 adb devices -l || true
    echo "--- emulator processes ---"
    pgrep -af "qemu-system|emulator" || echo "none"
    echo "--- host kernel log (OOM or crash) ---"
    sudo dmesg 2>/dev/null | tail -30 || true
    echo "--- emulator crash reports ---"
    ls -la /tmp/android-*/emu-crash* "$HOME"/.android/breakpad 2>/dev/null || true
  } >> "$OUT/device-gone.txt" 2>&1
  note "device gone, skipping the remaining device steps (see device-gone.txt)"
}

# Shot of the open notification shade. Runs 9 to 11 showed the app instead: shot() sends
# CLOSE_SYSTEM_DIALOGS first, which also closes the shade. This one does not.
shade_shot() {
  local f="$OUT/$1.png"
  device_ok || { fail "device lost before screenshot $1"; return 1; }
  timeout 15 adb shell cmd statusbar expand-notifications >/dev/null 2>&1 || true
  sleep 2
  local focus
  focus=$(timeout 10 adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1)
  if ! echo "$focus" | grep -qi "NotificationShade\|StatusBar"; then
    note "shade not open after expand-notifications (${focus:-no focus line}), swiping down"
    timeout 10 adb shell input swipe 540 0 540 1600 400 >/dev/null 2>&1 || true
    sleep 2
    focus=$(timeout 10 adb shell dumpsys window 2>/dev/null | grep -E "mCurrentFocus" | head -1)
  fi
  note "focus at $1: ${focus:-unknown}"
  timeout 30 adb exec-out screencap -p > "$f" 2>/dev/null || true
  if [ -s "$f" ]; then echo "saved $f ($(stat -c %s "$f") bytes)"; else fail "empty screenshot $1"; fi
}

shot() {
  local f="$OUT/$1.png"
  for attempt in 1 2; do
    if ! device_ok; then
      fail "device lost before screenshot $1"
      return 1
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
  device_ok || return 1
  timeout 20 adb shell am start -a android.intent.action.VIEW -d "onus://open$1" "$PKG" >> "$OUT/run-notes.txt" 2>&1 || note "deep link start timed out"
}

launch_app() {
  for attempt in 1 2 3; do
    device_ok || { fail "device not ready for launch"; return 1; }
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
  [ -n "${LOGPID:-}" ] && kill "$LOGPID" 2>/dev/null || true
  # Trim the live log to the lines that matter, keep the end in full.
  if [ -s "$OUT/logcat-live.txt" ]; then
    tail -1500 "$OUT/logcat-live.txt" > "$OUT/logcat-live-tail.txt"
    rm -f "$OUT/logcat-live.txt"
  fi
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
timeout 15 adb shell settings put global window_animation_scale 0 || true
# Do not show "app isn't responding" dialogs for the emulator's own launcher.
timeout 15 adb shell settings put global hide_error_dialogs 1 || true
timeout 15 adb shell settings put secure anr_show_background 0 || true
sleep 15
INSTALLED=0
for attempt in 1 2 3; do
  device_ok || { note "device not ready for install"; break; }
  if timeout 180 adb install -r "$APK" >> "$OUT/run-notes.txt" 2>&1; then INSTALLED=1; break; fi
  note "install attempt $attempt failed"
  sleep 10
done
[ "$INSTALLED" = 1 ] || { fail "install failed 3 times"; finish; }
# Media notifications do not need this on Android 13+, but grant it so nothing hides the shade entry.
timeout 15 adb shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS >/dev/null 2>&1 || true

timeout 15 adb logcat -c || true
# Keep a live copy of the device log on the host, so it survives if the emulator dies.
timeout 600 adb logcat -v time > "$OUT/logcat-live.txt" 2>&1 &
LOGPID=$!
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
if device_ok; then
  timeout 20 adb shell am broadcast -a com.spottventures.onus.DEBUG_PLAY \
    -n "$PKG/.player.DebugPlayReceiver" --es url "$AUDIO" --es title "ONUS test" >> "$OUT/run-notes.txt" 2>&1 \
    || fail "debug play broadcast failed"
  sleep 8
  PLAYING=0
  LASTPOS=""
  for _ in 1 2 3 4; do
    device_ok || break
    timeout 20 adb shell dumpsys media_session > "$OUT/media-session.txt" 2>&1 || true
    if grep -qE "state=PlaybackState \{state=(3|PLAYING\(3\))" "$OUT/media-session.txt"; then PLAYING=1; break; fi
    # Some emulators report buffering (2) while sound still runs: accept a moving position too.
    POS=$(grep -oE "state=PlaybackState \{state=[A-Z_]*\(?[0-9]+\)?, position=[0-9]+" "$OUT/media-session.txt" | head -1 | sed "s/.*position=//")
    if [ -n "$POS" ] && [ -n "$LASTPOS" ] && [ "$POS" -gt "$LASTPOS" ]; then PLAYING=2; break; fi
    LASTPOS="$POS"
    sleep 4
  done
  STATE=$(grep -oE "state=PlaybackState \{state=[A-Z_]*\(?[0-9]+\)?, position=[0-9]+" "$OUT/media-session.txt" 2>/dev/null | head -3 | tr '\n' ' ')
  case "$PLAYING" in
    1) note "playback state: PLAYING (state=3) ($STATE)" ;;
    2) note "playback position is moving, treating as playing ($STATE)" ;;
    *) fail "playback state not PLAYING (found: ${STATE:-none})" ;;
  esac
else
  fail "device lost before playback test"
fi
device_ok || finish
shade_shot 05-notification
timeout 15 adb shell dumpsys notification --noredact 2>/dev/null | grep -iE "pkg=$PKG|android.title|MediaStyle|category=transport" | head -30 > "$OUT/notification.txt" || true
if grep -q "pkg=$PKG" "$OUT/notification.txt"; then note "ONUS notification present"; else note "no ONUS notification found in dumpsys"; fi
timeout 15 adb shell cmd statusbar collapse >/dev/null 2>&1 || true

# Radio on the shared clock: start it through the debug hook, check PLAYING and that the
# notification shows the song the radio clock picked.
if device_ok; then
  timeout 15 adb logcat -c >/dev/null 2>&1 || true
  timeout 20 adb shell am broadcast -a com.spottventures.onus.DEBUG_RADIO \
    -n "$PKG/.player.DebugPlayReceiver" >> "$OUT/run-notes.txt" 2>&1 || fail "debug radio broadcast failed"
  sleep 12
  RPLAY=0
  for _ in 1 2 3 4; do
    device_ok || break
    timeout 20 adb shell dumpsys media_session > "$OUT/radio-media-session.txt" 2>&1 || true
    if grep -qE "state=PlaybackState \{state=(3|PLAYING\(3\))" "$OUT/radio-media-session.txt"; then RPLAY=1; break; fi
    sleep 4
  done
  timeout 15 adb logcat -d -s OnusRadio:V OnusDebugPlay:V OnusVesper:V > "$OUT/radio-log.txt" 2>&1 || true
  # Vesper (phone text to speech): a host break may not come up in a short test, which is fine.
  note "$(grep -oE 'host voice ready: [a-z]+' "$OUT/radio-log.txt" | tail -1)"
  if grep -q "tts ready" "$OUT/radio-log.txt"; then note "host voice: phone text to speech ready ($(grep -oE 'tts ready.*' "$OUT/radio-log.txt" | tail -1))"; else note "host voice: no tts ready line"; fi
  if grep -q "tts not available" "$OUT/radio-log.txt"; then note "host voice: phone has no working text to speech"; fi
  HREADY=$(grep -E "host line ready ahead" "$OUT/radio-log.txt" | tail -1 | cut -c1-18)
  HPLAY=$(grep -E "host item played" "$OUT/radio-log.txt" | tail -1)
  note "host line rendered ahead: ${HREADY:-not in this test}"
  note "host item played: ${HPLAY:-not in this test}"
  RTITLE=$(grep -oE "radio start: .* at [0-9]+ ms" "$OUT/radio-log.txt" | tail -1 | sed -E "s/radio start: (.*) at ([0-9]+) ms/\1/")
  RPOS=$(grep -oE "radio start: .* at [0-9]+ ms, offset -?[0-9]+ ms" "$OUT/radio-log.txt" | tail -1 | sed -E "s/.* at //")
  timeout 15 adb shell dumpsys notification --noredact 2>/dev/null | grep -iE "android.title" > "$OUT/radio-notification.txt" || true
  note "radio clock picked: ${RTITLE:-none} (start ${RPOS:-?})"
  if [ "$RPLAY" = 1 ]; then note "radio playback: PLAYING"; else fail "radio playback not PLAYING"; fi
  if [ -n "$RTITLE" ] && grep -qF "$RTITLE" "$OUT/radio-notification.txt"; then
    note "radio notification title matches the current song"
  else
    fail "radio notification title does not match (log: ${RTITLE:-none})"
  fi
  shade_shot 06-radio-notification
  timeout 15 adb shell cmd statusbar collapse >/dev/null 2>&1 || true
fi

# Offline page: turn the network off and relaunch.
device_ok || finish
timeout 15 adb shell svc wifi disable || true
timeout 15 adb shell svc data disable || true
timeout 15 adb shell am force-stop "$PKG"
launch_app || true
sleep 12
shot 04-offline
timeout 15 adb shell svc wifi enable || true
timeout 15 adb shell svc data enable || true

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
