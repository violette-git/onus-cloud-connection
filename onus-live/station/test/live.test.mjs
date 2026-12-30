// Shorter live runs against a real station: what happens when things go wrong, and who may do what.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import WebSocket from 'ws';
import { station, Client, tone, loop, level, longestGap, peak, sleep, until, asInt16, ff, FF, opusPackets } from './help.mjs';
import { AudioIn } from '../src/audioin.mjs';

const T1 = loop(tone(1000)), T2 = loop(tone(1500)), TM = loop(tone(700)), TT = loop(tone(2000));
/** A guest on the air within a few seconds. */
async function onAir(st, o = {}, c = {}) {
  st.addShow({ id: 'a', guest: 'Dez', user: 'u1', startAt: Date.now() + 1000, minutes: 5, fadeSec: 2, warn: [], ...o });
  await sleep(300); const g = await new Client(st, { show: 'a', ...c }).join(); g.play(c.src || T1); await sleep(2700); g.send({ t: 'check' }); assert.equal((await g.got('check')).ok, true);
  await until(() => st.mixer.air === 'guest', 8000, 'the guest on air'); await sleep(2200); return g;
}
const owner = async (st) => { const d = await new Client(st, { role: 'owner', show: '*', user: 'boss' }).open(); await d.got('welcome'); return d; };
const now = (st) => st.prog.at(-1).t;

test('drop and come back: songs cover with no hole, the old key is dead', { timeout: 60000 }, async () => {
  const st = await station(); try {
    const g = await onAir(st, { dropSec: 2 }); const cut = Date.now(); clearInterval(g.pump); g.ws.terminate(); await sleep(5000);
    assert.equal(st.runs.get('a').s.holding, 'dropped'); assert.equal(st.mixer.air, 'songs');
    const songs = [300, 440, 600].some((hz) => st.lev(hz, now(st) - 300) > -18); assert.ok(songs); assert.ok(longestGap(st.span(cut, now(st))) < 200, 'gap ' + longestGap(st.span(cut, now(st))));
    const old = await new Client(st, { show: 'a' }).open(g.key); assert.equal((await old.got('refused')).why, 'bad_key');
    const g2 = await new Client(st, { show: 'a' }).join(); g2.play(T1); await until(() => st.mixer.air === 'guest', 8000, 'back on air'); await sleep(1500); assert.ok(st.lev(1000, now(st) - 200) > -14); assert.ok(longestGap(st.span(cut, now(st))) < 200);
    // a newer connection takes over from an older one
    const g3 = await new Client(st, { show: 'a' }).join(); assert.equal(await g2.closed, 4002); assert.equal((await g2.got('bye')).why, 'replaced'); g3.play(T1); await sleep(300); assert.equal(st.runs.get('a').s.connected, true);
  } finally { await st.stop(); }
});

test('silence and a frozen page are covered, real sound brings the guest back', { timeout: 60000 }, async () => {
  const st = await station(); try {
    const g = await onAir(st, { silenceSec: 3 }); const quiet = Buffer.alloc(3840), t0 = Date.now(); g.play(() => quiet); await until(() => st.runs.get('a').s.holding === 'silent', 9000, 'silence noticed'); await until(() => st.mixer.air === 'songs', 4000, 'songs'); await sleep(2500);
    assert.ok([300, 440, 600].some((hz) => st.lev(hz, now(st) - 300) > -18)); g.play(T1); await until(() => st.mixer.air === 'guest', 8000, 'back'); assert.ok(Date.now() - t0 < 20000);
    await sleep(3000); const f0 = Date.now(); g.mute(); // still connected, sends nothing at all
    await sleep(4500); assert.equal(st.mixer.air, 'songs'); assert.ok(longestGap(st.span(f0, now(st))) < 200, 'gap ' + longestGap(st.span(f0, now(st))));
  } finally { await st.stop(); }
});

test('stop is on the air within a second, takes the key and closes the socket; the recording ends there', { timeout: 60000 }, async () => {
  const st = await station(); try {
    const g = await onAir(st), d = await owner(st); const spare = (await g.askKey()).key; const at = Date.now(); d.send({ t: 'stop', show: 'a' }); assert.equal((await d.got('done')).ok, true); assert.equal(await g.closed, 4001); assert.ok(Date.now() - at < 300); await sleep(2600);
    assert.ok(st.lev(1000, at + 1000) < -60, 'guest gone 1 s later: ' + st.lev(1000, at + 1000)); assert.ok([300, 440, 600].some((hz) => st.lev(hz, at + 1000) > -18)); assert.ok(longestGap(st.span(at - 500, now(st))) < 60);
    const l = [0, 200, 400, 600].map((x) => st.lev(1000, at + x + 20, 60)); assert.ok(l[0] > l[1] && l[1] > l[2] && l[2] > l[3], 'a fade, not a cut ' + l.map(Math.round));
    const late = await new Client(st, { show: 'a' }).open(spare); assert.equal((await late.got('refused')).why, 'bad_key'); await assert.rejects(g.askKey(), /no such show|is over/); assert.equal(st.rec.cur, null);
  } finally { await st.stop(); }
});

