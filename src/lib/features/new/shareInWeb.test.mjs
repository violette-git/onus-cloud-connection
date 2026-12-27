// A share to the installed website, from the service worker's door (public/sw.js) to the box, with a made-up browser store.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { SHARED_CACHE, webShareSource } from "./shareInWeb.ts";

const O = "https://onus.social";
const S = "https://suno.com/s/DemoShort1";
const DAY = 24 * 60 * 60 * 1000;

function browser({ room = Infinity, at = Date.now() } = {}) {
  const stores = new Map();
  const full = (r) => new URL(typeof r === "string" ? r : r.url, O).href;
  const open = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return {
      keys: async () => [...m.keys()].map((url) => ({ url })),
      match: async (r) => m.get(full(r))?.clone(),
      delete: async (r) => m.delete(full(r)),
      put: async (r, res) => {
        const b = await res.clone().blob();
        if (b.size > room) throw new DOMException("full", "QuotaExceededError");
        m.set(full(r), res);
      },
    };
  };
  const caches = { open: async (n) => open(n), has: async (n) => stores.has(n), keys: async () => [...stores.keys()], delete: async (n) => stores.delete(n), match: async () => undefined };
  const clock = { at };
  const handlers = {};
  class Clock extends Date { static now() { return clock.at; } }
  vm.runInContext(readFileSync(new URL("../../../../public/sw.js", import.meta.url), "utf8"), vm.createContext({ self: { addEventListener: (t, f) => (handlers[t] = f), location: { origin: O }, registration: {}, clients: { claim: async () => undefined } }, caches, URL, Response, Date: Clock, fetch: async () => new Response("page") }));
  const share = async (fields, files = [], broken) => {
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) form.append(k, v);
    for (const f of files) form.append("files", f);
    clock.at += 1000;
    let answer;
    const waits = [];
    handlers.fetch({ request: { method: "POST", mode: "navigate", url: `${O}/songs/shared`, headers: new Headers(), formData: async () => { if (broken) throw new TypeError("cut short"); return form; } }, respondWith: (p) => (answer = p), waitUntil: (p) => waits.push(p) });
    const res = await answer;
    return [res.status, res.headers.get("location").replace(O, "")];
  };
  const visit = async () => {
    const waits = [];
    handlers.fetch({ request: { method: "GET", mode: "navigate", url: `${O}/radio`, headers: new Headers() }, preloadResponse: Promise.resolve(), respondWith: (p) => waits.push(p), waitUntil: (p) => waits.push(p) });
    await Promise.all(waits);
  };
  const activate = async () => {
    let done;
    handlers.activate({ waitUntil: (p) => (done = p) });
    await done;
  };
  return { stores, caches, clock, share, visit, activate, take: () => webShareSource(caches, clock.at), size: () => stores.get(SHARED_CACHE)?.size ?? 0 };
}
const song = (name, bytes = 1000, type = "audio/mpeg") => new File([new Uint8Array(bytes).fill(7)], name, { type });

test("words and a song file come through whole, once", async () => {
  const b = browser();
  assert.equal(await b.take(), null);
  assert.deepEqual(await b.share({ title: "Demo Porch Light", text: "Listen", url: S }, [song("Demo Porch Light \u00e9\u{1F3B5}.mp3", 4321)]), [303, "/songs/new?shared=1"]);
  const got = await b.take();
  assert.deepEqual([got.title, got.text, got.lost], ["Demo Porch Light", `Listen\n${S}`, undefined]);
  assert.deepEqual([got.files[0].name, got.files[0].type, got.files[0].size], ["Demo Porch Light \u00e9\u{1F3B5}.mp3", "audio/mpeg", 4321]);
  assert.equal(new Uint8Array(await got.files[0].arrayBuffer())[4320], 7);
  assert.equal(b.size(), 0, "nothing stays behind");
  assert.equal(await b.take(), null);
});

test("a link said twice stays once, and an empty file box is no file", async () => {
  const b = browser();
  await b.share({ text: `Demo ${S}`, url: S }, [new File([], "", { type: "application/octet-stream" })]);
  assert.deepEqual(await b.take(), { title: "", text: `Demo ${S}`, files: [] });
});

test("several shares wait in order, only the newest five, and two tabs never get the same one", async () => {
  const b = browser();
  for (let n = 1; n <= 7; n++) await b.share({ text: `Demo ${n}` }, [song(`${n}.mp3`)]);
  assert.equal(b.size(), 10);
  const [x, y] = await Promise.all([b.take(), b.take()]);
  const rest = [await b.take(), await b.take(), await b.take()];
  assert.deepEqual([x, y, ...rest].map((s) => s.text).sort(), [3, 4, 5, 6, 7].map((n) => `Demo ${n}`));
  assert.equal(await b.take(), null);
});

test("only songs and ZIPs are kept, and not too many or too big", async () => {
  const b = browser();
  await b.share({}, [song("a.mp3"), song("photo.jpg", 10, "image/jpeg"), song("b.WAV", 10, ""), song("c.zip", 10, "application/zip"), song("noname", 10, "audio/x-m4a")]);
  assert.deepEqual((await b.take()).files.map((f) => f.name), ["a.mp3", "b.WAV", "c.zip", "noname"]);
  await b.share({}, Array.from({ length: 25 }, (_, n) => song(`${n}.mp3`, 5)));
  const many = await b.take();
  assert.deepEqual([many.files.length, many.lost], [20, true]);
  const huge = song("huge.wav");
  Object.defineProperty(huge, "size", { value: 300 * 1024 * 1024 });
  const form = { get: () => null, getAll: () => [huge, song("ok.mp3")] };
  const f = globalThis.FormData;
  globalThis.FormData = class { append() {} get = form.get; getAll = form.getAll; };
  await b.share({});
  globalThis.FormData = f;
  const cut = await b.take();
  assert.deepEqual([cut.files.map((x) => x.name), cut.lost], [["ok.mp3"], true]);
});

test("long words are cut", async () => {
  const b = browser();
  await b.share({ title: "t".repeat(9000), text: "x".repeat(90_000) });
  const got = await b.take();
  assert.deepEqual([got.title.length, got.text.length], [300, 4000]);
});

test("a full phone or a broken share still opens the box", async () => {
  const b = browser({ room: 600 });
  assert.deepEqual(await b.share({ text: S }, [song("a.mp3", 5000)]), [303, "/songs/new?shared=1"]);
  assert.deepEqual(await b.take(), { title: "", text: S, files: [], lost: true });
  assert.deepEqual(await b.share({ text: "x".repeat(3000) }), [303, "/songs/new?shared=1&missed=1"]);
  assert.deepEqual(await b.share({}, [], true), [303, "/songs/new?shared=1&missed=1"]);
});

test("what nobody came back for is gone after a day, and other old caches still go", async () => {
  const b = browser();
  await b.share({ text: S }, [song("a.mp3")]);
  await b.caches.open("onus-assets-v3");
  await b.activate();
  assert.deepEqual([b.stores.has("onus-assets-v3"), b.size()], [false, 2]);
  b.clock.at += DAY + 1;
  assert.equal(await b.take(), null);
  assert.equal(b.size(), 0);
  const c = browser();
  await c.share({ text: S });
  c.clock.at += DAY + 1;
  await c.visit();
  assert.equal(c.size(), 0);
});
