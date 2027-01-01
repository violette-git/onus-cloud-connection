// Short Suno links: finding one in pasted text, the worker that asks Suno where it leads, and the box and submit
// that wait for it. Suno, the database and the clock are made up.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// The files import their neighbours without an ending, as the site's build does.
registerHooks({
  resolve(name, ctx, next) {
    if (name.startsWith(".") && ctx.parentURL && !/\.\w+$/.test(name)) {
      const ts = new URL(`${name}.ts`, ctx.parentURL);
      if (existsSync(fileURLToPath(ts))) return next(ts.href, ctx);
    }
    return next(name, ctx);
  },
});
const { findSunoLink, parseSunoUrl } = await import("../../suno.ts");
const { SUNO_LINK_WORDS, FINDING_SONG, FOUND_SONG, hasShortLink, looksPasted, makeLookup, settle, watchBox } = await import("./sunoLink.ts");
const { ASKS_A_MINUTE, handleSunoLink, isSunoLinkApi, readSignpost } = await import("../../../suno/route.ts");

const ID = "0f0e0d0c-0b0a-4908-8706-050403020100";
const FULL = `https://suno.com/song/${ID}`;
const CODE = "Demo_Code-12345";
const SHORT = `https://suno.com/s/${CODE}`;
const later = () => {
  let done;
  const p = new Promise((r) => (done = r));
  return { p, done };
};

/* ---------- the link inside pasted text ---------- */

test("finds the link however it was pasted", () => {
  for (const text of [SHORT, ` ${SHORT}\n`, `Listen to Demo Porch Light on Suno ${SHORT}`, `suno.com/s/${CODE}`, `www.suno.com/s/${CODE}`, `http://suno.com/s/${CODE}`, `https://m.suno.com/s/${CODE}`, `HTTPS://Suno.com/s/${CODE}`, `${SHORT}?utm=1`, `(${SHORT})`, `Here: ${SHORT}.`, `"${SHORT}"!`, `${SHORT}\u200b`, `<${SHORT}>`, `https://suno.com/@demo made ${SHORT}`]) {
    assert.deepEqual(findSunoLink(text), { kind: "short", url: SHORT, code: CODE }, text);
    assert.equal(hasShortLink(text), true);
  }
  for (const text of [FULL, `${FULL}?sh=abc`, `https://www.suno.com/song/${ID.toUpperCase()}/`, `suno.com/song/${ID},`, `Demo song\n${FULL}\nmade on Suno`, `${SHORT} or ${FULL}`]) {
    assert.deepEqual(findSunoLink(text), { kind: "song", url: FULL, id: ID }, text);
    assert.equal(hasShortLink(text), false);
  }
  assert.equal(findSunoLink("see suno.com/playlist/demo.").url, "https://suno.com/playlist/demo");
});
test("other places are not Suno", () => {
  for (const text of ["", "a demo song", "suno.com", `https://suno.com.example/s/${CODE}`, `https://notsuno.com/s/${CODE}`, `https://example.com/suno.com/s/${CODE}`, `https://example.com/?u=suno.com/s/${CODE}`, `https://x@suno.com/s/${CODE}`, `https://example.com@suno.com/s/${CODE}`, `https://api.suno.com/s/${CODE}`, `suno.com\\s\\${CODE}`])
    assert.equal(findSunoLink(text), null, text);
  assert.equal(findSunoLink("https://suno.com/s/").kind, "other");
  assert.equal(parseSunoUrl(`Listen ${SHORT}`), null, "parseSunoUrl still wants the bare address");
  assert.ok(performance.now() > 0 && findSunoLink("suno.com/".repeat(50_000)) !== undefined, "a huge paste does not hang");
});

/* ---------- the worker ---------- */