test('dump: a marked sound never reaches the air or the recording', { timeout: 60000 }, async () => {
  const st = await station({ delaySec: 3 }); try {
    const g = await onAir(st), d = await owner(st); const t0 = Date.now(); g.play(T2); await sleep(2500); g.play(T1); await sleep(200); d.send({ t: 'dump' }); await sleep(400); assert.ok([300, 440, 600].some((hz) => st.lev(hz, now(st) - 200) > -18), 'songs right away'); assert.ok(d.state.delay.rebuilding_ms > 1500); assert.ok(d.state.delay.fill < 0.2);
    await until(() => st.mixer.air === 'guest', 9000, 'guest again'); await sleep(2500); d.send({ t: 'stop' }); await sleep(2000); const s = st.span(t0, now(st)); let worst = -120; for (let i = 0; i + 4800 < s.length / 2; i += 2400) worst = Math.max(worst, level(s, 1500, i, 4800)); assert.ok(worst < -45, 'marked sound at ' + worst);
    assert.ok(longestGap(s) < 100); assert.equal(st.runs.get('a').s.dumps, 1); const dir = path.join(st.dir, 'data/recordings'), mp3 = fs.readdirSync(dir).find((f) => f.endsWith('.mp3')), pcm = asInt16(ff(['-i', path.join(dir, mp3), '-f', 's16le', '-ac', '2', '-ar', '48000', 'pipe:1'])); let w = -120, has = -120; for (let i = 0; i + 4800 < pcm.length / 2; i += 2400) { w = Math.max(w, level(pcm, 1500, i, 4800)); has = Math.max(has, level(pcm, 1000, i, 4800)); } assert.ok(w < -45 && has > -14, `recording ${w} ${has}`);
    assert.ok(JSON.parse(fs.readFileSync(path.join(dir, mp3.replace('.mp3', '.json')))).items.some((x) => x.kind === 'dump'));
  } finally { await st.stop(); }
});

test('who may do what: guests cannot run the station, keys cannot be reused, wrong tries lock out', { timeout: 60000 }, async () => {
  const st = await station({ keyTtlMs: 700, maxFails: 6 }); try {
    const g = await onAir(st); const before = JSON.stringify([st.runs.get('a').s.minutes, st.runs.get('a').s.phase]);
    for (const m of [{ t: 'extend', minutes: 60 }, { t: 'stop' }, { t: 'dump' }, { t: 'panic' }, { t: 'approve' }, { t: 'mic', open: true }, { t: 'talkback', on: true }, { t: 'air', to: 'guest' }, { t: 'constructor' }, { t: '__proto__' }]) g.send(m);
    await sleep(300); assert.equal(g.msgs.filter((m) => m.t === 'refused' && m.why === 'not_allowed').length, 10); assert.equal(JSON.stringify([st.runs.get('a').s.minutes, st.runs.get('a').s.phase]), before); assert.equal(st.mixer.mic.open, false);
    // key rules
    const again = await new Client(st, { show: 'a' }).open(g.key); assert.equal((await again.got('refused')).why, 'bad_key'); assert.equal(await again.closed, 4003);
    const k = (await g.askKey()).key; await sleep(900); const late = await new Client(st, { show: 'a' }).open(k); assert.equal((await late.got('refused')).why, 'bad_key');
    const asOwner = await new Client(st, { show: '*', role: 'owner' }).open((await g.askKey()).key); assert.equal((await asOwner.got('refused')).why, 'bad_key'); await assert.rejects(new Client(st, { show: 'a', user: 'someone' }).askKey(), /someone else/);
    assert.equal((await fetch(`http://127.0.0.1:${st.port}/api/keys`, { method: 'POST', body: '{}' })).status, 401);
    // the owner is let in even while an address is locked out, a guest is not
    for (let i = 0; i < 4; i++) { const x = await new Client(st, { show: 'a' }).open('nope' + i); await x.closed; } const shut = await new Client(st, { show: 'a' }).open(); assert.equal((await shut.got('refused')).why, 'too_many_tries'); const d = await owner(st); await until(() => d.state, 1000);
    d.send({ t: 'extend', minutes: 10, id: 5 }); await until(() => d.msgs.some((m) => m.cmd === 'extend' && m.ok && m.id === 5)); assert.equal(st.runs.get('a').s.minutes, 15); const n = d.state.now_ms; await sleep(1000); assert.ok(st.runs.get('a').s.connected);
    // state comes about ten times a second
    let c = 0; const f = (x, b) => { if (!b && String(x).startsWith('{"t":"state"')) c++; }; d.ws.on('message', f); await sleep(1000); assert.ok(c >= 8 && c <= 12, String(c)); assert.ok(d.state.now_ms > n);
    // nothing secret in the log
    assert.ok(!JSON.stringify(st.logs).includes(g.key)); const h = await (await fetch(`http://127.0.0.1:${st.port}/health`)).json(); assert.equal(h.ok, true);
  } finally { await st.stop(); }
});

