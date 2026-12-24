#!/usr/bin/env bash
# Folds, half-folds, turns and resizes the running emulator while an ONUS song plays, and checks after every step:
#   same app    the app's process and its screen are the ones from the start, and the page was never loaded again
#   song        still playing, with no time lost
#   no bars     the app's window is as big as the screen, and no edge of the picture is plain black
#   fold        the page was told the right fold
# Saves a picture and the raw facts of each step, writes fold-results.md, and fails when a check fails.
# Usage: android-fold-shots.sh <apk> <built web app> <out dir> <book|flip|sizes>
set -u
APK="$1"
DIST="$2"
OUT="$3"
KIND="$4"
PKG="com.spottventures.onus"
FAILED=0
STEP=0
mkdir -p "$OUT/raw"
: > "$OUT/notes.txt"
: > "$OUT/rows.txt"

note() { echo "$*" | tee -a "$OUT/notes.txt"; }
fail() { note "FAIL: $*"; FAILED=1; }
sh_() { timeout 20 adb shell "$@" 2>/dev/null | tr -d '\r'; }

finish() {
  timeout 20 adb logcat -d -v time -s OnusFold:V OnusPlayer:V AndroidRuntime:E Capacitor/Console:V chromium:E > "$OUT/raw/log.txt" 2>/dev/null
  timeout 20 adb logcat -d -v time -b crash > "$OUT/raw/crash.txt" 2>/dev/null
  grep -q "Process: $PKG" "$OUT/raw/crash.txt" 2>/dev/null && fail "the app crashed (raw/crash.txt)"
  {
    echo "## $KIND: $(sh_ getprop ro.product.model), Android $(sh_ getprop ro.build.version.release), web view ${WEBVIEW:-unknown}"
    echo
    echo "| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Same app | Song | No bars | Fold right |"
    echo "|---|---|---|---|---|---|---|---|---|"
    cat "$OUT/rows.txt"
    echo
    echo "Notes:"
    echo
    sed 's/^/- /' "$OUT/notes.txt"
  } > "$OUT/fold-results.md"
  cat "$OUT/fold-results.md"
  [ -n "${WEB:-}" ] && kill "$WEB" 2>/dev/null
  if [ "$FAILED" = 0 ]; then echo "Fold check passed"; exit 0; fi
  echo "Fold check FAILED"
  exit 1
}

# Asks the page itself, over the web view's own debugging door (debug builds only).
cat > /tmp/ask-page.mjs <<'JS'
const list = await (await fetch("http://127.0.0.1:9222/json")).json();
const page = list.find((t) => t.type === "page" && t.url.startsWith("http://localhost:4173"));
if (!page) { console.error("no page", JSON.stringify(list.map((t) => t.url))); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
setTimeout(() => process.exit(2), 15000).unref();
await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
const answer = await new Promise((ok) => {
  ws.onmessage = (m) => ok(JSON.parse(m.data));
  ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: process.argv[2], returnByValue: true, awaitPromise: true } }));
});
if (answer.result?.exceptionDetails) { console.error(JSON.stringify(answer.result.exceptionDetails)); process.exit(3); }
console.log(JSON.stringify(answer.result?.result?.value ?? null));
process.exit(0);
JS
ask() {
  local pid
  pid=$(sh_ pidof "$PKG")
  timeout 10 adb forward tcp:9222 "localabstract:webview_devtools_remote_$pid" >/dev/null 2>&1
  node /tmp/ask-page.mjs "$1" 2>> "$OUT/raw/ask-errors.txt"
}
FACTS='(() => {
  const el = document.createElement("i");
  el.style.cssText = "position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
  document.body.append(el);
  const c = getComputedStyle(el), d = document.documentElement;
  const safe = [c.paddingTop, c.paddingRight, c.paddingBottom, c.paddingLeft].map(parseFloat);
  el.style.cssText = "position:fixed;visibility:hidden;font-size:16px;white-space:nowrap";
  el.textContent = "ONUS SOCIAL ONUS SOCIAL";
  const text = Math.round(el.getBoundingClientRect().width);
  el.remove();
  return { w: innerWidth, h: innerHeight, dpr: devicePixelRatio, safe, mark: window.__foldCheck ?? null, path: location.pathname,
    shape: d.dataset.shape, tabs: d.dataset.tabs, fold: d.dataset.fold, crease: d.dataset.crease ?? null,
    at: ["x", "y", "w", "h"].map((k) => d.style.getPropertyValue("--fold-" + k)), meta: [...document.querySelectorAll("meta[name=viewport]")].pop()?.content,
    text, web: navigator.userAgent.match(/Chrome\/([\d.]+)/)?.[1] };
})()'

