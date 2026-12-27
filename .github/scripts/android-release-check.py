"""Tries the real Google Play version of ONUS on a simulated phone, from the outside: the release build has no
test hooks, so this only taps, folds and looks, the way a person does.
Use: python3 -I android-release-check.py <apk> <out dir> <phone|book|flip> <version code>
Saves pictures and results.md, and fails when a check fails."""
import os
import re
import struct
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

APK, OUT, KIND, VERSION = sys.argv[1:5]
PKG = "com.spottventures.onus"
os.makedirs(OUT, exist_ok=True)
rows, failed, shots = [], [], 0


def run(*cmd, wait=30, raw=False):
    try:
        out = subprocess.run(cmd, capture_output=True, timeout=wait).stdout
    except subprocess.TimeoutExpired:
        out = b""
    return out if raw else out.decode(errors="replace").replace("\r", "")


def sh(cmd, wait=30):
    return run("adb", "shell", cmd, wait=wait)


def check(name, ok, detail=""):
    rows.append((name, "pass" if ok else "FAIL", detail))
    print(("pass  " if ok else "FAIL  ") + name, detail, flush=True)
    if not ok:
        failed.append(name)
    return ok


def screen(flag=()):
    ids = re.search(r"DisplayViewport\{[^}]*displayId=0,[^}]*uniqueId='local:(\d+)", sh("dumpsys display"))
    return run("adb", "exec-out", "screencap", *(["-d", ids[1]] if ids else []), *flag, raw=True)


def shot(name):
    global shots
    shots += 1
    with open(f"{OUT}/{shots:02d}-{name}.png", "wb") as f:
        f.write(screen(["-p"]))


def black_edges():
    d = screen()
    if len(d) < 100:
        return "no picture"
    w, h = struct.unpack("<II", d[:8])
    px = d[len(d) - w * h * 4:]
    at = lambda x, y: (y * w + x) * 4
    sides = {
        "left": [at(1, y) for y in range(0, h, 4)], "right": [at(w - 2, y) for y in range(0, h, 4)],
        "top": [at(x, 1) for x in range(0, w, 4)], "bottom": [at(x, h - 2) for x in range(0, w, 4)],
    }
    return ", ".join(k for k, v in sides.items() if sum(px[i:i + 3] == b"\0\0\0" for i in v) > len(v) / 2)


def nodes():
    """Everything on screen with words, as (words, left, top, right, bottom)."""
    for _ in range(3):
        # The old file goes first: on a screen that never rests, like the radio, no new one is written.
        text = sh("rm -f /sdcard/ui.xml; uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; cat /sdcard/ui.xml", 40)
        start = text.find("<?xml")
        if start >= 0:
            try:
                found = []
                for n in ET.fromstring(text[start:].strip()).iter("node"):
                    words = n.get("content-desc") or n.get("text") or ""
                    box = [int(x) for x in re.findall(r"\d+", n.get("bounds", ""))]
                    if words and len(box) == 4 and box[2] > box[0] and box[3] > box[1]:
                        found.append((words, *box))
                wait_ = [f for f in found if f[0] == "Wait"]
                if wait_ and any("isn't responding" in f[0] and "ONUS" not in f[0] for f in found):
                    # The simulated phone's own home screen is slow. Not ours: let it be and look again.
                    _, l, t, r, b = wait_[0]
                    sh(f"input tap {(l + r) // 2} {(t + b) // 2}")
                    time.sleep(4)
                    continue
                if len(found) > 2:
                    return found
            except ET.ParseError:
                pass
        time.sleep(3)
    return []


def tap(pattern, name):
    for _ in range(3):
        seen = nodes()
        for words, l, t, r, b in seen:
            if re.search(pattern, words):
                sh(f"input tap {(l + r) // 2} {(t + b) // 2}")
                return words
        time.sleep(3)
    with open(f"{OUT}/no-{name}.txt", "w") as f:
        f.write("\n".join(map(str, seen)))
    return None