test('the wire: strange pages, big messages and floods are turned away', { timeout: 30000 }, async () => {
  const st = await station({ allowNoOrigin: false, origins: ['https://onus.social'] }); try {
    const tryIt = (origin, p = '/live') => new Promise((r) => { const w = new WebSocket(`ws://127.0.0.1:${st.port}${p}`, origin ? { origin } : {}); w.on('open', () => r(w)); w.on('error', (e) => r(e.message)); });
    assert.match(await tryIt('https://evil.example'), /403/); assert.match(await tryIt(null), /403/); assert.match(await tryIt('https://onus.social', '/other'), /404/); const w = await tryIt('https://onus.social'); const code = new Promise((r) => w.on('close', r)); w.send('x'.repeat(9000)); assert.equal(await code, 1009);
    const v = await tryIt('https://onus.social'), c2 = new Promise((r) => v.on('close', r)); v.send(JSON.stringify({ t: 'join' })); assert.equal(await c2, 4003);
    st.addShow({ id: 'a', guest: 'Dez', startAt: Date.now() + 60000, minutes: 5 }); await sleep(400); const { key } = st.issueKey({ show: 'a', user: 'u', role: 'guest' }); const f = await tryIt('https://onus.social'); const c3 = new Promise((r) => f.on('close', r)); f.send(JSON.stringify({ t: 'hello', key, show: 'a', role: 'guest', codec: 'pcm', monitor: 'none' })); f.send(JSON.stringify({ t: 'join' })); await sleep(200); const b = Buffer.alloc(3853); b[0] = 2; for (let i = 0; i < 1200; i++) { b.writeUInt32BE(i, 1); f.send(Buffer.from(b)); } assert.equal(await c3, 4008);
  } finally { await st.stop(); }
});

test('what the guest hears: never themselves, the owner yes; talkback goes to them and never to the air', { timeout: 60000 }, async () => {
  const st = await station(); try {
    const g = await onAir(st, {}, { monitor: 'opus' }), d = await owner(st); const heard = async (ms) => { const n = g.mon.length; await sleep(ms); const a = new AudioIn({ codec: 'opus', jitterMs: 0, ffmpeg: FF }); g.mon.slice(n).forEach((p) => a.push(p.seq, p.payload)); a.close(); await sleep(500); const out = a.fifo.concat(a.held || []); a.kill(); const s = new Int16Array(out.length * 1920); out.forEach((f, i) => s.set(f.pcm, i * 1920)); return s; };
    const L = (s, hz) => level(s, hz, 9600, s.length / 2 - 9600);
    d.play(TM); d.send({ t: 'mic', open: true, mode: 'talkover' }); await sleep(1500); const a = await heard(1500); assert.ok(L(a, 700) > -14, 'owner heard ' + L(a, 700)); assert.ok(L(a, 1000) < -60, 'guest hears themselves at ' + L(a, 1000));
    await sleep(1200); assert.ok(st.lev(700, now(st) - 200) > -14, 'the mic is on the air'); const duck = st.lev(1000, now(st) - 200); assert.ok(duck < -21 && duck > -28, 'guest ducked 12 dB: ' + duck);
    const t0 = Date.now(); d.send({ t: 'talkback', on: true }); await sleep(120); d.play(TT); const b = await heard(1500); assert.ok(L(b, 2000) > -14, 'talkback heard'); assert.ok(L(b, 1000) < -60); d.play(TM); await sleep(100); d.send({ t: 'talkback', on: false }); await sleep(4500);
    const s = st.span(t0, now(st)); let worst = -120; for (let i = 0; i + 4800 < s.length / 2; i += 2400) worst = Math.max(worst, level(s, 2000, i, 4800)); assert.ok(worst < -50, 'talkback on the air at ' + worst); assert.ok(st.lev(700, now(st) - 200) > -14, 'the mic is back on the air');
    // correlation, not only one tone: the guest's own wave against what they hear
    const ref = tone(1000, .25, 50), r = new Float64Array(48000); for (let i = 0; i < 48000; i++) r[i] = new Int16Array(ref[Math.floor(i / 960)].buffer, ref[Math.floor(i / 960)].byteOffset)[2 * (i % 960)]; let best = 0; const n = 24000; for (let lag = 0; lag < 48; lag++) { let xy = 0, xx = 0, yy = 0; for (let i = 0; i < n; i++) { const x = a[2 * (9600 + i)], y = r[(i + lag) % 48000]; xy += x * y; xx += x * x; yy += y * y; } best = Math.max(best, Math.abs(xy) / Math.sqrt(xx * yy)); } assert.ok(best < 0.01, 'correlation ' + best);
  } finally { await st.stop(); }
});

