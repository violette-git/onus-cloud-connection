"""One question only: after a start with no connection, does ONUS come back by itself and play?"""
import re, subprocess, sys, time
P = "com.spottventures.onus"
def sh(c, t=60):
    try: return subprocess.run(["adb", "shell", c], capture_output=True, text=True, timeout=t).stdout
    except subprocess.TimeoutExpired: return ""
def words():
    x = sh("rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml >/dev/null 2>&1; cat /sdcard/u.xml", 40)
    return [w for w in re.findall(r'(?:text|content-desc)="([^"]+)"', x)]
def state():
    for part in re.split(r"\n(?=    \S.*\(userId=)", sh("dumpsys media_session")):
        if P in part.split("\n")[0]:
            m = re.search(r"state=PlaybackState \{state=(?:[A-Z_]*\()?(\d+)", part)
            if m: return int(m[1])
    return 0
def play(n=8):
    for _ in range(n):
        sh("cmd media_session dispatch play"); time.sleep(6)
        if state() == 3: return True
    return False
subprocess.run(["adb", "install", "-r", sys.argv[1]], check=True)
for _ in range(30):
    if "1 received" in sh("ping -c1 -W3 app.onus.social"): break
    time.sleep(5)
sh(f"am start -W -n {P}/.MainActivity"); time.sleep(40)
print("first start:", words()[:12], flush=True)
bad = 0
for go in range(3):
    sh(f"am force-stop {P}; svc wifi disable; svc data disable"); time.sleep(5)
    sh(f"am start -W -n {P}/.MainActivity"); time.sleep(12)
    print(go, "no connection:", words()[:12], flush=True)
    sh("svc wifi enable; svc data enable"); time.sleep(45)
    w = words(); ok = play()
    print(go, "connection back:", w[:14] or "screen is moving, cannot be read", "| plays:", ok, flush=True)
    bad += not ok
print("RESULT", "pass" if not bad else f"fail {bad} of 3", flush=True)
sys.exit(bool(bad))
