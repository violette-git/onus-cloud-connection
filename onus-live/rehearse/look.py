# python3 look.py folder : listens to what listeners got, second by second.
import json, re, subprocess, sys, datetime, glob, os
import numpy as np
d = sys.argv[1]; r = json.load(open(d + '/result.json')); m = d + '/data/stream/hls/hi/index.m3u8'; text = open(m).read()
start = datetime.datetime.fromisoformat(re.search(r'PROGRAM-DATE-TIME:(.*)', text)[1].replace('Z', '+00:00')).timestamp() * 1000
p = subprocess.Popen(['ffmpeg', '-loglevel', 'error', '-i', m, '-f', 's16le', '-ar', '48000', '-ac', '2', '-'], stdout=subprocess.PIPE); N = 24000; w = np.hanning(N); F = np.fft.rfftfreq(N, 1 / 48000); rows = []; gap = run = 0; peak = 0; i = 0
def lv(s, hz): k = int(round(hz * N / 48000)); return 20 * np.log10(s[k - 2:k + 3].max() * 4 / N + 1e-9)
while True:
    b = p.stdout.read(N * 4)
    if len(b) < N * 4: break
    x = np.frombuffer(b, '<i2').reshape(-1, 2) / 32768; peak = max(peak, abs(x).max()); q = abs(x).max(1) < .004
    for blk in q.reshape(-1, 48).all(1): run = run + 1 if blk else 0; gap = max(gap, run)
    L, R = (abs(np.fft.rfft(x[:, c] * w)) for c in (0, 1)); rows.append([start + i * 500 + r['lead'], lv(L, 220), lv(R, 220), lv(L, 330), lv(R, 330), lv(L, 3000), lv(R, 15000), max(lv(L, h) for h in (300, 440, 600))]); i += 1
a = np.array(rows); g = a[:, 1] > -30; t = (a[:, 0] - r['t0']) / 1000; edges = [(round(float(t[k]), 1), 'guest' if g[k] else 'songs') for k in range(len(g)) if k == 0 or g[k] != g[k - 1]]
mid = g & (a[:, 7] < -40); q = lambda c: round(float(np.median(a[mid, c])), 1)
print('listeners heard, seconds from the start time:', edges); print('slot length', r['min'] * 60, 'events', [(round(e / 1000), n) for e, n in r['events']])
print('longest hole ms', gap, 'peak', round(float(peak), 3)); print('guest left 220:', q(1), 'leak to right:', q(2), '| right 330:', q(4), 'leak to left:', q(3), '| 3 kHz left', q(5), '| 15 kHz right', q(6), '(sent: 220 -13.2, 330 -13.2, 3 kHz -18.4, 15 kHz -20)')
print('cpu of one core: middle', round(float(np.median(r['cpu'])), 3), 'most', round(max(r['cpu']), 3), '| memory MB', round(min(r['mem'])), 'to', round(max(r['mem'])), '| frames sent', r['page']['sent'], 'skipped', r['page']['skipped']); print(r['phase'], r['why'])
for f in glob.glob(d + '/data/recordings/*'): print(os.path.basename(f), os.path.getsize(f))
