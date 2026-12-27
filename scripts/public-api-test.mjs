// The public API's worker (src/publicApi/routes.ts), its description (public/developers/openapi.json) and the database's own
// lists of what each path takes, checked against each other.
//   npm run test:new, or node --experimental-strip-types --no-warnings --test scripts/public-api-test.mjs
// With PUBLIC_API_PSQL (a psql command as JSON) and PUBLIC_API_KEY it also asks a real throwaway database and holds every
// answer against the description: scripts/new-public-api-db-test.sh does that.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { handlePublicApi, isPublicApi, keyFrom, matchRoute, publicApiFailed } from "../src/publicApi/routes.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(join(root, p), "utf8");
const spec = JSON.parse(read("public/developers/openapi.json"));
const sql = read("supabase/migrations/20261227180000_onus_public_api.sql");
const CFG = { supabaseUrl: "https://db.example", supabaseKey: "sb_publishable_test" };
const KEY = `onus_${"a".repeat(40)}`;
const BASE = "https://onus.social/api/v1";

function fakeDb(answer = { status: 200, body: { data: [], next: null }, limit: 1000, remaining: 999, reset: 1767139200 }, status = 200) {
  const calls = [];
  return { calls, fetcher: async (url, init) => (calls.push({ url, init, body: JSON.parse(init.body) }), Response.json(answer, { status })) };
}
const ask = (path, { method = "GET", key = KEY, db = fakeDb(), headers = {} } = {}) =>
  handlePublicApi(new Request(path.startsWith("http") ? path : BASE + path, { method, headers: { ...(key ? { authorization: `Bearer ${key}` } : {}), ...headers } }), CFG, db.fetcher);

test("only /api/v1 is this API", () => {
  for (const p of ["/api/v1", "/api/v1/", "/api/v1/songs"]) assert.ok(isPublicApi(p), p);
  for (const p of ["/api/v10/songs", "/api/v2/songs", "/api/oembed", "/api/game/clip/x.mp3", "/songs"]) assert.ok(!isPublicApi(p), p);
});

test("a path becomes one call to the database, with the key and the filters", async () => {
  const db = fakeDb();
  const res = await ask("/artists/night_owl/songs?q=night+bus&ai_label=AI%2BHuman&limit=5", { db });
  assert.equal(res.status, 200);
  assert.equal(db.calls.length, 1);
  assert.equal(db.calls[0].url, "https://db.example/rest/v1/rpc/public_api");
  assert.deepEqual(db.calls[0].body, { p_key: KEY, p_route: "artist_songs", p_params: { q: "night bus", ai_label: "AI+Human", limit: "5", handle: "night_owl" } });
  assert.equal(db.calls[0].init.headers.apikey, CFG.supabaseKey);
  assert.deepEqual(await res.json(), { data: [], next: null });
});

test("every answer: JSON, open to any website, never kept in a cache, with the limits", async () => {
  const res = await ask("/songs");
  assert.equal(res.headers.get("content-type"), "application/json; charset=utf-8");
  assert.equal(res.headers.get("access-control-allow-origin"), "*");
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(res.headers.get("x-ratelimit-limit"), "1000");
  assert.equal(res.headers.get("x-ratelimit-remaining"), "999");
  assert.equal(res.headers.get("x-ratelimit-reset"), "1767139200");
  assert.equal(res.headers.get("retry-after"), null);
  for (const h of ["X-RateLimit-Remaining", "Retry-After"]) assert.ok(res.headers.get("access-control-expose-headers").includes(h));
});

