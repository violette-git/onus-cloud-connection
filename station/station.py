#!/usr/bin/env python3
"""ONUS radio station: follows the radio_now schedule and feeds one live encoder.

How it works, in short:
- Every few seconds it asks Supabase radio_now for the schedule (same RPC the app uses).
- It builds raw audio (PCM) 100 ms at a time. For each slice it looks up which item covers
  that moment on the station clock and copies audio from that song at the right offset.
  Host items (spoken by the phone in shared clock mode) are silence here for now.
- The PCM goes into one ffmpeg process that writes HLS (two qualities plus a master playlist).
- The station clock runs LEAD_MS ahead of real time, so after HLS delay the listener hears
  each song at about the same moment as a phone in shared clock mode.
"""
import json, os, signal, subprocess, sys, threading, time, urllib.request, hashlib

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SUPABASE_ANON_KEY = os.environ.get("SUPABASE_ANON_KEY", "")
AUDIO_BASE_URL = os.environ.get("AUDIO_BASE_URL", "https://onus-2rv.pages.dev/radio/audio/").rstrip("/") + "/"
OUT_DIR = os.environ.get("OUT_DIR", "/data/out")
CACHE_DIR = os.environ.get("CACHE_DIR", "/data/cache")
LEAD_MS = int(os.environ.get("LEAD_MS", "18000"))
SEG_SECONDS = int(os.environ.get("SEG_SECONDS", "6"))
LO_CODEC = os.environ.get("LO_CODEC", "aac")  # set to libfdk_aac for true HE-AAC if your ffmpeg has it
POLL_SECONDS = float(os.environ.get("POLL_SECONDS", "5"))
TEST_SCHEDULE = os.environ.get("TEST_SCHEDULE", "")  # path to a JSON file shaped like radio_now, for offline tests
RUN_SECONDS = float(os.environ.get("RUN_SECONDS", "0"))  # 0 = forever

RATE, CH = 44100, 2
CHUNK_MS = 100
CHUNK_BYTES = RATE * CH * 2 * CHUNK_MS // 1000
SILENCE = b"\x00" * CHUNK_BYTES


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


class Schedule:
    def __init__(self):
        self.items, self.offset_ms, self.lock = [], 0, threading.Lock()

    def fetch(self):
        if TEST_SCHEDULE:
            data = json.load(open(TEST_SCHEDULE))
            if data.get("relative"):  # test file: times relative to the first read
                if not hasattr(self, "test_base"):
                    self.test_base = int(time.time() * 1000)
                for it in data["items"]:
                    it["starts_ms"] += self.test_base; it["ends_ms"] += self.test_base
            local = int(time.time() * 1000)
            data["server_now_ms"] = local  # test files use the local clock
        else:
            req = urllib.request.Request(
                SUPABASE_URL + "/rest/v1/rpc/radio_now", data=b"{}", method="POST",
                headers={"apikey": SUPABASE_ANON_KEY, "Authorization": "Bearer " + SUPABASE_ANON_KEY,
                         "Content-Type": "application/json"})
            t0 = time.time()
            data = json.load(urllib.request.urlopen(req, timeout=10))
            local = int((t0 + time.time()) * 500)  # midpoint of the request, in ms
        with self.lock:
            self.offset_ms = int(data.get("server_now_ms", local)) - local
            by_id = {it["id"]: it for it in self.items}
            for it in data.get("items") or []:
                by_id[it["id"]] = it
            cutoff = self.server_now() - 600000
            self.items = sorted([i for i in by_id.values() if i["ends_ms"] > cutoff], key=lambda i: i["starts_ms"])

    def server_now(self):
        return int(time.time() * 1000) + self.offset_ms

    def at(self, t_ms):
        with self.lock:
            for it in self.items:
                if it["starts_ms"] <= t_ms < it["ends_ms"]:
                    return it
        return None


def audio_path(track):
    key = track.get("car_audio_key") or track.get("audio_key")
    if not key:
        return None
    if key.startswith("/") or key.startswith("file:"):
        return key.replace("file:", "")
    os.makedirs(CACHE_DIR, exist_ok=True)
    local = os.path.join(CACHE_DIR, hashlib.sha1(key.encode()).hexdigest() + os.path.splitext(key)[1])
    if not os.path.exists(local):
        tmp = local + ".part"
        log("downloading", key)
        # same rule as the app (src/lib/features/radio.ts): drop the "radio/" prefix
        name = key[len("radio/"):] if key.startswith("radio/") else key
        urllib.request.urlretrieve(AUDIO_BASE_URL + name, tmp)
        os.replace(tmp, local)
    return local


