// Link preview checks: HTML head rewriting, escaping, route matching, the worker end to end with
// a fake Supabase and fake Pages assets, and the PNG card renderer (with timings).
//
//   npm run test:og                 run everything, write sample cards
//   npm run og:default              only redraw public/og-default.png
//
// Sample cards go to $OG_SAMPLES (default /mnt/project-files/onus/design/og-samples when it
// exists, else .og-samples/). All data here is labeled demo data.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { build } from "rolldown";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = join(root, "node_modules", ".cache", "og-test");
mkdirSync(tmp, { recursive: true });
const SUPA = "https://demo-project.supabase.co";
const KEY = "sb_publishable_demo";

async function bundle(input, name, define = {}) {
  const file = join(tmp, `${name}-${Date.now()}.mjs`);
  await build({ input: join(root, input), platform: "node", logLevel: "warn", transform: { define }, output: { file, format: "esm" } });
  return import(pathToFileURL(file).href);
}

const card = await bundle("src/og/card.ts", "card");
const deflate = (b) => deflateSync(b);

/** Finds a seed whose plate is the acid interlock pattern (the brand tile) for the default card. */
function defaultSeed(plate) {
  for (let i = 0; i < 5000; i++) {
    const s = `onus-signal-${i}`;
    const spec = plate.plateSpec(s);
    if (spec.ink === "#D7FF3F" && spec.pattern === "interlock") return s;
  }
  return "onus-signal";
}
const plate = await bundle("src/lib/plate.ts", "plate");
const DEFAULT_CARD = {
  kind: "On air",
  title: "24/7 radio for AI musicians on any tool",
  seed: defaultSeed(plate),
  tags: ["radio", "songs", "collabs"],
};

async function writeDefault() {
  const png = await card.renderCard(DEFAULT_CARD, deflate);
  writeFileSync(join(root, "public", "og-default.png"), png);
  console.log(`public/og-default.png ${(png.length / 1024).toFixed(1)} KiB (seed ${DEFAULT_CARD.seed})`);
  return png;
}

if (process.argv.includes("--default-only")) {
  await writeDefault();
  process.exit(0);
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

/* ------------------------------------------------------------------ */
/* meta.ts                                                             */
/* ------------------------------------------------------------------ */
const meta = await bundle("src/og/meta.ts", "meta");
const ID = "3f1c2a7e-1b2c-4d5e-8f90-123456789abc";
const ID2 = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const SHELL = readFileSync(join(root, existsSync(join(root, "dist/index.html")) ? "dist/index.html" : "index.html"), "utf8");

await test("escapeAttr escapes all five", () => {
  assert.equal(meta.escapeAttr(`a&b<c>d"e'f`), "a&amp;b&lt;c&gt;d&quot;e&#39;f");
  assert.equal(meta.escapeAttr("&amp;"), "&amp;amp;");
});

await test("truncate collapses, strips control chars and cuts at a word", () => {
  assert.equal(meta.truncate("  a\n\tb\u0000c  ", 50), "a b c");
  const t = meta.truncate("one two three four five six seven eight nine ten", 20);
  assert.ok(Array.from(t).length <= 20, t);
  assert.ok(t.endsWith("…"));
  assert.ok(!t.includes("  "));
  // Emoji count as one character and are never split in half.
  const e = meta.truncate("🎵".repeat(30), 10);
  assert.equal(Array.from(e).length, 10);
  assert.ok(!/[\uD800-\uDFFF](?![\uDC00-\uDFFF])/.test(e.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, "")));
});

await test("page and image routes match only strict ids and handles", () => {
  assert.deepEqual(meta.matchPage(`/songs/${ID}`), { kind: "song", key: ID });
  assert.deepEqual(meta.matchPage(`/songs/${ID.toUpperCase()}/`), { kind: "song", key: ID });
  assert.deepEqual(meta.matchPage("/u/demo_creator"), { kind: "profile", key: "demo_creator" });
  assert.deepEqual(meta.matchPage(`/requests/${ID}`), { kind: "request", key: ID });
  assert.deepEqual(meta.matchPage(`/collabs/${ID}`), { kind: "collab", key: ID });
  for (const p of ["/songs/new", `/songs/${ID}/family`, "/u/ab", "/u/a%22b%3Cc", "/u/demo_creator/followers", "/requests/new", "/collabs/x", "/songs/%E0%A4%A", `/sealed/${ID}`, "/"])
    assert.equal(meta.matchPage(p), null, p);
  assert.deepEqual(meta.matchImage(`/og/song/${ID}.png`), { kind: "song", key: ID });
  assert.deepEqual(meta.matchImage("/og/u/demo_creator.png"), { kind: "profile", key: "demo_creator" });
  for (const p of ["/og/song/x.png", `/og/songs/${ID}.png`, `/og/song/${ID}.jpg`, "/og/u/<script>.png", "/og/u/../x.png"]) assert.equal(meta.matchImage(p), null, p);
});

