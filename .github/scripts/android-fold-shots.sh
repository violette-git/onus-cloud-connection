#!/usr/bin/env bash
# Folds, half-folds, turns and resizes the running emulator while an ONUS song plays, and checks after every step:
#   same app    the app's process and its screen are the ones from the start, and the page was never loaded again
#   song        still playing, with no time lost
#   no bars     the app's window is as big as the screen, and no edge of the picture is plain black
#   fold        the page was told the right fold
# Saves a picture and the raw facts of each step, writes fold-results.md, and fails when a check fails.
# Usage: android-fold-shots.sh <apk> <built web app> <out dir> <book|flip|sizes|again>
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
  timeout 20 adb logcat -d -v time -s OnusCheck:V OnusFold:V OnusPlayer:V AndroidRuntime:E Capacitor/Console:V chromium:E > "$OUT/raw/log.txt" 2>/dev/null
  timeout 20 adb logcat -d -v time -b crash > "$OUT/raw/crash.txt" 2>/dev/null
  # The player tells the page each time it stops, also for a moment of loading.
  if [ -n "${MARK:-}" ]; then
    local stops
    stops=$(sed -n "/$MARK/,\$p" "$OUT/raw/log.txt" | grep -c '"playing":false,"position":[1-9]')
    if [ "$stops" = 0 ]; then note "the player never stopped or waited, from the first step to the last"; else fail "the player stopped or waited $stops times (raw/log.txt)"; fi
  fi
  grep -q "Process: $PKG" "$OUT/raw/crash.txt" 2>/dev/null && fail "the app crashed (raw/crash.txt)"
  {
    echo "## $(basename "$OUT"): $(sh_ getprop ro.product.model), Android $(sh_ getprop ro.build.version.release), web view ${WEBVIEW:-unknown}"
    echo
    echo "| Step | Page (CSS px) | Shape, tabs | Fold the page has | Safe areas top right bottom left | Web view in the window (px) | Same app | Song | No bars | Fold right |"
    echo "|---|---|---|---|---|---|---|---|---|---|"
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
    text, zoom: Math.round(100 * (visualViewport?.scale ?? 1)) / 100, web: navigator.userAgent.match(/Chrome\/([\d.]+)/)?.[1] };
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