const CFG = { supabaseUrl: "https://db.example", supabaseKey: "k" };
const ME = "00000000-0000-4000-8000-000000000001";
/** Runs the route with a made-up Suno. `suno` is a Response, or a function that gives or throws one. */
function edge(suno, { signedIn = true } = {}) {
  const store = new Map();
  const kept = [];
  globalThis.caches = {
    default: {
      match: async (k) => (store.has(k) ? new Response(store.get(k)) : undefined),
      put: async (k, r) => {
        kept.push([k.replace(/^.*v1\//, ""), Number(/max-age=(\d+)/.exec(r.headers.get("cache-control"))[1])]);
        store.set(k, await r.text());
      },
    },
  };
  // The person's sign-in is checked with the database, by whoIs().
  globalThis.fetch = async (url) => {
    assert.equal(url, "https://db.example/auth/v1/user");
    return signedIn ? Response.json({ id: ME }) : new Response("{}", { status: 401 });
  };
  const calls = [];
  const asker = async (url, init) => {
    calls.push([url, init]);
    return typeof suno === "function" ? suno(url, init) : suno;
  };
  const get = async (code = CODE, { method = "GET", headers = {}, token = "t".repeat(30) } = {}) => {
    const waits = [];
    const res = await handleSunoLink(new Request(`https://onus.example/api/suno-link/${code}`, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers } }), { waitUntil: (p) => waits.push(p) }, CFG, asker);
    await Promise.all(waits);
    return { status: res.status, body: await res.json(), headers: res.headers };
  };
  return { get, calls, kept, store };
}
const signpost = (location, status = 307) => new Response(null, { status, headers: { location } });

test("a known code gives the song, from one look at the signpost", async () => {
  let read = 0;
  let thrownAway = 0;
  const body = new ReadableStream({ pull: () => void read++, cancel: () => void thrownAway++ }, { highWaterMark: 0 });
  const e = edge(new Response(body, { status: 307, headers: { location: `/song/${ID.toUpperCase()}?sh=${CODE}`, "set-cookie": "a=b" } }));
  const r = await e.get();
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { id: ID, url: FULL });
  assert.equal(r.headers.get("access-control-allow-origin"), null);
  assert.equal(r.headers.get("set-cookie"), null);
  assert.equal(read, 0, "the body is never read");
  assert.equal(thrownAway, 1, "and is thrown away");
  assert.equal(e.calls.length, 1);
  const [url, init] = e.calls[0];
  assert.equal(url, SHORT);
  assert.equal(init.redirect, "manual");
  assert.equal(init.method, "GET");
  assert.ok(init.signal, "it gives up after a while");
  assert.deepEqual(Object.keys(init.headers), ["user-agent"], "no cookies, no sign-in, nothing about the person");
  assert.match(init.headers["user-agent"], /ONUS/);
  assert.doesNotMatch(init.headers["user-agent"], /Mozilla|Chrome|Safari/);
});
test("the answer is kept, so Suno is asked once", async () => {
  const e = edge(() => signpost(`https://suno.com/song/${ID}`));
  await e.get();
  assert.deepEqual((await e.get()).body, { id: ID, url: FULL });
  assert.equal(e.calls.length, 1);
  assert.equal(e.kept.find(([k]) => k === `code/${CODE}`)[1], 30 * 86400);
});
test("unknown codes, other pages and other sites", async () => {
  for (const [suno, status, error, keptFor] of [
    [signpost("/"), 404, "not_found", 60],
    [signpost("https://suno.com/?x=1"), 404, "not_found", 60],
    [new Response("gone", { status: 404 }), 404, "not_found", 60],
    [signpost("/playlist/demo"), 422, "not_a_song", 60],
    [signpost(`/song/${ID}/remix`), 422, "not_a_song", 60],
    [signpost("https://evil.example/song/" + ID), 502, "unreachable", undefined],
    [new Response("<html>a page</html>", { status: 200 }), 502, "unreachable", undefined],
    [new Response(null, { status: 302 }), 502, "unreachable", undefined],
    [new Response("", { status: 500 }), 502, "unreachable", undefined],
    [new Response("", { status: 429 }), 429, "busy", undefined],
    [new Response("", { status: 503 }), 429, "busy", undefined],
    [() => { throw new DOMException("too slow", "TimeoutError"); }, 502, "unreachable", undefined],
  ]) {
    const e = edge(suno);
    const r = await e.get();
    assert.deepEqual([r.status, r.body], [status, { error }]);
    assert.equal(e.calls.length, 1, "one request, never followed or tried again");
    assert.equal(e.kept.find(([k]) => k === `code/${CODE}`)?.[1], keptFor);
  }
});
test("a signpost only counts when it points at a song on suno.com", () => {
  assert.deepEqual(readSignpost(`/song/${ID}?sh=1`), { id: ID });
  assert.deepEqual(readSignpost(`https://www.suno.com/song/${ID}/`), { id: ID });
  assert.deepEqual(readSignpost(`/x/../song/${ID}`), { id: ID });
  for (const bad of [null, "", `//evil.example/song/${ID}`, `/\\evil.example/song/${ID}`, `http://suno.com/song/${ID}`, `https://suno.com:8443/song/${ID}`, `https://suno.com@evil.example/song/${ID}`, `https://me@suno.com/song/${ID}`, `https://suno.com.evil.example/song/${ID}`, `javascript:alert(1)`, `/song/${ID}\nx`, `/${"a".repeat(3000)}`, "https://["])
    assert.equal(readSignpost(bad), null, String(bad));
  for (const other of [`/song/${ID}%2f..`, `/song/${ID}0`, "/song/", `/s/song/${ID}`, "/@demo"]) assert.equal(readSignpost(other), "other", other);
});
test("bad codes, strangers and other websites never reach Suno", async () => {
  const e = edge(() => signpost(`/song/${ID}`));
  for (const code of ["abc", "a".repeat(65), "abcd/ef", "ab%2Fcd", "ab.cd", "..%2f..%2fsong", "", "abcd%0a"]) assert.deepEqual((await e.get(code)).body, { error: "bad_code" }, code);
  assert.equal((await e.get(CODE, { method: "POST" })).status, 405);
  assert.equal((await e.get(CODE, { method: "OPTIONS" })).status, 405);
  assert.equal((await e.get(CODE, { headers: { "sec-fetch-site": "cross-site" } })).status, 403);
  assert.deepEqual((await e.get(CODE, { token: null })).body, { error: "sign_in" });
  const out = edge(() => signpost(`/song/${ID}`), { signedIn: false });
  assert.equal((await out.get()).status, 401);
  assert.equal(e.calls.length + out.calls.length, 0);
  assert.equal(isSunoLinkApi("/api/suno-link/x"), true);
  assert.equal(isSunoLinkApi("/api/suno"), false);
});
test("one person can't make ONUS hammer Suno, and a busy Suno is left alone", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_800_000_000_000 });
  const e = edge(() => signpost(`/song/${ID}`));
  for (let i = 0; i < ASKS_A_MINUTE + 5; i++) await e.get(`demo-code-${i}`);
  assert.equal(e.calls.length, ASKS_A_MINUTE);
  assert.deepEqual((await e.get("demo-code-99")).body, { error: "busy" });
  assert.equal((await e.get("demo-code-1")).status, 200, "links already known still work");
  t.mock.timers.tick(60_000);
  assert.equal((await e.get("demo-code-99")).status, 200);
  const b = edge(new Response("", { status: 429 }));
  await b.get("demo-1");
  assert.deepEqual((await b.get("demo-2")).body, { error: "busy" });
  assert.equal(b.calls.length, 1);
});

