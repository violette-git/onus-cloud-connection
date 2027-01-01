"""The radio in the phone app's own player, on the live schedule, in an emulator: how soon is there sound after play (also
in the middle of a host break), is anything of the next song heard before the host, does the song come in under the last
words, and does a song ever jump? Reads only.   python3 -I android-radio.py <apk> <out dir>"""
import json, pathlib, re, subprocess, sys, time, urllib.request
APK, OUT = sys.argv[1], pathlib.Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
PKG = "com.spottventures.onus"
ENV = dict(re.findall(r'^(VITE_SUPABASE_\w+)="?([^"\n]+)', pathlib.Path(".env.production").read_text(), re.M))
bad, lines = 0, []


def say(ok, what):
    global bad
    bad += not ok
    lines.append(f"- {'pass' if ok else 'FAIL'}: {what}")
    print(lines[-1], flush=True)


def sh(cmd, timeout=60):
    return subprocess.run(["adb", "shell", cmd], capture_output=True, text=True, timeout=timeout).stdout


def debug(extra):
    sh(f"am broadcast -a {PKG}.DEBUG_RADIO -n {PKG}/.player.DebugPlayReceiver {extra}")


def plan(ch):
    """The channel's schedule in this computer's time."""
    key = ENV["VITE_SUPABASE_PUBLISHABLE_KEY"]
    req = urllib.request.Request(ENV["VITE_SUPABASE_URL"] + "/rest/v1/rpc/radio_channel_now", json.dumps({"p_channel": ch}).encode(),
                                 {"apikey": key, "authorization": "Bearer " + key, "content-type": "application/json"})
    sent = time.time()
    d = json.load(urllib.request.urlopen(req, timeout=15))
    skew = d["server_now_ms"] / 1000 - (sent + time.time()) / 2
    return [(i["kind"], i["starts_ms"] / 1000 - skew, i["ends_ms"] / 1000 - skew) for i in d["items"]]


def ears():
    out = subprocess.run(["adb", "logcat", "-d", "-v", "raw", "-s", "OnusEar:I"], capture_output=True, text=True, timeout=60).stdout
    rows = []
    for l in out.splitlines():
        p = l.split()
        if len(p) == 6 and p[0].isdigit():
            rows.append((int(p[0]), p[1], int(p[2]), int(p[3]), p[4] == "1", p[5] == "1"))
    return rows


def press(ch):
    """Seconds from play to the first sound."""
    at = int(sh("date +%s%3N").strip())
    debug(f"--es channel {ch}")
    for _ in range(25):
        time.sleep(1)
        got = [r for r in ears() if r[0] >= at and ((r[4] and r[3] >= 20 and not r[1].startswith("host:")) or r[5])]
        if got:
            return (got[0][0] - at) / 1000
    return None


for _ in range(3):
    if subprocess.run(["adb", "install", "-r", APK], capture_output=True, timeout=180).returncode == 0:
        break
    time.sleep(10)
sh(f"pm grant {PKG} android.permission.POST_NOTIFICATIONS")
subprocess.run(["adb", "logcat", "-G", "8M"])
subprocess.run(["adb", "logcat", "-c"])
sh(f"am start -W -n {PKG}/.MainActivity")
time.sleep(8)
debug("--es cmd ears")

took = press("onus")
say(took is not None and took < 6, f"first press ever: sound after {took} s (the app opens its player, and the emulator is slow)")
debug("--es cmd pause")

# Wait for a break on any of these, and press play in it.
CHANNELS = ["onus", "heavy", "drift", "country", "rush"]
limit, done = time.time() + 240, False
while time.time() < limit and not done:
    soon = []
    for ch in CHANNELS:
        try:
            soon += [(s, e, ch) for k, s, e in plan(ch) if k == "host" and s > time.time() + 2 and e - s > 3]
        except Exception as e:
            print("plan", ch, e)
    if not soon:
        time.sleep(10)
        continue
    s, e, ch = min(soon)
    if s > limit:
        break
    time.sleep(max(0, s + 0.5 - time.time()))
    took = press(ch)
    say(took is not None and took < 4, f"pressed in the middle of a host break ({ch}, {e - s:.1f} s long): sound after {took} s")
    done = True
