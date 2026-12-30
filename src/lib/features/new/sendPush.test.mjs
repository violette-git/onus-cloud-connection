// The function that sends phone alerts (supabase/functions/send-push), run here with a made-up database, Google and phones.
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { pathToFileURL } from "node:url";

const src = readFileSync(new URL("../../../../supabase/functions/send-push/index.ts", import.meta.url), "utf8");
const env = { SUPABASE_URL: "https://db.example", SUPABASE_SERVICE_ROLE_KEY: "demo" };
const SECRET = "s".repeat(64);
const ID = "00000000-0000-4000-8000-000000000001";
let handler;
let job;
const removed = [];
const sent = [];
const realFetch = globalThis.fetch;
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => (handler = h) };
globalThis.demoClient = () => ({
  rpc: async (_, a) => (a.p_secret === SECRET ? { data: job } : { error: { code: "42501" } }),
  from: () => ({ delete: () => ({ eq: async (_, v) => (removed.push(v), { error: null }) }) }),
});
globalThis.fetch = async (url, o) => {
  if (url.startsWith("https://oauth2.googleapis.com/")) return Response.json({ access_token: "demo", expires_in: 3600 });
  const { message, validate_only } = JSON.parse(o.body);
  if (validate_only) return Response.json({});
  sent.push(message);
  return message.fid === "dead" ? Response.json({ error: { details: [{ errorCode: "UNREGISTERED" }] } }, { status: 404 }) : Response.json({});
};
after(() => (globalThis.fetch = realFetch));
const file = join(mkdtempSync(join(tmpdir(), "push-")), "fn.ts");
writeFileSync(file, src.replace(/import \{ createClient \} from "npm:[^"]+";/, "const createClient = globalThis.demoClient;"));
await import(pathToFileURL(file).href);

const call = async (body, secret = SECRET) => {
  sent.length = 0;
  const r = await handler(new Request("https://fn.example", { method: "POST", headers: { "x-push-secret": secret }, body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json(), data: sent[0]?.data };
};
const ada = { handle: "ada", display_name: "Ada" };

test("without Google's key nothing goes out", async () => {
  assert.deepEqual((await call({ table: "check", id: ID })).body, { key: "missing" });
  env.FCM_SERVICE_ACCOUNT = "half a file";
  assert.deepEqual((await call({ table: "check", id: ID })).body, { key: "not readable" });
  delete env.FCM_SERVICE_ACCOUNT;
  job = { about: { kind: "follow" }, from: ada, phones: ["live"] };
  assert.equal((await call({ table: "notifications", id: ID })).status, 503);
  env.FCM_SERVICE_ACCOUNT = JSON.stringify({ project_id: "demo", client_email: "demo", private_key: generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } }).privateKey });
  assert.equal((await call({ table: "notifications", id: ID })).status, 200);
});
test("a check says the key works and sends nothing", async () => {
  assert.deepEqual(await call({ table: "check", id: ID }), { status: 200, body: { key: "works" }, data: undefined });
  assert.equal((await call({ table: "check", id: ID }, "z".repeat(64))).status, 401);
});
test("a wrong secret, table or row is refused", async () => {
  assert.equal((await call({ table: "messages", id: ID }, "z".repeat(64))).status, 401);
  assert.equal((await call({ table: "profiles", id: ID })).status, 400);
  assert.equal((await call({ table: "messages", id: "1" })).status, 400);
});
test("a message says who wrote, never what, and one talk is one alert", async () => {
  job = { about: { kind: "group_message", has_song: false, group_id: "g1", group_name: "Demo crew" }, from: ada, phones: ["live", "dead"] };
  const g = await call({ table: "group_messages", id: ID });
  assert.deepEqual(g.body, { sent: 1, removed: 1, failed: 0 });
  assert.deepEqual(removed, ["dead"]);
  assert.deepEqual(g.data, { title: "Ada", body: "Wrote in Demo crew.", path: "/inbox/g/g1", channel: "messages", tag: "g:g1" });
  job = { about: { kind: "message", has_song: true }, from: { handle: "ada", display_name: null }, phones: ["live"] };
  assert.deepEqual((await call({ table: "messages", id: ID })).data, { title: "@ada", body: "Sent you a song.", path: "/inbox/ada", channel: "messages", tag: "dm:ada" });
});
test("no phones, nothing sent", async () => {
  job = { phones: [] };
  assert.deepEqual((await call({ table: "messages", id: ID })).body, { sent: 0 });
});
test("every kind of notification has words of its own", async () => {
  const types = readFileSync(new URL("../../types.ts", import.meta.url), "utf8");
  const kinds = [...types.slice(types.indexOf("export type NotificationKind"), types.indexOf("export interface Profile")).matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
  assert.ok(kinds.length > 30);
  for (const kind of kinds) {
    job = { about: { kind }, from: ada, phones: ["live"] };
    const { data } = await call({ table: "notifications", id: ID });
    assert.notEqual(data.body, "Did something new.", kind);
    assert.match(data.path, /^\//, kind);
    assert.doesNotMatch(data.body, /[\u2013\u2014]|undefined|null/, kind);
  }
});