test("HEAD has the same status and headers and no body; OPTIONS lets a website send the key", async () => {
  const head = await ask("/songs", { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
  assert.equal(head.headers.get("x-ratelimit-limit"), "1000");
  const db = fakeDb();
  const opt = await ask("/songs", { method: "OPTIONS", key: null, db });
  assert.equal(opt.status, 204);
  assert.equal(opt.headers.get("access-control-allow-headers"), "Authorization");
  assert.equal(opt.headers.get("access-control-allow-methods"), "GET, HEAD, OPTIONS");
  assert.equal(db.calls.length, 0);
});

test("nothing that could change something is let through", async () => {
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    const db = fakeDb();
    const res = await ask("/songs", { method, db });
    assert.equal(res.status, 405);
    assert.equal(res.headers.get("allow"), "GET, HEAD, OPTIONS");
    assert.equal((await res.json()).error.code, "wrong_method");
    assert.equal(db.calls.length, 0);
  }
});

test("no key, or an address with nothing there: no database call", async () => {
  for (const [path, opts, status, code] of [
    ["/songs", { key: null }, 401, "missing_key"],
    ["/songs", { key: null, headers: { authorization: "Basic abc" } }, 401, "missing_key"],
    ["/songs?key=onus_x", { key: null }, 401, "missing_key"],
    ["", {}, 404, "not_found"],
    ["/", {}, 404, "not_found"],
    ["/lyrics", {}, 404, "not_found"],
    ["/songs/a/b", {}, 404, "not_found"],
    ["/songs/%E0%A4%A", {}, 404, "not_found"],
    ["/radio", {}, 404, "not_found"],
    ["/radio/next", {}, 404, "not_found"],
    ["/artists//songs", {}, 404, "not_found"],
    ["/songs/abc?id=def", {}, 400, "bad_request"],
  ]) {
    const db = fakeDb();
    const res = await ask(path, { ...opts, db });
    assert.equal(res.status, status, path);
    const { error } = await res.json();
    assert.equal(error.code, code, path);
    assert.ok(error.message.length > 10 && error.docs === "https://onus.social/developers#errors");
    assert.equal(db.calls.length, 0, path);
  }
  assert.equal(keyFrom(`bearer ${KEY}`), KEY);
  assert.equal(keyFrom(KEY), KEY);
  assert.equal(keyFrom(null), null);
});

test("odd filter names and values arrive as plain text", async () => {
  const db = fakeDb();
  await ask("/songs?q=a%00b%0Ac&q=second&__proto__=x&toString=y", { db });
  assert.equal(db.calls[0].body.p_params.q, "a b c");
  assert.equal(db.calls[0].init.body.includes('"__proto__":"x"') && db.calls[0].init.body.includes('"toString":"y"'), true);
  assert.ok(!db.calls[0].init.body.includes("\\u0000"));
});

test("the database's refusals keep their status, words and waiting time", async () => {
  const body = { error: { code: "too_fast", message: "Wait.", docs: "https://onus.social/developers#errors" } };
  const res = await ask("/songs", { db: fakeDb({ status: 429, body, limit: 1000, remaining: 40, reset: 5, retry_after: 12 }) });
  assert.equal(res.status, 429);
  assert.equal(res.headers.get("retry-after"), "12");
  assert.equal(res.headers.get("x-ratelimit-remaining"), "40");
  assert.deepEqual(await res.json(), body);
  const bad = await ask("/songs", { db: fakeDb({ status: 401, body: { error: { code: "bad_key" } } }) });
  assert.equal(bad.status, 401);
  assert.ok(bad.headers.get("www-authenticate").startsWith("Bearer"));
  assert.equal(bad.headers.get("x-ratelimit-limit"), null);
});

test("before the database has the function it says switched off; other trouble is a plain 500", async () => {
  const off = await ask("/songs", { db: fakeDb({ code: "PGRST202" }, 404) });
  assert.equal(off.status, 503);
  assert.equal((await off.json()).error.code, "api_off");
  await assert.rejects(ask("/songs", { db: fakeDb({ message: "secret detail" }, 500) }), /public_api answered 500/);
  const res = publicApiFailed(new Request(`${BASE}/songs`));
  assert.equal(res.status, 500);
  assert.equal((await res.json()).error.code, "server");
  const worker = read("src/og/worker.ts");
  assert.ok(worker.indexOf("isPublicApi(pathname)") > 0 && worker.includes("return publicApiFailed(request)"));
});

/* ---------------- the description ---------------- */

const deref = (x) => (x?.$ref ? deref(x.$ref.slice(2).split("/").reduce((o, k) => o[k], spec)) : x);
/** The few JSON Schema words the description uses. Returns what is wrong, or an empty list. */
function wrong(schema, v, at = "answer") {
  const s = deref(schema);
  if (s.oneOf) return s.oneOf.some((o) => wrong(o, v, at).length === 0) ? [] : [`${at} fits none of its shapes: ${s.oneOf.map((o) => wrong(o, v, at)[0]).join("; ")}`];
  const kind = v === null ? "null" : Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v;
  if (s.type && ![s.type].flat().includes(kind)) return [`${at} is ${kind}, not ${s.type}`];
  if (s.enum && !s.enum.includes(v)) return [`${at} is ${v}`];
  if (kind === "string") {
    if (s.pattern && !new RegExp(s.pattern).test(v)) return [`${at} is ${v}`];
    if (s.format === "uri" && !URL.canParse(v)) return [`${at} is no address`];
    if (s.format === "date-time" && !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(v)) return [`${at} is no time`];
    if (s.format === "uuid" && !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v)) return [`${at} is no id`];
  }
  if (kind === "integer" && s.minimum !== undefined && v < s.minimum) return [`${at} is ${v}`];
  if (kind === "array") return s.items ? v.flatMap((x, i) => wrong(s.items, x, `${at}[${i}]`)) : [];
  if (kind === "object" && s.properties)
    return [
      ...s.required.filter((k) => !(k in v)).map((k) => `${at}.${k} is missing`),
      ...Object.keys(v).flatMap((k) => (s.properties[k] ? wrong(s.properties[k], v[k], `${at}.${k}`) : [`${at}.${k} is not described`])),
    ];
  return [];
}