/* ---------- the page ---------- */

/** A lookup against a made-up worker. `answer` gives [status, body] for a code. */
function page(answer, more = {}) {
  const calls = [];
  const clock = { at: 0 };
  const lookup = makeLookup({
    token: async () => "demo-token",
    now: () => clock.at,
    ...more,
    fetch: async (url, init) => {
      calls.push([url, init]);
      const [status, body] = await answer(url.split("/").pop(), init);
      return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
    },
  });
  return { lookup, calls, clock };
}
const found = () => [200, { id: ID, url: "https://evil.example/" }];

test("asks the worker once for each code, with the sign-in", async () => {
  const p = page(found);
  const both = await Promise.all([p.lookup(CODE), p.lookup(CODE)]);
  assert.deepEqual(both, [{ ok: true, url: FULL }, { ok: true, url: FULL }], "the address is built here, from the id");
  await p.lookup(CODE);
  assert.equal(p.calls.length, 1);
  assert.equal(p.calls[0][0], `/api/suno-link/${CODE}`);
  assert.equal(p.calls[0][1].headers.authorization, "Bearer demo-token");
  assert.deepEqual(await p.lookup("abc"), { ok: false, problem: "not_found" });
  assert.equal(p.calls.length, 1, "a code too short to be one is not asked about");
});
test("every refusal has its own words", async () => {
  for (const [answer, problem, more] of [
    [() => [404, { error: "not_found" }], "not_found"],
    [() => [422, { error: "not_a_song" }], "not_a_song"],
    [() => [429, { error: "busy" }], "busy"],
    [() => [401, { error: "sign_in" }], "sign_in"],
    [() => [502, { error: "unreachable" }], "unreachable"],
    [() => [200, "<!doctype html>an older worker"], "unreachable"],
    [() => [200, { id: "../../evil" }], "unreachable"],
    [() => { throw new TypeError("no network"); }, "unreachable"],
    [() => { throw new TypeError("no network"); }, "offline", { online: () => false }],
    [found, "sign_in", { token: async () => null }],
    [(_, init) => new Promise((_ok, stop) => init.signal.addEventListener("abort", () => stop(init.signal.reason))), "unreachable", { waitMs: 5 }],
  ])
    assert.deepEqual(await page(answer, more).lookup(CODE), { ok: false, problem });
  for (const w of [...Object.values(SUNO_LINK_WORDS), FINDING_SONG, FOUND_SONG]) assert.doesNotMatch(w, /[\u2013\u2014]/);
});
test("an unknown link is asked about again after a minute, a failed call at once", async () => {
  const p = page(() => [404, { error: "not_found" }]);
  await p.lookup(CODE);
  await p.lookup(CODE);
  assert.equal(p.calls.length, 1);
  p.clock.at = 60_001;
  await p.lookup(CODE);
  assert.equal(p.calls.length, 2);
  let n = 0;
  const q = page(() => (n++ ? found() : [502, { error: "unreachable" }]));
  assert.equal((await q.lookup(CODE)).ok, false);
  assert.equal((await q.lookup(CODE)).ok, true);
});
test("submit waits for a short link, and only for a short link", async () => {
  const p = page(found);
  const waits = [];
  const wait = (on) => waits.push(on);
  assert.deepEqual(await settle(p.lookup, "  ", wait), { url: "", error: null });
  assert.deepEqual(await settle(p.lookup, " a demo ", wait), { url: "a demo", error: null });
  assert.deepEqual(await settle(p.lookup, `Demo ${FULL}?sh=1`, wait), { url: FULL, error: null });
  assert.deepEqual(waits, []);
  assert.deepEqual(await settle(p.lookup, `Demo ${SHORT}`, wait), { url: FULL, error: null });
  assert.deepEqual(waits, [true, false]);
  const no = page(() => [404, { error: "not_found" }]);
  assert.deepEqual(await settle(no.lookup, `suno.com/s/${CODE}`), { url: SHORT, error: SUNO_LINK_WORDS.not_found }, "the short link is still there for boxes that take any link");
});

