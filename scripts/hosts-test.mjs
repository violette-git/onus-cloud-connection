// Cloud host break checks (src/radio/hosts.ts): off means 204, only the current or next song of the
// channel's clock can be voiced, the R2 cache answers without calling ElevenLabs, the daily cap and
// the channel lock hold, and the script uses only the allowed facts.
//
//   node scripts/hosts-test.mjs   (part of npm run test:radio)
//
// Everything here is local: a fake Supabase, a fake ElevenLabs and a fake R2. All data is demo data.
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

const SUPA = "https://demo-project.supabase.co";
const KEY = "sb_publishable_demo";
const cfg = { supabaseUrl: SUPA, supabaseKey: KEY };
const T1 = "11111111-1111-4111-8111-111111111111";
const T2 = "22222222-2222-4222-8222-222222222222";
const T3 = "33333333-3333-4333-8333-333333333333";
const S1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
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

function clock() {
  const item = (id, track, kind, s, e) => ({ id, kind, starts_ms: s, ends_ms: e, line: null, track: { id: track, song_id: S1, title: "Demo Porch Song", handle: "demo_artist", audio_key: "radio/x.mp3", duration_ms: e - s } });
  return {
    server_now_ms: NOW,
    on_air: true,
    channel: { id: "drift", name: "Drift", live: false },
    block: { name: "Late Night", ends_ms: NOW + 3600_000 },
    items: [
      item(1, T1, "song", NOW - 10_000, NOW + 170_000),
      item(2, T2, "host", NOW + 170_000, NOW + 175_000),
      item(3, T2, "song", NOW + 175_000, NOW + 355_000),
      item(4, T3, "song", NOW + 355_000, NOW + 535_000),
    ],
  };
}

function harness({ shareLyrics = true, hostsMay = true, maxChars, elevenFails = false } = {}) {
  const calls = { eleven: 0, elevenBodies: [], supa: [] };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith("https://api.elevenlabs.io/v1/text-to-dialogue")) {
      calls.eleven++;
      assert.ok(init.headers["xi-api-key"], "the key goes in the xi-api-key header");
      calls.elevenBodies.push(JSON.parse(init.body));
      if (elevenFails) return new Response(JSON.stringify({ detail: { message: "nope" } }), { status: 401 });
      return new Response(new Uint8Array(20_000).fill(0xff), { status: 200, headers: { "content-type": "audio/mpeg" } });
    }
    if (u.startsWith(SUPA)) {
      calls.supa.push(u);
      if (u.includes("/rpc/radio_channel_now")) return Response.json(clock());
      if (u.includes("/rest/v1/songs?")) return Response.json([{ genres: ["Bayou Soul"], share_lyrics: shareLyrics, hosts_may_use_lyrics: hostsMay }]);
      if (u.includes("/rest/v1/song_lyrics?")) return Response.json([{ lyrics: "[Verse]\nthe porch light and the cicadas\nyour cicadas cicadas" }]);
    }
    throw new Error(`unexpected fetch ${u}`);
  };
  const bucket = new FakeBucket();
  const env = {
    RADIO: bucket,
    ELEVENLABS_API_KEY: "demo_eleven_key_0123456789",
    HOSTS_ENABLED: "1",
    HOST_VOICE_A: "DemoVoiceAAAA1111",
    HOST_VOICE_B: "DemoVoiceBBBB2222",
    ...(maxChars !== undefined ? { HOSTS_MAX_CHARS_PER_DAY: String(maxChars) } : {}),
  };
  const waits = [];
  const ctx = { waitUntil: (p) => waits.push(p) };
  const run = async (q, e = env) => {
    const res = await routes.handleRadio(new Request(`https://onus.social/radio/host-break?${q}`), e, ctx, cfg);
    await Promise.all(waits.splice(0));
    return res;
  };
  return { run, env, bucket, calls, restore: () => (globalThis.fetch = realFetch) };
}

let passed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed++;
  } catch (e) {
    failures.push(`${name}: ${e?.stack ?? e}`);
  }
}
const q = (track, at) => `ch=drift&item=${track}&at=${at}`;

await test("host-break is a radio route", () => {
  assert.equal(routes.isRadioApi("/radio/host-break"), true);
});

await test("off: no key, no HOSTS_ENABLED, or no voices answers 204 and calls nobody", async () => {
  const h = harness();
  try {
    for (const off of [{ ELEVENLABS_API_KEY: undefined }, { HOSTS_ENABLED: "0" }, { HOST_VOICE_B: "" }, { RADIO: undefined }]) {
      const res = await h.run(q(T1, NOW - 10_000), { ...h.env, ...off });
      assert.equal(res.status, 204);
    }
    assert.equal(h.calls.eleven, 0);
    assert.equal(h.calls.supa.length, 0);
  } finally {
    h.restore();
  }
});

await test("refuses an item that is not the current or next song, and a wrong start time", async () => {
  const h = harness();
  try {
    assert.equal((await h.run(q(T3, NOW + 355_000))).status, 404, "third song is too far ahead");
    assert.equal((await h.run(q(T1, NOW - 9_000))).status, 404, "start time must match");
    assert.equal((await h.run(`ch=drift&item=not-a-uuid&at=${NOW}`)).status, 404);
    assert.equal((await h.run(q("44444444-4444-4444-8444-444444444444", NOW))).status, 404);
    assert.equal(h.calls.eleven, 0);
  } finally {
    h.restore();
  }
});

