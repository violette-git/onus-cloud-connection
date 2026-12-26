// AI host checks (src/radio/hosts.ts, hostLines.ts): only the current or next song's own lines can be
// voiced, sentences are kept in R2 and never made twice, recorded voices are only played, live voices
// stay inside the daily allowance, a half-made line is never played, and a new voice waits until it is
// recorded.
//
//   node scripts/hosts-test.mjs   (part of npm run test:radio)
//
// Everything here is local: a fake Supabase, a fake clips branch, a fake Workers AI and a fake R2. Demo data only.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { build } from "rolldown";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = join(root, "node_modules", ".cache", "radio-test");
mkdirSync(tmp, { recursive: true });
const file = join(tmp, `routes-hosts-${Date.now()}.mjs`);
await build({ input: join(root, "src/radio/routes.ts"), platform: "node", logLevel: "warn", output: { file, format: "esm" } });
const routes = await import(pathToFileURL(file).href);
const hostsFile = join(tmp, `hosts-${Date.now()}.mjs`);
await build({ input: join(root, "src/radio/hosts.ts"), platform: "node", logLevel: "warn", output: { file: hostsFile, format: "esm" } });
const hosts = await import(pathToFileURL(hostsFile).href);

const linesFile = join(tmp, `host-lines-${Date.now()}.mjs`);
await build({ input: join(root, "src/radio/hostLines.ts"), platform: "node", logLevel: "warn", output: { file: linesFile, format: "esm" } });
const L = await import(pathToFileURL(linesFile).href);

const SUPA = "https://demo-project.supabase.co";
const KEY = "sb_publishable_demo";
const cfg = { supabaseUrl: SUPA, supabaseKey: KEY };
const T1 = "11111111-1111-4111-8111-111111111111";
const T2 = "22222222-2222-4222-8222-222222222222";
const T3 = "33333333-3333-4333-8333-333333333333";
const S1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const RAW = "https://raw.githubusercontent.com/violette-git/onus-cloud-connection/host-clips/";
const NOW = Date.now();

class FakeBucket {
  objects = new Map();
  async get(key) {
    const o = this.objects.get(key);
    if (!o) return null;
    return { key, size: o.bytes.byteLength, httpEtag: '"e"', body: new Response(o.bytes).body };
  }
  async head(key) {
    const o = this.objects.get(key);
    return o ? { key, size: o.bytes.byteLength, httpEtag: '"e"' } : null;
  }
  async put(key, value) {
    this.objects.set(key, { bytes: new Uint8Array(value) });
  }
  async delete(key) {
    this.objects.delete(key);
  }
}

const LINE1 = "Here's Demo Porch Song, from @demo_artist.";
const LINE2 = "That was Demo Porch Song from @demo_artist. Now, Demo Song B by @demo_artist.";

function clock() {
  const item = (id, track, kind, s, e, line = null) => ({ id, kind, starts_ms: s, ends_ms: e, line, track: { id: track, song_id: S1, title: "Demo", handle: "demo_artist", audio_key: "radio/x.mp3", duration_ms: e - s } });
  return {
    server_now_ms: NOW,
    on_air: true,
    channel: { id: "drift", name: "Drift", live: false },
    items: [
      item(1, T1, "song", NOW - 10_000, NOW + 170_000, LINE1),
      item(2, T2, "host", NOW + 170_000, NOW + 175_000, LINE2),
      item(3, T2, "song", NOW + 175_000, NOW + 355_000, LINE2),
      item(4, T3, "song", NOW + 355_000, NOW + 535_000, "Not yet."),
    ],
  };
}
const SET = { enabled: true, second_host: true, voice_a: "kokoro-bella", voice_b: "kokoro-michael", prev_a: null, prev_b: null };
const CLIP = new Uint8Array(3000).fill(0xff);