test('the owner alone: talk over a song, cut in, and the stream goes away after', { timeout: 60000 }, async () => {
  const st = await station({ tailSec: 3, leadMs: 0 }); try {
    const d = await owner(st); d.play(TM); d.send({ t: 'mic', open: true, mode: 'talkover' }); await until(() => st.prog.length && st.lev(700, now(st) - 200) > -14, 8000, 'mic on air'); await sleep(1000); const s = Math.max(...[300, 440, 600].map((hz) => st.lev(hz, now(st) - 200))); assert.ok(s < -24 && s > -31, 'songs under the voice ' + s);
    d.send({ t: 'mic', mode: 'cutin' }); await sleep(3500); assert.ok(Math.max(...[300, 440, 600].map((hz) => st.lev(hz, now(st) - 200))) < -50, 'songs held'); assert.equal(st.now.now.title, 'Live on the mic');
    d.send({ t: 'panic' }); await sleep(600); assert.ok(st.lev(700, now(st) - 200) < -60); assert.ok(Math.max(...[300, 440, 600].map((hz) => st.lev(hz, now(st) - 200))) > -18, 'songs at once'); assert.ok(st.now.onStream); await until(() => !st.hls.on, 12000, 'stream off'); assert.equal(st.now.onStream, false); assert.equal(st.now.now.kind, 'song');
  } finally { await st.stop(); }
});

test('the encoder is killed in the middle of a show: the air goes on, nothing is missing', { timeout: 60000 }, async () => {
  const st = await station(); try { await onAir(st); st.hls.run.proc.kill('SIGKILL'); await sleep(5000); assert.equal(st.hls.restarts, 1); assert.equal(st.mixer.air, 'guest'); const s = st.hls.segs; assert.ok(s.length > 3); for (let i = 1; i < s.length; i++) assert.ok(Math.abs(s[i].t - s[i - 1].t - s[i - 1].dur * 1000) < 3); assert.ok(Date.now() - (s.at(-1).t + s.at(-1).dur * 1000) < 3500, 'caught up'); assert.ok(st.logs.some((l) => /encoder stopped/.test(l.text))); } finally { await st.stop(); }
});

test('the station is started again in the middle of a show: the show goes on when the guest is back', { timeout: 60000 }, async () => {
  const st = await station(); await onAir(st); await st.stop(); const b = await station({}, st.dir); try { assert.equal(b.runs.get('a').s.phase, 'live'); const g = await new Client(b, { show: 'a' }).join(); g.play(T1); await until(() => b.mixer.air === 'guest', 9000, 'guest'); await sleep(1500); assert.ok(b.lev(1000, now(b) - 200) > -14); assert.ok(b.rec.cur); assert.ok(peak(b.span(0, 1e15)) < .95); } finally { await b.stop(); }
});

test('two shows back to back: stopping the first one late does not touch the second', { timeout: 60000 }, async () => {
  const st = await station(); try {
    const at = Date.now() + 5000; st.addShow({ id: 'a', guest: 'Dez', user: 'u1', startAt: at, minutes: 0.1, fadeSec: 1, warn: [] }); st.addShow({ id: 'b', guest: 'Pepper', user: 'u2', startAt: at + 6000, minutes: 5, warn: [] }); assert.throws(() => st.addShow({ id: 'c', guest: 'X', startAt: at + 7000, minutes: 5 }), /Another show/);
    await sleep(300); const a = await new Client(st, { show: 'a' }).join(), b = await new Client(st, { show: 'b', user: 'u2' }).join(), d = await owner(st); a.play(T1); b.play(T2); await sleep(2800); a.send({ t: 'check' }); b.send({ t: 'check' });
    await until(() => st.runs.get('a').s.phase === 'over', 15000, 'a over'); await until(() => st.runs.get('b').s.phase === 'live', 3000, 'b live'); d.send({ t: 'stop', show: 'a' }); await sleep(5500); assert.ok(st.lev(1500, now(st) - 200) > -14, 'b on air'); assert.ok(st.lev(1000, now(st) - 200) < -60);
    for (const t of st.prog.filter((_, i) => i % 5 === 0).map((x) => x.t)) if (t < at + 5900) assert.ok(st.lev(1500, t) < -45, 'b is not heard before its time');
  } finally { await st.stop(); }
});

