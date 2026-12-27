import test from "node:test";
import assert from "node:assert/strict";
Uint8Array.fromHex ??= (h) => new Uint8Array(Buffer.from(h, "hex")); // Node 22 lacks it, Cloudflare has it.
import { run, due } from "./worker.js";

const DAY = 864e5;
function bucket(name) {
  const m = new Map();
  let n = 0;
  return {
    m,
    clock: 0,
    async put(k, v) { const b = v instanceof ArrayBuffer || v instanceof Uint8Array ? v.byteLength : typeof v === "string" ? v.length : v.size; m.set(k, { key: k, size: b, etag: `${name}${++n}`, uploaded: new Date(this.clock), v }); },
    async head(k) { return m.get(k) ?? null; },
    async get(k, o) { const x = m.get(k); if (!x) return null; if (o?.onlyIf && o.onlyIf.etagMatches !== x.etag) return { ...x }; return { ...x, body: { size: x.size }, json: async () => JSON.parse(x.v) }; },
    async delete(ks) { for (const k of [].concat(ks)) m.delete(k); },
    async list({ prefix, cursor, limit }) { const all = [...m.values()].filter((o) => o.key.startsWith(prefix)).sort((a, b) => (a.key < b.key ? -1 : 1)); const s = Number(cursor ?? 0); return { objects: all.slice(s, s + limit), truncated: s + limit < all.length, cursor: String(s + limit) }; },
  };
}
function world() {
  const db = { ready: true, last: null, keep: 30, reports: [], fail: null, first: 0xc1 };
  const env = { SOURCE: bucket("s"), COPIES: bucket("c"), SUPABASE_URL: "x", SUPABASE_KEY: "k", BACKUP_SECRET: "s".repeat(32), db };
  globalThis.fetch = async (url, init) => {
    const fn = url.split("/").pop(); const a = JSON.parse(init.body);
    if (fn === "backup_plan") return Response.json({ ready: db.ready, last_copy_at: db.last, keep_days: db.keep, not_covered: [] });
    if (fn === "backup_copy") { if (db.fail) return new Response(db.fail, { status: 500 }); const b = new Uint8Array(5000); b[0] = db.first; return Response.json("\\x" + Buffer.from(b).toString("hex")); }
    db.reports.push(a); if (a.p_ok && a.p_detail.copy) db.last = new Date(env.now).toISOString(); return new Response(null, { status: 204 });
  };
  env.tick = async (t) => { env.now = t; env.SOURCE.clock = env.COPIES.clock = t; return run(env, t); };
  return env;
}
const T = Date.UTC(2027, 0, 1, 9, 41);

test("due once a night, and again after a miss", () => {
  assert.equal(due(null, T), true);
  assert.equal(due(new Date(T).toISOString(), T + 36e5), false);
  assert.equal(due(new Date(T).toISOString(), T + DAY - 36e5), false);
  assert.equal(due(new Date(T).toISOString(), T + DAY), true);
});
test("copies keep 30 days, and never fewer than 7 when new ones stop", async () => {
  const w = world();
  for (let d = 0; d < 45; d++) for (let h = 0; h < 24; h += 6) await w.tick(T + d * DAY + h * 36e5);
  const n = () => [...w.COPIES.m.keys()].filter((k) => k.startsWith("db/")).length;
  assert.equal(n(), 31);
  w.db.fail = "down";
  assert.equal(await w.tick(T + 90 * DAY), "database failed");
  assert.equal(w.db.reports.at(-2).p_ok, false);
  assert.ok(w.db.reports.at(-1).p_detail.files, "files still get their turn");
  assert.equal(n(), 31);
  w.db.fail = null;
  await w.tick(T + 200 * DAY);
  assert.equal(n(), 7);
});
test("an unlocked copy is never stored", async () => {
  const w = world(); w.db.first = 0x2d;
  await w.tick(T);
  assert.equal([...w.COPIES.m.keys()].filter((k) => k.startsWith("db/")).length, 0);
  assert.match(w.db.reports[0].p_detail.error, /locked/);
});
test("before the owner makes a key: files are copied, the database is not", async () => {
  const w = world(); w.db.ready = false;
  await w.SOURCE.put("radio/1", { size: 10 });
  assert.equal(await w.tick(T), "files");
  assert.deepEqual([...w.COPIES.m.keys()].map((k) => k.split("/")[0]).sort(), ["files", "state.json"]);
});
test("a pause holds back the database copy only", async () => {
  const w = world(); w.PAUSE_DATABASE = "yes";
  assert.equal(await w.tick(T), "files");
  assert.equal(w.db.last, null);
});
test("files: catch up in batches, keep deleted and replaced ones 30 days", async () => {
  const w = world(); w.db.last = new Date(T).toISOString();
  for (let i = 0; i < 400; i++) await w.SOURCE.put(`radio/${i}`, { size: 1000 });
  await w.tick(T + 36e5); assert.equal(w.db.reports.at(-1).p_detail.files.waiting, 250);
  await w.tick(T + 2 * 36e5); await w.tick(T + 3 * 36e5);
  const f = () => [...w.COPIES.m.keys()].filter((k) => k.startsWith("files/")).length;
  assert.equal(f(), 400);
  assert.equal(await w.tick(T + 4 * 36e5), "rest");
  await w.SOURCE.delete("radio/1"); await w.SOURCE.put("radio/2", { size: 1001 });
  const at = async (d) => { w.db.last = new Date(T + d * DAY).toISOString(); await w.tick(T + d * DAY + 36e5); };
  await at(1); assert.equal(f(), 401); assert.equal(w.db.reports.at(-1).p_detail.files.kept_deleted, 2);
  await at(30); assert.equal(f(), 401);
  await at(32); assert.equal(f(), 399);
});
test("files: stops before the free space runs out", async () => {
  const w = world(); w.db.last = new Date(T).toISOString();
  for (let i = 0; i < 12; i++) await w.SOURCE.put(`radio/${i}`, { size: 5e8 });
  for (let h = 1; h < 12; h++) await w.tick(T + h * 36e5);
  const r = w.db.reports.at(-1).p_detail.files;
  const used = [...w.COPIES.m.values(), ...w.SOURCE.m.values()].reduce((n, o) => n + o.size, 0);
  assert.equal(r.full, true); assert.ok(used < 9.5e9);
});