# The app's own media session: state, place in the song in ms worked out to now, and the song.
song_now() {
  sh_ "dumpsys media_session; echo UPTIME; cat /proc/uptime" > "$OUT/raw/session.tmp"
  python3 - "$OUT/raw/session.tmp" <<'PY'
import re, sys
text = open(sys.argv[1]).read()
up = float(text.split("UPTIME")[1].split()[0]) * 1000
part = next((p for p in re.split(r"\n(?=    \S.*\(userId=)", text) if re.match(r"    \S.*com\.spottventures\.onus/.*\(userId=", p)), "")
m = re.search(r"state=PlaybackState \{state=(?:[A-Z_]*\()?(\d+)\)?, position=(\d+), .*?speed=([\d.]+), updated=(\d+)", part)
name = re.search(r"description=([^\n]*)", part)
name = name.group(1).split(", ")[0] if name else "none"
if not m: print("0 0 none")
else:
    state, pos, speed, at = int(m[1]), int(m[2]), float(m[3]), int(m[4])
    print(state, int(pos + (up - at) * speed if state == 3 else pos), int(up), name)
PY
}

# Any edge of the screen that is plain black (#000000)? ONUS night is #0E0D0B, so black means nobody drew there.
edges() {
  python3 - "$1" <<'PY'
import struct, sys
d = open(sys.argv[1], "rb").read()
w, h = struct.unpack("<II", d[:8])
px = d[len(d) - w * h * 4:]
def share(points):
    points = list(points)
    return sum(px[i:i + 3] == b"\0\0\0" for i in points) / max(1, len(points))
at = lambda x, y: (y * w + x) * 4
sides = {"left": (at(1, y) for y in range(0, h, 4)), "right": (at(w - 2, y) for y in range(0, h, 4)),
         "top": (at(x, 1) for x in range(0, w, 4)), "bottom": (at(x, h - 2) for x in range(0, w, 4))}
black = {k: round(share(v), 2) for k, v in sides.items()}
print(f"{w}x{h}", ",".join(k for k, v in black.items() if v > 0.5) or "none", black)
PY
}

# A fold has two screens: take the picture of the one in use now.
picture() { # <file> [-p]
  local id
  id=$(sh_ dumpsys display | grep -oE "DisplayViewport\{[^}]*displayId=0,[^}]*" | grep -oE "uniqueId='local:[0-9]+" | head -1 | grep -oE "[0-9]+$")
  timeout 30 adb exec-out screencap ${id:+-d "$id"} ${2:-} > "$1"
}

START_PID=""; START_TOKEN=""; LAST_POS=""; LAST_UP=""; LAST_SONG=""
# step <name> <fold the page should have, like half-vertical, none, or any>
step() {
  local name="$1" want="$2" n raw pid token display frame boxed facts song state pos up title same="pass" played="pass" bars="pass" right="pass" got edge size page
  STEP=$((STEP + 1)); n=$(printf '%02d' "$STEP")-$name; raw="$OUT/raw/$n"
  sleep 4
  picture "$OUT/$n.png" -p
  picture /tmp/shot.raw
  sh_ dumpsys window displays > "$raw-displays.txt"
  sh_ dumpsys window windows > "$raw-windows.txt"
  sh_ dumpsys activity activities > "$raw-activity.txt"
  facts=$(ask "$FACTS"); echo "$facts" > "$raw-page.json"

  pid=$(sh_ pidof "$PKG")
  token=$(grep -oE "ActivityRecord\{[0-9a-f]+ u0 $PKG/\.MainActivity" "$raw-activity.txt" | head -1 | grep -oE "\{[0-9a-f]+" | tr -d '{')
  if [ -z "$START_PID" ]; then START_PID=$pid; START_TOKEN=$token; fi
  [ -n "$pid" ] && [ "$pid" = "$START_PID" ] || { same="FAIL"; fail "$name: process $START_PID is now ${pid:-gone}"; }
  [ -n "$token" ] && [ "$token" = "$START_TOKEN" ] || { same="FAIL"; fail "$name: screen $START_TOKEN is now ${token:-gone}"; }
  [ "$(echo "$facts" | jq -r '.mark')" = "$MARK" ] || { same="FAIL"; fail "$name: the page was loaded again"; }

  read -r state pos up title <<< "$(song_now)"
  if [ "$state" != 3 ]; then played="FAIL"; fail "$name: the song is not playing (state $state)"
  elif [ -n "$LAST_POS" ] && [ "$title" = "$LAST_SONG" ]; then
    # The place in the song has to move exactly as far as the clock did.
    local lost=$(( (up - LAST_UP) - (pos - LAST_POS) ))
    if [ "${lost#-}" -gt 700 ]; then played="FAIL"; fail "$name: the song lost $lost ms"; else played="pass (at $((pos / 1000)) s, ${lost} ms lost)"; fi
  elif [ -n "$LAST_POS" ]; then played="pass (next song)"
  else played="pass (at $((pos / 1000)) s)"; fi
  LAST_POS=$pos; LAST_UP=$up; LAST_SONG=$title

  display=$(grep -oE "cur=[0-9]+x[0-9]+" "$raw-displays.txt" | head -1 | cut -d= -f2)
  frame=$(awk -v p="$PKG/$PKG.MainActivity" '/^  Window #/{f=index($0,p)>0 && !index($0,"Starting")} f' "$raw-windows.txt" | grep -oE " frame=\[[-0-9]+,[-0-9]+\]\[[0-9]+,[0-9]+\]" | head -1 | cut -d= -f2)
  boxed=$(awk '/\* Hist/{f=0} /\* Hist .*com.spottventures.onus/{f=1} f' "$raw-activity.txt" | grep -iE "areBoundsLetterboxed=true|letterboxReason=|mInSizeCompatModeForBounds=true" | head -2 | tr -s ' ' | tr '\n' ';')
  read -r size edge page <<< "$(edges /tmp/shot.raw)"
  [ "$frame" = "[0,0][${display/x/,}]" ] || { bars="FAIL"; fail "$name: the app's window is ${frame:-unknown} on a $display screen"; }
  [ -z "$boxed" ] || { bars="FAIL"; fail "$name: Android put bars around the app: $boxed"; }
  [ "$edge" = none ] || { bars="FAIL"; fail "$name: plain black on: $edge $page"; }

  got=$(echo "$facts" | jq -r 'if .fold == "none" then "none" else "\(.fold)-\(.crease)" end' 2>/dev/null)
  if [ "$want" = any ]; then right="not checked"; elif [ "$got" != "$want" ]; then right="FAIL"; fail "$name: the page has fold ${got:-unknown}, should be $want"; fi
  echo "| $name | $(echo "$facts" | jq -r '"\(.w) x \(.h) at \(.dpr)"') | $(echo "$facts" | jq -r '"\(.shape), \(.tabs)"') | $got $(echo "$facts" | jq -r 'if .fold == "none" then "" else (.at | join(" ")) end') | $(echo "$facts" | jq -r '.safe | map(round | tostring) | join(" ")') | $same | $played | $bars ($display) | $right |" >> "$OUT/rows.txt"
  echo "step $n: frame $frame display $display picture $size edges $page fold $got"
}

