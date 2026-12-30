// A guest who sends from their own streaming app: the station fetches the sound from the relay. Here the relay is a small web server handing out live FLV, picture and sound, like the real thing.
import test from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import { spawn } from 'node:child_process';
import { station, Client, until, sleep, FF } from './help.mjs';
function relay() {
  let app = null, subs = new Set(), head = null; const me = {}, web = http.createServer((q, r) => { if (!app || !head) { r.statusCode = 404; return r.end(); } r.write(me.top); subs.add(r); q.on('close', () => subs.delete(r)); });
  return new Promise((ok) => web.listen(0, '127.0.0.1', () => ok(Object.assign(me, { url: `http://127.0.0.1:${web.address().port}/live/secret-play-key`,
    start(hz = 1500, sound = true) { head = null; const p = app = spawn(FF, ['-hide_banner', '-loglevel', 'error', '-re', '-f', 'lavfi', '-i', 'testsrc=s=320x180:r=10', ...(sound ? ['-re', '-f', 'lavfi', '-i', `sine=${hz}:r=44100,volume=3`] : []), '-c:v', 'flv', '-g', '10', ...(sound ? ['-c:a', 'aac', '-b:a', '128k', '-ac', '2'] : []), '-f', 'flv', '-flush_packets', '1', 'pipe:1'], { stdio: ['ignore', 'pipe', 'inherit'] });
      let b = Buffer.alloc(0), top = [], begun = false; // whole tags only; whoever comes later first gets the file's start and the sound's settings, as from a real relay
      p.stdout.on('data', (d) => { if (app !== p) return; b = Buffer.concat([b, d]); if (!begun) { if (b.length < 13) return; top.push(b.subarray(0, 13)); b = b.subarray(13); begun = true; }
        while (b.length >= 11 && b.length >= 15 + b.readUIntBE(1, 3)) { const n = 15 + b.readUIntBE(1, 3), t = b.subarray(0, n); b = b.subarray(n); if (t[0] === 18 || (t[0] === 8 && t[12] === 0)) top.push(Buffer.from(t)); else head ??= true; for (const s of subs) s.write(t); } me.top = Buffer.concat(top); });
      return until(() => head, 8000, 'the app'); },
    stop() { app?.kill('SIGKILL'); app = null; } /* a relay keeps its listeners hanging on */, close() { this.stop(); web.closeAllConnections(); web.close(); } }))));
}
test('a show from a streaming app: check, on air, drop, back, end', { timeout: 90000 }, async () => {
  const said = [], st = await station({ feedProtocols: 'http,tcp', log: (l, m) => said.push(m) }), rl = await relay(), T0 = Date.now() + 14000;
  st.addShow({ id: 'f', guest: 'Amp', user: 'u1', startAt: T0, minutes: .4, openMin: 5, dropSec: 1.5, fadeSec: 1, warn: [] });
  const api = (p, b) => fetch(`http://127.0.0.1:${st.port}${p}`, { method: 'POST', headers: { authorization: 'Bearer test-token' }, body: JSON.stringify(b) }).then((r) => r.status);
  assert.equal(await api('/api/feed', { show: 'nope', url: rl.url }), 409); assert.equal(await api('/api/feed', { show: 'f', url: 'file' }), 400); assert.equal(await api('/api/feed', { show: 'f', url: rl.url }), 200);
  const g = await new Client(st, { show: 'f' }).join(); g.send({ t: 'check' }); assert.match((await g.got('check')).text, /Nothing from your app/); g.msgs.length = 0;
  assert.equal(st.runs.get('f').s.connected, false); assert.equal(st.health().feeds, 1);
  await rl.start(); await until(() => g.state?.connected && g.state.db > -40, 12000, 'the sound'); await sleep(2500); g.send({ t: 'check' }); const c = await g.got('check'); assert.ok(c.ok, c.text); assert.equal(g.state.source, 'app');
  g.play(() => Buffer.alloc(3840)); // whatever the page sends is not the show
  await until(() => st.runs.get('f').s.phase === 'live', 15000, 'air'); await sleep(5000); const v = st.lev(1500, Date.now() - 500); assert.ok(v > -25, 'the app is heard ' + v);
  g.ws.close(); await sleep(1500); assert.equal(st.runs.get('f').s.holding, null, 'closing the page does not end the sound');
  rl.stop(); await until(() => st.runs.get('f').s.holding === 'dropped', 8000, 'cover'); await rl.start(2500); await until(() => !st.runs.get('f').s.holding, 12000, 'back'); await sleep(3800); const n = Date.now() - 600; assert.ok(st.lev(2500, n) > -25, 'back on air ' + st.lev(2500, n));
  await until(() => st.runs.get('f').s.phase === 'over', 30000, 'the end'); assert.equal(st.runs.get('f').feed, null); await sleep(3500); assert.ok(!(st.lev(2500, Date.now() - 300) > -50), 'gone after the end'); assert.equal(await api('/api/feed', { show: 'f', url: rl.url }), 409);
  assert.ok(!said.join().includes('secret-play-key'), 'the key is never in the log'); rl.close(); await st.stop();
});
test('an app that sends only a picture, and changing back to the page', { timeout: 40000 }, async () => {
  const st = await station({ feedProtocols: 'http,tcp' }), rl = await relay(); st.addShow({ id: 'p', guest: 'Pic', user: 'u1', startAt: Date.now() + 60000, minutes: 5, openMin: 5 }); st.setFeed('p', rl.url); await rl.start(0, false);
  const g = await new Client(st, { show: 'p' }).join(); await until(() => g.state?.app === 'no_sound', 12000, 'no sound seen'); g.send({ t: 'check' }); assert.match((await g.got('check')).text, /no sound/);
  st.setFeed('p', null); assert.equal((await g.got('source')).source, 'page'); g.msgs.length = 0; g.send({ t: 'join' }); await g.got('joined'); assert.equal(st.runs.get('p').s.connected, true); assert.equal(st.health().feeds, 0); rl.close(); g.ws.close(); await st.stop();
});
