import { test } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { station, Client, opusPackets, readHls, level, longestGap, peak, sleep, until, ff, asInt16 } from './help.mjs';

test('a 26 second opus show: songs, guest, songs, on time, on the clock, no holes', { timeout: 100000 }, async () => {
  const lead = 1000, st = await station({ leadMs: lead }); let cpu0, t0;
  try {
    // two seconds into a song, so no look below lands on the moment one song changes to the next
    const startAt = Math.ceil((Date.now() + 7000) / 8000) * 8000 + 2000, endAt = startAt + 26000, fade = 4000;
    st.addShow({ id: 'sh1', guest: 'Dez', title: 'Dez live', user: 'u1', startAt, minutes: 26 / 60, fadeSec: 4, warn: [] });
    await sleep(300);
    const g = await new Client(st, { show: 'sh1', codec: 'opus', monitor: 'opus' }).join(); const pk = opusPackets(1000, 10, st.dir);
    g.play((i) => pk[50 + i % 400]);
    await sleep(3200); g.send({ t: 'check' }); assert.equal((await g.got('check')).ok, true);
    cpu0 = process.cpuUsage(); t0 = Date.now();
    await until(() => st.runs.get('sh1').s.phase === 'over', 55000, 'the end'); const over = Date.now();
    assert.ok(Math.abs(over - (endAt - st.SHIFT)) < 400, 'the rules end one delay before the air does');
    assert.equal(await g.closed, 4001);
    const cu = process.cpuUsage(cpu0); console.log('# station process cpu', ((cu.user + cu.system) / 10 / (Date.now() - t0)).toFixed(1) + '%', 'rss MB', Math.round(process.memoryUsage().rss / 1048576));
    await until(() => fs.readFileSync(path.join(st.dir, 'data/stream/hls/hi/index.m3u8'), 'utf8').includes('ENDLIST'), 25000, 'the stream to stop');
    const { pcm, start, text } = readHls(st.dir); assert.match(text, /seg_[0-9a-z]+-00000\.ts/); assert.match(text, /ENDLIST/);
    const L = (hz, wall, ms = 200) => level(pcm, hz, Math.round((wall - start) * 48), ms * 48); // wall = the stream's own time
    const onAir = startAt - lead, offAir = endAt - lead; // the mixer runs `lead` early so listeners hear it on time
    const row = []; for (let t = start + 500; t < start + pcm.length / 96 - 700; t += 1000) row.push([((t - onAir) / 1000).toFixed(0), L(1000, t).toFixed(0), L(st.list.toneAt(t + lead), t).toFixed(0)].join('/')); console.log('# sec/guest dB/song dB', row.join(' '));
    assert.ok(start < onAir - 2000, 'songs lead in');
    for (const t of [onAir - 1500, onAir - 400]) { assert.ok(L(1000, t) < -60); assert.ok(L(st.list.toneAt(t + lead), t) > -18); }
    for (let t = onAir + 3200; t < offAir - fade - 500; t += 1000) { assert.ok(L(1000, t) > -18, 'guest at ' + (t - onAir)); for (const s of [300, 440, 600]) assert.ok(L(s, t) < -50, 'no song under the guest'); }
    for (const t of [offAir + 100, offAir + 1500]) { assert.ok(L(1000, t) < -55, 'guest gone at the end, ' + L(1000, t)); assert.ok(L(st.list.toneAt(t + lead + 100), t) > -18, 'songs are back'); }
    // fade shape: guest falls and songs rise, equal in the middle
    const g1 = L(1000, offAir - fade * .75), g2 = L(1000, offAir - fade / 2 - 100), g3 = L(1000, offAir - fade * .25); assert.ok(g1 > g2 && g2 > g3, `fade ${g1} ${g2} ${g3}`); assert.ok(Math.abs(g2 - (g1 + 2.3)) < 6);
    assert.ok(longestGap(pcm.subarray(96000 / 2, pcm.length - 96000 / 2)) < 200, 'gap ' + longestGap(pcm)); assert.ok(peak(pcm) < 0.95, 'peak ' + peak(pcm));
    // the song list on the stream is on the shared clock: the 440 to 600 kind of change lands on the right sample
    const edges = []; for (let t = Math.ceil((start + lead) / 8000) * 8000 - lead; t < onAir - 200; t += 8000) edges.push(t);
    for (const e of edges) { assert.ok(L(st.list.toneAt(e + lead - 100), e - 60, 40) > -20); assert.ok(L(st.list.toneAt(e + lead + 100), e + 20, 40) > -20); }
    // recording and its list
    const dir = path.join(st.dir, 'data/recordings'), files = fs.readdirSync(dir), list = JSON.parse(fs.readFileSync(path.join(dir, files.find((f) => f.endsWith('.json'))), 'utf8'));
    const mp3 = asInt16(ff(['-i', path.join(dir, files.find((f) => f.endsWith('.mp3'))), '-f', 's16le', '-ar', '48000', '-ac', '2', 'pipe:1'])); const len = mp3.length / 96000; assert.ok(Math.abs(len - 26) < 1, 'recording is ' + len); assert.ok(level(mp3, 1000, 48000 * 10, 9600) > -18);
    assert.ok(list.items.some((i) => i.kind === 'live' && i.artist === 'Dez')); assert.equal(list.items.at(-1).kind, 'song');
    // now.json and heartbeat.json keep the deck's fields
    const n = JSON.parse(fs.readFileSync(path.join(st.dir, 'data/stream/now.json'))), b = JSON.parse(fs.readFileSync(path.join(st.dir, 'data/stream/heartbeat.json')));
    for (const k of ['song_id', 'deck_song_id', 'title', 'handle', 'starts_ms', 'ends_ms', 'lead_ms', 'updated_ms', 'kind', 'history', 'segment_seconds']) assert.ok(k in n, k); assert.deepEqual(Object.keys(b), ['updated_ms', 'lead_ms', 'on_stream', 'admin_on', 'live_ok']); assert.equal(b.on_stream, false);
    const lh = n.history.find((h) => h.kind === 'live'); assert.ok(Math.abs(lh.started_at - onAir) < 2500, 'history time ' + (lh.started_at - onAir));
  } finally { await st.stop(); }
});