turn() { sh_ cmd window user-rotation lock "$1" >/dev/null; }

# ---- start ----
sh_ svc power stayon true
sh_ settings put global hide_error_dialogs 1
sh_ settings put system accelerometer_rotation 0
WEBVIEW=$(sh_ dumpsys webviewupdate | grep -oE "Current WebView package.*" | grep -oE "[0-9]+\.[0-9.]+" | head -1)
note "what this phone can be: $(sh_ cmd device_state print-states | tr '\n' ' ')"
timeout 20 adb emu help 2>/dev/null | grep -iE "fold|posture" | tr '\n' ';' >> "$OUT/raw/console.txt"
grep -iE "hinge|posture|displayRegion|lcd|device.name" "${ANDROID_AVD_HOME:-$HOME/.android/avd}"/test.avd/config.ini > "$OUT/raw/avd.txt" 2>/dev/null

mv "$DIST" dist 2>/dev/null
# The song files are not part of the web app, so those come from the site, the way the app's radio gets them.
cat > fold-preview.config.mjs <<'JS'
export default { preview: { proxy: { "/radio/audio": { target: "https://onus-2rv.pages.dev", changeOrigin: true } } } };
JS
npx vite preview --config fold-preview.config.mjs --host 127.0.0.1 --port 4173 --strictPort > "$OUT/raw/web.txt" 2>&1 &
WEB=$!
for _ in 1 2 3 4 5 6 7 8 9 10; do curl -sf -o /dev/null http://127.0.0.1:4173/ && break; sleep 1; done
timeout 20 adb reverse tcp:4173 tcp:4173 || fail "no way from the phone to the runner"

for _ in 1 2 3; do timeout 180 adb install -r "$APK" > "$OUT/raw/install.txt" 2>&1 && break; sleep 10; done
sh_ pm path "$PKG" | grep -q package || { fail "the app did not install"; finish; }
sh_ pm grant "$PKG" android.permission.POST_NOTIFICATIONS
timeout 15 adb logcat -c
[ "$KIND" = book ] && { timeout 10 adb emu unfold; sleep 3; } > /dev/null 2>&1