def play_button():
    """The middle of the big lime play button, for when the radio screen moves too much for its words to be read.
    Only the bottom quarter counts: the no-connection page has a lime button too, higher up."""
    d = screen()
    if len(d) < 100:
        return None
    w, h = struct.unpack("<II", d[:8])
    px, step = d[len(d) - w * h * 4:], 8
    lime = lambda x, y: (lambda r, g, b: r > 190 and g > 230 and b < 110)(*px[(y * w + x) * 4:(y * w + x) * 4 + 3])
    left = {(x, y) for y in range(h * 3 // 4, h * 19 // 20, step) for x in range(0, w, step) if lime(x, y)}
    best = []
    while left:
        todo, blob = [left.pop()], []
        while todo:
            x, y = todo.pop()
            blob.append((x, y))
            for near in ((x + step, y), (x - step, y), (x, y + step), (x, y - step)):
                if near in left:
                    left.remove(near)
                    todo.append(near)
        best = max(best, blob, key=len)
    if len(best) * step * step < 12000:
        return None
    xs, ys = [p[0] for p in best], [p[1] for p in best]
    return (min(xs) + max(xs)) // 2, (min(ys) + max(ys)) // 2


def answer():
    """Android asks about notifications the first time something plays. Says yes, the way most people do."""
    time.sleep(3)
    for words, l, t, r, b in nodes():
        if words == "Allow":
            shot("android-asks")
            sh(f"input tap {(l + r) // 2} {(t + b) // 2}")
            return True
    return False


def player():
    """The app's media session: state (3 is playing), place in ms now, song."""
    text = sh("dumpsys media_session; echo UPTIME; cat /proc/uptime")
    if "UPTIME" not in text:
        return 0, 0, ""
    up = float(text.split("UPTIME")[1].split()[0]) * 1000
    for part in re.split(r"\n(?=    \S.*\(userId=)", text):
        if re.match(r"    \S.*com\.spottventures\.onus/.*\(userId=", part):
            m = re.search(r"state=PlaybackState \{state=(?:[A-Z_]*\()?(\d+)\)?, position=(-?\d+), .*?speed=([\d.]+), updated=(\d+)", part)
            song = re.search(r"description=([^\n]*)", part)
            if m:
                state, pos, speed, at = int(m[1]), int(m[2]), float(m[3]), int(m[4])
                return state, int(pos + (up - at) * speed if state == 3 else pos), (song[1].split(", ")[0] if song else "")
    return 0, 0, ""


def playing(seconds=40):
    end = time.time() + seconds
    while time.time() < end:
        s = player()
        if s[0] == 3:
            time.sleep(4)
            again = player()
            # A live stream has no place of its own: the session says -1 for as long as it plays.
            if again[0] == 3 and (s[1] < 0 or again[1] > s[1] or again[2] != s[2]):
                return again
        time.sleep(2)
    return None


def pid():
    return sh(f"pidof {PKG}").strip()


def go(path):
    sh(f"am start -a android.intent.action.VIEW -d 'onus://open{path}' {PKG}")


def shape(name, first):
    """After a fold, a turn or a new size: same app, music still on, the whole screen used."""
    time.sleep(6)
    for _ in range(4):
        edges = black_edges()
        if not edges:
            break
        time.sleep(3)
    shot(name)
    size = re.search(r"cur=(\d+)x(\d+)", sh("dumpsys window displays"))
    frame = None
    for part in re.split(r"\n(?=  Window #)", sh("dumpsys window windows")):
        if f"{PKG}/{PKG}.MainActivity" in part and "Starting" not in part.split("\n")[0]:
            m = re.search(r" frame=\[(-?\d+),(-?\d+)\]\[(\d+),(\d+)\]", part)
            frame = m and tuple(map(int, m.groups()))
            break
    want = size and (0, 0, int(size[1]), int(size[2]))
    s = player()
    check(name, bool(pid() == first and s[0] == 3 and frame == want and not edges),
          f"screen {size and size[0][4:]}, app {frame}, black edges: {edges or 'none'}, player state {s[0]}")


def posture(name, *words):
    want = re.search(rf"identifier=(\d+), name='{name}'", sh("cmd device_state print-states"))
    sh("cmd device_state state reset")
    run("adb", "emu", *words, wait=10)
    time.sleep(3)
    now = re.search(r"\d+", sh("cmd device_state print-state"))
    if want and (not now or now[0] != want[1]):
        sh(f"cmd device_state state {want[1]}")
    sh("input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard")


# ---- install ----
sh("svc power stayon true; settings put global hide_error_dialogs 1; settings put system accelerometer_rotation 0")
if KIND in ("book", "fold-pictures"):
    run("adb", "emu", "unfold", wait=10)
for _ in range(3):
    said = run("adb", "install", APK, wait=180)
    if "Success" in said:
        break
    time.sleep(10)
info = sh(f"dumpsys package {PKG}")
check("installs", "versionCode=" in info, sh("getprop ro.build.version.release").strip() and f"Android {sh('getprop ro.build.version.release').strip()}")
check("is the version asked for", f"versionCode={VERSION} " in info, (re.search(r"versionCode=.*", info) or [""])[0])
# The copy for older simulated phones has the test hooks in it. The release itself is looked at on the others.
ELSEWHERE = bool(os.environ.get("ELSEWHERE"))
check("is not a test version", "DEBUGGABLE" not in info and (ELSEWHERE or "Debug" not in info), (re.search(r"flags=\[.*", info) or [""])[0])
run("adb", "logcat", "-c", wait=10)
for _ in range(12):  # a simulated phone can take a while to get online after it starts
    ping = sh("ping -c 1 -W 5 app.onus.social 2>&1", 15)
    if "1 received" in ping:
        break
    time.sleep(5)
print("online:", ping.strip().split("\n")[0])

# ---- pictures for the store page ----
if KIND == "pictures":
    sh(f"pm grant {PKG} android.permission.POST_NOTIFICATIONS; settings put global sysui_demo_allowed 1")
    for size, density, name in (("1080x1920", 420, "phone"), ("1200x1920", 320, "small-tablet"), ("1600x2560", 320, "tablet")):
        sh(f"am force-stop {PKG}; wm size {size}; wm density {density}")
        time.sleep(5)
        demo = "am broadcast -a com.android.systemui.demo -e command"
        sh(f"{demo} enter; {demo} clock -e hhmm 0900; {demo} notifications -e visible false; "
           f"{demo} battery -e level 100 -e plugged false; {demo} network -e wifi show -e level 4 -e fully true")
        sh(f"am start -W -n {PKG}/.MainActivity", 60)
        time.sleep(25)
        go("/radio")
        time.sleep(10)
        tap(r"^Tune in$", f"{name}-tune-in")
        on = playing()
        time.sleep(6)
        shot(f"{name}-radio")
        check(f"{name}: radio on", bool(on), on and on[2])
        for path, called in (("/explore", "explore"), ("/explore?tab=trending", "trending"), ("/guess", "guess"), ("/library", "library")):
            go(path)
            time.sleep(12)
            if called == "library":
                sh("cmd media_session dispatch pause")
            shot(f"{name}-{called}")
            if called == "trending":
                tap(r"^Play .+ by ", f"{name}-song")
                on = playing(30)
                go("/radio")
                time.sleep(6)
                shot(f"{name}-song")
                check(f"{name}: a song on", bool(on), on and on[2])
    print("Pictures taken")
    sys.exit(bool(failed))

# ---- pictures of a fold, on its side too ----
if KIND == "fold-pictures":
    sh(f"pm grant {PKG} android.permission.POST_NOTIFICATIONS; settings put global sysui_demo_allowed 1; "
       "settings put global auto_time_zone 0; service call alarm 3 s16 America/Chicago >/dev/null; settings put system screen_brightness 255")
    sh(f"am start -W -n {PKG}/.MainActivity", 60)
    time.sleep(25)
    go("/radio")
    time.sleep(10)
    tap(r"^Tune in$", "tune-in")
    check("radio on", bool(playing()))
    demo = "am broadcast -a com.android.systemui.demo -e command"
    calm = (f"{demo} enter; {demo} notifications -e visible false; {demo} battery -e level 100 -e plugged false; "
            f"{demo} network -e wifi show -e level 4 -e fully true; {demo} clock -e hhmm $(date +%H%M)")
    first = pid()

    def turn(n):
        sh(f"cmd window user-rotation lock {n}")

    def look(name):
        time.sleep(8)
        sh(calm)
        time.sleep(3)
        shape(name, first)

    for page, called in (("/radio", "radio"), ("/explore", "explore")):
        go(page)
        time.sleep(8)
        for state, word in (("OPENED", "unfold"), ("CLOSED", "fold")):
            posture(state, word)
            turn(0)
            look(f"{called}-{state.lower()}")
            turn(1)
            look(f"{called}-{state.lower()}-on-its-side")
        if called == "radio":
            posture("OPENED", "unfold")
            turn(0)
            posture("HALF_OPENED", "posture", "2")
            look("radio-half-folded")
            turn(1)
            look("radio-half-folded-on-its-side")
            posture("OPENED", "unfold")
    sys.exit(bool(failed))

# ---- open ----
said = sh(f"am start -W -n {PKG}/.MainActivity", 60)
time.sleep(25)
shot("home")
check("opens", bool(pid()), (re.search(r"TotalTime: \d+", said) or [""])[0] + " ms")
words = [n[0] for n in nodes()]
moving = not any(re.search(r"Listen|Explore", w) for w in words) and bool(play_button())
check("the ONUS screens load", moving or any(re.search(r"Listen|Explore", w) for w in words), "the radio, by its play button" if moving else f"{len(words)} things on screen")

# ---- the tabs, touched the way a finger does (opening a page by its link does not find a tab that fails) ----
# The tab bar stays put, so its places are kept: the radio screen moves, and often its words cannot be read.
places, before = {}, words


def keep_places():
    for n in nodes():
        if n[0] in ("Explore", "Library", "Community", "You", "Listen"):
            places[n[0]] = ((n[1] + n[3]) // 2, (n[2] + n[4]) // 2)


for _ in range(4):
    keep_places()
    if len(places) == 5:
        break
if len(places) < 5:
    # A still page has the same bar. The tabs are then pressed from there.
    go("/help")
    time.sleep(8)
    keep_places()
for tab in ("Explore", "Library", "Community", "You", "Listen"):
    pressed = places.get(tab)
    if pressed:
        sh(f"input tap {pressed[0]} {pressed[1]}")
    time.sleep(6)
    shot(f"tab-{tab.lower()}")
    words = [n[0] for n in nodes()]
    lost = any(re.search(r"[Dd]ead [Aa]ir|DEAD AIR|can't reach the internet", w) for w in words)
    moving = tab == "Listen" and not words and bool(play_button())
    changed = words != before
    before = words
    why = "" if pressed else ", the tab was not found"
    why += ", but it is the no-connection page" if lost else ""
    why += "" if changed else ", but the page did not change"
    check(f"the {tab} tab opens", bool(pressed) and not lost and changed and (moving or len(words) > 5), "the radio, by its play button" if moving else f"{len(words)} things on screen{why}")

# ---- radio ----
go("/radio")
time.sleep(12)
pressed = tap(r"^Tune in$", "tune-in")
if not pressed and (at := play_button()):
    sh(f"input tap {at[0]} {at[1]}")
    pressed = "the play button"
asked = answer()
on = playing()
shot("radio")
check("radio plays when Tune in is pressed", bool(pressed and on), f"pressed {pressed!r}, asked about notifications: {asked}, {on[2] if on else player()}")
first = pid()
sh("input keyevent KEYCODE_HOME")
time.sleep(15)
# Between two songs the host talks and the next song waits for its set time, up to 14 seconds. That is not a stop.
heard = playing(25)
check("radio keeps playing in the background", bool(heard) and pid() == first, heard[2] if heard else str(player()))
sh("cmd statusbar expand-notifications")
time.sleep(4)
shot("controls")
check("ONUS controls are in the notification area", f"pkg={PKG}" in sh("dumpsys notification --noredact"))
sh("cmd statusbar collapse")
sh("input keyevent KEYCODE_SLEEP")
time.sleep(8)
check("radio keeps playing with the screen off", player()[0] == 3)
sh("input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard")
sh("cmd media_session dispatch pause")
time.sleep(3)
check("pause from the controls works", player()[0] != 3, f"state {player()[0]}")

# ---- a song ----
go("/explore?tab=trending")
time.sleep(12)
row = tap(r"^Play .+ by ", "song-row")
song = playing(30)
shot("song")
check("a song plays on one tap", bool(row and song), f"pressed {row!r}, playing {song[2] if song else player()}")
go("/community")
time.sleep(10)
shot("community")
check("it keeps playing on another page", player()[0] == 3)
go("/auth")
time.sleep(10)
shot("sign-in")
words = [n[0] for n in nodes()]
check("the sign-in page shows", any(re.search(r"[Ee]mail|[Pp]assword", w) for w in words))

# A sign-in with Google or Discord happens in the phone's browser, which then hands the answer to the app.
# Nobody signs in here: a refused sign-in takes the same way back and shows its message in the app.
if KIND == "phone" and not ELSEWHERE:
    sh("pm grant com.android.chrome android.permission.POST_NOTIFICATIONS")  # so Chrome's own question stays away
    sh("echo 'chrome --disable-fre --no-first-run --no-default-browser-check' > /data/local/tmp/chrome-command-line; am set-debug-app --persistent com.android.chrome")
    sh("am start -a android.intent.action.VIEW -d 'https://app.onus.social/auth/app?error=access_denied' com.android.chrome")
    time.sleep(15)
    shot("browser")
    top = lambda: re.search(r"(?:topResumedActivity|mResumedActivity)[^\n]*", sh("dumpsys activity activities"))
    if PKG not in (top() or [""])[0]:
        tap(r"^(Open the ONUS app|Continue|Open)$", "hand-over")
        time.sleep(8)
    shot("back-in-the-app")
    words = [n[0] for n in nodes()]
    check("the browser hands a sign-in back to the app", PKG in (top() or [""])[0] and pid() == first,
          "; ".join(w for w in words if len(w) > 12)[:160])
go("/radio")
time.sleep(8)

# ---- shapes ----
if player()[0] != 3:
    sh("cmd media_session dispatch play")
    playing(20)
if KIND in ("book", "fold-pictures"):
    shape("open", first)
    posture("CLOSED", "fold"); shape("closed", first)
    posture("OPENED", "unfold"); shape("open-again", first)
    posture("HALF_OPENED", "posture", "2"); shape("half-folded", first)
    posture("OPENED", "unfold")
elif KIND == "flip":
    shape("open", first)
    sh("wm size 948x1048; wm density 320"); shape("closed-outside-screen", first)
    sh("wm size reset; wm density reset"); shape("open-again", first)
else:
    shape("upright", first)
sh("cmd window user-rotation lock 1"); shape("on-its-side", first)
sh("cmd window user-rotation lock 0")
time.sleep(4)

# ---- no connection ----
sh(f"am force-stop {PKG}; svc wifi disable; svc data disable")
time.sleep(4)
sh(f"am start -W -n {PKG}/.MainActivity", 60)
time.sleep(12)
shot("no-connection")
check("opens without a connection", bool(pid()))
sh("svc wifi enable; svc data enable")
for _ in range(12):
    time.sleep(5)
    words = [n[0] for n in nodes()]
    if any(re.search(r"Listen|Explore", w) for w in words):
        break
shot("back-online")
check("comes back by itself when the connection does", any(re.search(r"Listen|Explore", w) for w in words))

log = run("adb", "logcat", "-d", "-v", "time", wait=60)
with open(f"{OUT}/log.txt", "w") as f:
    f.write("\n".join(x for x in log.split("\n") if re.search(r"Onus|onus|Capacitor|AndroidRuntime|FATAL|ExoPlayer|chromium", x))[-300000:])
crash = run("adb", "logcat", "-d", "-b", "crash", wait=30)
check("never crashed", f"Process: {PKG}" not in crash, "")
if f"Process: {PKG}" in crash:
    with open(f"{OUT}/crash.txt", "w") as f:
        f.write(crash)
with open(f"{OUT}/results.md", "w") as f:
    f.write(f"## {KIND}: {sh('getprop ro.product.model').strip()}, Android {sh('getprop ro.build.version.release').strip()}\n\n| Check | Result | Detail |\n|---|---|---|\n")
    f.writelines(f"| {a} | {b} | {str(c).replace('|', '/')} |\n" for a, b, c in rows)
if failed:
    # The app's own lines, so the run's page says why without a download.
    print("\n".join(x for x in open(f"{OUT}/log.txt").read().split("\n") if re.search(r" [VDIWEF]/(Onus|Capacitor|AndroidRuntime)", x) and "/Plugin" not in x)[:60000])
print("FAILED: " + ", ".join(failed) if failed else "All passed")
sys.exit(bool(failed))