await test("makes the current break, stores it, warms the next song, then serves both from R2", async () => {
  const h = harness();
  try {
    const res = await h.run(q(T1, NOW - 10_000));
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "audio/mpeg");
    assert.match(res.headers.get("cache-control"), /max-age=86400/);
    assert.equal((await res.arrayBuffer()).byteLength, 20_000);
    assert.equal(h.calls.eleven, 2, "current plus the warmed next song");
    const keys = [...h.bucket.objects.keys()];
    assert.ok(keys.some((k) => k.startsWith(`hosts/drift/${T1}-`) && k.endsWith(".mp3")));
    assert.ok(keys.some((k) => k.startsWith(`hosts/drift/${T2}-`)));
    assert.ok(!keys.some((k) => k.startsWith("hosts/_lock/")), "lock released");
    const body = h.calls.elevenBodies[0];
    assert.equal(body.model_id, "eleven_v3");
    assert.deepEqual([...new Set(body.inputs.map((i) => i.voice_id))].sort(), ["DemoVoiceAAAA1111", "DemoVoiceBBBB2222"]);
    const text = body.inputs.map((i) => i.text).join(" ");
    assert.ok(text.length <= hosts.BREAK_MAX_CHARS);
    assert.match(text, /Demo Porch Song/);
    assert.match(text, /@demo artist/);
    // cache hit: no new ElevenLabs call
    const again = await h.run(q(T1, NOW - 10_000));
    assert.equal(again.status, 200);
    const next = await h.run(q(T2, NOW + 175_000));
    assert.equal(next.status, 200);
    assert.equal(h.calls.eleven, 2);
  } finally {
    h.restore();
  }
});

await test("lyrics are used only when share_lyrics and hosts_may_use_lyrics are both true", async () => {
  const allowed = harness();
  try {
    await allowed.run(q(T1, NOW - 10_000));
    assert.ok(allowed.calls.supa.some((u) => u.includes("song_lyrics")));
  } finally {
    allowed.restore();
  }
  for (const flags of [{ hostsMay: false }, { shareLyrics: false }]) {
    const denied = harness(flags);
    try {
      await denied.run(q(T1, NOW - 10_000));
      assert.ok(!denied.calls.supa.some((u) => u.includes("song_lyrics")));
      const said = denied.calls.elevenBodies[0].inputs.map((i) => i.text).join(" ");
      assert.doesNotMatch(said, /cicadas|porch light/);
    } finally {
      denied.restore();
    }
  }
});

await test("daily character cap: over it, 204 and no ElevenLabs call", async () => {
  const h = harness({ maxChars: 50 });
  try {
    const res = await h.run(q(T1, NOW - 10_000));
    assert.equal(res.status, 204);
    assert.equal(h.calls.eleven, 0);
  } finally {
    h.restore();
  }
});

await test("a fresh lock on the channel means 204 (one break in flight per channel)", async () => {
  const h = harness();
  try {
    await h.bucket.put("hosts/_lock/drift.json", new TextEncoder().encode(JSON.stringify({ at: Date.now() })));
    const res = await h.run(q(T1, NOW - 10_000));
    assert.equal(res.status, 204);
    assert.equal(h.calls.eleven, 0);
  } finally {
    h.restore();
  }
});

await test("an ElevenLabs error never breaks the radio: 204, nothing stored", async () => {
  const h = harness({ elevenFails: true });
  try {
    const res = await h.run(q(T1, NOW - 10_000));
    assert.equal(res.status, 204);
    assert.ok(![...h.bucket.objects.keys()].some((k) => k.endsWith(".mp3")));
  } finally {
    h.restore();
  }
});

await test("/radio/status reports hosts { enabled, chars_today } and never the key", async () => {
  const h = harness();
  try {
    await h.run(q(T1, NOW - 10_000));
    const res = await routes.handleRadio(new Request("https://onus.social/radio/status"), h.env, { waitUntil() {} }, cfg);
    const text = await res.text();
    const j = JSON.parse(text);
    assert.equal(j.hosts.enabled, true);
    assert.ok(j.hosts.chars_today > 0);
    assert.doesNotMatch(text, /demo_eleven_key/);
    const off = await routes.handleRadio(new Request("https://onus.social/radio/status"), { RADIO: h.bucket }, { waitUntil() {} }, cfg);
    assert.equal((await off.json()).hosts.enabled, false);
  } finally {
    h.restore();
  }
});

await test("script: capped, clean, no links or brackets from a title", () => {
  const turns = hosts.writeBreak({ title: "[Verse] https://x.example <b>Loud</b> Title", handle: "demo", genres: ["Swamp Pop"], channel: "Drift", show: null, hour: 2, lyricWord: null }, "Vesper", "Rook");
  const text = turns.map((t) => t.text).join(" ");
  assert.ok(text.length <= hosts.BREAK_MAX_CHARS);
  assert.doesNotMatch(text, /https?:|<|\[/);
  assert.equal(hosts.lyricImageWord("[Chorus]\nthe porch the porch", 3), "porch");
  assert.equal(hosts.lyricImageWord(null, 1), null);
});

console.log(`host break checks: ${passed} passed, ${failures.length} failed`);
if (failures.length) {
  for (const f of failures) console.error(`\nFAIL ${f}`);
  process.exit(1);
}
