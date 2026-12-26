"""Records the radio hosts' sentences with free, open voices (sherpa-onnx, on an ordinary CPU).

  python record.py <todo.json> <out folder>     one mp3 per sentence: <out>/<voice>/<ab>/<hash>.mp3
  python record.py --samples <out folder>       the sample line in every recorded voice: <out>/samples/<voice>.mp3

The models come from the k2-fsa/sherpa-onnx releases. Every file is the same kind of mp3 (24 kHz, mono,
48 kbps, no tags), so the site can join them end to end.
"""
import collections, json, os, subprocess, sys, tarfile, tempfile, urllib.request
import numpy as np

BASE = "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/"
MODELS = os.environ.get("HOST_MODELS", "models")
KOKORO, KITTEN, SUPER = "kokoro-multi-lang-v1_0", "kitten-mini-en-v0_8", "sherpa-onnx-supertonic-3-tts-int8-2026-05-11"
KOKORO_IDS = dict(aoede=1, bella=2, heart=3, jessica=4, kore=5, nicole=6, sarah=9, eric=13, fenrir=14, liam=15, michael=16, puck=18, emma=21, isabella=22, lily=23, george=26, lewis=27)
BRITISH = {"emma", "isabella", "lily", "george", "lewis"}
KITTEN_IDS = dict(jasper=0, bella=1, bruno=2, luna=3, hugo=4, rosie=5, leo=6, kiki=7)
SUPER_IDS = dict(f1=0, f2=1, f3=2, f4=3, f5=4, m1=5, m2=6, m3=7, m4=8, m5=9)
PIPER = dict(kristin="en_US-kristin-medium", ljspeech="en_US-ljspeech-high", norman="en_US-norman-medium", john="en_US-john-medium", cori="en_GB-cori-high")
SAMPLE = "You're listening to Onus Radio, with the late crowd. No ads, no countdowns, just the next song. Turn it up."


def model(name):
    path = os.path.join(MODELS, name)
    if not os.path.isdir(path):
        os.makedirs(MODELS, exist_ok=True)
        with tempfile.NamedTemporaryFile(suffix=".tar.bz2") as f:
            urllib.request.urlretrieve(BASE + name + ".tar.bz2", f.name)
            with tarfile.open(f.name) as t:
                t.extractall(MODELS, filter="data")
    return path + "/"


def speaker(voice):
    """(say, id): say(text) gives samples and their rate."""
    import sherpa_onnx as O

    engine, name = voice.split("-", 1)
    c = O.OfflineTtsModelConfig(num_threads=1)
    sid = 0
    if engine == "kokoro":
        d = model(KOKORO)
        lex = d + ("lexicon-gb-en.txt" if name in BRITISH else "lexicon-us-en.txt") + "," + d + "lexicon-zh.txt"
        c.kokoro = O.OfflineTtsKokoroModelConfig(model=d + "model.onnx", voices=d + "voices.bin", tokens=d + "tokens.txt", data_dir=d + "espeak-ng-data", dict_dir=d + "dict", lexicon=lex)
        sid = KOKORO_IDS[name]
    elif engine == "kitten":
        d = model(KITTEN)
        c.kitten = O.OfflineTtsKittenModelConfig(model=d + "model.onnx", voices=d + "voices.bin", tokens=d + "tokens.txt", data_dir=d + "espeak-ng-data")
        sid = KITTEN_IDS[name]
    elif engine == "supertonic":
        d = model(SUPER)
        c.supertonic = O.OfflineTtsSupertonicModelConfig(
            duration_predictor=d + "duration_predictor.int8.onnx", text_encoder=d + "text_encoder.int8.onnx", vector_estimator=d + "vector_estimator.int8.onnx",
            vocoder=d + "vocoder.int8.onnx", tts_json=d + "tts.json", unicode_indexer=d + "unicode_indexer.bin", voice_style=d + "voice.bin")
        sid = SUPER_IDS[name]
    elif engine == "piper":
        d = model("vits-piper-" + PIPER[name])
        c.vits = O.OfflineTtsVitsModelConfig(model=d + PIPER[name] + ".onnx", tokens=d + "tokens.txt", data_dir=d + "espeak-ng-data")
    else:
        raise ValueError(voice)
    tts = O.OfflineTts(O.OfflineTtsConfig(model=c, max_num_sentences=1))

    def say(text):
        if engine == "supertonic":
            g = O.GenerationConfig()
            g.sid, g.num_steps, g.speed, g.extra["lang"] = sid, 8, 1.0, "en"
            a = tts.generate(text, g)
        else:
            a = tts.generate(text, sid=sid, speed=1.0)
        return np.asarray(a.samples, dtype=np.float32), a.sample_rate

    return say


def tidy(x, rate, tail=0.16):
    """Cuts the silence around the words, evens out the loudness and leaves a short breath at the end."""
    if x.size == 0:
        return None
    n = int(rate * 0.02)
    frames = x[: x.size // n * n].reshape(-1, n)
    loud = np.sqrt((frames**2).mean(axis=1))
    on = np.flatnonzero(loud > max(0.004, loud.max() * 0.03))
    if on.size == 0:
        return None
    x = x[max(0, on[0] * n - int(rate * 0.03)) : min(x.size, (on[-1] + 1) * n + int(rate * 0.06))]
    body = loud[on]
    x = x * (0.1 / max(1e-4, float(np.sqrt((body**2).mean()))))
    peak = float(np.abs(x).max())
    if peak > 0.84:
        x = np.tanh(x / peak * 1.1) / np.tanh(1.1) * 0.84 if peak > 1.2 else x * (0.84 / peak)
    return np.concatenate([x, np.zeros(int(rate * tail), np.float32)])


def save(x, rate, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2").tobytes()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(rate), "-ac", "1", "-i", "-", "-ac", "1", "-ar", "24000", "-b:a", "48k", "-write_xing", "0", "-id3v2_version", "0", "-map_metadata", "-1", "-f", "mp3", path], input=pcm, check=True)


def main():
    if sys.argv[1] == "--samples":
        out = sys.argv[2]
        for v in ["kokoro-" + n for n in KOKORO_IDS] + ["supertonic-" + n for n in SUPER_IDS] + ["kitten-" + n for n in KITTEN_IDS] + ["piper-" + n for n in PIPER]:
            x, r = speaker(v)(SAMPLE)
            save(tidy(x, r), r, f"{out}/samples/{v}.mp3")
        return
    jobs, out = json.load(open(sys.argv[1])), sys.argv[2]
    by = collections.defaultdict(list)
    for j in jobs:
        by[j["voice"]].append(j)
    bad = []
    for voice, list_ in by.items():
        say = speaker(voice)
        for j in list_:
            x, r = say(j["text"])
            y = tidy(x, r)
            # A take that is far too short or far too long for its text lost words or ran on: leave it out.
            secs = 0 if y is None else y.size / r
            letters = len(j["text"])
            if y is None or secs < 0.2 + letters / 45 or secs > 2.5 + letters / 6:
                bad.append(f'{voice} {secs:.1f}s "{j["text"][:60]}"')
                continue
            save(y, r, f'{out}/{voice}/{j["hash"][:2]}/{j["hash"]}.mp3')
    print(f"{len(jobs) - len(bad)} recorded, {len(bad)} left out")
    for b in bad[:40]:
        print("  left out:", b)


main()