test('the bucket: every piece is there before a playlist names it', { timeout: 40000 }, async () => {
  const have = new Set(), bad = [], files = {}; const srv = http.createServer((q, r) => { const b = []; q.on('data', (x) => b.push(x)); q.on('end', () => { const k = q.url.replace('/radio/', ''), body = Buffer.concat(b); if (q.method === 'PUT') { have.add(k); files[k] = body; if (k === 'hls/hi/index.m3u8') for (const s of body.toString().match(/^seg_.*$/gm)) if (!have.has('hls/hi/' + s)) bad.push(s); } r.end(); }); }); await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const st = await station({ sink: { kind: 's3', endpoint: `http://127.0.0.1:${srv.address().port}`, bucket: 'radio', accessKeyId: 'a', secret: 'b' } }); try { const d = await owner(st); d.play(TM); d.send({ t: 'mic', open: true }); await until(() => st.hls.segs.length >= 3, 15000, 'pieces'); await sleep(300); assert.equal(JSON.parse(files['heartbeat.json']).on_stream, true); } finally { await st.stop(); srv.close(); }
  assert.deepEqual(bad, []); assert.ok(files['hls/master.m3u8'] && files['now.json']); assert.equal(JSON.parse(files['heartbeat.json']).on_stream, false); assert.match(files['hls/hi/index.m3u8'].toString(), /ENDLIST/);
});

test('a page that goes quiet or keeps talking cannot stretch its time; break, the drop clip and the safety file work', { timeout: 60000 }, async () => {
  const dir = (await import('./help.mjs')).tmp(), clip = path.join(dir, 'clip.wav'), safe = path.join(dir, 'safe.wav'); ff(['-f', 'lavfi', '-i', 'sine=2500:r=48000:d=1,volume=2', '-ac', '2', clip]); ff(['-f', 'lavfi', '-i', 'sine=3000:r=48000:d=2,volume=2', '-ac', '2', safe]);
  const st = await station({ dumpClip: clip, tailSec: 2 }, dir); try {
    const at = Date.now() + 4500, end = at + 12000; st.addShow({ id: 'a', guest: 'Dez', user: 'u1', startAt: at, minutes: 0.2, fadeSec: 1, warn: [] }); await sleep(300); const g = await new Client(st, { show: 'a' }).join(); g.play(T1); await sleep(2800); g.send({ t: 'check' }); const d = await owner(st);
    await until(() => st.mixer.air === 'guest', 8000, 'air'); await sleep(1500); const du = Date.now(); d.send({ t: 'dump' }); await sleep(700); assert.ok(st.lev(2500, now(st) - 200) > -18, 'clip'); await sleep(1200); assert.ok([300, 440, 600].some((hz) => st.lev(hz, now(st) - 200) > -18), 'songs after the clip'); assert.ok(longestGap(st.span(du - 200, now(st))) < 200);
    await sleep(4000); g.mute(); await until(() => st.runs.get('a').s.phase === 'over', 9000, 'over'); assert.ok(Date.now() <= end - st.SHIFT + 400); assert.equal(await g.closed, 4001); await sleep(Math.max(0, end + 300 - Date.now())); assert.ok([300, 440, 600].some((hz) => st.lev(hz, now(st) - 200) > -18)); assert.equal(st.mixer.x, 0);
    d.play(TM); d.send({ t: 'mic', open: true, mode: 'break' }); await sleep(12500); assert.equal(st.mixer.hold, 'break'); assert.ok(Math.max(...[300, 440, 600].map((hz) => st.lev(hz, now(st) - 200))) < -50, 'the next song waits'); assert.ok(st.lev(700, now(st) - 200) > -14);
    st.songs.schedule = () => []; st.songs.readAt = null; st.songs.fallbackFile = safe; d.send({ t: 'mic', open: false }); await sleep(5500); assert.ok(st.lev(3000, now(st) - 200) > -18, 'safety file');
  } finally { await st.stop(); }
});
