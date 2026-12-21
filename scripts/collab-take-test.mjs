// Collab room take files in the worker: POST /collab/take (with a fake Supabase and a fake R2 bucket),
// POST /collab/take-remove, and who may hear GET /collab/audio/<key>.
//
//   node scripts/collab-take-test.mjs        (also run by npm run test:radio)
//
// Everything here is local: no network, no real bucket. All data is labeled demo data.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { build } from "rolldown";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = join(root, "node_modules", ".cache", "collab-take-test");
mkdirSync(tmp, { recursive: true });
const SUPA = "https://demo-project.supabase.co";
const KEY = "sb_publishable_demo";
const SECRET = "demo-secret-demo-secret-demo-secret-0123";
const ME = "00000000-0000-4000-8000-000000000001";
const OWNER = "00000000-0000-4000-8000-000000000002";
const ROOM = "00000000-0000-4000-8000-000000000901";
const CLOSED_ROOM = "00000000-0000-4000-8000-000000000902";
const TAKE = "00000000-0000-4000-8000-000000000951";
const LINK_TAKE = "00000000-0000-4000-8000-000000000952";
const TOKEN = "demo.jwt.token-for-local-checks-only";
const OWNER_TOKEN = "demo.jwt.owner-token-for-local-checks";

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

/* ------------------------------------------------------------------ demo audio */

function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
/** MPEG-1 layer III, 128 kbps, 44.1 kHz, with an Info frame count. */
function mp3(frames) {
  const parts = [];
  for (let i = 0; i < frames; i++) {
    const pad = i % 3 === 0 ? 0 : 1;
    const f = new Uint8Array(417 + pad);
    f.set([0xff, 0xfb, 0x90 | (pad << 1), 0x00]);
    if (i === 0) {
      f.set([0x49, 0x6e, 0x66, 0x6f], 36);
      f.set([0, 0, 0, 1], 40);
      f.set([(frames >>> 24) & 255, (frames >>> 16) & 255, (frames >>> 8) & 255, frames & 255], 44);
    }
    parts.push(f);
  }
  return concat(parts);
}
const msOf = (frames) => Math.round((frames * 1152 * 1000) / 44100);

class FakeBucket {
  constructor() {
    this.objects = new Map();
    this.ops = [];
  }
  async put(key, value, options) {
    this.ops.push(["put", key]);
    this.objects.set(key, { data: new Uint8Array(value), contentType: options?.httpMetadata?.contentType, custom: options?.customMetadata });
  }
  meta(key, o) {
    return { key, size: o.data.length, httpEtag: `"etag-${key.slice(7, 15)}"`, httpMetadata: { contentType: o.contentType } };
  }
  async head(key) {
    const o = this.objects.get(key);
    return o ? this.meta(key, o) : null;
  }
  async get(key, options) {
    this.ops.push(["get", key]);
    const o = this.objects.get(key);
    if (!o) return null;
    let slice = o.data;
    const r = options?.range;
    if (r && !("suffix" in r)) slice = o.data.slice(r.offset, r.length === undefined ? undefined : r.offset + r.length);
    return { ...this.meta(key, o), body: new Blob([slice]).stream() };
  }
  async delete(key) {
    this.ops.push(["delete", key]);
    this.objects.delete(key);
  }
}

const workerMod = await (async () => {
  const file = join(tmp, `worker-${Date.now()}.mjs`);
  await build({
    input: join(root, "src/og/worker.ts"),
    platform: "node",
    logLevel: "warn",
    transform: { define: { __SUPABASE_URL__: JSON.stringify(SUPA), __SUPABASE_KEY__: JSON.stringify(KEY) } },
    output: { file, format: "esm" },
  });
  return import(pathToFileURL(file).href);
})();
const worker = workerMod.default;