const operations = Object.entries(spec.paths).map(([path, item]) => ({ path, get: item.get, methods: Object.keys(item) }));
const fill = (path) => path.replace("{id}", "7d0f3c52-9a41-4b8e-8f0a-2c6d1e5b9a10").replace("{handle}", "demo_tidewater");

test("the description has exactly the worker's paths and the database's filters", () => {
  const allowed = Object.fromEntries([...sql.matchAll(/when '(\w+)' then array\[([^\]]*)\]/g)].map((m) => [m[1], [...m[2].matchAll(/'(\w+)'/g)].map((x) => x[1])]));
  const routes = operations.map((o) => matchRoute(`/api/v1${fill(o.path)}`)?.route);
  assert.deepEqual([...routes].sort(), Object.keys(allowed).sort());
  operations.forEach((o, i) => {
    assert.deepEqual(o.methods, ["get"], o.path);
    const names = (o.get.parameters ?? []).map((p) => deref(p).name);
    assert.deepEqual([...names].sort(), [...allowed[routes[i]]].sort(), o.path);
    for (const p of (o.get.parameters ?? []).map(deref)) assert.equal(p.in, o.path.includes(`{${p.name}}`) ? "path" : "query", `${o.path} ${p.name}`);
  });
});

test("its examples fit its own shapes, and its references all exist", () => {
  for (const o of operations)
    for (const [status, r] of Object.entries(o.get.responses)) {
      const c = deref(r).content["application/json"];
      const examples = c.example ? [c.example] : Object.values(c.examples).map((e) => e.value);
      for (const e of examples) assert.deepEqual(wrong(c.schema, e), [], `${o.path} ${status}`);
      for (const h of Object.values(deref(r).headers ?? {})) assert.ok(deref(h).schema);
    }
  for (const [, ref] of JSON.stringify(spec).matchAll(/"\$ref":"([^"]+)"/g)) assert.ok(deref({ $ref: ref }), ref);
});

