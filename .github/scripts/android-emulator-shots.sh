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
    grep -iE "FATAL|crash|am_|died|has died|lowmemorykiller|page process gone|Render process|DEBUG  " "$OUT/logcat-live.txt" | cut -c1-300 | tail -300 > "$OUT/deaths.txt" || true
    tail -1500 "$OUT/logcat-live.txt" > "$OUT/logcat-live-tail.txt"
    rm -f "$OUT/logcat-live.txt"
  fi
  timeout 30 adb logcat -d 2>/dev/null | grep -iE "capacitor|chromium|onus|media3|ExoPlayer|MediaSession|AndroidRuntime|FATAL" | tail -400 > "$OUT/logcat.txt" || true
  # Why the app's process ended, each time it did, and any crash on its own log.
  timeout 20 adb shell dumpsys activity exit-info "$PKG" > "$OUT/exit-info.txt" 2>/dev/null || true
  timeout 20 adb logcat -b crash -d 2>/dev/null | tail -200 > "$OUT/crash-log.txt" || true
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

# The app shell's own pages: one shot each.
open_path /library
sleep 10
shot 03b-library
# Explore three times over: in run 54 the app was gone from the screen after this one.
for n in 1 2 3; do
  open_path /explore
  sleep 9
  note "explore $n: pid $(timeout 10 adb shell pidof "$PKG" 2>/dev/null | tr -d '\r'), $(timeout 10 adb shell dumpsys window 2>/dev/null | grep -m1 mCurrentFocus | tr -d '\r')"
done
shot 03c-explore
# A song from a list: tap it, look at the small player, open the full one, then press "next" the way a
# headset does. The queue lives in the phone's own player, so this is the part a browser cannot show.
open_path "/explore?tab=trending"
sleep 12
timeout 10 adb shell input tap 420 650 >/dev/null 2>&1 || true
sleep 8
shot 03g-song-playing
timeout 15 adb shell dumpsys media_session 2>/dev/null | grep -E "onus|state=|metadata|queueTitle|description" | head -30 > "$OUT/song-session.txt" || true
timeout 10 adb shell input tap 300 2062 >/dev/null 2>&1 || true
sleep 4
shot 03h-player
timeout 10 adb shell cmd media_session dispatch next >/dev/null 2>&1 || true
sleep 6
shot 03i-next
echo "--- after next ---" >> "$OUT/song-session.txt"
timeout 15 adb shell dumpsys media_session 2>/dev/null | grep -E "onus|state=|metadata|queueTitle|description" | head -30 >> "$OUT/song-session.txt" || true
timeout 10 adb shell cmd media_session dispatch pause >/dev/null 2>&1 || true
sleep 2
open_path /community
sleep 10
shot 03d-community
open_path /you
sleep 10
shot 03e-you
open_path /radio/station
sleep 10
shot 03f-station
open_path /auth
sleep 9
shot 03j-sign-in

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
  # Server stream: not live yet, so /now fails and the radio must fall back to the clock by itself.
  RMODE=$(grep -oE "radio mode: (clock|stream)" "$OUT/radio-log.txt" | tail -1)
  RLEAVE=$(grep -oE "(stream check failed|stream not fresh|leaving the stream)[^\r]*" "$OUT/radio-log.txt" | tail -1)
  note "${RMODE:-radio mode: none logged} (${RLEAVE:-no stream note})"
  case "$RMODE" in
    "radio mode: clock") note "stream fallback check: pass (clock)" ;;
    "radio mode: stream") note "stream fallback check: stream is live, played the stream" ;;
    *) fail "no 'radio mode:' line in the radio log" ;;
  esac
  if [ "$RPLAY" = 1 ]; then note "radio playback: PLAYING"; else fail "radio playback not PLAYING"; fi
  if [ -n "$RTITLE" ] && grep -qF "$RTITLE" "$OUT/radio-notification.txt"; then
    note "radio notification title matches the current song"
  elif [ "$RMODE" = "radio mode: stream" ]; then
    note "radio notification title (stream mode): $(head -1 "$OUT/radio-notification.txt" | tr -s ' ')"
  else
    fail "radio notification title does not match (log: ${RTITLE:-none})"
  fi
  # Radio is live: the session should offer no seek or skip actions while it plays (noted, not failing).
  timeout 15 adb logcat -d -s OnusPlayer:V | grep -E "radio controls|library controls" | tail -2 >> "$OUT/run-notes.txt" 2>&1 || true
  RACT=$(grep -A12 -i "com.spottventures.onus" "$OUT/radio-media-session.txt" | grep -oE "actions=[0-9]+" | head -1 | cut -d= -f2)
  if [ -n "$RACT" ]; then
    # PlaybackState: SKIP_TO_PREVIOUS 16, SKIP_TO_NEXT 32, SEEK_TO 256
    if [ $(( RACT & (16|32|256) )) -eq 0 ]; then note "radio controls check: pass (actions=$RACT, no seek or skip)"; else note "radio controls check: FAIL actions=$RACT still has seek or skip (not failing the job)"; fi
  else
    note "radio controls check: no actions line found"
  fi
  shade_shot 06-radio-notification
  timeout 15 adb shell cmd statusbar collapse >/dev/null 2>&1 || true