await test("restPath asks for explicit public columns only", () => {
  for (const kind of ["song", "profile", "request", "collab"]) {
    const p = meta.restPath({ kind, key: kind === "profile" ? "demo_creator" : ID });
    assert.ok(p.includes("select="), p);
    assert.ok(!p.includes("select=*"), p);
    assert.ok(!/suno_url|token|email|avatar_url|message|lyric|recipient/.test(p), p);
    assert.ok(p.endsWith("&limit=1"), p);
  }
});

const songRow = (over = {}) => [{ id: ID, title: "Night Bus Hymn", description: "Demo data: a slow synth song.", genres: ["synthwave", "lofi"], owner: { handle: "demo_creator", display_name: "Demo Creator" }, ...over }];

await test("toItem rejects missing, mismatched or malformed rows", () => {
  const t = { kind: "song", key: ID };
  assert.equal(meta.toItem(t, []), null);
  assert.equal(meta.toItem(t, null), null);
  assert.equal(meta.toItem(t, { message: "permission denied" }), null);
  assert.equal(meta.toItem(t, songRow({ id: ID2 })), null);
  assert.equal(meta.toItem(t, songRow({ title: "  " })), null);
  assert.equal(meta.toItem(t, [...songRow(), ...songRow()]), null);
  const it = meta.toItem(t, songRow({ owner: { handle: "bad handle!", display_name: "x" } }));
  assert.equal(it.handle, null);
  assert.equal(meta.toItem({ kind: "profile", key: "demo_creator" }, [{ id: ID, handle: "Demo_Creator", display_name: null }]), null);
});