# Where the web view sits in the app's window, in screen pixels: left top right bottom.
web_box() {
  sh_ dumpsys activity "$PKG/.MainActivity" > /tmp/views.txt
  python3 - <<'PY'
import re
trail = []
for line in open("/tmp/views.txt"):
    m = re.match(r"(\s+)\S+\{\S+ \S+ \S+ (-?\d+),(-?\d+)-(-?\d+),(-?\d+)", line)
    if not m: continue
    deep, l, t, r, b = len(m[1]), *map(int, m.groups()[1:])
    trail = [x for x in trail if x[0] < deep]
    x, y = (trail[-1][1] + l, trail[-1][2] + t) if trail else (l, t)
    trail.append((deep, x, y))
    if "id/webview" in line:
        print(x, y, x + r - l, y + b - t)
        break
else: print("0 0 0 0")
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
# step <name> <fold the page should have, like half-vertical or none>
step() {
  local name="$1" want="$2" n raw pid token display frame boxed facts song state pos up title box same="pass" played="pass" bars="pass" right="pass" got edge size page
  STEP=$((STEP + 1)); n=$(printf '%02d' "$STEP")-$name; raw="$OUT/raw/$n"
  sleep 4
  # The emulator draws without a graphics card, so a new screen can take a moment. Up to 10 s more, and the table says so.
  local slow=0 since=$SECONDS
  picture /tmp/shot.raw; read -r size edge page <<< "$(edges /tmp/shot.raw)"
  while [ "$edge" != none ] && [ $((SECONDS - since)) -lt 10 ]; do
    sleep 1; picture /tmp/shot.raw; read -r size edge page <<< "$(edges /tmp/shot.raw)"
    slow=$((SECONDS - since))
  done
  [ "$slow" = 0 ] || note "$name: still black after 4 s, looked again until $((slow + 4)) s: $edge"
  picture "$OUT/$n.png" -p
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
  [ "$frame" = "[0,0][${display/x/,}]" ] || { bars="FAIL"; fail "$name: the app's window is ${frame:-unknown} on a $display screen"; }
  [ -z "$boxed" ] || { bars="FAIL"; fail "$name: Android put bars around the app: $boxed"; }
  [ "$edge" = none ] || { bars="FAIL"; fail "$name: plain black on: $edge $page"; }

  box=$(web_box)
  # Every pixel of the web view belongs to the page.
  python3 - "$box" "$facts" <<'PY' || { bars="FAIL"; fail "$name: the page does not fill its web view ($box)"; }
import json, sys
l, t, r, b = map(int, sys.argv[1].split())
f = json.loads(sys.argv[2])
sys.exit(not (abs(f["w"] * f["dpr"] - (r - l)) <= f["dpr"] + 1 and abs(f["h"] * f["dpr"] - (b - t)) <= f["dpr"] + 1))
PY
  # The page is laid out for the window it is in now (not the one before the fold), and it is not zoomed in.
  why=$(python3 - "$facts" <<'PY'
import json, sys
f = json.loads(sys.argv[1])
w, h = f["w"], f["h"]
want = "wide" if w >= 600 and h >= 480 else "side" if w >= 600 else "mini" if h < 600 and h < w * 1.35 else "phone"
if f["shape"] != want: print(f"laid out as {f['shape']} in {w} x {h}, should be {want}")
elif f.get("zoom", 1) != 1: print(f"zoomed to {f['zoom']}")
PY
  )
  [ -z "$why" ] || { bars="FAIL"; fail "$name: $why"; }
  case "$facts" in *viewport-fit=cover*) ;; *) bars="FAIL"; fail "$name: the page did not get viewport-fit=cover" ;; esac

  got=$(echo "$facts" | jq -r 'if .fold == "none" then "none" else "\(.fold)-\(.crease)" end' 2>/dev/null)
  if [ "$got" != "$want" ]; then right="FAIL"; fail "$name: the page has fold ${got:-unknown}, should be $want"; fi
  echo "| $name | $(echo "$facts" | jq -r '"\(.w) x \(.h) at \(.dpr)"') | $(echo "$facts" | jq -r '"\(.shape), \(.tabs)"') | $got $(echo "$facts" | jq -r 'if .fold == "none" then "" else (.at | join(" ")) end') | $(echo "$facts" | jq -r '.safe | map(round | tostring) | join(" ")') | $box | $same | $played | $bars ($display) | $right |" >> "$OUT/rows.txt"
  echo "step $n: frame $frame display $display picture $size edges $page fold $got"
}

turn() { sh_ cmd window user-rotation lock "$1" >/dev/null; }

# ---- start ----
sh_ svc power stayon true
sh_ settings put global hide_error_dialogs 1
sh_ settings put system accelerometer_rotation 0
WEBVIEW=$(sh_ dumpsys webviewupdate | grep -oE "Current WebView package.*" | grep -oE "[0-9]+\.[0-9.]+" | head -1)
sh_ cmd device_state print-states > "$OUT/raw/states.txt"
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
case "$KIND" in book|again*) true ;; *) false ;; esac && { timeout 10 adb emu unfold; sleep 3; } > /dev/null 2>&1

[ "$KIND" = again-jump ] && sh_ settings put global onus_jump 1
sh_ am start -W -n "$PKG/.MainActivity" >> "$OUT/raw/install.txt"
sleep 15
sh_ "am start -a android.intent.action.VIEW -d 'onus://open/explore?tab=trending' $PKG" >> "$OUT/raw/install.txt"
ROW='(() => { const b = [...document.querySelectorAll(".oa-row .oa-main")].find((x) => /^Play /.test(x.getAttribute("aria-label") ?? "")); if (!b) return null; b.scrollIntoView({ block: "center" }); const r = b.getBoundingClientRect(); return [Math.round((r.x + r.width / 2) * devicePixelRatio), Math.round((r.y + r.height / 2) * devicePixelRatio)]; })()'
SPOT=null
for _ in 1 2 3 4 5 6 7 8 9 10 11 12; do
  SPOT=$(ask "$ROW"); [ -n "$SPOT" ] && [ "$SPOT" != null ] && break; sleep 3