function harness({ set = SET, index = { "kokoro-bella": [100, 100], "kokoro-michael": [50, 50] }, lost = [], ai = true, aiFails = false, maxChars, lyrics = false } = {}) {
  const calls = { raw: [], ai: [], supa: [] };
  const realFetch = globalThis.fetch;
  hosts.forgetHosts();
  routes.forgetHosts?.();
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.startsWith(RAW)) {
      const path = u.slice(RAW.length);
      calls.raw.push(path);
      const i = path.match(/^([a-z0-9-]+)\/index\.json$/);
      if (i) return index[i[1]] ? Response.json({ done: index[i[1]][0], total: index[i[1]][1] }) : new Response("no", { status: 404 });
      return lost.some((x) => path.includes(x)) ? new Response("no", { status: 404 }) : new Response(CLIP);
    }
    if (u.startsWith(SUPA)) {
      calls.supa.push(u);
      if (u.includes("/rpc/radio_host_voice")) return set === null ? new Response("{}", { status: 404 }) : Response.json(set);
      if (u.includes("/rpc/radio_channel_now")) return Response.json(clock());
      if (u.includes("/rest/v1/songs?")) return Response.json([{ genres: ["R&B"], share_lyrics: lyrics, hosts_may_use_lyrics: lyrics }]);
      if (u.includes("/rest/v1/song_lyrics?")) return Response.json([{ lyrics: "the cicadas" }]);
    }
    throw new Error(`unexpected fetch ${u}`);
  };
  const bucket = new FakeBucket();
  const env = {
    RADIO: bucket,
    ...(ai ? { AI: { run: async (model, input) => { calls.ai.push({ model, ...input }); return aiFails ? new Response("busy", { status: 429 }) : new Response(CLIP); } } } : {}),
    ...(maxChars !== undefined ? { HOSTS_MAX_CHARS_PER_DAY: String(maxChars) } : {}),
  };
  const get = (path, e = env) => routes.handleRadio(new Request(`https://onus.social${path}`), e, { waitUntil() {} }, cfg);
  return { get, run: (q, e) => get(`/radio/host-break?${q}`, e), env, bucket, calls, restore: () => (globalThis.fetch = realFetch) };
}
const clips = (h) => [...h.bucket.objects.keys()].filter((k) => k.startsWith("hosts/clips/"));
const LIVE = { ...SET, voice_a: "aura-thalia", voice_b: "aura-apollo" };

let passed = 0;
const failures = [];
async function test(name, fn, opts) {
  const h = harness(opts);
  try {
    await fn(h);
    passed++;
  } catch (e) {
    failures.push(`${name}: ${e?.stack ?? e}`);
  } finally {
    h.restore();
  }
}
const q = (track, at, part = "line") => `ch=drift&item=${track}&at=${at}&part=${part}`;

await test("both routes are radio routes", async () => {
  assert.equal(routes.isRadioApi("/radio/host-break"), true);
  assert.equal(routes.isRadioApi("/radio/host-sample"), true);
});

await test("quiet when switched off, without storage, or before the database knows about hosts", async (h) => {
  assert.equal((await h.run(q(T1, NOW - 10_000))).status, 204);
  assert.equal((await h.run(q(T1, NOW - 10_000), { AI: h.env.AI })).status, 204);
  assert.equal(h.calls.raw.length, 0);
}, { set: { ...SET, enabled: false } });
await test("no radio_host_voice() yet means quiet", async (h) => {
  assert.equal((await h.run(q(T1, NOW - 10_000))).status, 204);
}, { set: null });

await test("refuses any item that is not the current or next song at its own start", async (h) => {
  assert.equal((await h.run(q(T3, NOW + 355_000))).status, 404, "third song is too far ahead");
  assert.equal((await h.run(q(T1, NOW - 9_000))).status, 404, "start time must match");
  assert.equal((await h.run(q("not-a-uuid", NOW))).status, 404);
  assert.equal((await h.run(q("44444444-4444-4444-8444-444444444444", NOW))).status, 404);
  assert.equal((await h.run(q(T1, NOW - 10_000, "anything"))).status, 404);
  assert.equal(clips(h).length, 0);
});

