// Late Night Radio worker checks: file sniffing and length, the upload route (with a fake Supabase and
// a fake R2 bucket), Range requests on the audio route, removal, and the station with no R2 binding.
//
//   npm run test:radio
//
// Everything here is local: no network, no real bucket. All data is labeled demo data.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdirSync, existsSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { build } from "rolldown";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = join(root, "node_modules", ".cache", "radio-test");
mkdirSync(tmp, { recursive: true });
const SUPA = "https://demo-project.supabase.co";
const KEY = "sb_publishable_demo";
const SECRET = "demo-secret-demo-secret-demo-secret-0123";

async function bundle(input, name, define = {}) {
  const file = join(tmp, `${name}-${Date.now()}.mjs`);
  await build({ input: join(root, input), platform: "node", logLevel: "warn", transform: { define }, output: { file, format: "esm" } });
  return import(pathToFileURL(file).href);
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

/* ------------------------------------------------------------------ fixtures */

/** An MPEG-1 layer III, 128 kbps, 44.1 kHz stereo file of `frames` frames; `xing` adds an Info header with the count. */
function mp3({ frames, xing = true, id3 = true, junk = 0 }) {
  const frameLen = (pad) => Math.floor((144 * 128000) / 44100) + pad; // 417 or 418
  const parts = [];
  if (id3) {
    const tag = new Uint8Array(10 + 100);
    tag.set([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 100]);
    parts.push(tag);
  }
  if (junk) parts.push(new Uint8Array(junk));
  for (let i = 0; i < frames; i++) {
    const pad = i % 3 === 0 ? 0 : 1;
    const f = new Uint8Array(frameLen(pad));
    f.set([0xff, 0xfb, 0x90 | (pad << 1), 0x00]);
    if (i === 0 && xing) {
      f.set([0x49, 0x6e, 0x66, 0x6f], 4 + 32); // "Info"
      f.set([0, 0, 0, 1], 4 + 32 + 4);
      const n = frames;
      f.set([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255], 4 + 32 + 8);
    }
    parts.push(f);
  }
  return concat(parts);
}

function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
function box(type, ...children) {
  const body = concat(children);
  const out = new Uint8Array(8 + body.length);
  new DataView(out.buffer).setUint32(0, out.length);
  out.set([...type].map((c) => c.charCodeAt(0)), 4);
  out.set(body, 8);
  return out;
}
function bytes(...xs) {
  return new Uint8Array(xs.flat());
}
const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const str = (s) => [...s].map((c) => c.charCodeAt(0));
/** An M4A: ftyp, moov with mvhd (timescale 1000) and one track with the given handler, then mdat padding. */
function m4a({ ms, handler = "soun", brand = "M4A ", pad = 20000 }) {
  const ftyp = box("ftyp", bytes(str(brand), u32(0), str("isom")));
  const mvhd = box("mvhd", bytes([0, 0, 0, 0], u32(0), u32(0), u32(1000), u32(ms), new Array(80).fill(0)));
  const hdlr = box("hdlr", bytes(u32(0), u32(0), str(handler), new Array(12).fill(0)));
  const moov = box("moov", mvhd, box("trak", box("mdia", hdlr)));
  return concat([ftyp, moov, box("mdat", new Uint8Array(pad))]);
}

/** A RIFF/WAVE file: fmt chunk (PCM unless `format` says otherwise), an optional LIST chunk, then `ms` of silent data. */
function wav({ ms, rate = 8000, channels = 1, bits = 8, format = 1, list = true, dataSize }) {
  const le16 = (n) => [n & 255, (n >>> 8) & 255];
  const le32 = (n) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
  const align = (channels * bits) / 8;
  const byteRate = rate * align;
  const n = Math.round((ms * byteRate) / 1000);
  const fmt = bytes(str("fmt "), le32(16), le16(format), le16(channels), le32(rate), le32(byteRate), le16(align), le16(bits));
  const info = list ? bytes(str("LIST"), le32(5), str("INFOx"), [0]) : new Uint8Array(0); // odd size: one pad byte
  const data = concat([bytes(str("data"), le32(dataSize ?? n)), new Uint8Array(n)]);
  const body = concat([bytes(str("WAVE")), fmt, info, data]);
  return concat([bytes(str("RIFF"), le32(body.length)), body]);
}

const audio = await bundle("src/radio/audio.ts", "audio");
const routes = await bundle("src/radio/routes.ts", "routes");
const workerMod = await bundle("src/og/worker.ts", "worker", { __SUPABASE_URL__: JSON.stringify(SUPA), __SUPABASE_KEY__: JSON.stringify(KEY) });
const worker = workerMod.default;

/* ------------------------------------------------------------------ sniffing */

await test("sniff: mp3 with ID3 and an Info frame count is exact", () => {
  const f = mp3({ frames: 2297 }); // 2297 * 1152 / 44100 = 60.003 s
  const info = audio.sniffAudio(f);
  assert.equal(info.type, "audio/mpeg");
  assert.equal(info.ext, "mp3");
  assert.equal(info.exact, true);
  assert.equal(info.durationMs, Math.round((2297 * 1152 * 1000) / 44100));
});
await test("sniff: constant-bitrate mp3 without a frame count is an estimate", () => {
  const f = mp3({ frames: 2297, xing: false, id3: false });
  const info = audio.sniffAudio(f);
  assert.equal(info.exact, false);
  assert.ok(Math.abs(info.durationMs - 60003) < 300, String(info.durationMs));
  assert.equal(audio.settleDuration(info, 60500), 60500, "browser measure near the estimate wins");
  assert.equal(audio.settleDuration(info, 200000), null, "browser measure far from the estimate is refused");
  assert.equal(audio.settleDuration({ ...info, durationMs: null }, 61000), 61000);
});
await test("sniff: m4a reads its length from mvhd; video and unknown brands are refused", () => {
  const info = audio.sniffAudio(m4a({ ms: 95000 }));
  assert.deepEqual([info.type, info.ext, info.durationMs, info.exact], ["audio/mp4", "m4a", 95000, true]);
  assert.equal(audio.sniffAudio(m4a({ ms: 95000, handler: "vide" })), null);
  assert.equal(audio.sniffAudio(m4a({ ms: 95000, brand: "qt  " })), null);
  assert.equal(audio.settleDuration(info, 1), 95000, "the file's own length beats the browser's");
});
await test("sniff: wav (PCM, float, extensible) reads its length from the data chunk; other wavs are refused", () => {
  const info = audio.sniffAudio(wav({ ms: 61000 }));
  assert.equal(info.type, "audio/wav");
  assert.equal(info.ext, "wav");
  assert.equal(info.exact, true);
  assert.equal(info.durationMs, 61000);
  assert.equal(audio.sniffAudio(wav({ ms: 2000, rate: 48000, channels: 2, bits: 16, list: false })).durationMs, 2000);
  assert.equal(audio.sniffAudio(wav({ ms: 2000, rate: 44100, channels: 2, bits: 32, format: 3 })).durationMs, 2000);
  assert.equal(audio.sniffAudio(wav({ ms: 2000, format: 0xfffe })).type, "audio/wav");
  // a streamed wav with no data size counts the bytes that are there
  assert.equal(audio.sniffAudio(wav({ ms: 5000, dataSize: 0xffffffff })).durationMs, 5000);
  assert.equal(audio.sniffAudio(wav({ ms: 5000, format: 2 })), null, "ADPCM is not taken");
  assert.equal(audio.sniffAudio(wav({ ms: 5000, bits: 12 })), null);
  const broken = wav({ ms: 5000 });
  broken.set(str("WAVX"), 8);
  assert.equal(audio.sniffAudio(broken), null);
  assert.equal(audio.maxBytesFor("audio/wav"), 64 * 1024 * 1024);
  assert.equal(audio.maxBytesFor("audio/mpeg"), 20 * 1024 * 1024);
});
await test("sniff: other files are refused whatever they are called", () => {
  const png = new Uint8Array(20000);
  png.set([137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(audio.sniffAudio(png), null);
  assert.equal(audio.sniffAudio(new TextEncoder().encode("ID3 not really".repeat(2000))), null);
  const lone = new Uint8Array(20000);
  lone.set([0xff, 0xfb, 0x90, 0x00]); // one frame header followed by zeros is not enough
  assert.equal(audio.sniffAudio(lone), null);
});
await test("parseRange", () => {
  assert.equal(routes.parseRange(null), null);
  assert.deepEqual(routes.parseRange("bytes=0-99"), { start: 0, end: 99 });
  assert.deepEqual(routes.parseRange("bytes=100-"), { start: 100 });
  assert.deepEqual(routes.parseRange("bytes=-500"), { suffix: 500 });
  assert.equal(routes.parseRange("bytes=9-3"), "bad");
  assert.equal(routes.parseRange("bytes=-"), "bad");
  assert.equal(routes.parseRange("bytes=0-1,5-9"), null, "multiple ranges get the whole file");
  assert.equal(routes.parseRange("items=0-1"), null);
});

/* ------------------------------------------------------------------ harness */

class FakeBucket {
  constructor() {
    this.objects = new Map();
    this.ops = [];
  }
  async put(key, value, options) {
    this.ops.push(["put", key]);
    const data = new Uint8Array(value);
    this.objects.set(key, { data, contentType: options?.httpMetadata?.contentType, custom: options?.customMetadata });
  }
  meta(key, o) {
    return { key, size: o.data.length, httpEtag: `"etag-${key.slice(6, 14)}"`, httpMetadata: { contentType: o.contentType } };
  }
  async head(key) {
    const o = this.objects.get(key);
    return o ? this.meta(key, o) : null;
  }
  async get(key, options) {
    this.ops.push(["get", key, options?.range ?? null]);
    const o = this.objects.get(key);
    if (!o) return null;
    let slice = o.data;
    const r = options?.range;
    if (r) {
      if ("suffix" in r) slice = o.data.slice(Math.max(0, o.data.length - r.suffix));
      else {
        if (r.offset >= o.data.length) throw new RangeError("range not satisfiable");
        slice = o.data.slice(r.offset, r.length === undefined ? undefined : r.offset + r.length);
      }
    }
    return { ...this.meta(key, o), body: new Blob([slice]).stream() };
  }
  async delete(key) {
    this.ops.push(["delete", key]);
    this.objects.delete(key);
  }
}

const ME = "00000000-0000-4000-8000-000000000001";
const OTHER = "00000000-0000-4000-8000-000000000002";
const MY_SONG = "00000000-0000-4000-8000-000000000701";
const THEIR_SONG = "00000000-0000-4000-8000-000000000702";
const TOKEN = "demo.jwt.token-for-local-checks-only";

/** Fake Supabase: auth, songs, the radio RPCs (checking the ticket like the database does) and track status. */
function harness({ bucket = new FakeBucket(), secret = SECRET, allowance = 5, addFails = null, status = {}, supabaseDown = false, noSongFiles = false, tools = {}, oldSongs = false, suno = { verdict: "verified_suno" }, eleven = { is_detected: true }, sunoCheck = true } = {}) {
  const calls = [];
  const checks = [];
  const provenance = [];
  const added = [];
  const files = [];
  const store = new Map();
  globalThis.caches = { default: { match: async (k) => store.get(String(k))?.clone(), put: async (k, r) => void store.set(String(k), r) } };
  globalThis.fetch = async (input, init = {}) => {
    const u = new URL(String(input));
    const headers = new Headers(init.headers);
    calls.push({ path: u.pathname + u.search, auth: headers.get("authorization"), apikey: headers.get("apikey") });
    const ok = (data, s = 200) => new Response(JSON.stringify(data), { status: s, headers: { "content-type": "application/json" } });
    // the tools' own content credential checkers (demo answers, nothing leaves this machine)
    if (u.origin === "https://studio-api.prod.suno.com") {
      assert.equal(u.pathname, "/api/c2pa/detect/url");
      assert.equal(headers.get("authorization"), null, "no ONUS sign-in goes to Suno");
      checks.push({ tool: "suno", body: JSON.parse(init.body) });
      return suno === "down" ? new Response("busy", { status: 503 }) : ok(suno);
    }
    if (u.origin === "https://api.elevenlabs.io") {
      assert.equal(u.pathname, "/v1/content-provenance/watermark");
      const file = init.body.get("file");
      checks.push({ tool: "eleven", key: headers.get("xi-api-key"), size: file.size, type: file.type });
      return ok(eleven);
    }
    if (supabaseDown) return new Response("down", { status: 503 });
    assert.equal(headers.get("apikey"), KEY);
    if (u.pathname === "/auth/v1/user") return headers.get("authorization") === `Bearer ${TOKEN}` ? ok({ id: ME }) : ok({ msg: "bad jwt" }, 401);
    if (u.pathname === "/rest/v1/songs") {
      const id = u.searchParams.get("id").replace("eq.", "");
      const select = u.searchParams.get("select");
      if (oldSongs && select.includes("made_with")) return ok({ message: "column songs.made_with does not exist" }, 400);
      const rows = { [MY_SONG]: { id: MY_SONG, owner_id: ME }, [THEIR_SONG]: { id: THEIR_SONG, owner_id: OTHER } };
      const row = rows[id] ? { ...rows[id], ...(select.includes("made_with") ? { made_with: tools[id] ?? "suno" } : {}) } : null;
      return ok(row ? [row] : []);
    }
    if (u.pathname === "/rest/v1/radio_tracks") {
      // or=(r2_key.eq."K",car_r2_key.eq."K"): the original or its car copy
      const m = (u.searchParams.get("or") ?? "").match(/^\(r2_key\.eq\."([^"]+)",car_r2_key\.eq\."([^"]+)"\)$/);
      assert.ok(m && m[1] === m[2], `status lookup by either key: ${u.search}`);
      const key = m[1];
      assert.equal(headers.get("authorization"), null, "status lookups use the publishable key only");
      const s = status[key] ?? "active";
      return ok(s === "gone" || s === "hidden" ? [] : [{ status: s }]);
    }
    if (u.pathname === "/rest/v1/rpc/radio_upload_allowance") return ok(allowance);
    if (u.pathname === "/rest/v1/rpc/radio_add_track") {
      const a = JSON.parse(init.body);
      const expect = createHmac("sha256", secret)
        .update(["v1", ME, a.p_song, a.p_key, a.p_content_type, a.p_bytes, a.p_duration_ms, a.p_expires].join("|"))
        .digest("hex");
      if (a.p_ticket !== expect) return ok({ message: "This upload could not be checked. Try again" }, 400);
      if (addFails) return ok({ message: addFails }, 400);
      added.push(a);
      return ok({ id: "00000000-0000-4000-8000-000000009001", song_id: a.p_song, r2_key: a.p_key, duration_ms: a.p_duration_ms, status: "active" });
    }
    if (u.pathname.startsWith("/rest/v1/rpc/song_file_") && noSongFiles) return ok({ message: "Could not find the function" }, 404);
    if (u.pathname === "/rest/v1/rpc/song_file_allowance") return ok(allowance);
    if (u.pathname === "/rest/v1/rpc/song_file_add") {
      const a = JSON.parse(init.body);
      const expect = createHmac("sha256", secret)
        .update(
          ["v2", ME, a.p_song, a.p_key, a.p_content_type, a.p_bytes, a.p_duration_ms, a.p_car_key ?? "", a.p_car_bytes ?? "", a.p_explicit ? "1" : "0", a.p_on_radio ? "1" : "0", a.p_expires].join("|"),
        )
        .digest("hex");
      if (a.p_ticket !== expect) return ok({ message: "This upload could not be checked. Try again" }, 400);
      if (addFails) return ok({ message: addFails }, 400);
      files.push(a);
      return ok({ id: "00000000-0000-4000-8000-000000009101", song_id: a.p_song, r2_key: a.p_key, car_r2_key: a.p_car_key, status: "active" });
    }
    if (u.pathname === "/rest/v1/rpc/song_provenance_set") {
      const a = JSON.parse(init.body);
      const [exp, sig] = String(a.p_ticket).split(".");
      const expect = createHmac("sha256", secret).update(["p1", ME, a.p_song, a.p_status, a.p_source, exp].join("|")).digest("hex");
      if (sig !== expect) return ok({ message: "This check could not be verified" }, 400);
      provenance.push(a);
      return ok(null);
    }
    if (u.pathname === "/rest/v1/rpc/song_file_remove") {
      const a = JSON.parse(init.body);
      if (a.p_track === "00000000-0000-4000-8000-000000009101") return ok(["radio/" + "c".repeat(32) + ".m4a", "radio/" + "d".repeat(32) + ".mp3"]);
      if (a.p_track === "00000000-0000-4000-8000-000000009001") return ok(["radio/" + "a".repeat(32) + ".mp3"]);
      return ok({ message: "Only the person who added a song file can remove it" }, 400);
    }
    if (u.pathname === "/rest/v1/rpc/radio_remove_track") {
      const a = JSON.parse(init.body);
      return a.p_track === "00000000-0000-4000-8000-000000009001" ? ok("radio/" + "a".repeat(32) + ".mp3") : ok({ message: "Only the person who sent a song can take it off the radio" }, 400);
    }
    throw new Error(`unexpected fetch ${u}`);
  };
  const env = {
    RADIO: bucket,
    RADIO_UPLOAD_SECRET: secret,
    ...(sunoCheck ? { SUNO_C2PA_CHECK: "1" } : {}),
    ASSETS: {
      fetch: async (input) => {
        const u = new URL(typeof input === "string" ? input : input.url);
        if (u.pathname === "/" || u.pathname === "/index.html") return new Response("<!doctype html><title>ONUS</title>", { headers: { "content-type": "text/html" } });
        return new Response("nope", { status: 404 });
      },
    },
  };
  const waits = [];
  const ctx = { waitUntil: (p) => waits.push(p) };
  const run = async (path, init = {}) => {
    const res = await worker.fetch(new Request(`https://onus.example${path}`, init), env, ctx);
    await Promise.all(waits.splice(0));
    return res;
  };
  const send = (file, { song = MY_SONG, ms = 60000, rights = "1", token = TOKEN, type = "audio/mpeg" } = {}) =>
    run(`/radio/upload?song=${song}&duration_ms=${ms}&rights=${rights}`, {
      method: "POST",
      headers: { authorization: token ? `Bearer ${token}` : "", "content-type": type },
      body: file,
    });
  /** POST /radio/song-file with the original and (optionally) the car copy in one body. */
  const sendFile = (file, car, { song = MY_SONG, ms = 60000, rights = "1", explicit = "0", radio = "1", token = TOKEN, split } = {}) =>
    run(`/radio/song-file?song=${song}&duration_ms=${ms}&rights=${rights}&explicit=${explicit}&radio=${radio}&split=${split ?? file.length}`, {
      method: "POST",
      headers: { authorization: token ? `Bearer ${token}` : "", "content-type": "application/octet-stream" },
      body: car ? concat([file, car]) : file,
    });
  return { run, send, sendFile, calls, added, files, bucket, env, checks, provenance };
}

/* ------------------------------------------------------------------ upload */

await test("upload: an mp3 of your own song is stored under a random key and added with a valid ticket", async () => {
  const h = harness();
  const res = await h.send(mp3({ frames: 2297 }), { ms: 59000 });
  assert.equal(res.status, 201, await res.clone().text());
  const body = await res.json();
  assert.equal(body.duration_ms, Math.round((2297 * 1152 * 1000) / 44100), "the file's own length is stored, not the browser's");
  assert.equal(h.added.length, 1);
  const key = h.added[0].p_key;
  assert.match(key, /^radio\/[0-9a-f]{32}\.mp3$/);
  assert.ok(h.bucket.objects.has(key));
  assert.equal(h.bucket.objects.get(key).contentType, "audio/mpeg");
  assert.equal(h.added[0].p_rights, true);
  // the user's own token was used for the song check and the RPCs
  assert.ok(h.calls.filter((c) => c.path.startsWith("/rest/v1/")).every((c) => c.auth === `Bearer ${TOKEN}`));
  const again = await h.send(mp3({ frames: 2297 }));
  assert.notEqual(h.added[1].p_key, key, "every upload gets a new key");
  assert.equal(again.status, 201);
});
await test("upload: m4a is accepted whatever the browser called it", async () => {
  const h = harness();
  const res = await h.send(m4a({ ms: 125000 }), { type: "application/octet-stream", ms: 0 });
  assert.equal(res.status, 201, await res.clone().text());
  assert.match(h.added[0].p_key, /\.m4a$/);
  assert.equal(h.added[0].p_content_type, "audio/mp4");
  assert.equal(h.added[0].p_duration_ms, 125000);
});
await test("upload: refusals store nothing", async () => {
  const cases = [
    [{}, { token: null }, 401, /Sign in/],
    [{}, { token: "x".repeat(40) }, 401, /Sign in again/],
    [{}, { rights: "0" }, 400, /yours to share/],
    [{}, { song: "not-a-song" }, 400, /Pick one/],
    [{}, { song: THEIR_SONG }, 403, /your own ONUS songs/],
    [{}, { song: "00000000-0000-4000-8000-000000000799" }, 404, /not found/],
    [{ allowance: 0 }, {}, 429, /5 songs a day/],
  ];
  for (const [opts, sendOpts, status, re] of cases) {
    const h = harness(opts);
    const res = await h.send(mp3({ frames: 2297 }), sendOpts);
    assert.equal(res.status, status, JSON.stringify(sendOpts));
    assert.match((await res.json()).error, re);
    assert.equal(h.bucket.objects.size, 0);
  }
});
await test("upload: wrong type, too short, too long, too big", async () => {
  const png = new Uint8Array(30000);
  png.set([137, 80, 78, 71]);
  let h = harness();
  let res = await h.send(png, { type: "audio/mpeg" });
  assert.equal(res.status, 415);
  res = await h.send(mp3({ frames: 1000 })); // 26 s
  assert.equal(res.status, 422);
  assert.match((await res.json()).error, /at least 30 seconds/);
  res = await h.send(m4a({ ms: 601000 }));
  assert.equal(res.status, 422);
  assert.match((await res.json()).error, /up to 10 minutes/);
  res = await h.send(new Uint8Array(100));
  assert.equal(res.status, 400);
  const big = new Uint8Array(20 * 1024 * 1024 + 1);
  res = await h.send(big);
  assert.equal(res.status, 413);
  // no content-length (a stream): the cap still holds while reading
  const stream = new Blob([big]).stream();
  res = await h.run(`/radio/upload?song=${MY_SONG}&duration_ms=60000&rights=1`, { method: "POST", headers: { authorization: `Bearer ${TOKEN}` }, body: stream, duplex: "half" });
  assert.equal(res.status, 413);
  assert.equal(h.bucket.objects.size, 0);
  assert.equal(h.added.length, 0);
});
await test("upload: when the database refuses, the stored file is deleted and its words are passed on", async () => {
  const h = harness({ addFails: "This song is already on the radio" });
  const res = await h.send(mp3({ frames: 2297 }));
  assert.equal(res.status, 409);
  assert.equal((await res.json()).error, "This song is already on the radio.");
  assert.equal(h.bucket.objects.size, 0);
  assert.deepEqual(h.bucket.ops.map((o) => o[0]), ["put", "delete"]);
});
await test("upload: a worker secret that differs from the database's is refused", async () => {
  const h = harness();
  h.env.RADIO_UPLOAD_SECRET = "another-secret-another-secret-another-1";
  const res = await h.send(mp3({ frames: 2297 }));
  assert.equal(res.status, 409);
  assert.match((await res.json()).error, /could not be checked/);
  assert.equal(h.bucket.objects.size, 0);
});


/* ------------------------------------------------------------------ song files */

await test("song file: original plus car copy in one request; both stored; the ticket covers every flag", async () => {
  const h = harness();
  const orig = m4a({ ms: 125000 });
  const car = mp3({ frames: Math.round((125000 * 44100) / 1152 / 1000), xing: false, id3: false });
  const res = await h.sendFile(orig, car, { explicit: "1", radio: "0", ms: 0 });
  assert.equal(res.status, 201, await res.clone().text());
  const body = await res.json();
  assert.equal(body.car_copy, true);
  assert.equal(h.files.length, 1);
  const a = h.files[0];
  assert.match(a.p_key, /^radio\/[0-9a-f]{32}\.m4a$/);
  assert.match(a.p_car_key, /^radio\/[0-9a-f]{32}\.mp3$/);
  assert.notEqual(a.p_key.slice(6, 38), a.p_car_key.slice(6, 38));
  assert.equal(a.p_explicit, true);
  assert.equal(a.p_on_radio, false);
  assert.equal(a.p_bytes, orig.length);
  assert.equal(a.p_car_bytes, car.length);
  assert.deepEqual(h.bucket.objects.get(a.p_key).data, orig);
  assert.deepEqual(h.bucket.objects.get(a.p_car_key).data, car);
  assert.equal(h.bucket.objects.get(a.p_car_key).contentType, "audio/mpeg");
  // the car copy plays through the same audio route
  const play = await h.run(`/radio/audio/${a.p_car_key.slice(6)}`, { headers: { range: "bytes=0-9" } });
  assert.equal(play.status, 206);
  assert.equal(play.headers.get("content-type"), "audio/mpeg");
});
await test("song file: a small mp3 goes alone (no car copy)", async () => {
  const h = harness();
  const res = await h.sendFile(mp3({ frames: 2297 }), null);
  assert.equal(res.status, 201, await res.clone().text());
  assert.equal((await res.json()).car_copy, false);
  assert.equal(h.files[0].p_car_key, null);
  assert.equal(h.files[0].p_car_bytes, null);
  assert.equal(h.files[0].p_on_radio, true);
  assert.equal(h.bucket.objects.size, 1);
});
await test("song file: bad car copies and bad flags are refused and store nothing", async () => {
  const orig = m4a({ ms: 125000 });
  const png = new Uint8Array(30000);
  png.set([137, 80, 78, 71]);
  const cases = [
    [png, {}, 422, /smaller copy/],
    [m4a({ ms: 125000 }), {}, 422, /smaller copy/],
    [mp3({ frames: 2297, xing: false }), {}, 422, /same length/],
    [null, { explicit: "maybe" }, 400, /explicit/],
    [null, { radio: "" }, 400, /radio/],
    [null, { rights: "0" }, 400, /yours to share/],
    [null, { split: "abc" }, 400, /put together/],
    [null, { split: String(orig.length + 10) }, 400, /cut short/],
    [null, { song: THEIR_SONG }, 403, /your own ONUS songs/],
  ];
  for (const [car, opts, status, re] of cases) {
    const h = harness();
    const res = await h.sendFile(orig, car, opts);
    assert.equal(res.status, status, JSON.stringify(opts));
    assert.match((await res.json()).error, re);
    assert.equal(h.bucket.objects.size, 0);
    assert.equal(h.files.length, 0);
  }
  const h = harness({ allowance: 0 });
  const res = await h.sendFile(orig, null);
  assert.equal(res.status, 429);
  assert.match((await res.json()).error, /20 song files a day/);
});
await test("song file: a wav goes with its car copy; stored as .wav, played as audio/wav", async () => {
  const h = harness();
  const orig = wav({ ms: 125000 });
  const car = mp3({ frames: Math.round((125000 * 44100) / 1152 / 1000), xing: false, id3: false });
  const res = await h.sendFile(orig, car, { radio: "1" });
  assert.equal(res.status, 201, await res.clone().text());
  assert.equal((await res.json()).duration_ms, 125000);
  const a = h.files[0];
  assert.match(a.p_key, /^radio\/[0-9a-f]{32}\.wav$/);
  assert.equal(a.p_content_type, "audio/wav");
  assert.match(a.p_car_key, /^radio\/[0-9a-f]{32}\.mp3$/);
  assert.equal(h.bucket.objects.get(a.p_key).contentType, "audio/wav");
  const play = await h.run(`/radio/audio/${a.p_key.slice(6)}`, { headers: { range: "bytes=0-11" } });
  assert.equal(play.status, 206);
  assert.equal(play.headers.get("content-type"), "audio/wav");
});
await test("song file: a wav without its car copy, and files over their size limit, are refused", async () => {
  let h = harness();
  let res = await h.sendFile(wav({ ms: 125000 }), null);
  assert.equal(res.status, 422);
  assert.match((await res.json()).error, /wav file needs the smaller copy/i);
  assert.equal(h.bucket.objects.size, 0);
  // an mp3 over 20 MB is refused even though a wav may be bigger
  h = harness();
  res = await h.sendFile(mp3({ frames: 50300, xing: true }), null);
  assert.equal(res.status, 413);
  assert.match((await res.json()).error, /mp3 or m4a up to 20 MB, or a wav up to 64 MB/);
  assert.equal(h.bucket.objects.size, 0);
  // a split past 64 MB is refused before anything is read
  h = harness();
  res = await h.sendFile(wav({ ms: 40000 }), null, { split: String(64 * 1024 * 1024 + 1) });
  assert.equal(res.status, 413);
});
await test("song file: a declared length is read into one buffer, and a body longer than it is refused", async () => {
  const orig = wav({ ms: 125000 });
  const car = mp3({ frames: Math.round((125000 * 44100) / 1152 / 1000), xing: false, id3: false });
  const body = concat([orig, car]);
  const q = `/radio/song-file?song=${MY_SONG}&duration_ms=0&rights=1&explicit=0&radio=0&split=${orig.length}`;
  let h = harness();
  let res = await h.run(q, { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-length": String(body.length) }, body });
  assert.equal(res.status, 201, await res.clone().text());
  h = harness();
  res = await h.run(q, { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-length": String(body.length - 100) }, body, duplex: "half" });
  assert.notEqual(res.status, 201, "more bytes than declared must not be stored");
  assert.equal(h.bucket.objects.size, 0);
});
await test("radio upload (older route): a wav is pointed to the song page", async () => {
  const h = harness();
  const res = await h.send(wav({ ms: 61000 }), { ms: 61000, type: "audio/wav" });
  assert.equal(res.status, 415);
  assert.match((await res.json()).error, /To add a WAV/);
  assert.equal(h.bucket.objects.size, 0);
});
await test("song file: when the database refuses, both stored files are deleted", async () => {
  const h = harness({ addFails: "This song already has a file. Remove it first to add a new one" });
  const car = mp3({ frames: Math.round((125000 * 44100) / 1152 / 1000), xing: false });
  const res = await h.sendFile(m4a({ ms: 125000 }), car);
  assert.equal(res.status, 409);
  assert.match((await res.json()).error, /already has a file/);
  assert.equal(h.bucket.objects.size, 0);
  assert.deepEqual(h.bucket.ops.map((o) => o[0]), ["put", "put", "delete", "delete"]);
});
await test("song file: remove deletes the original and the car copy", async () => {
  const bucket = new FakeBucket();
  const k1 = "radio/" + "c".repeat(32) + ".m4a";
  const k2 = "radio/" + "d".repeat(32) + ".mp3";
  bucket.objects.set(k1, { data: new Uint8Array(10), contentType: "audio/mp4" });
  bucket.objects.set(k2, { data: new Uint8Array(10), contentType: "audio/mpeg" });
  const h = harness({ bucket });
  const res = await h.run("/radio/remove", { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" }, body: JSON.stringify({ track_id: "00000000-0000-4000-8000-000000009101" }) });
  assert.equal(res.status, 200);
  assert.equal(bucket.objects.size, 0);
});
await test("remove: before the song files migration, the radio's own remove is used", async () => {
  const bucket = new FakeBucket();
  const key = "radio/" + "a".repeat(32) + ".mp3";
  bucket.objects.set(key, { data: new Uint8Array(10), contentType: "audio/mpeg" });
  const h = harness({ bucket, noSongFiles: true });
  const res = await h.run("/radio/remove", { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" }, body: JSON.stringify({ track_id: "00000000-0000-4000-8000-000000009001" }) });
  assert.equal(res.status, 200);
  assert.equal(bucket.objects.has(key), false);
  assert.ok(h.calls.some((c) => c.path === "/rest/v1/rpc/radio_remove_track"));
});

/* ------------------------------------------------------------------ audio */

async function stored() {
  const h = harness();
  const file = mp3({ frames: 2297 });
  await h.send(file);
  const key = h.added[0].p_key;
  return { h, file, key, path: `/radio/audio/${key.slice(6)}` };
}

await test("audio: whole file, long cache, right type", async () => {
  const { h, file, path } = await stored();
  const res = await h.run(path);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "audio/mpeg");
  assert.equal(res.headers.get("accept-ranges"), "bytes");
  assert.equal(res.headers.get("content-length"), String(file.length));
  assert.match(res.headers.get("cache-control"), /max-age=31536000/);
  assert.deepEqual(new Uint8Array(await res.arrayBuffer()), file);
});
await test("audio: ranges (start-end, open, suffix), 416 and HEAD", async () => {
  const { h, file, path } = await stored();
  let res = await h.run(path, { headers: { range: "bytes=100-199" } });
  assert.equal(res.status, 206);
  assert.equal(res.headers.get("content-range"), `bytes 100-199/${file.length}`);
  assert.equal(res.headers.get("content-length"), "100");
  assert.deepEqual(new Uint8Array(await res.arrayBuffer()), file.slice(100, 200));
  res = await h.run(path, { headers: { range: `bytes=${file.length - 10}-` } });
  assert.equal(res.status, 206);
  assert.equal(res.headers.get("content-range"), `bytes ${file.length - 10}-${file.length - 1}/${file.length}`);
  assert.equal((await res.arrayBuffer()).byteLength, 10);
  res = await h.run(path, { headers: { range: "bytes=-50" } });
  assert.equal(res.status, 206);
  assert.deepEqual(new Uint8Array(await res.arrayBuffer()), file.slice(-50));
  res = await h.run(path, { headers: { range: `bytes=0-${file.length + 5000}` } });
  assert.equal(res.status, 206, "an end past the file is clamped");
  assert.equal(res.headers.get("content-range"), `bytes 0-${file.length - 1}/${file.length}`);
  res = await h.run(path, { headers: { range: `bytes=${file.length + 1}-` } });
  assert.equal(res.status, 416);
  assert.equal(res.headers.get("content-range"), `bytes */${file.length}`);
  res = await h.run(path, { headers: { range: "bytes=9-3" } });
  assert.equal(res.status, 416);
  res = await h.run(path, { method: "HEAD" });
  assert.equal(res.status, 200);
  assert.equal(res.body, null);
  assert.equal(res.headers.get("content-length"), String(file.length));
  const etag = res.headers.get("etag");
  res = await h.run(path, { headers: { "if-none-match": etag } });
  assert.equal(res.status, 304);
});
await test("audio: hidden, removed or unknown tracks are not served; bad keys are 404", async () => {
  const { h, path, key } = await stored();
  for (const s of ["hidden", "gone"]) {
    const h2 = harness({ bucket: h.bucket, status: { [key]: s } });
    const res = await h2.run(path);
    assert.equal(res.status, 404, s);
  }
  for (const p of ["/radio/audio/../../secret", "/radio/audio/ABC.mp3", `/radio/audio/${"a".repeat(32)}.wav`]) {
    const res = await h.run(p);
    assert.equal(res.status, 404, p);
  }
  const res = await h.run(`/radio/audio/${"b".repeat(32)}.mp3`);
  assert.equal(res.status, 404, "missing object");
});
await test("audio: the playable check is cached at the edge", async () => {
  const { h, path } = await stored();
  await h.run(path, { headers: { range: "bytes=0-9" } });
  const before = h.calls.filter((c) => c.path.startsWith("/rest/v1/radio_tracks")).length;
  await h.run(path, { headers: { range: "bytes=10-19" } });
  await h.run(path, { headers: { range: "bytes=20-29" } });
  assert.equal(h.calls.filter((c) => c.path.startsWith("/rest/v1/radio_tracks")).length, before);
});

/* ------------------------------------------------------------------ remove, status, off air */

await test("remove: the uploader's removal deletes the file; others are refused", async () => {
  const bucket = new FakeBucket();
  const key = "radio/" + "a".repeat(32) + ".mp3";
  bucket.objects.set(key, { data: new Uint8Array(10), contentType: "audio/mpeg" });
  const h = harness({ bucket });
  let res = await h.run("/radio/remove", { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" }, body: JSON.stringify({ track_id: "00000000-0000-4000-8000-000000009001" }) });
  assert.equal(res.status, 200);
  assert.equal(bucket.objects.has(key), false);
  res = await h.run("/radio/remove", { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" }, body: JSON.stringify({ track_id: "00000000-0000-4000-8000-000000009002" }) });
  assert.equal(res.status, 403);
  res = await h.run("/radio/remove", { method: "POST", body: "{}" });
  assert.equal(res.status, 400);
});
await test("no RADIO binding: radio routes answer 503, the rest of the site is untouched", async () => {
  const h = harness();
  delete h.env.RADIO;
  for (const [path, init] of [
    ["/radio/status", {}],
    [`/radio/audio/${"a".repeat(32)}.mp3`, {}],
    ["/radio/upload?song=" + MY_SONG, { method: "POST", body: "x" }],
    ["/radio/remove", { method: "POST", body: "{}" }],
    ["/radio/song-file?song=" + MY_SONG, { method: "POST", body: "x" }],
  ]) {
    const res = await h.run(path, init);
    assert.equal(res.status, 503, path);
    const body = await res.json();
    assert.match(body.error, /off the air/);
  }
  const status = await (await h.run("/radio/status")).json();
  assert.equal(status.on, false);
  // the page itself still loads (app shell), and nothing called Supabase
  const page = await h.run("/radio");
  assert.equal(page.status, 200);
  assert.match(await page.text(), /<title>ONUS<\/title>/);
  const sub = await h.run("/radio/anything-else");
  assert.equal(sub.status, 200);
  assert.equal(h.calls.length, 0);
});
await test("status: on with uploads; uploads off without the secret", async () => {
  const HOSTS_OFF = { chars_today: 0, max_chars_per_day: 3400, live_voices: false, enabled: false, second_host: false, on_air: { a: null, b: null }, recorded: { a: null, b: null } };
  const h = harness();
  let body = await (await h.run("/radio/status")).json();
  assert.deepEqual(body, { on: true, uploads: true, hosts: HOSTS_OFF });
  delete h.env.RADIO_UPLOAD_SECRET;
  body = await (await h.run("/radio/status")).json();
  assert.deepEqual(body, { on: true, uploads: false, hosts: HOSTS_OFF });
  const res = await h.send(mp3({ frames: 2297 }));
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /not switched on/);
});
await test("wrong methods", async () => {
  const h = harness();
  assert.equal((await h.run("/radio/upload")).status, 405);
  assert.equal((await h.run("/radio/status", { method: "POST" })).status, 405);
  assert.equal((await h.run(`/radio/audio/${"a".repeat(32)}.mp3`, { method: "DELETE" })).status, 405);
});
await test("dist/_routes.json (when built) runs the worker for /radio/*", async () => {
  const f = join(root, "dist/_routes.json");
  if (!existsSync(f)) return;
  const r = JSON.parse(readFileSync(f, "utf8"));
  assert.ok(r.include.includes("/radio/*"));
});

await test("radio upload: a wav is refused with a pointer to the mp3 download", async () => {
  const h = harness();
  const res = await h.send(wav({ ms: 61000 }), { ms: 61000, type: "audio/wav" });
  assert.equal(res.status, 415);
  assert.match((await res.json()).error, /choose the MP3 Audio download/);
  assert.equal(h.bucket.objects.size, 0);
});
await test("upload: a declared length is read into one buffer, and a body longer than it is refused", async () => {
  const f = mp3({ frames: 2297 });
  const q = `/radio/upload?song=${MY_SONG}&duration_ms=59000&rights=1`;
  let h = harness();
  let res = await h.run(q, { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-length": String(f.length) }, body: f });
  assert.equal(res.status, 201, await res.clone().text());
  h = harness();
  res = await h.run(q, { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-length": String(f.length - 100) }, body: f });
  assert.notEqual(res.status, 201);
  assert.equal(h.bucket.objects.size, 0);
});

/* ------------------------------------------------------------------ tools and content credentials */

await test("song file: Suno's check is off until SUNO_C2PA_CHECK is 1, and nothing is sent to Suno", async () => {
  const h = harness({ sunoCheck: false });
  const res = await h.sendFile(mp3({ frames: 2297 }), null);
  assert.equal(res.status, 201, await res.clone().text());
  const body = await res.json();
  assert.equal(body.tool, "suno");
  assert.equal(body.checking, false);
  assert.equal(h.checks.length, 0);
  assert.equal(h.provenance.length, 0);
});
await test("song file: a Suno song's file is checked by Suno's public detector by its link, and the answer is signed", async () => {
  const h = harness();
  const res = await h.sendFile(mp3({ frames: 2297 }), null);
  assert.equal(res.status, 201, await res.clone().text());
  const body = await res.json();
  assert.equal(body.tool, "suno");
  assert.equal(body.checking, true);
  assert.match(body.rights_note, /Suno/);
  assert.equal(h.checks.length, 1);
  assert.equal(h.checks[0].body.url, `https://onus.example/radio/audio/${h.files[0].p_key.slice(6)}`);
  assert.deepEqual(h.provenance.map((p) => [p.p_song, p.p_status, p.p_source]), [[MY_SONG, "verified", "suno_c2pa"]]);
});
await test("song file: Suno's other verdicts, and a detector that is down, still keep the upload", async () => {
  for (const [suno, want] of [[{ verdict: "no_suno_provenance" }, "no_record"], [{ verdict: "inconclusive" }, "unclear"], [{ verdict: "new_word" }, "unclear"], ["down", "error"]]) {
    const h = harness({ suno });
    const res = await h.sendFile(mp3({ frames: 2297 }), null);
    assert.equal(res.status, 201);
    assert.equal(h.provenance[0]?.p_status, want);
  }
});
await test("song file: a Treblo song takes a file, with Treblo's words and no Suno check", async () => {
  const h = harness({ tools: { [MY_SONG]: "treblo" } });
  const res = await h.sendFile(mp3({ frames: 2297 }), null);
  assert.equal(res.status, 201, await res.clone().text());
  const body = await res.json();
  assert.equal(body.tool, "treblo");
  assert.equal(body.checking, false);
  assert.doesNotMatch(body.rights_note, /Suno/);
  assert.equal(h.checks.length, 0);
  assert.equal(h.provenance.length, 0);
  const bad = await harness({ tools: { [MY_SONG]: "treblo" } }).sendFile(new Uint8Array(20000).fill(7), null);
  assert.equal(bad.status, 415);
  assert.match((await bad.json()).error, /downloaded from Treblo/);
});
await test("song file: a Udio song is refused in plain words and nothing is stored", async () => {
  const h = harness({ tools: { [MY_SONG]: "udio" } });
  const res = await h.sendFile(mp3({ frames: 2297 }), null);
  assert.equal(res.status, 409);
  assert.match((await res.json()).error, /Udio songs are links on ONUS/);
  assert.equal(h.bucket.objects.size, 0);
  assert.equal(h.files.length, 0);
});
await test("song file: Eleven Music is checked only once the owner adds an ElevenLabs key", async () => {
  let h = harness({ tools: { [MY_SONG]: "eleven_music" } });
  let res = await h.sendFile(mp3({ frames: 2297 }), null);
  assert.equal(res.status, 201);
  assert.equal((await res.json()).checking, false);
  assert.equal(h.checks.length, 0);
  h = harness({ tools: { [MY_SONG]: "eleven_music" } });
  h.env.ELEVENLABS_PROVENANCE_KEY = "demo-eleven-key";
  res = await h.sendFile(mp3({ frames: 2297 }), null);
  assert.equal(res.status, 201);
  assert.equal(h.checks[0].key, "demo-eleven-key");
  assert.equal(h.checks[0].type, "audio/mpeg");
  assert.deepEqual(h.provenance.map((p) => [p.p_status, p.p_source]), [["verified", "eleven_watermark"]]);
});
await test("song file: before the multi-tool columns exist, every song is a Suno song", async () => {
  const h = harness({ oldSongs: true });
  const res = await h.sendFile(mp3({ frames: 2297 }), null);
  assert.equal(res.status, 201, await res.clone().text());
  assert.equal((await res.json()).tool, "suno");
});
console.log(`radio worker checks: ${passed} passed, ${failures.length} failed`);
if (failures.length) {
  for (const f of failures) console.error(`\nFAIL ${f}`);
  process.exit(1);
}