fi

# Radio channels: tune a genre channel (clock only), check the log names it, then back to the
# flagship so the checks below run as before. Noted, never failing the job.
if device_ok; then
  timeout 15 adb logcat -c >/dev/null 2>&1 || true
  timeout 20 adb shell am broadcast -a com.spottventures.onus.DEBUG_RADIO --es channel heavy \
    -n "$PKG/.player.DebugPlayReceiver" >> "$OUT/run-notes.txt" 2>&1 || note "debug channel broadcast failed"
  sleep 12
  timeout 15 adb logcat -d -s OnusRadio:V OnusDebugPlay:V > "$OUT/channel-log.txt" 2>&1 || true
  note "$(grep -oE 'radio lineup: .*' "$OUT/channel-log.txt" | tail -1)"
  note "$(grep -oE 'radio channel: [a-z0-9_-]+' "$OUT/channel-log.txt" | tail -1)"
  CHAIR=$(grep -oE 'radio on air: .*' "$OUT/channel-log.txt" | tail -1)
  CHFALL=$(grep -oE 'radio_channel_now\(heavy\) failed.*' "$OUT/channel-log.txt" | tail -1)
  note "${CHAIR:-radio on air: none logged}${CHFALL:+ ($CHFALL)}"
  case "$CHAIR" in *"ONUS Heavy"*) note "radio channel check: pass" ;; *) note "radio channel check: FAIL or RPC not live yet (not failing the job)" ;; esac
  timeout 20 adb shell am broadcast -a com.spottventures.onus.DEBUG_RADIO --es channel onus \
    -n "$PKG/.player.DebugPlayReceiver" >> "$OUT/run-notes.txt" 2>&1 || note "debug channel reset failed"
  sleep 10
fi

# State of the ONUS session only (other apps, like the system Bluetooth service, keep their own
# sessions, some sitting in ERROR at position 0; those are not ONUS).
onus_state() {
  timeout 20 adb shell dumpsys media_session 2>/dev/null \
    | awk '/^    [^ ].*com\.spottventures\.onus\/.*\(userId=/{f=1;next} f&&/^    [^ ].*\(userId=/{f=0} f&&/state=PlaybackState/{print;exit}' \
    | grep -oE "state=PlaybackState \{state=[A-Z_]*\(?[0-9]+\)?" | sed -E 's/.*state=//'
}

# Network drop test: radio is playing; pull wifi and mobile data for 10 s, then bring them back.
if device_ok && [ "${RPLAY:-0}" = 1 ]; then
  timeout 15 adb logcat -c >/dev/null 2>&1 || true
  timeout 15 adb shell svc wifi disable || true
  timeout 15 adb shell svc data disable || true
  sleep 10
  NS_OFF=$(onus_state)
  note "network drop: state with no network after 10 s: ${NS_OFF:-none}"
  timeout 15 adb shell svc wifi enable || true
  timeout 15 adb shell svc data enable || true
  sleep 15
  NS_ON=""
  for _ in 1 2 3; do
    NS_ON=$(onus_state)
    case "$NS_ON" in *3*|PLAYING*) break ;; esac
    sleep 5
  done
  timeout 15 adb logcat -d -s OnusRadio:V OnusPlayer:V > "$OUT/network-drop-log.txt" 2>&1 || true
  BACK=$(grep -E "network is back|radio start:|resync|no connection to the radio schedule" "$OUT/network-drop-log.txt" | tail -3 | cut -c1-160)
  note "network drop: state after network back: ${NS_ON:-none}"
  note "network drop: log lines: ${BACK:-none}"
  ND=pass
  case "$NS_OFF" in *ERROR*|*7\)*) ND=fail ;; esac
  case "$NS_ON" in *PLAYING*|3) ;; *) ND=fail ;; esac
  if [ "$ND" = pass ]; then note "network drop test: pass"; else fail "network drop test: fail (off: ${NS_OFF:-none}, back: ${NS_ON:-none})"; fi