/** Fake Supabase: auth, rooms, the take RPCs (checking the ticket like the database does) and take visibility. */
function harness({ bucket = new FakeBucket(), secret = SECRET, addFails = null, takes = {} } = {}) {
  const added = [];
  const calls = [];
  globalThis.caches = undefined;
  globalThis.fetch = async (input, init = {}) => {
    const u = new URL(String(input));
    const headers = new Headers(init.headers);
    const auth = headers.get("authorization");
    calls.push({ path: u.pathname + u.search, auth });
    const ok = (data, s = 200) => new Response(JSON.stringify(data), { status: s, headers: { "content-type": "application/json" } });
    assert.equal(headers.get("apikey"), KEY);
    const uid = auth === `Bearer ${TOKEN}` ? ME : auth === `Bearer ${OWNER_TOKEN}` ? OWNER : null;
    if (u.pathname === "/auth/v1/user") return uid ? ok({ id: uid }) : ok({ msg: "bad jwt" }, 401);
    if (u.pathname === "/rest/v1/collab_rooms") {
      const id = u.searchParams.get("id").replace("eq.", "");
      assert.ok(uid, "rooms are read with the person's own token");
      if (id === ROOM) return ok([{ id, status: "open" }]);
      if (id === CLOSED_ROOM) return ok([{ id, status: "closed" }]);
      return ok([]);
    }
    if (u.pathname === "/rest/v1/collab_takes") {
      const key = u.searchParams.get("r2_key").replace("eq.", "");
      const t = takes[key];
      if (!t) return ok([]);
      // like the takes table's rules: accepted for all; others for the author and the room owner
      const visible = t.status === "accepted" || uid === t.author || uid === OWNER;
      return ok(visible ? [{ status: t.status }] : []);
    }
    if (u.pathname === "/rest/v1/rpc/collab_take_add_file") {
      const a = JSON.parse(init.body);
      const expect = createHmac("sha256", secret)
        .update(["c1", uid, a.p_room, a.p_role, a.p_key, a.p_content_type, a.p_bytes, a.p_duration_ms, a.p_expires].join("|"))
        .digest("hex");
      if (a.p_ticket !== expect) return ok({ message: "This upload could not be checked. Try again" }, 400);
      if (addFails) return ok({ message: addFails }, 400);
      added.push(a);
      return ok({ id: TAKE, room_id: a.p_room, author_id: uid, role: a.p_role, note: a.p_note, r2_key: a.p_key, status: "pending" });
    }
    if (u.pathname === "/rest/v1/rpc/collab_take_withdraw") {
      const a = JSON.parse(init.body);
      if (a.p_take === TAKE && uid === ME) return ok("collab/" + "b".repeat(32) + ".mp3");
      if (a.p_take === LINK_TAKE && uid === ME) return ok(null);
      return ok({ message: "Only your own takes that are still waiting can be removed" }, 400);
    }
    throw new Error(`unexpected fetch ${u}`);
  };
  const env = {
    RADIO: bucket,
    RADIO_UPLOAD_SECRET: secret,
    ASSETS: { fetch: async () => new Response("<!doctype html><title>ONUS</title>", { headers: { "content-type": "text/html" } }) },
  };
  const ctx = { waitUntil: () => undefined };
  const run = (path, init = {}) => worker.fetch(new Request(`https://onus.example${path}`, init), env, ctx);
  const send = (file, { room = ROOM, role = "vocalist", ms, token = TOKEN, note } = {}) =>
    run(`/collab/take?room=${room}&role=${role}${ms ? `&duration_ms=${ms}` : ""}`, {
      method: "POST",
      headers: {
        authorization: token ? `Bearer ${token}` : "",
        "content-type": "application/octet-stream",
        ...(note !== undefined ? { "x-take-note": note } : {}),
      },
      body: file,
    });
  return { run, send, added, calls, bucket, env };
}

/* ------------------------------------------------------------------ add a take */

await test("take: an mp3 is stored under collab/ and added with a valid ticket and the note", async () => {
  const h = harness();
  const res = await h.send(mp3(400), { note: encodeURIComponent("Demo: a harmony on the second chorus") });
  assert.equal(res.status, 201, await res.clone().text());
  const body = await res.json();
  assert.equal(body.duration_ms, msOf(400));
  assert.equal(h.added.length, 1);
  assert.match(h.added[0].p_key, /^collab\/[0-9a-f]{32}\.mp3$/);
  assert.equal(h.added[0].p_note, "Demo: a harmony on the second chorus");
  assert.equal(h.added[0].p_content_type, "audio/mpeg");
  assert.ok(h.bucket.objects.has(h.added[0].p_key));
  assert.deepEqual(h.bucket.objects.get(h.added[0].p_key).custom, { uploader: ME, room: ROOM });
});
await test("take: short takes are fine (a 2 second vocal), but not under 1 second", async () => {
  const h = harness();
  assert.equal((await h.send(mp3(80))).status, 201); // about 2.1 s
  const tiny = await h.send(mp3(30)); // about 0.8 s
  assert.equal(tiny.status, 422);
  assert.match((await tiny.json()).error, /at least 1 second/);
});
await test("take: signed out, bad room, bad role, long note and closed room are refused before storing", async () => {
  const h = harness();
  const cases = [
    [await h.send(mp3(200), { token: null }), 401, /Sign in to add a take/],
    [await h.send(mp3(200), { room: "nope" }), 400, /Which room/],
    [await h.send(mp3(200), { role: "boss" }), 400, /Pick what your take is/],
    [await h.send(mp3(200), { note: encodeURIComponent("x".repeat(601)) }), 400, /600 characters/],
    [await h.send(mp3(200), { note: "%E0%A4%A" }), 400, /600 characters/],
    [await h.send(mp3(200), { room: CLOSED_ROOM }), 409, /closed/],
    [await h.send(mp3(200), { room: "00000000-0000-4000-8000-000000000999" }), 404, /not found/],
  ];
  for (const [res, status, msg] of cases) {
    assert.equal(res.status, status);
    assert.match((await res.json()).error, msg);
  }
  assert.equal(h.bucket.objects.size, 0);
});
await test("take: files that are not audio are refused whatever they are called", async () => {
  const h = harness();
  const png = new Uint8Array(20000);
  png.set([137, 80, 78, 71, 13, 10, 26, 10]);
  const res = await h.send(png);
  assert.equal(res.status, 415);
  assert.equal(h.bucket.objects.size, 0);
});
await test("take: when the database refuses (like the 5 waiting cap), the stored file is deleted and its words shown", async () => {
  const h = harness({ addFails: "You have 5 takes waiting in this room. Wait for the owner to look at them" });
  const res = await h.send(mp3(200));
  assert.equal(res.status, 409);
  assert.match((await res.json()).error, /5 takes waiting/);
  assert.equal(h.bucket.objects.size, 0);
  assert.ok(h.bucket.ops.some(([op]) => op === "delete"));
});
await test("take: a ticket signed with another secret is rejected by the database check", async () => {
  const h = harness();
  h.env.RADIO_UPLOAD_SECRET = "another-demo-secret-another-demo-secret-99";
  const res = await h.send(mp3(200));
  assert.equal(res.status, 409);
  assert.match((await res.json()).error, /could not be checked/);
  assert.equal(h.bucket.objects.size, 0);
});
await test("take: with no bucket or no secret the route says file takes are off", async () => {
  const h = harness();
  h.env.RADIO_UPLOAD_SECRET = undefined;
  let res = await h.send(mp3(200));
  assert.equal(res.status, 503);
  assert.match((await res.json()).error, /link instead/);
  h.env.RADIO = undefined;
  res = await h.run(`/collab/audio/${"a".repeat(32)}.mp3`);
  assert.equal(res.status, 503);
  assert.equal((await h.run("/collab/take", { method: "GET" })).status, 405);
});