sh_ am start -W -n "$PKG/.MainActivity" >> "$OUT/raw/install.txt"
sleep 15
sh_ "am start -a android.intent.action.VIEW -d 'onus://open/explore?tab=trending' $PKG" >> "$OUT/raw/install.txt"
ROW='(() => { const b = [...document.querySelectorAll(".oa-row .oa-main")].find((x) => /^Play /.test(x.getAttribute("aria-label") ?? "")); if (!b) return null; b.scrollIntoView({ block: "center" }); const r = b.getBoundingClientRect(); return [Math.round((r.x + r.width / 2 + screenX) * devicePixelRatio), Math.round((r.y + r.height / 2 + screenY) * devicePixelRatio)]; })()'
SPOT=null
for _ in 1 2 3 4 5 6 7 8 9 10 11 12; do
  SPOT=$(ask "$ROW"); [ -n "$SPOT" ] && [ "$SPOT" != null ] && break; sleep 3
done
picture "$OUT/00-list.png" -p
[ -n "$SPOT" ] && [ "$SPOT" != null ] || { fail "no song to tap in the list"; finish; }
sh_ input tap "$(echo "$SPOT" | jq -r '.[0]')" "$(echo "$SPOT" | jq -r '.[1]')"
for _ in 1 2 3 4 5 6; do sleep 3; [ "$(song_now | cut -d' ' -f1)" = 3 ] && break; done
[ "$(song_now | cut -d' ' -f1)" = 3 ] || { fail "the tapped song did not start"; picture "$OUT/00-no-song.png" -p; finish; }
# Over to Listen without loading the page again, and leave a mark that a new load would lose.
MARK="fold-$RANDOM"
ask "(() => { window.__foldCheck = '$MARK'; document.querySelector('a[href=\"/\"]')?.click(); return location.pathname; })()" >/dev/null
sleep 3

# Which of the ways to fold this emulator answers to: its console first, then Android's own device states.
posture() { # <console words> <device state name>
  local id
  timeout 10 adb emu "$@" >> "$OUT/raw/console.txt" 2>&1
}
state() { # <part of the state's name>: only if the console did not get there
  local id
  sleep 2
  sh_ cmd device_state print-state >> "$OUT/raw/console.txt"
  sh_ cmd device_state print-states | grep -q "$(sh_ cmd device_state print-state | grep -oE '[0-9]+' | head -1).*$1" && return
  id=$(sh_ cmd device_state print-states | grep "'$1'" | grep -oE "identifier=[0-9]+" | cut -d= -f2)
  note "the console did not get to $1, asked Android for state ${id:-none}"
  [ -n "$id" ] && sh_ cmd device_state state "$id" >> "$OUT/raw/console.txt"
}
wake() { sh_ input keyevent KEYCODE_WAKEUP; sh_ wm dismiss-keyguard; }

case "$KIND" in
  book)
    step open flat-vertical
    posture posture 2; state HALF_OPENED; step half-folded half-vertical
    posture unfold; state OPENED; step open-again flat-vertical
    posture fold; state CLOSED; wake; step closed none
    turn 1; step closed-on-its-side none
    turn 0
    posture unfold; state OPENED; wake; step opened-while-playing flat-vertical
    turn 1; step open-turned any
    posture posture 2; state HALF_OPENED; step half-turned any
    turn 0; posture unfold; state OPENED
    ;;
  flip)
    step open flat-horizontal
    posture posture 2; state HALF_OPENED; step half-folded half-horizontal
    turn 1; step half-on-its-side half-vertical
    turn 0; posture unfold; state OPENED; step open-again flat-horizontal
    turn 1; step on-its-side flat-vertical
    turn 0
    ;;
  sizes)
    step phone none
    turn 1; step phone-on-its-side none; turn 0
    # wm size works in screen pixels; at 320 dpi a page pixel is 2 of them.
    sh_ wm size 948x1048; sh_ wm density 320; step flip-outside none
    turn 1; step flip-outside-turned none; turn 0
    sh_ wm size 932x1356; step iphone-duo-closed none
    sh_ wm size 1338x1902; step iphone-duo-open none
    turn 1; step iphone-duo-open-turned none; turn 0
    sh_ wm size 1312x1456; step fold7-open none
    sh_ wm size reset; sh_ wm density reset; step phone-again none
    # Larger text in the phone's settings: no restart either, and the page follows.
    sh_ settings put system font_scale 1.3; step phone-larger-text none
    sh_ settings put system font_scale 1.0; step phone-normal-text none
    A=$(jq -r .text "$OUT"/raw/*-phone-larger-text-page.json); B=$(jq -r .text "$OUT"/raw/*-phone-normal-text-page.json)
    [ "${A:-0}" -gt "${B:-0}" ] || fail "the page does not follow the phone's text size"
    note "width of the same words: $A px with larger text, $B px after"
    # A camera hole on the side.
    sh_ cmd overlay enable-exclusive --category com.android.internal.display.cutout.emulation.tall
    turn 1; step camera-hole-on-the-side none; turn 0
    sh_ cmd overlay disable com.android.internal.display.cutout.emulation.tall
    ;;
esac
finish