fi

# Pause stays paused: the owner found that a song change after a pause started the radio again.
# Pause through the session, force a song boundary (next song, scheduled start, network callback,
# resync), check it is still paused, then press play and check it plays again.
if device_ok && [ "${RPLAY:-0}" = 1 ]; then
  timeout 15 adb logcat -c >/dev/null 2>&1 || true
  timeout 20 adb shell am broadcast -a com.spottventures.onus.DEBUG_RADIO --es cmd pause \
    -n "$PKG/.player.DebugPlayReceiver" >> "$OUT/run-notes.txt" 2>&1 || note "pause broadcast failed"
  sleep 4
  PB_PAUSED=$(onus_state)
  timeout 20 adb shell am broadcast -a com.spottventures.onus.DEBUG_RADIO --es cmd boundary \
    -n "$PKG/.player.DebugPlayReceiver" >> "$OUT/run-notes.txt" 2>&1 || note "boundary broadcast failed"
  sleep 12
  PB_AFTER=$(onus_state)
  timeout 15 adb logcat -d -s OnusRadio:V OnusUserPlay:V OnusVesper:V OnusPlayer:V OnusDebugPlay:V > "$OUT/pause-boundary-log.txt" 2>&1 || true
  note "pause check: state after pause: ${PB_PAUSED:-none}, after forced boundary: ${PB_AFTER:-none}"
  note "pause check log: $(grep -E 'user wants playing|debug boundary|staying paused' "$OUT/pause-boundary-log.txt" | tail -5 | cut -c1-140 | tr '\n' ';')"
  timeout 20 adb shell am broadcast -a com.spottventures.onus.DEBUG_RADIO --es cmd play \
    -n "$PKG/.player.DebugPlayReceiver" >> "$OUT/run-notes.txt" 2>&1 || note "play broadcast failed"
  PB_PLAY=""
  for _ in 1 2 3 4; do
    sleep 4
    PB_PLAY=$(onus_state)
    case "$PB_PLAY" in *PLAYING*|3) break ;; esac
  done
  note "pause check: state after play: ${PB_PLAY:-none}"
  PB=pass
  case "$PB_AFTER" in *PLAYING*|3|*BUFFERING*|6) PB=fail ;; esac
  case "$PB_PLAY" in *PLAYING*|3) ;; *) PB=fail ;; esac
  if [ "$PB" = pass ]; then note "pause stays paused check: pass"; else fail "pause stays paused check: fail (after boundary: ${PB_AFTER:-none}, after play: ${PB_PLAY:-none})"; fi
fi

# Exactly one ONUS media session, and the debug hook's remotes are released.
if device_ok; then
  timeout 20 adb shell dumpsys media_session > "$OUT/session-count.txt" 2>&1 || true
  NSESS=$(grep -cE "^    [^ ].*com\.spottventures\.onus/.*\(userId=" "$OUT/session-count.txt" || true)
  NCTRL=$(awk '/^    [^ ].*com\.spottventures\.onus\/.*\(userId=/{f=1;next} f&&/^    [^ ].*\(userId=/{f=0} f&&/controllers:/{print $2;exit}' "$OUT/session-count.txt")
  OTHERS=$(grep -E "^    [^ ].*\(userId=" "$OUT/session-count.txt" | grep -v spottventures | grep -oE ' [a-z0-9_]+(\.[a-z0-9_]+)+/' | tr -d ' /' | sort | uniq -c | tr -s ' ' | tr '\n' ';')
  note "ONUS media sessions: ${NSESS:-0} (controllers connected: ${NCTRL:-?})"
  note "other apps' sessions: ${OTHERS:-none}"
  [ "${NSESS:-0}" = 1 ] || fail "expected exactly 1 ONUS media session, found ${NSESS:-0}"
fi