await test("recorded voice: the schedule's own line, sentence by sentence, stored once, no AI call", async (h) => {
  const res = await h.run(q(T2, NOW + 175_000));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "audio/mpeg");
  assert.equal((await res.arrayBuffer()).byteLength, 6000, "two sentences joined");
  const want = await Promise.all(["That was Demo Porch Song from demo artist.", "Now, Demo Song B by demo artist."].map(L.clipHash));
  assert.deepEqual(clips(h).sort(), want.map((x) => `hosts/clips/kokoro-bella/${x}.mp3`).sort());
  const before = h.calls.raw.length;
  assert.equal((await h.run(q(T2, NOW + 175_000))).status, 200);
  assert.equal(h.calls.raw.length, before, "the second time comes from R2");
  assert.equal(h.calls.ai.length, 0);
});

const second = await L.clipHash("Now, Demo Song B by demo artist.");
await test("a line with a sentence missing is not played, and the found half is kept", async (h) => {
  const res = await h.run(q(T2, NOW + 175_000));
  assert.equal(res.status, 204);
  assert.equal(res.headers.get("cache-control"), "no-store", "it may be recorded in a while");
  assert.equal(clips(h).length, 1);
}, { lost: [second] });

await test("a new voice waits: the one before it stays on until 95% is recorded", async (h) => {
  assert.equal((await h.run(q(T1, NOW - 10_000))).status, 200);
  assert.ok(clips(h).every((k) => k.includes("/kokoro-bella/")));
  const s = (await (await h.get("/radio/status")).json()).hosts;
  assert.deepEqual(s.on_air, { a: "kokoro-bella", b: "kokoro-michael" });
  assert.deepEqual(s.recorded.a, { done: 40, total: 100 });
}, { set: { ...SET, voice_a: "supertonic-f1", prev_a: "kokoro-bella" }, index: { "supertonic-f1": [40, 100], "kokoro-bella": [98, 100], "kokoro-michael": [50, 50] } });
await test("no voice ready at all is quiet, and the status says so", async (h) => {
  assert.equal((await h.run(q(T1, NOW - 10_000))).status, 204);
  assert.equal((await (await h.get("/radio/status")).json()).hosts.enabled, false);
}, { index: {} });

await test("live voice: speaks with the right speaker, counts its characters, never says a sentence twice", async (h) => {
  assert.equal((await h.run(q(T2, NOW + 175_000))).status, 200);
  assert.equal(h.calls.ai.length, 2);
  assert.equal(h.calls.ai[0].speaker, "thalia");
  assert.equal(h.calls.ai[0].model, "@cf/deepgram/aura-2-en");
  const said = h.calls.ai.reduce((n, c) => n + c.text.length, 0);
  assert.equal((await (await h.get("/radio/status")).json()).hosts.chars_today, said);
  assert.equal((await h.run(q(T2, NOW + 175_000))).status, 200);
  assert.equal(h.calls.ai.length, 2);
}, { set: LIVE });
await test("live voice over the daily allowance: quiet, and nobody is called", async (h) => {
  assert.equal((await h.run(q(T2, NOW + 175_000))).status, 204);
  assert.equal(h.calls.ai.length, 0);
}, { set: LIVE, maxChars: 30 });
await test("live voice that fails, or no AI binding: quiet, nothing stored", async (h) => {
  assert.equal((await h.run(q(T1, NOW - 10_000))).status, 204);
  assert.equal(clips(h).length, 0);
}, { set: LIVE, aiFails: true });
await test("live voice without the AI binding is quiet", async (h) => {
  assert.equal((await h.run(q(T1, NOW - 10_000))).status, 204);
}, { set: LIVE, ai: false });