function box(lookup, text = "") {
  const b = { value: text, notes: [], swaps: 0 };
  b.check = watchBox(lookup, { text: () => b.value, swap: (u) => { b.value = u; b.swaps++; }, say: (n) => b.notes.push(n) });
  b.put = (t) => { b.value = t; return b.check(t); };
  return b;
}
test("a box swaps the short link for the full one", async () => {
  const b = box(page(found).lookup);
  await b.put(`Listen to Demo on Suno ${SHORT}`);
  assert.equal(b.value, FULL);
  assert.deepEqual(b.notes.map((n) => n.kind), ["finding", "found"]);
  assert.equal(b.notes[1].text, FULL, "the note belongs to the new text");
  await b.put(`Demo ${FULL}?sh=2`);
  assert.equal(b.value, FULL, "words around a full link come off without asking");
  await b.put("a demo song");
  assert.equal(b.value, "a demo song");
  assert.equal(b.notes.length, 2);
});
test("an answer for text that is gone is dropped", async () => {
  const slow = { a: later(), b: later() };
  const p = page(async (code) => { await slow[code[0]].p; return [200, { id: code[0] === "a" ? ID : ID.replace("0f0e", "aaaa") }]; });
  const b = box(p.lookup);
  const one = b.put("https://suno.com/s/a-demo");
  const two = b.put("https://suno.com/s/b-demo");
  slow.b.done();
  await two;
  slow.a.done();
  await one;
  assert.equal(b.value, FULL.replace("0f0e", "aaaa"));
  assert.equal(b.swaps, 1);
  const late = later();
  const c = box(page(async () => { await late.p; return found(); }).lookup);
  const wait = c.put(SHORT);
  c.value = null; // the box left the page
  late.done();
  await wait;
  assert.equal(c.swaps, 0);
});
test("several boxes on one page keep to themselves", async () => {
  const p = page((code) => (code === "bad-demo" ? [404, { error: "not_found" }] : found()));
  const [a, b] = [box(p.lookup), box(p.lookup)];
  await Promise.all([a.put(SHORT), b.put("https://suno.com/s/bad-demo")]);
  assert.equal(a.value, FULL);
  assert.equal(b.value, "https://suno.com/s/bad-demo", "what was typed stays");
  assert.deepEqual(b.notes.at(-1), { kind: "failed", text: "https://suno.com/s/bad-demo", problem: "not_found" });
});
test("tells a paste from typing", () => {
  assert.equal(looksPasted("", SHORT), true);
  assert.equal(looksPasted(SHORT, "https://suno.com/s/another-demo1"), true, "another link over the old one");
  assert.equal(looksPasted("https://suno.com/s/abc", "https://suno.com/s/abcd"), false);
  assert.equal(looksPasted(SHORT, SHORT.slice(0, -1)), false);
  assert.equal(looksPasted(SHORT, ""), false);
});