# Android Auto stand-in: browse the library the way a car does.
if device_ok; then
  timeout 15 adb logcat -c >/dev/null 2>&1 || true
  timeout 20 adb shell am broadcast -a com.spottventures.onus.DEBUG_BROWSE \
    -n "$PKG/.player.DebugBrowseReceiver" >> "$OUT/run-notes.txt" 2>&1 || note "debug browse broadcast failed"
  sleep 10
  timeout 15 adb logcat -d -s OnusDebugBrowse:V OnusPlayer:V > "$OUT/browse-log.txt" 2>&1 || true
  BROOT=$(grep -oE "browse root: .*" "$OUT/browse-log.txt" | tail -1)
  BNEW=$(grep -oE "browse new: .*" "$OUT/browse-log.txt" | tail -1)
  note "${BROOT:-browse root: none}"
  note "${BNEW:-browse new: none}"
  BPL=$(grep -oE "browse playlists first: .*" "$OUT/browse-log.txt" | tail -1)
  note "${BPL:-browse playlists first: none}"
  case "$BROOT" in *"Radio, New, Playlists") note "browse check: pass" ;; *) note "browse check: FAIL (not failing the job)" ;; esac
  BTABS=$(grep -oE "browse tabs browsable: .*" "$OUT/browse-log.txt" | tail -1)
  BRAD=$(grep -oE "browse radio first: .*" "$OUT/browse-log.txt" | tail -1)
  note "${BTABS:-browse tabs browsable: none}"
  note "${BRAD:-browse radio first: none}"
  case "$BTABS" in *"true") note "browse tabs check: pass" ;; *) note "browse tabs check: FAIL (not failing the job)" ;; esac
  case "$BRAD" in *"ONUS Radio, live playable=true") note "browse radio tab check: pass" ;; *) note "browse radio tab check: FAIL (not failing the job)" ;; esac
  BCH=$(grep -oE "browse radio channels: .*" "$OUT/browse-log.txt" | tail -1)
  note "${BCH:-browse radio channels: none}"
  case "$BPL" in *"Liked songs"*|*"Sign in on your phone"*) note "browse playlists check: pass" ;; *) note "browse playlists check: FAIL (not failing the job)" ;; esac
  # Every station in the car: start from a list of four, stay connected the way Android Auto does,
  # and expect the full list without reconnecting. The server's own count is the measure.
  WANT=$(curl -s --max-time 15 -X POST "$URL/rest/v1/rpc/radio_lineup" -H "apikey: $KEY" -H "Authorization: Bearer $KEY" -H "Content-Type: application/json" -d '{}' | jq -r '.channels | length' 2>/dev/null)
  timeout 15 adb logcat -c >/dev/null 2>&1 || true
  timeout 20 adb shell am broadcast -a com.spottventures.onus.DEBUG_BROWSE \
    -n "$PKG/.player.DebugBrowseReceiver" --ez stations true >> "$OUT/run-notes.txt" 2>&1 || note "debug stations broadcast failed"
  sleep 13
  timeout 15 adb logcat -d -s OnusDebugBrowse:V OnusPlayer:V OnusRadio:V AndroidRuntime:E > "$OUT/stations-log.txt" 2>&1 || true
  SFIRST=$(grep -oE "car stations: [0-9]+ .*" "$OUT/stations-log.txt" | head -1)
  SLAST=$(grep -oE "car stations: [0-9]+ .*" "$OUT/stations-log.txt" | tail -1)
  note "${SFIRST:-car stations: none}"
  note "${SLAST:-car stations: none}"
  note "station tiles drawn: $(grep -cE 'station tile .*: [0-9]+ bytes' "$OUT/stations-log.txt") of ${WANT:-?}"
  SN=$(echo "$SLAST" | grep -oE "^car stations: [0-9]+" | grep -oE "[0-9]+$")
  F4=$(echo "$SFIRST" | grep -oE "^car stations: [0-9]+" | grep -oE "[0-9]+$")
  if [ -n "$WANT" ] && [ "$SN" = "$WANT" ] && [ "$F4" = 4 ]; then note "car stations check: pass (4 grew to $SN, server has $WANT)"; else fail "car stations check: fail (first ${F4:-none}, last ${SN:-none}, server ${WANT:-none})"; fi
  # The tiles themselves, as pictures.
  mkdir -p "$OUT/tiles"
  for T in $(timeout 15 adb shell run-as "$PKG" ls cache/stationart 2>/dev/null | tr -d '\r' | grep '\.png$'); do
    timeout 15 adb exec-out run-as "$PKG" cat "cache/stationart/$T" > "$OUT/tiles/$T" 2>/dev/null || true
  done
  # Voice playlist naming stand-in (signed out in CI: expect the sign-in message, no crash).
  timeout 15 adb logcat -c >/dev/null 2>&1 || true
  timeout 20 adb shell am broadcast -a com.spottventures.onus.DEBUG_BROWSE \
    -n "$PKG/.player.DebugBrowseReceiver" --es voice "'Road trip'" >> "$OUT/run-notes.txt" 2>&1 || note "debug voice broadcast failed"
  sleep 9
  timeout 15 adb logcat -d -s OnusDebugBrowse:V OnusPlayer:V AndroidRuntime:E > "$OUT/voice-log.txt" 2>&1 || true
  VWIN=$(grep -oE "naming window: .*" "$OUT/voice-log.txt" | tail -1)
  VRES=$(grep -oE "voice result: .*" "$OUT/voice-log.txt" | tail -1)
  note "${VWIN:-naming window: none}"
  note "${VRES:-voice result: none}"
  if grep -q "FATAL EXCEPTION" "$OUT/voice-log.txt"; then note "voice check: FAIL (crash)"
  else case "$VWIN" in *"Sign in on your phone"*|*"Nothing to add"*|*"Say the name"*) note "voice check: pass" ;; *) note "voice check: FAIL (not failing the job)" ;; esac; fi
  # Play from search stand-in ("Hey Google, play <words> on ONUS"), signed out.
  for PQ in "radio" "night" "liked songs"; do
    device_ok || break
    timeout 15 adb logcat -c >/dev/null 2>&1 || true
    timeout 20 adb shell am broadcast -a com.spottventures.onus.DEBUG_BROWSE \
      -n "$PKG/.player.DebugBrowseReceiver" --es play "'$PQ'" >> "$OUT/run-notes.txt" 2>&1 || note "debug play broadcast failed ($PQ)"
    sleep 12
    timeout 15 adb logcat -d -s OnusDebugBrowse:V OnusPlayer:V OnusRadio:V AndroidRuntime:E > "$OUT/play-log-${PQ// /-}.txt" 2>&1 || true
    PCH=$(grep -oE "play from search: .*" "$OUT/play-log-${PQ// /-}.txt" | tail -1)
    PRS=$(grep -oE "play result: .*" "$OUT/play-log-${PQ// /-}.txt" | tail -1)
    note "${PCH:-play from search: none ($PQ)}"
    note "${PRS:-play result: none ($PQ)}"
    if grep -q "FATAL EXCEPTION" "$OUT/play-log-${PQ// /-}.txt"; then note "play check ($PQ): FAIL (crash)"
    else
      case "$PQ|$PCH" in
        "radio|"*"-> radio") note "play check (radio): pass" ;;
        "night|"*"-> search"*|"night|"*"-> radio (no match"*) note "play check (night): pass" ;;
        "liked songs|"*"radio (signed out, asked for liked)"*) note "play check (liked, signed out): pass" ;;
        *) note "play check ($PQ): FAIL (not failing the job)" ;;
      esac
    fi
  done
