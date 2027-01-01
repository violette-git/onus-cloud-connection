// Checks the installable app pieces: manifest, icons, service worker route filter, and pure helpers.
//
//   npm run test:pwa
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";
import { canRegisterServiceWorker, installMode, isAndroidDevice, isInAppBrowser, isIosDevice, isMobileDevice } from "../src/lib/pwaCore.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pub = (p) => join(root, "public", p.replace(/^\//, ""));

/** Width and height from a PNG's IHDR chunk. */
function pngSize(file) {
  const b = readFileSync(file);
  assert.equal(b.toString("ascii", 1, 4), "PNG", `${file} is not a PNG`);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

const manifest = JSON.parse(readFileSync(pub("manifest.webmanifest"), "utf8"));

test("manifest fields", () => {
  assert.equal(manifest.name, "ONUS SOCIAL");
  assert.equal(manifest.short_name, "ONUS");
  assert.equal(manifest.id, "/");
  assert.equal(manifest.start_url, "/?source=pwa");
  assert.equal(manifest.scope, "/");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.background_color, "#0E0D0B");
  assert.equal(manifest.theme_color, "#0E0D0B");
  assert.deepEqual(manifest.categories, ["music", "social"]);
  assert.equal(manifest.orientation, undefined);
  assert.ok(manifest.description && /radio/i.test(manifest.description));
  const html = readFileSync(join(root, "index.html"), "utf8");
  const meta = html.match(/<meta name="description" content="([^"]+)"/);
  assert.equal(manifest.description, meta?.[1], "manifest description matches index.html");
});

test("manifest icons exist at their stated sizes", () => {
  const want = (size, purpose) => manifest.icons.find((i) => i.sizes === `${size}x${size}` && i.purpose === purpose);
  assert.ok(want(192, "any"), "192 any");
  assert.ok(want(512, "any"), "512 any");
  assert.ok(want(512, "maskable"), "512 maskable");
  for (const icon of manifest.icons) {
    assert.equal(icon.type, "image/png");
    assert.ok(existsSync(pub(icon.src)), `${icon.src} exists`);
    const [w, h] = pngSize(pub(icon.src));
    assert.equal(`${w}x${h}`, icon.sizes, icon.src);
  }
});