test("its error codes are the ones the worker and the database give, and no file here uses long dashes", () => {
  const codes = spec.components.schemas.Error.properties.error.properties.code.enum;
  const used = new Set([...`${sql}${read("src/publicApi/routes.ts")}`.matchAll(/(?:api_error\(\d+, '|problem\(request, \d+, ")(\w+)/g)].map((m) => m[1]));
  assert.deepEqual([...used].sort(), [...codes].sort());
  for (const f of ["public/developers/openapi.json", "src/publicApi/routes.ts", "supabase/migrations/20261227180000_onus_public_api.sql", "supabase/migrations/20261227190000_onus_public_reads.sql"])
    assert.ok(!/[\u2013\u2014]/.test(read(f)), f);
});

test("it is served as a file, not by the worker", () => {
  assert.ok(!read("scripts/build-worker.mjs").includes('"/developers'));
  assert.match(read("public/_headers"), /\/developers\/openapi\.json\n {2}Access-Control-Allow-Origin: \*/);
});

/* ---------------- a real database, when there is one ---------------- */

test("a real database's answers fit the description", { skip: !process.env.PUBLIC_API_PSQL }, async () => {
  const [cmd, ...args] = JSON.parse(process.env.PUBLIC_API_PSQL);
  const key = process.env.PUBLIC_API_KEY;
  const quote = (s) => `'${s.replace(/'/g, "''")}'`;
  const fetcher = async (_url, init) => {
    const b = JSON.parse(init.body);
    const out = execFileSync(cmd, [...args, "-Atc", `begin; set local role anon; select public.public_api(${quote(b.p_key)}, ${quote(b.p_route)}, ${quote(JSON.stringify(b.p_params))}::jsonb); commit`], { encoding: "utf8" });
    return Response.json(JSON.parse(out.trim()));
  };
  const call = async (path) => {
    const res = await handlePublicApi(new Request(BASE + path, { headers: { authorization: `Bearer ${key}` } }), CFG, fetcher);
    return { status: res.status, body: await res.json(), res };
  };
  const song = (await call("/songs?limit=2")).body;
  assert.equal(song.data.length, 2);
  const list = (await call("/playlists")).body.data[0];
  const seen = new Set();
  for (const [path, spath, status] of [
    ["/songs?limit=50", "/songs", 200], [`/songs?limit=2&cursor=${song.next}`, "/songs", 200], ["/songs?q=caf%C3%A9&sort=liked&ai_label=Human&made_with=suno&genre=pop&artist=beatriz", "/songs", 200], ["/songs?limit=500", "/songs", 400], ["/songs?colour=red", "/songs", 400],
    [`/songs/${song.data[0].id}`, "/songs/{id}", 200], ["/songs/7d0f3c52-9a41-4b8e-8f0a-2c6d1e5b9a10", "/songs/{id}", 404], ["/songs/nope", "/songs/{id}", 400],
    ["/artists?limit=50", "/artists", 200], ["/artists/Night_Owl", "/artists/{handle}", 200], ["/artists/@night_owl", "/artists/{handle}", 200], ["/artists/nobody_here", "/artists/{handle}", 404], ["/artists/night_owl/songs?limit=5", "/artists/{handle}/songs", 200],
    ["/playlists?kind=album", "/playlists", 200], [`/playlists/${list.id}`, "/playlists/{id}", 200], ["/radio/channels", "/radio/channels", 200], ["/radio/now", "/radio/now", 200], ["/radio/now?channel=heavy", "/radio/now", 200], ["/radio/now?channel=zzz", "/radio/now", 404],
    ["/search?q=night", "/search", 200], ["/search", "/search", 400],
  ]) {
    const got = await call(path);
    assert.equal(got.status, status, `${path} ${JSON.stringify(got.body)}`);
    assert.deepEqual(wrong(deref(spec.paths[spath].get.responses[status]).content["application/json"].schema, got.body), [], path);
    assert.ok(Number(got.res.headers.get("x-ratelimit-remaining")) >= 0);
    if (status === 200) seen.add(spath);
  }
  assert.equal(seen.size, operations.length, "every path was asked");
});