await test("injectMeta replaces the block and title, escapes everything", () => {
  const evil = `"><script>alert(1)</script><meta x='`;
  const item = meta.toItem({ kind: "song", key: ID }, songRow({ title: evil, description: `</title><img src=x onerror=alert(1)> & more`, owner: { handle: "demo_creator", display_name: evil } }));
  const m = meta.itemMeta(item, "https://onus.example");
  const out = meta.injectMeta(SHELL, m);
  assert.ok(!out.includes("<script>alert"), "raw script tag leaked");
  assert.ok(!out.includes("<img src=x"), "raw img tag leaked");
  assert.ok(!out.includes("content=\"\"><"), "attribute break-out");
  assert.equal((out.match(/<!--og:start-->/g) ?? []).length, 1);
  assert.equal((out.match(/<title>/g) ?? []).length, 1);
  assert.ok(out.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  // Every meta/link tag in the head parses as name/property + one quoted attribute value.
  const head = out.slice(out.indexOf("<!--og:start-->"), out.indexOf("<!--og:end-->"));
  for (const tag of head.match(/<(meta|link)[^>]*>/g)) assert.match(tag, /^<(meta|link) (name|property|rel)="[^"<>]*" (content|href)="[^"<>]*" \/>$/, tag);
  assert.ok(out.includes(`<meta property="og:image" content="https://onus.example/og/song/${ID}.png?v=`));
  assert.ok(out.includes(`<meta property="og:url" content="https://onus.example/songs/${ID}" />`));
  assert.ok(out.includes('<meta name="twitter:card" content="summary_large_image" />'));
  // The rest of the document is untouched (apart from the title).
  const rest = (s) => s.slice(s.indexOf("<!--og:end-->") + 13).replace(/<title>[\s\S]*?<\/title>/, "<title/>");
  assert.equal(rest(out), rest(SHELL));
  assert.equal(out.slice(0, out.indexOf("<!--og:start-->")), SHELL.slice(0, SHELL.indexOf("<!--og:start-->")));
});

await test("og:image never carries a URL from the row", () => {
  const item = meta.toItem({ kind: "song", key: ID }, songRow({ suno_url: "https://evil.example/x.png", avatar_url: "https://evil.example/a.png" }));
  const head = meta.headTags(meta.itemMeta(item, "https://onus.example"));
  assert.ok(!head.includes("evil.example"));
  for (const u of head.match(/https?:\/\/[^"\s]+/g)) assert.ok(u.startsWith("https://onus.example/"), u);
});

await test("titles and descriptions are truncated", () => {
  const item = meta.toItem({ kind: "song", key: ID }, songRow({ title: "word ".repeat(60), description: "long ".repeat(200) }));
  const m = meta.itemMeta(item, "https://onus.example");
  assert.ok(Array.from(m.title).length <= 80 + " by @demo_creator | ONUS".length, m.title);
  assert.ok(Array.from(m.description).length <= 180, String(m.description.length));
});

await test("cardVersion changes with what the card shows", () => {
  const a = meta.toItem({ kind: "song", key: ID }, songRow());
  const b = meta.toItem({ kind: "song", key: ID }, songRow({ title: "Night Bus Hymn II" }));
  const c = meta.toItem({ kind: "song", key: ID }, songRow({ description: "changed body only" }));
  assert.notEqual(meta.cardVersion(a), meta.cardVersion(b));
  assert.equal(meta.cardVersion(a), meta.cardVersion(c));
  assert.match(meta.cardVersion(a), /^[0-9a-z]{1,12}$/);
});

await test("each kind has sensible copy", () => {
  const o = "https://onus.example";
  const p = meta.itemMeta(meta.toItem({ kind: "profile", key: "demo_creator" }, [{ id: ID, handle: "demo_creator", display_name: "Demo Creator", bio: "", genres: [] }]), o);
  assert.equal(p.title, "Demo Creator (@demo_creator) | ONUS");
  assert.ok(p.image.startsWith(`${o}/og/u/demo_creator.png?v=`));
  const r = meta.itemMeta(meta.toItem({ kind: "request", key: ID }, [{ id: ID, title: "Wedding song", brief: "Demo data: a first dance.", genres: [], requester: { handle: "demo_you", display_name: null } }]), o);
  assert.equal(r.title, "Song request: Wedding song | ONUS");
  const c = meta.itemMeta(meta.toItem({ kind: "collab", key: ID }, [{ id: ID, title: "Need a vocalist", description: "", looking_for: ["vocals"], genres: [], author: [{ handle: "demo_you", display_name: null }] }]), o);
  assert.equal(c.description, "Looking for vocals. A collab by @demo_you on ONUS.");
  assert.equal(meta.defaultMeta(o).image, `${o}/og-default.png?v=3`);
});

await test("index.html keeps the default block with absolute image URLs", () => {
  const src = readFileSync(join(root, "index.html"), "utf8");
  assert.ok(src.includes("<!--og:start-->") && src.includes("<!--og:end-->"));
  if (existsSync(join(root, "dist/index.html"))) {
    const d = readFileSync(join(root, "dist/index.html"), "utf8");
    assert.ok(d.includes('<meta property="og:image" content="https://'), "built og:image is not absolute");
    assert.ok(!d.includes("%VITE_SITE_URL%"));
  }
});

/* ------------------------------------------------------------------ */
/* worker.ts end to end                                                */
/* ------------------------------------------------------------------ */
const worker = (await bundle("src/og/worker.ts", "worker", { __SUPABASE_URL__: JSON.stringify(SUPA), __SUPABASE_KEY__: JSON.stringify(KEY) })).default;
const DEFAULT_PNG = existsSync(join(root, "public/og-default.png")) ? readFileSync(join(root, "public/og-default.png")) : new Uint8Array([137, 80, 78, 71]);

function harness(db) {
  const calls = [];
  const store = new Map();
  globalThis.caches = {
    default: {
      match: async (k) => store.get(String(k))?.clone(),
      put: async (k, r) => void store.set(String(k), r),
    },
  };
  globalThis.fetch = async (input, init = {}) => {
    const u = String(input);
    calls.push({ url: u, headers: init.headers });
    if (!u.startsWith(`${SUPA}/rest/v1/`)) throw new Error(`unexpected fetch ${u}`);
    const path = u.slice(`${SUPA}/rest/v1/`.length);
    const table = path.split("?")[0];
    const q = new URLSearchParams(path.split("?")[1]);
    const col = q.has("handle") ? "handle" : "id";
    const want = (q.get(col) ?? "").replace(/^eq\./, "");
    if (db === "down") return new Response("oops", { status: 503 });
    const rows = (db[table] ?? []).filter((r) => r[col] === want);
    return new Response(JSON.stringify(rows), { headers: { "content-type": "application/json" } });
  };
  const env = {
    ASSETS: {
      fetch: async (input) => {
        const u = new URL(typeof input === "string" ? input : input.url);
        if (u.pathname === "/og-default.png") return new Response(DEFAULT_PNG, { headers: { "content-type": "image/png" } });
        if (u.pathname.endsWith("/family")) return new Response("nope", { status: 404 });
        return new Response(SHELL, { headers: { "content-type": "text/html; charset=utf-8", etag: '"abc"' } });
      },
    },
  };
  const waits = [];
  const ctx = { waitUntil: (p) => waits.push(p) };
  const run = async (path, method = "GET") => {
    const res = await worker.fetch(new Request(`https://onus.example${path}`, { method }), env, ctx);
    await Promise.all(waits.splice(0));
    return res;
  };
  return { run, calls, store };
}

const DB = {
  songs: songRow({ title: `Ünïcödé & "quotes" <b>bold</b> 🎵` }),
  profiles: [{ id: ID2, handle: "demo_creator", display_name: "Demo Creator", bio: "Demo data bio.", genres: ["synthwave"] }],
  song_requests: [{ id: ID, title: "Demo request", brief: "Demo data brief.", genres: [], status: "open", requester: { handle: "demo_you", display_name: null } }],
  collab_posts: [{ id: ID, title: "Demo collab", description: "", looking_for: ["vocals"], genres: [], status: "open", author: { handle: "demo_you", display_name: null } }],
};

await test("song cards name the tool the song was made with, and ignore unknown tools", () => {
  const o = "https://onus.example";
  const card = (over) => meta.itemMeta(meta.toItem({ kind: "song", key: ID }, songRow({ description: "", genres: [], ...over })), o);
  assert.match(card({ made_with: "treblo" }).description, /^A Treblo song by @demo_creator on ONUS, a home for AI musicians\.$/);
  assert.match(card({ made_with: "eleven_music" }).description, /^An Eleven Music song by/);
  assert.match(card({ made_with: "suno" }).description, /^A Suno song by/);
  assert.match(card({ made_with: "<script>" }).description, /^A song by/);
  assert.match(card({}).description, /^A song by/);
  assert.doesNotMatch(card({ made_with: "udio" }).description, /Suno/);
});
await test("worker: song page gets item tags, publishable key only", async () => {
  const h = harness(DB);
  const res = await h.run(`/songs/${ID}`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("x-onus-preview"), "item");
  assert.equal(res.headers.get("etag"), null);
  const html = await res.text();
  assert.ok(html.includes("<title>Ünïcödé &amp; &quot;quotes&quot; &lt;b&gt;bold&lt;/b&gt; 🎵 by @demo_creator | ONUS</title>"), html.slice(0, 600));
  assert.ok(html.includes('<div id="root"></div>'));
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].headers.apikey, KEY);
  assert.equal(h.calls[0].headers.authorization ?? h.calls[0].headers.Authorization, undefined);
  // The page view drew the card in the background, under the exact og:image URL.
  const img = html.match(/<meta property="og:image" content="([^"]+)"/)[1];
  assert.ok(h.store.has(img.replace(/&amp;/g, "&")), `card not warmed: ${img}`);
  // Second view comes from the edge data cache.
  await h.run(`/songs/${ID}`);
  assert.equal(h.calls.length, 1);
});

await test("worker: profile, request and collab pages", async () => {
  const h = harness(DB);
  for (const [p, t] of [["/u/demo_creator", "Demo Creator (@demo_creator) | ONUS"], [`/requests/${ID}`, "Song request: Demo request | ONUS"], [`/collabs/${ID}`, "Collab: Demo collab | ONUS"]]) {
    const html = await (await h.run(p)).text();
    assert.ok(html.includes(`<title>${t}</title>`), p);
  }
});

await test("worker: missing, hidden (RLS) or failing rows fall back to the default card", async () => {
  for (const db of [{}, "down"]) {
    const h = harness(db);
    const res = await h.run(`/songs/${ID2}`);
    assert.equal(res.headers.get("x-onus-preview"), "default");
    const html = await res.text();
    assert.ok(html.includes("<title>ONUS: free 24/7 radio and a home for AI musicians</title>"));
    assert.ok(html.includes('content="https://onus.example/og-default.png?v=3"'));
    const img = await h.run(`/og/song/${ID2}.png`);
    assert.equal(img.headers.get("content-type"), "image/png");
    assert.equal(img.headers.get("cache-control"), "public, max-age=300");
  }
});

await test("worker: other paths pass straight to static assets", async () => {
  const h = harness(DB);
  for (const p of ["/songs/new", `/sealed/${ID}`, "/u/demo_creator/followers", "/og/song/nope.png"]) {
    const res = await h.run(p);
    assert.equal(res.headers.get("x-onus-preview"), null, p);
  }
  const deep = await h.run(`/songs/${ID}/family`);
  assert.equal(deep.status, 200, "deep client route falls back to the app shell");
  assert.match(await deep.text(), /og:start/);
  const post = await h.run(`/songs/${ID}`, "POST");
  assert.equal(post.headers.get("x-onus-preview"), null);
  assert.equal(h.calls.length, 0);
});

await test("worker: card image renders, is cached and HEAD has no body", async () => {
  const h = harness(DB);
  const res = await h.run(`/og/song/${ID}.png?v=abc123`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "image/png");
  assert.equal(res.headers.get("cache-control"), "public, max-age=86400");
  const buf = new Uint8Array(await res.arrayBuffer());
  assert.deepEqual([...buf.slice(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const dv = new DataView(buf.buffer);
  assert.equal(dv.getUint32(16), 1200);
  assert.equal(dv.getUint32(20), 630);
  assert.ok(h.store.has(`https://onus.example/og/song/${ID}.png?v=abc123`));
  const calls = h.calls.length;
  const again = await h.run(`/og/song/${ID}.png?v=abc123`);
  assert.equal((await again.arrayBuffer()).byteLength, buf.length);
  assert.equal(h.calls.length, calls);
  const head = await h.run(`/og/song/${ID}.png?v=abc123`, "HEAD");
  assert.equal(head.body, null);
  // A junk version is not part of the cache key.
  await h.run(`/og/song/${ID}.png?v=${"x".repeat(40)}`);
  assert.ok(h.store.has(`https://onus.example/og/song/${ID}.png`));
});

/* ------------------------------------------------------------------ */
/* /sitemap.xml (fake Supabase, demo data)                             */
/* ------------------------------------------------------------------ */
const sm = await bundle("src/og/sitemap.ts", "sitemap");
function sitemapHarness(db) {
  const calls = [];
  const store = new Map();
  globalThis.caches = { default: { match: async (k) => store.get(String(k))?.clone(), put: async (k, r) => void store.set(String(k), r) } };
  globalThis.fetch = async (input, init = {}) => {
    const u = String(input);
    calls.push({ url: u, headers: init.headers });
    if (db === "down") return new Response("oops", { status: 503 });
    const table = u.slice(`${SUPA}/rest/v1/`.length).split("?")[0];
    return new Response(JSON.stringify(db[table] ?? []), { headers: { "content-type": "application/json" } });
  };
  const env = { ASSETS: { fetch: async () => new Response("static", { status: 404 }) } };
  const waits = [];
  const ctx = { waitUntil: (p) => waits.push(p) };
  const run = async (path, method = "GET") => {
    const res = await worker.fetch(new Request(`https://onus.example${path}`, { method }), env, ctx);
    await Promise.all(waits.splice(0));
    return res;
  };
  return { run, calls, store };
}
await test("sitemap: static pages, public songs and profiles, valid escaped XML", async () => {
  const h = sitemapHarness({
    songs: [{ id: ID, created_at: "2026-12-20T10:00:00Z" }, { id: "not-a-uuid" }, { id: ID }, { id: ID2.toUpperCase(), created_at: "junk" }],
    profiles: [{ handle: "demo_creator" }, { handle: "bad handle<script>" }, { handle: "Demo_Two" }, { handle: null }],
  });
  const res = await h.run("/sitemap.xml");
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type"), /^application\/xml/);
  assert.equal(res.headers.get("cache-control"), "public, max-age=3600");
  const xml = await res.text();
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
  assert.ok(xml.trimEnd().endsWith("</urlset>"));
  for (const p of ["/", "/radio", "/explore", "/collabs", "/requests", "/terms", "/privacy", "/copyright", "/child-safety"]) assert.ok(xml.includes(`<loc>https://onus.example${p}</loc>`), p);
  assert.ok(xml.includes(`<loc>https://onus.example/songs/${ID}</loc><lastmod>2026-12-20</lastmod>`));
  assert.equal(xml.split(`/songs/${ID}<`).length - 1, 1, "duplicate song listed once");
  assert.ok(xml.includes(`<loc>https://onus.example/songs/${ID2}</loc><changefreq>`), "upper-case id lower-cased, bad date dropped");
  assert.ok(xml.includes("<loc>https://onus.example/u/demo_creator</loc>"));
  assert.ok(xml.includes("<loc>https://onus.example/u/Demo_Two</loc>"));
  assert.ok(!/not-a-uuid|script|bad handle/.test(xml), "malformed rows are skipped");
  for (const p of ["/admin", "/settings", "/inbox", "/notifications", "/me/"]) assert.ok(!xml.includes(`example${p}`), p);
  // Every tag is closed in order (a tiny well-formedness check).
  const stack = [];
  for (const m of xml.replace(/^<\?xml[^>]*\?>/, "").matchAll(/<(\/?)([a-z]+)[^>]*>/g)) {
    if (m[1]) assert.equal(stack.pop(), m[2]);
    else stack.push(m[2]);
  }
  assert.equal(stack.length, 0);
  // Only the publishable key, capped queries.
  assert.equal(h.calls.length, 2);
  for (const c of h.calls) {
    assert.equal(c.headers.apikey, KEY);
    assert.equal(c.headers.authorization ?? c.headers.Authorization, undefined);
    assert.match(c.url, /limit=5000/);
  }
  // Cached at the edge: the second request asks Supabase nothing.
  await h.run("/sitemap.xml");
  assert.equal(h.calls.length, 2);
  const head = await h.run("/sitemap.xml", "HEAD");
  assert.equal(head.body, null);
});
await test("sitemap: Supabase down still lists the public pages; escaping and caps", async () => {
  const h = sitemapHarness("down");
  const xml = await (await h.run("/sitemap.xml")).text();
  assert.ok(xml.includes("<loc>https://onus.example/radio</loc>"));
  assert.ok(!xml.includes("/songs/"));
  assert.equal(sm.escapeXml(`a&b<c>"d'`), "a&amp;b&lt;c&gt;&quot;d&apos;");
  const many = Array.from({ length: 5003 }, (_, i) => ({ id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}` }));
  const big = sm.buildSitemap("https://onus.example", { songs: many, profiles: null });
  assert.equal(big.split("/songs/").length - 1, 5000);
  assert.ok(sm.buildSitemap("https://a.example/?x=1&y=2", { songs: [], profiles: [] }).includes("https://a.example/?x=1&amp;y=2/radio"));
});

/* ------------------------------------------------------------------ */
/* POST /api/account/delete (fake Supabase and R2, demo data)          */
/* ------------------------------------------------------------------ */
function accountHarness({ rpcStatus = 200, rpcBody, bucket = true, failKey = null } = {}) {
  const calls = [];
  const deleted = [];
  const TOKEN = "demo.token.value-with-enough-length";
  globalThis.fetch = async (input, init = {}) => {
    const u = String(input);
    calls.push({ url: u, body: init.body ?? null, headers: init.headers });
    if (u === `${SUPA}/auth/v1/user`) return new Response(JSON.stringify({ id: ID }), { headers: { "content-type": "application/json" } });
    if (u.endsWith("/rpc/delete_my_account")) return new Response(JSON.stringify(rpcBody), { status: rpcStatus, headers: { "content-type": "application/json" } });
    if (u.endsWith("/rpc/account_files_purged")) return new Response("2", { headers: { "content-type": "application/json" } });
    throw new Error(`unexpected fetch ${u}`);
  };
  const env = {
    ASSETS: { fetch: async () => new Response("static") },
    ...(bucket
      ? {
          RADIO: {
            delete: async (k) => {
              if (k === failKey) throw new Error("r2 down");
              deleted.push(k);
            },
          },
        }
      : {}),
  };
  const run = (body, auth = `Bearer ${TOKEN}`) =>
    worker.fetch(
      new Request("https://onus.example/api/account/delete", { method: "POST", headers: { "content-type": "application/json", ...(auth ? { authorization: auth } : {}) }, body: JSON.stringify(body) }),
      env,
      { waitUntil() {} },
    );
  return { run, calls, deleted };
}
await test("account delete: deletes the returned R2 files and clears them from the list", async () => {
  const k1 = `radio/${"a".repeat(32)}.mp3`;
  const k2 = `collab/${"b".repeat(32)}.wav`;
  const h = accountHarness({ rpcBody: [k1, k2, k1, "../../etc/passwd", 42], failKey: null });
  const res = await h.run({ handle: "@demo_creator" });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { deleted: true, files: 2, files_removed: 2 });
  assert.deepEqual(h.deleted.sort(), [k2, k1].sort());
  const del = h.calls.find((c) => c.url.endsWith("/rpc/delete_my_account"));
  assert.deepEqual(JSON.parse(del.body), { p_handle: "@demo_creator" });
  const purge = h.calls.find((c) => c.url.endsWith("/rpc/account_files_purged"));
  assert.deepEqual(JSON.parse(purge.body).p_keys.sort(), [k1, k2].sort());
});
await test("account delete: a failed R2 delete stays listed; no bucket deletes nothing", async () => {
  const k1 = `radio/${"c".repeat(32)}.mp3`;
  const k2 = `radio/${"d".repeat(32)}.m4a`;
  const h = accountHarness({ rpcBody: [k1, k2], failKey: k2 });
  assert.deepEqual(await (await h.run({ handle: "demo_creator" })).json(), { deleted: true, files: 2, files_removed: 1 });
  assert.deepEqual(JSON.parse(h.calls.find((c) => c.url.endsWith("/rpc/account_files_purged")).body).p_keys, [k1]);
  const off = accountHarness({ rpcBody: [k1], bucket: false });
  assert.deepEqual(await (await off.run({ handle: "demo_creator" })).json(), { deleted: true, files: 1, files_removed: 0 });
  assert.ok(!off.calls.some((c) => c.url.endsWith("/rpc/account_files_purged")));
});
await test("account delete: refusals pass the database's plain words; bad input never reaches it", async () => {
  const owner = accountHarness({ rpcStatus: 400, rpcBody: { message: "This is an ONUS owner account, so it can't be deleted here" } });
  const r1 = await owner.run({ handle: "demo_creator" });
  assert.equal(r1.status, 400);
  assert.match((await r1.json()).error, /owner account/);
  const h = accountHarness({ rpcBody: [] });
  assert.equal((await h.run({ handle: "" })).status, 400);
  assert.equal((await h.run({ handle: "x y" })).status, 400);
  assert.equal((await h.run({ handle: "demo_creator" }, null)).status, 401);
  assert.ok(!h.calls.some((c) => c.url.includes("/rpc/")));
  const get = await worker.fetch(new Request("https://onus.example/api/account/delete"), { ASSETS: { fetch: async () => new Response("x") } }, { waitUntil() {} });
  assert.equal(get.status, 405);
});

await test("dist/_worker.js (when built) is one module with a fetch handler", async () => {
  const f = join(root, "dist/_worker.js");
  if (!existsSync(f)) return;
  const src = readFileSync(f, "utf8");
  assert.ok(!/(^|[;\n}])\s*import\s*[\w{*"']/.test(src), "imports another module");
  assert.ok(!/sb_secret_|service_role/.test(src), "a secret key is inlined");
  const built = (await import(pathToFileURL(f).href)).default;
  assert.equal(typeof built.fetch, "function");
  const h = harness("down");
  globalThis.fetch = async () => new Response("no", { status: 503 });
  const env = { ASSETS: { fetch: async () => new Response(SHELL, { headers: { "content-type": "text/html" } }) } };
  const res = await built.fetch(new Request(`https://onus.example/songs/${ID}`), env, { waitUntil() {} });
  assert.equal(res.headers.get("x-onus-preview"), "default");
  void h;
  const routes = JSON.parse(readFileSync(join(root, "dist/_routes.json"), "utf8"));
  assert.equal(routes.version, 1);
  assert.deepEqual(routes.include, ["/songs/*", "/u/*", "/requests/*", "/collabs/*", "/og/*", "/radio/*", "/api/*", "/collab/*", "/embed/*", "/sitemap.xml"]);
});

/* ------------------------------------------------------------------ */
/* Renderer samples and timing                                         */
/* ------------------------------------------------------------------ */
const outDir = process.env.OG_SAMPLES ?? (existsSync("/mnt/project-files/onus/design") ? "/mnt/project-files/onus/design/og-samples" : join(root, ".og-samples"));
mkdirSync(outDir, { recursive: true });
await writeDefault();
writeFileSync(join(outDir, "default.png"), readFileSync(join(root, "public/og-default.png")));

const samples = [
  ["song-short", { kind: "Song", title: "Night Bus Hymn", seed: "demo-song-1", plateTitle: "Night Bus Hymn", handle: "demo_creator", tags: ["synthwave", "lofi", "late night"], footer: "onus-2rv.pages.dev" }],
  ["song-long", { kind: "Song", title: "a very long lowercase title that keeps going past three lines of condensed display type on purpose", seed: "demo-song-2", plateTitle: "a very long", handle: "demo_listener", tags: ["ambient"], footer: "onus-2rv.pages.dev" }],
  ["song-unicode", { kind: "Song", title: "Ünïcödé café 🎵 ναι 夜", seed: "demo-song-3", plateTitle: "Ünïcödé", handle: "demo_you", tags: ["k-pop", "dream pop"], footer: "onus-2rv.pages.dev" }],
  ["profile", { kind: "Musician", title: "Demo Creator", seed: "demo-profile-1", handle: "demo_creator", tags: ["synthwave", "house"], footer: "onus-2rv.pages.dev" }],
  ["request", { kind: "Request", title: "First dance song for a demo wedding", seed: "demo-request-1", handle: "demo_you", tags: [], footer: "onus-2rv.pages.dev" }],
  ["collab", { kind: "Collab", title: "Looking for a vocalist", seed: "demo-collab-1", handle: "demo_newcomer", tags: ["vocals", "lyrics"], footer: "onus-2rv.pages.dev" }],
];
// One card per plate pattern too, so every pattern is seen once.
const seen = new Set();
for (let i = 0; seen.size < 6 && i < 2000; i++) {
  const s = `demo-pattern-${i}`;
  const p = plate.plateSpec(s).pattern;
  if (seen.has(p)) continue;
  seen.add(p);
  samples.push([`pattern-${p}`, { kind: "Song", title: `Demo ${p}`, seed: s, plateTitle: `Demo ${p}`, handle: "demo_creator", tags: [p], footer: "onus-2rv.pages.dev" }]);
}

const times = [];
for (const [name, input] of samples) {
  const t0 = performance.now();
  const r = card.drawCard(input);
  const t1 = performance.now();
  const png = await card.encodePng(r, deflate);
  const t2 = performance.now();
  times.push({ name, draw: t1 - t0, encode: t2 - t1, kib: png.length / 1024 });
  writeFileSync(join(outDir, `${name}.png`), png);
}
// Warm timings (a worker isolate that already drew one card).
const warm = [];
for (const [, input] of samples) {
  const t0 = performance.now();
  await card.renderCard(input, deflate);
  warm.push(performance.now() - t0);
}

console.log(`\nSamples in ${outDir}`);
for (const t of times) console.log(`  ${t.name.padEnd(18)} draw ${t.draw.toFixed(1).padStart(6)} ms  encode ${t.encode.toFixed(1).padStart(5)} ms  ${t.kib.toFixed(0)} KiB`);
console.log(`  warm draw+encode: median ${warm.sort((a, b) => a - b)[warm.length >> 1].toFixed(1)} ms, max ${Math.max(...warm).toFixed(1)} ms`);

console.log(`\n${passed} passed, ${failures.length} failed`);
for (const f of failures) console.log(`\nFAIL ${f}`);
process.exit(failures.length ? 1 : 0);