test("shortcuts point inside the app and have 96px icons", () => {
  assert.ok(manifest.shortcuts.length >= 2 && manifest.shortcuts.length <= 4);
  for (const s of manifest.shortcuts) {
    assert.ok(s.name && s.url.startsWith("/"), s.name);
    for (const icon of s.icons) assert.deepEqual(pngSize(pub(icon.src)), [96, 96], icon.src);
  }
  const urls = manifest.shortcuts.map((s) => s.url.split(/[?#]/)[0]);
  assert.ok(urls.includes("/radio"));
});

test("a song can be shared to the installed app", () => {
  const t = manifest.share_target;
  assert.deepEqual([t.action, t.method, t.enctype], ["/songs/shared", "POST", "multipart/form-data"]);
  assert.deepEqual([t.params.title, t.params.text, t.params.url, t.params.files[0].name], ["title", "text", "url", "files"]);
  for (const kind of ["audio/*", ".mp3", ".m4a", ".wav", ".zip"]) assert.ok(t.params.files[0].accept.includes(kind), kind);
  const worker = readFileSync(join(root, "scripts/build-worker.mjs"), "utf8");
  assert.match(worker, /"\/songs\/\*"/, "the worker answers it when the service worker doesn't");
});

test("no dashes in manifest and offline page text", () => {
  for (const f of ["manifest.webmanifest", "offline.html"]) assert.doesNotMatch(readFileSync(pub(f), "utf8"), /[\u2013\u2014]/, f);
});

test("index.html links the manifest and app meta tags", () => {
  const html = readFileSync(join(root, "index.html"), "utf8");
  assert.match(html, /<link rel="manifest" href="\/manifest.webmanifest"/);
  assert.match(html, /<meta name="theme-color" content="#0E0D0B"/);
  assert.match(html, /apple-touch-icon/);
  assert.match(html, /<meta name="mobile-web-app-capable" content="yes"/);
  assert.match(html, /<meta name="apple-mobile-web-app-capable" content="yes"/);
  assert.match(html, /<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"/);
  assert.match(html, /<meta name="apple-mobile-web-app-title" content="ONUS"/);
});

test("sw.js and the manifest stay static (not sent to _worker.js) and are not cached", () => {
  const src = readFileSync(join(root, "scripts/build-worker.mjs"), "utf8");
  const include = JSON.parse(src.match(/include:\s*(\[[^\]]*\])/)[1]);
  const matches = (pattern, path) => new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`).test(path);
  for (const path of ["/sw.js", "/manifest.webmanifest", "/offline.html", "/icons/icon-192.png"]) {
    assert.ok(!include.some((p) => matches(p, path)), `${path} must not run the worker`);
  }
  const headers = readFileSync(pub("_headers"), "utf8");
  assert.match(headers, /^\/sw\.js\n\s+Cache-Control: no-cache/m);
});

// Load public/sw.js with a stand-in `self`, then test its routeFor.
const swSource = readFileSync(pub("sw.js"), "utf8");
const handlers = {};
const ctx = vm.createContext({ self: { addEventListener: (t, f) => (handlers[t] = f), location: { origin: "https://onus.social" } }, URL, caches: {} });
vm.runInContext(swSource, ctx, { filename: "sw.js" });
const routeFor = ctx.routeFor;
const O = "https://onus.social";
const req = (url, extra = {}) => ({ url, method: "GET", mode: "cors", destination: "", headers: { get: () => null }, ...extra });

test("sw.js registers install, activate and fetch handlers", () => {
  for (const t of ["install", "activate", "fetch", "message"]) assert.equal(typeof handlers[t], "function", t);
  assert.match(swSource, /const VERSION = "/);
  // A new version waits for open tabs to close, so a playing radio is never cut mid song.
  assert.doesNotMatch(handlers.install.toString(), /skipWaiting/, "install must not skip waiting");
});

test("sw.js never keeps the home page in place of a site file", () => {
  const ok = ctx.assetLooksRight;
  assert.equal(typeof ok, "function");
  assert.equal(ok("/assets/Explore-abc.js", "text/html; charset=utf-8"), false);
  assert.equal(ok("/assets/index-abc.css", "text/html"), false);
  assert.equal(ok("/assets/font.woff2", "text/html"), false);
  assert.equal(ok("/assets/Explore-abc.js", "application/javascript"), true);
  assert.equal(ok("/assets/index-abc.css", "text/css"), true);
  assert.equal(ok("/offline.html", "text/html"), true);
  assert.equal(ok("/assets/Explore-abc.js", null), true);
  assert.match(swSource, /const VERSION = "v([3-9]|\d\d)"/, "never back to the caches from before the fix");
});

test("sw.js keeps the offline page's content, not Cloudflare's redirect to it", async () => {
  const kept = new Map();
  const cache = { put: async (path, res) => void kept.set(path, res) };
  ctx.Response = Response;
  ctx.fetch = async () => ({ ok: true, redirected: true, headers: new Headers({ "content-type": "text/html" }), blob: async () => new Blob(["Dead air"]) });
  await ctx.keepPlain(cache, "/offline.html");
  assert.equal(kept.get("/offline.html").redirected, false);
  assert.equal(await kept.get("/offline.html").text(), "Dead air");
  ctx.fetch = async () => ({ ok: false, status: 500 });
  await assert.rejects(ctx.keepPlain(cache, "/offline.html"));
  assert.equal(ctx.cacheable({ ok: true, status: 200, type: "basic", redirected: true, headers: new Headers() }, "/offline.html"), false);
});

test("sw.js handles page loads, hashed assets and icons", () => {
  assert.equal(routeFor(req(`${O}/`, { mode: "navigate", destination: "document" }), O), "navigate");
  assert.equal(routeFor(req(`${O}/radio`, { mode: "navigate", destination: "document" }), O), "navigate");
  assert.equal(routeFor(req(`${O}/songs/abc`, { mode: "navigate" }), O), "navigate");
  assert.equal(routeFor(req(`${O}/songs/shared`, { method: "POST", mode: "navigate" }), O), "shared");
  assert.equal(routeFor(req(`${O}/assets/index-abc123.js`, { destination: "script" }), O), "asset");
  assert.equal(routeFor(req(`${O}/assets/archivo-latin-wdth-normal.woff2`, { destination: "font" }), O), "asset");
  assert.equal(routeFor(req(`${O}/icons/icon-192.png`, { destination: "image" }), O), "static");
  assert.equal(routeFor(req(`${O}/manifest.webmanifest`, { destination: "manifest" }), O), "static");
});

test("sw.js refuses api, radio, streams, audio, other sites and non GET", () => {
  const refuse = [
    req(`${O}/api/chat/rooms`),
    req(`${O}/api/account/delete`, { mode: "navigate" }),
    req(`${O}/radio/status`),
    req(`${O}/radio/now`),
    req(`${O}/radio/audio/abc.mp3`, { destination: "audio" }),
    req(`${O}/radio/x`, { mode: "navigate" }),
    req(`${O}/og/song/abc.png`, { destination: "image" }),
    req(`${O}/live/index.m3u8`),
    req(`${O}/live/seg001.ts`),
    req(`${O}/live/seg001.m4s`),
    req(`${O}/assets/clip.mp3`, { destination: "audio" }),
    req(`${O}/assets/thing.js`, { headers: { get: (n) => (n.toLowerCase() === "range" ? "bytes=0-" : null) } }),
    req(`${O}/somefile.wav`),
    req(`${O}/assets/index-abc.js`, { method: "POST" }),
    req(`${O}/`, { method: "POST", mode: "navigate" }),
    req(`${O}/songs/shared`, { method: "POST" }),
    req(`${O}/songs/new`, { method: "POST", mode: "navigate" }),
    req("https://onus.social.evil.example/songs/shared", { method: "POST", mode: "navigate" }),
    req(`${O}/assets/index-abc.js`, { method: "HEAD" }),
    req("https://lskrhgtxospgnjucjtdp.supabase.co/rest/v1/songs"),
    req("https://radio.onus.social/live.m3u8"),
    req("https://radio.onus.social/now"),
    req("https://pub-123.r2.dev/song.mp3"),
    req("https://onus.social.evil.example/assets/x.js"),
    req(`${O}/sw.js`),
    req(`${O}/og-default.png`, { destination: "image" }),
  ];
  for (const r of refuse) assert.equal(routeFor(r, O), null, `${r.method} ${r.url} ${r.mode}`);
});

test("pure helpers", () => {
  assert.equal(canRegisterServiceWorker({ protocol: "https:", hostname: "onus.social" }), true);
  assert.equal(canRegisterServiceWorker({ protocol: "http:", hostname: "localhost" }), true);
  assert.equal(canRegisterServiceWorker({ protocol: "http:", hostname: "192.168.1.4" }), false);
  assert.equal(isIosDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)", "iPhone", 5), true);
  assert.equal(isIosDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "MacIntel", 5), true);
  assert.equal(isIosDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "MacIntel", 0), false);
  assert.equal(isIosDevice("Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile", "Linux armv8l", 5), false);
  assert.equal(isMobileDevice("Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile", false), true);
  assert.equal(isMobileDevice("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", false), false);
  assert.equal(installMode({ standalone: true, hasPrompt: true, ios: false }), "installed");
  assert.equal(installMode({ standalone: false, hasPrompt: true, ios: false }), "prompt");
  assert.equal(installMode({ standalone: false, hasPrompt: false, ios: true }), "ios");
  assert.equal(installMode({ standalone: false, hasPrompt: false, ios: false }), "none");
  assert.equal(installMode({ standalone: false, hasPrompt: false, ios: false, android: true }), "android");
  assert.equal(installMode({ standalone: false, hasPrompt: true, ios: false, android: true }), "prompt");
  assert.equal(installMode({ standalone: false, hasPrompt: false, ios: false, android: true, inApp: true }), "inapp");
  assert.equal(installMode({ standalone: true, hasPrompt: false, ios: false, android: true, inApp: true }), "installed");
  assert.equal(isAndroidDevice("Mozilla/5.0 (Linux; Android 14; SM-S918U) Chrome/131 Mobile Safari/537.36"), true);
  assert.equal(isInAppBrowser("Mozilla/5.0 (Linux; Android 14; SM-S918U; wv) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36"), true);
  assert.equal(isInAppBrowser("Mozilla/5.0 (Linux; Android 14; SM-S918U) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36"), false);
  assert.equal(isInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Instagram 300.0"), true);
});

test("sw.js fetch handler: offline page when the network fails, untouched requests pass by", async () => {
  const store = new Map();
  const cache = {
    match: async (r) => store.get(typeof r === "string" ? r : new URL(r.url).pathname) ?? undefined,
    put: async (r, res) => store.set(typeof r === "string" ? r : new URL(r.url).pathname, res),
    keys: async () => [...store.keys()],
    delete: async (k) => store.delete(k),
  };
  let online = true;
  const h = {};
  const c = vm.createContext({
    self: { addEventListener: (t, f) => (h[t] = f), location: { origin: O }, registration: {}, clients: { claim: async () => {} } },
    URL,
    Response,
    caches: { open: async () => cache, match: cache.match, keys: async () => ["onus-shell-v0", "other-app"], delete: async () => true },
    fetch: async (r) => {
      if (!online) throw new TypeError("Failed to fetch");
      return new Response(typeof r === "string" ? `cached ${r}` : `net ${r.url}`, { status: 200 });
    },
  });
  vm.runInContext(swSource, c);
  let waited;
  h.install({ waitUntil: (p) => (waited = p) });
  await waited;
  assert.ok(store.has("/offline.html"), "offline page cached on install");

  const run = (r) => {
    let out = null;
    const waits = [];
    h.fetch({ request: r, preloadResponse: Promise.resolve(undefined), respondWith: (p) => (out = p), waitUntil: (p) => waits.push(p) });
    return out;
  };
  const nav = req(`${O}/explore`, { mode: "navigate" });
  assert.equal(await (await run(nav)).text(), `net ${O}/explore`);
  online = false;
  assert.equal(await (await run(nav)).text(), "cached /offline.html");
  assert.equal(run(req(`${O}/api/chat`)), null, "api not intercepted");
  assert.equal(run(req("https://radio.onus.social/live.m3u8")), null, "stream not intercepted");
});
