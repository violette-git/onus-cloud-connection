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

# ---- the one question: after a start with no connection, does it come back by itself and play? ----
def look(name):
    """What is on screen: words if they can be read, or the radio by its big play button."""
    for _ in range(3):
        found = [n[0] for n in nodes()]
        where = play_button()
        if found or where:
            return found, where
    return [], None

for turn in range(3):
    sh(f"am force-stop {PKG}; svc wifi disable; svc data disable")
    time.sleep(4)
    sh(f"am start -W -n {PKG}/.MainActivity", 60)
    time.sleep(12)
    found, where = look("off")
    print(turn, "no connection:", found[:10], "radio button:", where, flush=True)
    sh("svc wifi enable; svc data enable")
    back = None
    began = time.time()
    while time.time() - began < 150 and not back:
        time.sleep(4)
        where = play_button()
        if where:
            back = "the radio, by its play button"
        else:
            found = [n[0] for n in nodes()]
            if any(re.search(r"Listen|Explore", w) for w in found):
                back = "its words"
    took = int(time.time() - began)
    on = None
    if where:
        sh(f"input tap {where[0]} {where[1]}")
        answer()
        on = playing(60)
    check(f"{turn} comes back by itself", bool(back), f"{back} after about {took} s; plays: {on and on[2]}")
print("RESULT", "fail" if failed else "pass", flush=True)
sys.exit(bool(failed))