done
picture "$OUT/00-list.png" -p
[ -n "$SPOT" ] && [ "$SPOT" != null ] || { fail "no song to tap in the list"; finish; }
read -r BX BY _ <<< "$(web_box)"
sh_ input tap $(($(echo "$SPOT" | jq -r '.[0]') + BX)) $(($(echo "$SPOT" | jq -r '.[1]') + BY))
for _ in 1 2 3 4 5 6; do sleep 3; [ "$(song_now | cut -d' ' -f1)" = 3 ] && break; done
[ "$(song_now | cut -d' ' -f1)" = 3 ] || { fail "the tapped song did not start"; picture "$OUT/00-no-song.png" -p; finish; }
# Over to Listen without loading the page again, and leave a mark that a new load would lose.
MARK="fold-$RANDOM"
ask "(() => { window.__foldCheck = '$MARK'; document.querySelector('a[href=\"/\"]')?.click(); return location.pathname; })()" >/dev/null
sh_ log -t OnusCheck "$MARK"
sleep 3
# How well this emulator keeps time when nothing happens, to compare the steps with.
read -r _ P1 U1 _ <<< "$(song_now)"; sleep 8; read -r _ P2 U2 _ <<< "$(song_now)"
note "with nothing happening for 8 s the song lost $(((U2 - U1) - (P2 - P1))) ms"

# Folds the phone: first with the emulator's own hinge, and where that does nothing by asking Android for the state.
posture() { # <state's name> <words for the emulator's console>
  local name="$1" want now
  shift
  want=$(sh_ cmd device_state print-states | grep -F "name='$name'" | grep -oE "identifier=[0-9]+" | cut -d= -f2)
  sh_ cmd device_state state reset > /dev/null
  timeout 10 adb emu "$@" > /dev/null 2>&1
  sleep 3
  now=$(sh_ cmd device_state print-state | grep -oE "[0-9]+" | head -1)
  if [ "$now" = "$want" ]; then note "folded with the emulator's hinge: $* gave $name"; return; fi
  sh_ cmd device_state state "$want" > /dev/null
  note "the emulator's $* gave state ${now:-none}, so Android was asked for $name ($want)"
}
# The flip image counts its own states one off (open reads as no fold), so its crease is set the way Android's
# own tests do, with the setting its fold library reads.
crease() { sh_ "settings put global display_features '$1'"; }
wake() { sh_ input keyevent KEYCODE_WAKEUP; sh_ wm dismiss-keyguard; }