/* ------------------------------------------------------------------ remove */

await test("remove: the author removes a waiting file take and its file is deleted; link takes delete nothing", async () => {
  const h = harness();
  const key = "collab/" + "b".repeat(32) + ".mp3";
  await h.bucket.put(key, mp3(100), { httpMetadata: { contentType: "audio/mpeg" } });
  let res = await h.run(`/collab/take-remove?take=${TAKE}`, { method: "POST", headers: { authorization: `Bearer ${TOKEN}` } });
  assert.equal(res.status, 200);
  assert.equal(h.bucket.objects.has(key), false);
  res = await h.run(`/collab/take-remove?take=${LINK_TAKE}`, { method: "POST", headers: { authorization: `Bearer ${TOKEN}` } });
  assert.equal(res.status, 200);
  res = await h.run(`/collab/take-remove?take=${TAKE}`, { method: "POST", headers: { authorization: `Bearer ${OWNER_TOKEN}` } });
  assert.equal(res.status, 403);
  assert.match((await res.json()).error, /still waiting/);
  res = await h.run(`/collab/take-remove?take=bad`, { method: "POST", headers: { authorization: `Bearer ${TOKEN}` } });
  assert.equal(res.status, 400);
});

/* ------------------------------------------------------------------ audio */

await test("audio: accepted takes play for anyone; waiting ones only for the author and the room owner", async () => {
  const acc = "a".repeat(32);
  const pen = "c".repeat(32);
  const h = harness({ takes: { [`collab/${acc}.mp3`]: { status: "accepted", author: ME }, [`collab/${pen}.mp3`]: { status: "pending", author: ME } } });
  await h.bucket.put(`collab/${acc}.mp3`, mp3(100), { httpMetadata: { contentType: "audio/mpeg" } });
  await h.bucket.put(`collab/${pen}.mp3`, mp3(100), { httpMetadata: { contentType: "audio/mpeg" } });
  let res = await h.run(`/collab/audio/${acc}.mp3`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "audio/mpeg");
  assert.equal(res.headers.get("cache-control"), "public, max-age=300");
  res = await h.run(`/collab/audio/${acc}.mp3`, { headers: { range: "bytes=0-99" } });
  assert.equal(res.status, 206);
  assert.equal((await res.arrayBuffer()).byteLength, 100);
  res = await h.run(`/collab/audio/${pen}.mp3`);
  assert.equal(res.status, 404, "a stranger cannot hear a waiting take");
  res = await h.run(`/collab/audio/${pen}.mp3`, { headers: { authorization: `Bearer ${OWNER_TOKEN}` } });
  assert.equal(res.status, 200, "the room owner can");
  assert.equal(res.headers.get("cache-control"), "private, no-store");
  res = await h.run(`/collab/audio/${pen}.mp3`, { method: "HEAD", headers: { authorization: `Bearer ${TOKEN}` } });
  assert.equal(res.status, 200, "the author can");
  res = await h.run(`/collab/audio/${pen}.mp3`, { headers: { authorization: "Bearer not-a-real-demo-token-123456" } });
  assert.equal(res.status, 401);
  res = await h.run(`/collab/audio/${"a".repeat(31)}.mp3`);
  assert.equal(res.status, 404, "keys must be the exact shape");
  res = await h.run(`/collab/audio/${"d".repeat(32)}.ogg`);
  assert.equal(res.status, 404);
});

console.log(`collab take worker checks: ${passed} passed, ${failures.length} failed`);
if (failures.length) {
  for (const f of failures) console.error(`\nFAIL ${f}`);
  process.exit(1);
}