await test("Rook speaks on some songs only, in his own voice, and only when he is on", async (h) => {
  const speaks = L.rookSpeaks(T1, NOW - 10_000);
  const res = await h.run(q(T1, NOW - 10_000, "tag"));
  assert.equal(res.status, speaks ? 200 : 204);
  assert.ok(clips(h).every((k) => k.includes("/kokoro-michael/")));
});
await test("Rook off: his part is quiet, Vesper still talks", async (h) => {
  assert.equal((await h.run(q(T1, NOW - 10_000, "tag"))).status, 204);
  assert.equal((await h.run(q(T1, NOW - 10_000))).status, 200);
}, { set: { ...SET, second_host: false } });

await test("samples: any listed voice, live ones once, nothing else", async (h) => {
  assert.equal((await h.get("/radio/host-sample?voice=kitten-luna")).status, 200);
  assert.ok(h.calls.raw.includes("samples/kitten-luna.mp3"));
  assert.equal((await h.get("/radio/host-sample?voice=aura-zeus")).status, 200);
  const n = h.calls.ai.length;
  assert.equal((await h.get("/radio/host-sample?voice=aura-zeus")).status, 200);
  assert.equal(h.calls.ai.length, n);
  assert.equal((await h.get("/radio/host-sample?voice=../../x")).status, 404);
});

await test("mp3 pieces are joined without the first piece's tag", async () => {
  const tagged = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 2, 9, 9, 0xff, 0xf3]);
  assert.deepEqual([...hosts.joinMp3([tagged, new Uint8Array([0xff, 1])])], [0xff, 0xf3, 0xff, 1]);
});

await test("words: handles, brackets, emoji, accents and capitals are said, links are not", async () => {
  assert.deepEqual(L.sentences("Here's so\u00fcle mel\u1ecbd\u1ecb \ud83d\udc94 (Cover), from @demo_artist. ONUS Radio."), ["Here's soule melidi, Cover, from demo artist.", "Onus Radio."]);
  assert.deepEqual(L.sentences("Next up, coffin.. Sent in by @demo."), ["Next up, coffin.", "Sent in by demo."]);
  assert.deepEqual(L.sentences("From the stack, coffin. by @demo."), ["From the stack, coffin by demo."]);
  assert.doesNotMatch(L.spokenText("See https://x.example <b>Loud</b> [x]"), /https?:|<|\[/);
  assert.equal(L.lyricImageWord("[Chorus]\nthe porch the porch", 3), "porch");
  assert.equal(L.lyricImageWord(null, 1), null);
});

await test("the recorder's list holds every sentence the site can ask for", async () => {
  const songs = [["Demo A (Cover)", "demo_one"], ["coffin.", "demo_two"], ["Know How - @x x @y - Mix", "demo_one"]].map(([title, handle], i) => ({ songId: `s${i}`, title, handle, genres: [["R&B"], ["House"], []][i], lyrics: i === 1 ? "the cicadas cicadas" : null }));
  const src = {
    templates: ["{prev_title}, ladies. Thank you, {prev_handle}. Next, {handle} and {title}.", "From {prev_handle} to {handle}. That was {prev_title}. And this is {title}.", "Welcome to {block} on {station}. {handle} opens the set with {title}.", "{station}. One clock.", "{title}. That's the name. {handle} made it."],
    stations: ["ONUS Radio", "ONUS Drift"],
    blocks: ["Late Night"],
    songs,
  };
  const all = L.vesperSentences(src);
  for (const t of src.templates) for (const a of songs) for (const b of songs) for (const station of src.stations) {
    const line = L.renderLine(t, { title: b.title, handle: b.handle, prevTitle: a.title, prevHandle: a.handle, station, block: "Late Night" });
    for (const s of L.sentences(line)) assert.ok(all.has(s), `not recorded: ${s}`);
  }
  const rook = L.rookSentences(src);
  for (const s of songs) for (let i = 0; i < 200; i++) for (const x of L.sentences(L.rookLine(s, NOW + i * 1000, i % 24))) assert.ok(rook.has(x), `not recorded: ${x}`);
});

console.log(`host checks: ${passed} passed, ${failures.length} failed`);
if (failures.length) {
  for (const f of failures) console.error(`\nFAIL ${f}`);
  process.exit(1);
}