case "$KIND" in
  book)
    step open flat-vertical
    posture HALF_OPENED posture 2; step half-folded half-vertical
    posture OPENED unfold; step open-again flat-vertical
    posture CLOSED fold; wake; step closed none
    turn 1; step closed-on-its-side none
    turn 0
    posture OPENED unfold; wake; step opened-while-playing flat-vertical
    turn 1; step open-turned flat-horizontal
    posture HALF_OPENED posture 2; step half-turned half-horizontal
    turn 0; posture OPENED unfold
    # A phone that folds twice: the page gets the crease that is bent.
    crease 'fold-[736,0,736,1840]-flat;fold-[1472,0,1472,1840]-half-opened'; step two-folds half-vertical
    crease ''
    ;;
  flip)
    crease 'fold-[0,1318,1080,1318]-flat'; step open flat-horizontal
    crease 'fold-[0,1318,1080,1318]-half-opened'; step half-folded half-horizontal
    turn 1; step half-on-its-side half-vertical; turn 0
    # Closed: the size and density of a Flip7's outside screen, the crease is not on it.
    crease ''; sh_ wm size 948x1048; sh_ wm density 320; step closed-outside-screen none
    sh_ wm size reset; sh_ wm density reset; crease 'fold-[0,1318,1080,1318]-flat'; step open-again flat-horizontal
    turn 1; step on-its-side flat-vertical; turn 0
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
    ;;
  again*)
    # Closing and opening over and over, to catch a screen that is only black now and then. Android's own Settings
    # goes through the same, to tell a fault of the app from one of the emulator.
    rounds() { # <who> <times>
      local i page size edge first black=0 again
      for i in $(seq "$2"); do
        local t0; t0=$(sh_ "date '+%m-%d %H:%M:%S.000'")
        posture CLOSED fold > /dev/null; wake; sleep 2
        # Turned on its side, and opened while it is still turning back: plain opening never went black (0 of 40).
        turn 1; sleep 4; turn 0
        posture OPENED unfold > /dev/null; wake; sleep 5
        picture /tmp/shot.raw; read -r size edge page <<< "$(edges /tmp/shot.raw)"; first=$edge
        # Whether Android itself hid the place all apps are drawn in (flags 1 is hidden), and how often it asked for that.
        timeout 20 adb logcat -d -v time -T "$t0" 2>/dev/null | grep -E "OnusFold|WindowManager\(.*(info=|Transition)" | sed "s/^/$1-$i /" >> "$OUT/raw/openings.txt"
        note "  apps' place: $(sh_ dumpsys SurfaceFlinger | grep -A8 "^+ Layer (DefaultTaskDisplayArea#" | grep -oE "flags=0x[0-9a-f]+" | head -1), hidden $(grep "^$1-$i " "$OUT/raw/openings.txt" | grep -cE "DefaultTaskDisplayArea@[0-9a-f]+\}\} m=TO_BACK") times, shown again $(grep "^$1-$i " "$OUT/raw/openings.txt" | grep -cE "DefaultTaskDisplayArea@[0-9a-f]+\}\} m=TO_FRONT") times"
        if [ "$edge" != none ]; then
          sleep 6; picture /tmp/shot.raw; read -r size edge page <<< "$(edges /tmp/shot.raw)"
        fi
        if [ "$edge" != none ]; then
          black=$((black + 1)); again="$OUT/raw/$1-black-$i"
          picture "$OUT/$1-black-$i.png" -p
          sh_ dumpsys SurfaceFlinger > "$again-layers.txt"
          sh_ dumpsys gfxinfo "$PKG" framestats > "$again-frames.txt"
          sh_ dumpsys window windows > "$again-windows.txt"
          timeout 20 adb logcat -d -v time -t 1500 > "$again-log.txt" 2>/dev/null
          if [ "$KIND" = again-cure ] && [ "$1" = onus ]; then
            local ways=(activity reverse back turn recreate) k way
            for k in 0 1 2 3 4; do
              way=${ways[$(((k + CURE_AT) % 4))]}; [ "$k" = 4 ] && way=recreate
              sh_ settings put global onus_cure "$way:$i-$k"; sleep 4
              picture /tmp/shot.raw; read -r size edge page <<< "$(edges /tmp/shot.raw)"
              note "  way $way: ${edge}"
              [ "$edge" != none ] || break
            done
            CURE_AT=$((CURE_AT + 1))
          fi
        fi
        note "$1, opening $i: after 5 s ${first}, after 11 s ${edge}, $size"
      done
      note "$1: black after $black of $2 openings"
      [ "$black" = 0 ] || [ "$1" != onus ] || fail "$1: black after $black of $2 openings"
    }
    CURE_AT=0
    [ "$KIND" = again-anim ] && for k in window_animation_scale transition_animation_scale animator_duration_scale; do sh_ settings put global $k 1; done
    if [ "$KIND" = again-other ]; then sh_ am start -W -a android.settings.SETTINGS > /dev/null; sleep 4; rounds settings 20; else rounds onus 20; fi
    finish
    ;;
esac
# What a long page looks like under the clock once it is scrolled.
ask "document.querySelector('.oa-tabs a[href=\"/community\"]')?.click()" > /dev/null; sleep 5
ask "scrollTo(0, 330)" > /dev/null; sleep 2; picture "$OUT/90-scrolled-page.png" -p
finish