class Decoder:
    """Decodes one song to PCM starting at an offset."""
    def __init__(self, item, offset_ms):
        self.item_id = item["id"]
        path = audio_path(item["track"])
        self.proc = subprocess.Popen(
            ["ffmpeg", "-v", "error", "-ss", "%.3f" % (max(0, offset_ms) / 1000), "-i", path,
             "-f", "s16le", "-ac", str(CH), "-ar", str(RATE), "-"],
            stdout=subprocess.PIPE, stdin=subprocess.DEVNULL)

    def read(self):
        buf = self.proc.stdout.read(CHUNK_BYTES)
        if len(buf) < CHUNK_BYTES:
            buf += b"\x00" * (CHUNK_BYTES - len(buf))
        return buf

    def close(self):
        try: self.proc.kill()
        except Exception: pass


def encoder():
    os.makedirs(os.path.join(OUT_DIR, "hi"), exist_ok=True)
    os.makedirs(os.path.join(OUT_DIR, "lo"), exist_ok=True)
    lo = ["-c:a:1", LO_CODEC, "-b:a:1", "64k"]
    if LO_CODEC == "libfdk_aac":
        lo += ["-profile:a:1", "aac_he"]
    cmd = ["ffmpeg", "-v", "warning", "-f", "s16le", "-ar", str(RATE), "-ac", str(CH), "-i", "-",
           "-map", "0:a", "-map", "0:a",
           "-c:a:0", "aac", "-b:a:0", "128k", *lo,
           "-f", "hls", "-hls_time", str(SEG_SECONDS), "-hls_list_size", "10",
           "-hls_flags", "delete_segments+independent_segments+program_date_time+temp_file",
           "-hls_delete_threshold", "5", "-hls_start_number_source", "epoch", "-hls_segment_type", "mpegts",
           "-master_pl_name", "master.m3u8",
           "-hls_segment_filename", os.path.join(OUT_DIR, "%v", "seg_%06d.ts"),
           "-var_stream_map", "a:0,name:hi a:1,name:lo",
           os.path.join(OUT_DIR, "%v", "index.m3u8")]
    return subprocess.Popen(cmd, stdin=subprocess.PIPE)


def write_json(name, obj):
    p = os.path.join(OUT_DIR, name)
    with open(p + ".tmp", "w") as f:
        json.dump(obj, f)
    os.replace(p + ".tmp", p)


def main():
    sched = Schedule()
    sched.fetch()
    enc = encoder()
    stop = threading.Event()
    signal.signal(signal.SIGTERM, lambda *a: stop.set())

    def poller():
        while not stop.wait(POLL_SECONDS):
            try: sched.fetch()
            except Exception as e: log("schedule fetch failed, keeping old schedule:", e)
    threading.Thread(target=poller, daemon=True).start()

    dec, now_item = None, None
    started = time.time()
    sent = 0  # chunks written
    last_beat = 0
    while not stop.is_set():
        if RUN_SECONDS and time.time() - started > RUN_SECONDS:
            break
        # pace to wall clock, keep at most 1 s of buffer ahead
        ahead = sent * CHUNK_MS / 1000 - (time.time() - started)
        if ahead > 1.0:
            time.sleep(min(ahead - 1.0, 0.2)); continue
        t = sched.server_now() + LEAD_MS
        item = sched.at(t)
        if item and item.get("kind") == "song" and item.get("track"):
            if dec is None or dec.item_id != item["id"]:
                if dec: dec.close()
                try:
                    dec = Decoder(item, t - item["starts_ms"])
                except Exception as e:
                    log("could not open song, playing silence:", e); dec = None
            chunk = dec.read() if dec else SILENCE
            if not now_item or now_item["id"] != item["id"]:
                now_item = item
                tr = item["track"]
                write_json("now.json", {"song_id": tr.get("song_id"), "title": tr.get("title"),
                                        "handle": tr.get("handle"), "starts_ms": item["starts_ms"],
                                        "ends_ms": item["ends_ms"], "lead_ms": LEAD_MS,
                                        "updated_ms": int(time.time() * 1000)})
                log("now playing", tr.get("title"), "by", tr.get("handle"))
        else:
            if dec: dec.close(); dec = None
            chunk = SILENCE
        try:
            enc.stdin.write(chunk)
        except BrokenPipeError:
            log("encoder stopped, exiting so Docker restarts us"); sys.exit(1)
        sent += 1
        if time.time() - last_beat >= 5:
            last_beat = time.time()
            write_json("heartbeat.json", {"updated_ms": int(time.time() * 1000), "lead_ms": LEAD_MS})
    if dec: dec.close()
    enc.stdin.close(); enc.wait(timeout=20)


if __name__ == "__main__":
    main()
