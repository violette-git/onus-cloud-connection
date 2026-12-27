"""Films the released app on a simulated phone: the radio keeps playing after leaving the app, with the controls showing."""
import re, subprocess, time
P = "com.spottventures.onus"
def adb(*a, t=60): return subprocess.run(["adb", *a], capture_output=True, text=True, timeout=t).stdout
def sh(c, t=60): return adb("shell", c, t=t)
def tap(p):
    for _ in range(6):
        x = sh("uiautomator dump /sdcard/u.xml >/dev/null 2>&1; cat /sdcard/u.xml")
        for n in re.findall(r"<node[^>]*>", x):
            w = re.search(r'text="([^"]*)"', n)[1] or re.search(r'content-desc="([^"]*)"', n)[1]
            if re.search(p, w):
                l, t, r, b = map(int, re.findall(r"\d+", re.search(r'bounds="([^"]*)"', n)[1]))
                sh(f"input tap {(l+r)//2} {(t+b)//2}"); return w
        time.sleep(2)
def calm():
    """The simulated phone's own home screen can be slow and ask about it. Not ours: tell it to wait."""
    for _ in range(6):
        x = sh("uiautomator dump /sdcard/u.xml >/dev/null 2>&1; cat /sdcard/u.xml")
        if "responding" not in x: return
        tap(r"^Wait$"); time.sleep(8)
def state():
    m = re.search(r"com\.spottventures\.onus/[\s\S]*?PlaybackState \{state=(\S+),", sh("dumpsys media_session")); return m and m[1]
print(adb("install", "app/onus-release.apk", t=180))
sh(f"pm grant {P} android.permission.POST_NOTIFICATIONS; settings put global hide_error_dialogs 1; svc power stayon true")
sh(f"am start -W -n {P}/.MainActivity"); time.sleep(25)
sh("input keyevent KEYCODE_HOME"); time.sleep(15); calm()
sh(f"am start -W -n {P}/.MainActivity"); time.sleep(10); calm()
def until(want, seconds):
    end = time.time() + seconds
    while time.time() < end:
        if want in (state() or ""): return True
        time.sleep(1)
    return False
print("FILM warm", tap(r"^(Tune in|Play)\b"), until("PLAYING", 90)); time.sleep(5)
sh("cmd media_session dispatch pause"); time.sleep(4)
rec = subprocess.Popen(["adb", "shell", "screenrecord --time-limit 120 --bit-rate 6000000 --size 720x1560 /sdcard/v.mp4"])
time.sleep(3)
print("FILM tune in", tap(r"^(Tune in|Play)\b"), until("PLAYING", 45)); time.sleep(8)
sh("input keyevent KEYCODE_HOME"); time.sleep(7); print("FILM home", state())
sh("cmd statusbar expand-notifications"); time.sleep(8)
sh("cmd media_session dispatch pause"); time.sleep(4); print("FILM paused", state())
sh("cmd media_session dispatch play"); time.sleep(6); print("FILM again", state())
sh("cmd statusbar collapse"); time.sleep(3)
sh(f"am start -n {P}/.MainActivity"); time.sleep(6)
rec.wait(timeout=140); time.sleep(2)
adb("pull", "/sdcard/v.mp4", "out/ONUS background playback.mp4", t=120)