fi

# Android Auto connect stand-in: stop ONUS, connect with the debug car hint, expect the radio playing.
if device_ok; then
  timeout 15 adb shell am force-stop "$PKG" || true
  sleep 2
  timeout 15 adb logcat -c >/dev/null 2>&1 || true
  timeout 20 adb shell am broadcast -a com.spottventures.onus.DEBUG_CAR \
    -n "$PKG/.player.DebugPlayReceiver" >> "$OUT/run-notes.txt" 2>&1 || note "debug car broadcast failed"
  sleep 12
  CPLAY=0
  for _ in 1 2 3 4; do
    device_ok || break
    timeout 20 adb shell dumpsys media_session > "$OUT/car-connect-session.txt" 2>&1 || true
    if grep -A12 "spottventures" "$OUT/car-connect-session.txt" | grep -qE "state=PlaybackState \{state=(3|PLAYING\(3\))"; then CPLAY=1; break; fi
    sleep 4
  done
  timeout 15 adb logcat -d -s OnusPlayer:V OnusDebugPlay:V > "$OUT/car-connect-log.txt" 2>&1 || true
  note "$(grep -oE 'car connect: .*' "$OUT/car-connect-log.txt" | tr '\n' ';')"
  CSET="$(grep -oE 'car autoplay setting: .*' "$OUT/car-connect-log.txt" | head -1)"
  note "${CSET:-car autoplay setting: no log line}"
  case "$CSET" in *"default=on"*) note "car autoplay default check (debug build expects on): pass" ;; *) note "car autoplay default check (debug build expects on): FAIL (not failing the job)" ;; esac
  if [ "$CPLAY" = 1 ]; then note "car connect autoplay check: pass"; else note "car connect autoplay check: FAIL (not failing the job)"; fi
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