if not done:
    lines.append("- note: no break came by in time to press in")

# Stay on, over two breaks.
stay = time.time()
pid = sh(f"pidof {PKG}").strip()
quiet = None
while time.time() - stay < 540:
    time.sleep(20)
    r = ears()
    behind = int(sh("date +%s%3N").strip()) - r[-1][0]
    if behind > 15000:
        # The app stopped: why?
        quiet = f"nothing from the app for {behind / 1000:.0f} s, process {pid} -> {sh(f'pidof {PKG}').strip() or 'gone'}"
        print(quiet)
        subprocess.run(["adb", "root"], capture_output=True, timeout=60)
        time.sleep(5)
        print(sh(f"dumpsys activity exit-info {PKG}")[:3000])
        sh(f"kill -3 {pid}")
        time.sleep(5)
        print(sh("cat $(ls -t /data/anr/* | head -1) | grep -A45 '\"main\"'")[:6000])
        print(subprocess.run(["adb", "logcat", "-d", "-v", "time", "-t", "4000"], capture_output=True, text=True, timeout=60).stdout[-9000:])
        break
    talks = sum(1 for a, b in zip(r, r[1:]) if b[5] and not a[5])
    if talks >= 2 and not r[-1][5] and time.time() - stay > 60:
        time.sleep(8)
        break
r = ears()
(OUT / "ears.txt").write_text("\n".join(" ".join(map(str, x)) for x in r))
log = subprocess.run(["adb", "logcat", "-d", "-v", "time", "-s", "OnusRadio:V", "OnusVesper:V", "OnusDebugPlay:V", "OnusUserPlay:V", "OnusPlayer:V", "AndroidRuntime:E"], capture_output=True, text=True, timeout=60).stdout
(OUT / "log.txt").write_text(log)

jumps = [(a, b) for a, b in zip(r, r[1:]) if a[1] == b[1] and a[4] and b[4] and a[3] > 5 and b[3] > 5 and abs((b[2] - a[2]) - (b[0] - a[0])) > 900]
say(not jumps, f"no song jumped ({len(jumps)}) {jumps[:2] if jumps else ''}")
starts = [i for i in range(1, len(r)) if r[i][5] and not r[i - 1][5]]
say(len(starts) >= 1, f"the host was heard {len(starts)} times")
for i in starts:
    j = next((k for k in range(i, len(r)) if not r[k][5]), None)
    if j is None:
        continue
    before = [x for x in r if r[i][0] - 8000 <= x[0] < r[i][0] and x[4] and x[3] > 2 and not x[1].startswith("host:")]
    ids = {x[1] for x in before}
    say(len(ids) <= 1, f"before the host only the song that ended was heard ({len(ids)})")
    under = [x for x in r[i:j] if x[4] and x[3] > 0 and not x[1].startswith("host:")]
    loud = max((x[3] for x in under), default=0)
    lead = (r[j][0] - under[0][0]) / 1000 if under else 0
    say(0.3 <= lead <= 3.2 and loud <= 45, f"the next song came in {lead:.1f} s before the host was done, {loud}% loud at most under the words, from second {under[0][2] / 1000 if under else '?'}")
    after = [x for x in r[j:j + 15]]
    say(any(x[3] >= 95 and x[4] for x in after), "then it went up to full")
say(f"Process: {PKG}," not in log, "no crash of the app")
say(quiet is None, f"the app kept going {quiet or ''}")
(OUT / "results.md").write_text("# Radio in the phone's own player\n" + "\n".join(lines) + "\n")
last = None
for x in r:
    k = (x[1], x[3] // 20, x[4], x[5])
    if k != last:
        print("ear", time.strftime("%H:%M:%S", time.gmtime(x[0] / 1000)), *x[1:])
    last = k
print("ear end", r[-1])
print(log[-9000:])
sys.exit(1 if bad else 0)
