// ONUS launch post scheduler checks: Bluesky link facets (UTF-8 byte offsets), character counts, the Open
// links, the calendar file (.ics: alarms, folding, escaping), Chicago times from posts.json, posting to a
// fake Bluesky (session, facets, link card, threads, limits), the worker routes (off without secrets, owner
// only, tick secret, no double posts) and the cron Worker's social call.
//
//   npm run test:social
//
// Everything here is local: a fake Bluesky and a fake Supabase, no network.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { build } from "rolldown";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = join(root, "node_modules", ".cache", "social-test");
mkdirSync(tmp, { recursive: true });
async function bundle(input, name) {
  const file = join(tmp, `${name}-${Date.now()}.mjs`);
  await build({ input: join(root, input), platform: "node", logLevel: "warn", output: { file, format: "esm" } });
  return import(pathToFileURL(file).href);
}
const B = await bundle("src/social/bsky.ts", "bsky");
const R = await bundle("src/social/routes.ts", "routes");
const L = await bundle("src/lib/features/socialLogic.ts", "logic");
const TICK = await import(pathToFileURL(join(root, "discord-tick/worker.js")).href);
const LAUNCH = JSON.parse(readFileSync(join(root, "src/lib/features/socialLaunchPosts.json"), "utf8"));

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
const bytes = (s) => new TextEncoder().encode(s);
const slice = (text, f) => new TextDecoder().decode(bytes(text).slice(f.index.byteStart, f.index.byteEnd));

/* ---------------- facets ---------------- */

await test("facets: bare onus.social at the end, byte offsets match", () => {
  const t = "If you make music with AI tools, come hang out. onus.social";
  const f = B.linkFacets(t);
  assert.equal(f.length, 1);
  assert.equal(slice(t, f[0]), "onus.social");
  assert.equal(f[0].features[0].uri, "https://onus.social");
  assert.equal(f[0].features[0].$type, "app.bsky.richtext.facet#link");
});

await test("facets: emoji and accents before the link shift bytes, not characters", () => {
  const t = "Café radio 🎧🎶 live: onus.social/challenges. And https://onus.social/radio?x=1!";
  const f = B.linkFacets(t);
  assert.equal(f.length, 2);
  assert.equal(slice(t, f[0]), "onus.social/challenges");
  assert.equal(f[0].features[0].uri, "https://onus.social/challenges");
  assert.equal(slice(t, f[1]), "https://onus.social/radio?x=1");
  // "Café " is 6 bytes and each emoji 4: the first link starts at byte 27, while its JS index is 22.
  assert.equal(t.indexOf("onus.social"), 22);
  assert.equal(f[0].index.byteStart, 27);
  assert.equal(f[0].index.byteEnd - f[0].index.byteStart, bytes("onus.social/challenges").length);
});

await test("facets: not inside a longer host or an e-mail address", () => {
  assert.equal(B.linkFacets("mail hi@onus.social or see notonus.social").length, 0);
  assert.equal(B.linkFacets("www.onus.social").length, 1);
  assert.equal(B.linkFacets("no links here").length, 0);
});

await test("graphemes: an emoji family counts as one", () => {
  assert.equal(B.graphemes("ab👨‍👩‍👧"), 3);
  assert.equal(B.postWebUrl("at://did:plc:abc/app.bsky.feed.post/3kxyz", "onus.social"), "https://bsky.app/profile/onus.social/post/3kxyz");
  assert.equal(B.postWebUrl("nope", "x"), null);
});

await test("og tags are read from the head", () => {
  const og = B.readOgTags('<head><meta property="og:title" content="ONUS Radio &amp; friends"><meta property="og:description" content="24/7"><meta property="og:image" content="https://onus.social/og-default.png"></head>');
  assert.deepEqual(og, { title: "ONUS Radio & friends", description: "24/7", image: "https://onus.social/og-default.png" });
  assert.equal(B.readOgTags("<head></head>"), null);
});

/* ---------------- counts and Open links ---------------- */

await test("counts: X counts links as 23, Bluesky and Threads count what you see", () => {
  const t = "Built a 24/7 radio station for AI musicians. Your song, on air, tonight. Free. onus.social";
  const x = L.countFor("x", t);
  assert.equal(x.count, t.length - "onus.social".length + 23);
  assert.equal(x.limit, 280);
  assert.equal(x.over, false);
  assert.equal(L.countFor("bluesky", "🎧".repeat(301)).over, true);
  assert.equal(L.countFor("bluesky", "🎧".repeat(300)).over, false);
  assert.equal(L.countFor("threads", "a".repeat(500)).limit, 500);
  assert.equal(L.countFor("x", "a".repeat(281)).over, true);
  assert.equal(L.countFor("facebook", "long").limit, null);
});

await test("every launch post fits its site's limit", () => {
  for (const p of LAUNCH) {
    for (const t of p.parts ?? [p.text]) {
      const c = L.countFor(p.site, t);
      assert.equal(c.over, false, `${p.id}: ${c.count} over ${c.limit}`);
    }
  }
});

await test("Open: text filled in for X, Bluesky, Threads and r/SideProject; plain pages for the rest", () => {
  const base = { id: "a", title: "T & T", note: "" };
  assert.equal(L.composerUrl({ ...base, site: "x" }, "Hi & bye onus.social"), "https://x.com/intent/post?text=Hi%20%26%20bye%20onus.social");
  assert.equal(L.composerUrl({ ...base, site: "bluesky" }, "a b"), "https://bsky.app/intent/compose?text=a%20b");
  assert.equal(L.composerUrl({ ...base, site: "threads" }, "a b"), "https://www.threads.com/intent/post?text=a%20b");
  assert.equal(L.composerUrl({ ...base, id: "reddit-sideproject", site: "reddit", note: "r/SideProject" }, "body"), "https://www.reddit.com/r/SideProject/submit?title=T%20%26%20T&text=body");
  assert.equal(L.composerUrl({ ...base, id: "reddit-mods", site: "reddit" }, "body"), "https://www.reddit.com/");
  assert.equal(L.composerUrl({ ...base, site: "tiktok" }, "x"), "https://www.tiktok.com/upload");
  assert.equal(L.composerUrl({ ...base, site: "instagram" }, "x"), "https://www.instagram.com/");
  assert.equal(L.composerUrl({ ...base, site: "youtube" }, "x"), "https://studio.youtube.com");
  assert.equal(L.composerUrl({ ...base, site: "facebook" }, "x"), "https://www.facebook.com/profile.php?id=61597957197914");
  assert.equal(L.composerUrl({ ...base, site: "hackernews" }, "x"), "https://news.ycombinator.com/submit");
  assert.equal(L.composerUrl({ ...base, site: "producthunt" }, "x"), "https://www.producthunt.com/posts/new");
  assert.equal(L.opensPrefilled({ id: "x1", site: "x", note: "" }), true);
  assert.equal(L.opensPrefilled({ id: "t", site: "tiktok", note: "" }), false);
  assert.equal(L.mediaHref("post-launch-1080x1350.png"), "/launch/post-launch-1080x1350.png");
  assert.equal(L.mediaHref("car clip (you film it)"), null);
});

/* ---------------- times ---------------- */

await test("Chicago local times: CST is UTC-6, and summer is UTC-5", () => {
  assert.equal(L.zonedToIso("2026-12-27T10:00", "America/Chicago"), "2026-12-27T16:00:00.000Z");
  assert.equal(L.zonedToIso("2027-01-20T02:01", "America/Chicago"), "2027-01-20T08:01:00.000Z");
  assert.equal(L.zonedToIso("2027-07-04T12:00", "America/Chicago"), "2027-07-04T17:00:00.000Z");
});

await test("launch posts: 24, unique ids, sites the table allows", () => {
  assert.equal(LAUNCH.length, 24);
  assert.equal(new Set(LAUNCH.map((p) => p.id)).size, 24);
  const migration = readFileSync(join(root, "supabase/migrations/20261222050000_onus_social_posts.sql"), "utf8");
  for (const p of LAUNCH) {
    assert.ok(L.SITE_ORDER.includes(p.site), p.site);
    assert.ok(migration.includes(`('${p.id}', '${p.site}'`), `seed has ${p.id}`);
  }
  assert.ok(!/\u2014/.test(migration), "no em dashes");
});

await test("groupByDay sorts and groups by local day", () => {
  const g = L.groupByDay(
    [
      { id: "b", scheduled_at: "2026-12-28T18:00:00Z" },
      { id: "a", scheduled_at: "2026-12-27T16:00:00Z" },
      { id: "c", scheduled_at: "2026-12-28T05:30:00Z" },
    ],
    "America/Chicago",
  );
  assert.deepEqual(g.map((d) => [d.day, d.posts.map((p) => p.id)]), [
    ["2026-12-27", ["a", "c"]],
    ["2026-12-28", ["b"]],
  ]);
});

/* ---------------- calendar ---------------- */

const row = (o) => ({ kind: "post", title: "Launch post", body: "Hi, there; onus.social", parts: null, media: null, note: "", auto: false, status: "planned", posted_at: null, post_url: null, last_error: null, claimed_at: null, updated_at: "", ...o });

await test("ics: one event per planned post, each with a 10 minute alarm", () => {
  const posts = [
    row({ id: "bsky-launch", site: "bluesky", scheduled_at: "2026-12-27T17:00:00.000Z" }),
    row({ id: "x-thread", site: "x", scheduled_at: "2026-12-27T16:00:00.000Z", parts: ["one", "two"], title: "Launch thread (5 posts)" }),
    row({ id: "done", site: "x", status: "posted", scheduled_at: "2026-12-20T16:00:00.000Z" }),
    row({ id: "skip", site: "x", status: "skipped", scheduled_at: "2026-12-21T16:00:00.000Z" }),
  ];
  const ics = L.buildIcs(posts, "2026-12-22T05:00:00.000Z");
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  assert.ok(!/[^\r]\n/.test(ics), "every line ends with CRLF");
  assert.equal((ics.match(/BEGIN:VEVENT/g) ?? []).length, 2);
  assert.equal((ics.match(/BEGIN:VALARM\r\nACTION:DISPLAY\r\n/g) ?? []).length, 2);
  assert.equal((ics.match(/TRIGGER:-PT10M/g) ?? []).length, 2);
  // Sorted by time: the thread (16:00) first.
  assert.ok(ics.indexOf("UID:x-thread@onus.social") < ics.indexOf("UID:bsky-launch@onus.social"));
  assert.ok(ics.includes("DTSTART:20261227T160000Z\r\nDTEND:20261227T161500Z"));
  assert.ok(ics.includes("DTSTAMP:20261222T050000Z"));
  assert.ok(ics.includes("SUMMARY:Post on Bluesky: Launch post"));
  assert.ok(!ics.includes("UID:done@") && !ics.includes("UID:skip@"));
  const unfolded = ics.replace(/\r\n /g, "");
  assert.ok(unfolded.includes("Hi\\, there\\; onus.social"), "commas and semicolons escaped");
  assert.ok(unfolded.includes("1/2: one\\n\\n2/2: two"), "thread parts numbered");
  assert.ok(unfolded.includes("Open Bluesky: https://bsky.app/intent/compose?text="));
});

await test("ics: lines fold at 75 octets without splitting a character", () => {
  const long = `${"é".repeat(60)}🎧${"x".repeat(200)}`;
  const ics = L.buildIcs([row({ id: "long", site: "facebook", body: long, scheduled_at: "2026-12-29T18:00:00Z" })], "2026-12-22T05:00:00Z");
  for (const line of ics.split("\r\n")) assert.ok(bytes(line).length <= 75, `line is ${bytes(line).length} octets`);
  assert.ok(ics.replace(/\r\n /g, "").includes(long));
  assert.equal(L.icsFold("short"), "short");
});

/* ---------------- fake Bluesky ---------------- */

function fakeBsky({ ogHtml = null, failSession = false, failSecond = false } = {}) {
  const calls = [];
  let n = 0;
  const f = async (url, init = {}) => {
    const u = String(url);
    const body = init.body && typeof init.body === "string" ? JSON.parse(init.body) : init.body ?? null;
    calls.push({ url: u, init, body });
    const ok = (d) => new Response(JSON.stringify(d), { status: 200, headers: { "content-type": "application/json" } });
    if (u.endsWith("/xrpc/com.atproto.server.createSession")) {
      if (failSession) return new Response(JSON.stringify({ error: "AuthenticationRequired", message: "Invalid identifier or password" }), { status: 401 });
      return ok({ accessJwt: "demo-jwt", did: "did:plc:demo", handle: "onus.social" });
    }
    if (u.endsWith("/xrpc/com.atproto.repo.createRecord")) {
      n++;
      if (failSecond && n === 2) return new Response(JSON.stringify({ error: "InvalidRequest", message: "Demo refusal" }), { status: 400 });
      return ok({ uri: `at://did:plc:demo/app.bsky.feed.post/3demo${n}`, cid: `bafydemo${n}` });
    }
    if (u.endsWith("/xrpc/com.atproto.repo.uploadBlob")) return ok({ blob: { $type: "blob", ref: { $link: "bafyimg" }, mimeType: "image/png", size: 4 } });
    if (u === "https://onus.social" || u.startsWith("https://onus.social/")) {
      if (u.endsWith(".png")) return new Response(new Uint8Array([1, 2, 3, 4]), { status: 200, headers: { "content-type": "image/png" } });
      if (ogHtml) return new Response(ogHtml, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
      return new Response("nope", { status: 404 });
    }
    return new Response("unexpected", { status: 500 });
  };
  return { f, calls };
}
const CREDS = { handle: "onus.social", appPassword: "demo-app-password" };
const NOW = () => new Date("2026-12-27T17:00:00.000Z");

await test("bluesky: one post with a link facet and a link card", async () => {
  const og = '<meta property="og:title" content="ONUS"><meta property="og:description" content="Radio"><meta property="og:image" content="https://onus.social/og-default.png">';
  const { f, calls } = fakeBsky({ ogHtml: og });
  const r = await B.postToBluesky(CREDS, ["Come hang out. onus.social"], f, NOW);
  assert.deepEqual(r, { ok: true, url: "https://bsky.app/profile/onus.social/post/3demo1", sent: 1 });
  const session = calls.find((c) => c.url.endsWith("createSession"));
  assert.deepEqual(session.body, { identifier: "onus.social", password: "demo-app-password" });
  const rec = calls.find((c) => c.url.endsWith("createRecord"));
  assert.equal(rec.init.headers.authorization, "Bearer demo-jwt");
  assert.equal(rec.body.repo, "did:plc:demo");
  assert.equal(rec.body.collection, "app.bsky.feed.post");
  assert.equal(rec.body.record.createdAt, "2026-12-27T17:00:00.000Z");
  assert.equal(rec.body.record.facets.length, 1);
  assert.equal(rec.body.record.embed.$type, "app.bsky.embed.external");
  assert.equal(rec.body.record.embed.external.uri, "https://onus.social");
  assert.equal(rec.body.record.embed.external.thumb.ref.$link, "bafyimg");
  assert.equal(rec.body.record.reply, undefined);
});

await test("bluesky: a thread replies to the root and the post before", async () => {
  const { f, calls } = fakeBsky();
  const r = await B.postToBluesky(CREDS, ["one", "two", "three onus.social"], f, NOW);
  assert.equal(r.ok, true);
  assert.equal(r.sent, 3);
  const recs = calls.filter((c) => c.url.endsWith("createRecord")).map((c) => c.body.record);
  assert.equal(recs[0].reply, undefined);
  assert.deepEqual(recs[1].reply, { root: { uri: "at://did:plc:demo/app.bsky.feed.post/3demo1", cid: "bafydemo1" }, parent: { uri: "at://did:plc:demo/app.bsky.feed.post/3demo1", cid: "bafydemo1" } });
  assert.deepEqual(recs[2].reply.parent, { uri: "at://did:plc:demo/app.bsky.feed.post/3demo2", cid: "bafydemo2" });
  assert.equal(recs[2].embed, undefined, "only the first post gets a card");
});

await test("bluesky: over 300 is refused before signing in; bad password and part-way threads say so", async () => {
  const a = fakeBsky();
  const long = await B.postToBluesky(CREDS, ["x".repeat(301)], a.f, NOW);
  assert.equal(long.ok, false);
  assert.match(long.error, /over Bluesky's 300/);
  assert.equal(a.calls.length, 0);
  const b = fakeBsky({ failSession: true });
  const bad = await B.postToBluesky(CREDS, ["hi"], b.f, NOW);
  assert.equal(bad.ok, false);
  assert.match(bad.error, /app password/);
  const c = fakeBsky({ failSecond: true });
  const part = await B.postToBluesky(CREDS, ["one", "two"], c.f, NOW);
  assert.equal(part.ok, true);
  assert.equal(part.sent, 1);
  assert.match(part.error, /Only 1 of 2/);
  assert.equal((await B.postToBluesky(CREDS, ["  "], a.f, NOW)).ok, false);
});

/* ---------------- routes with a fake Supabase ---------------- */

const CFG = { supabaseUrl: "https://demo.supabase.co", supabaseKey: "sb_publishable_demo" };
const OWNER_JWT = "demo.owner.jwt-aaaaaaaaaaaaaaaaaaaa";
const OTHER_JWT = "demo.other.jwt-bbbbbbbbbbbbbbbbbbbb";
const SECRET = "demo-social-tick-secret-0123456789abcdef";

function world({ due = [], claimRow = null } = {}) {
  const bsky = fakeBsky();
  const rpcs = [];
  let storedHash = null;
  const f = async (url, init = {}) => {
    const u = String(url);
    if (!u.startsWith(CFG.supabaseUrl)) return bsky.f(url, init);
    const auth = init.headers?.authorization ?? "";
    const ok = (d) => new Response(JSON.stringify(d), { status: 200, headers: { "content-type": "application/json" } });
    if (u.endsWith("/auth/v1/user")) {
      if (auth === `Bearer ${OWNER_JWT}`) return ok({ id: "00000000-0000-4000-8000-000000000001" });
      if (auth === `Bearer ${OTHER_JWT}`) return ok({ id: "00000000-0000-4000-8000-000000000002" });
      return new Response("{}", { status: 401 });
    }
    const name = u.replace(`${CFG.supabaseUrl}/rest/v1/rpc/`, "");
    const args = init.body ? JSON.parse(init.body) : {};
    rpcs.push({ name, args, auth });
    if (name === "radio_is_admin") return ok(auth === `Bearer ${OWNER_JWT}`);
    if (name === "social_tick_key_sync") {
      storedHash = args.p_hash;
      return ok({ linked: true, last_tick_at: null });
    }
    if (name === "social_tick_claim") {
      if (!storedHash) return new Response(JSON.stringify({ code: "42501", message: "Wrong or unlinked tick secret" }), { status: 403 });
      const out = due.splice(0);
      return ok(out);
    }
    if (name === "social_post_claim") return claimRow ? ok(claimRow) : new Response(JSON.stringify({ code: "55000", message: "That post is not a Bluesky post waiting to go out" }), { status: 400 });
    if (name === "social_post_done") return ok({ id: args.p_id, status: args.p_ok ? "posted" : "failed" });
    return new Response(JSON.stringify({ code: "PGRST202" }), { status: 404 });
  };
  return { f, rpcs, bsky, setHash: (h) => (storedHash = h) };
}
const req = (path, { method = "GET", jwt, tick, body } = {}) =>
  new Request(`https://onus.social${path}`, {
    method,
    headers: { ...(jwt ? { authorization: `Bearer ${jwt}` } : {}), ...(tick ? { "x-onus-tick": tick } : {}), ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
const ENV = { BSKY_HANDLE: "onus.social", BSKY_APP_PASSWORD: "demo-app-password", SOCIAL_TICK_SECRET: SECRET };
const ctx = { waitUntil() {} };

await test("routes: 404 while BSKY_HANDLE or BSKY_APP_PASSWORD are unset", async () => {
  const w = world();
  for (const path of ["/api/social/status", "/api/social/post", "/api/social/tick"]) {
    const r = await R.handleSocial(req(path, { method: path === "/api/social/status" ? "GET" : "POST", jwt: OWNER_JWT, tick: SECRET }), { BSKY_HANDLE: "onus.social" }, ctx, CFG, w.f);
    assert.equal(r.status, 404, path);
    assert.equal((await r.json()).bluesky, "off");
  }
  assert.equal(w.rpcs.length, 0);
  assert.equal(R.isSocialApi("/api/social/tick"), true);
  assert.equal(R.isSocialApi("/api/social"), false);
});

await test("routes: status and post are owner only; status links the timer with the secret's SHA-256", async () => {
  const w = world();
  assert.equal((await R.handleSocial(req("/api/social/status"), ENV, ctx, CFG, w.f)).status, 401);
  assert.equal((await R.handleSocial(req("/api/social/status", { jwt: OTHER_JWT }), ENV, ctx, CFG, w.f)).status, 403);
  assert.equal((await R.handleSocial(req("/api/social/post", { method: "POST", jwt: OTHER_JWT, body: { id: "bsky-launch" } }), ENV, ctx, CFG, w.f)).status, 403);
  const r = await R.handleSocial(req("/api/social/status", { jwt: OWNER_JWT }), ENV, ctx, CFG, w.f);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { bluesky: "on", handle: "onus.social", timer: { secret: true, linked: true, last_tick_at: null } });
  const sync = w.rpcs.find((c) => c.name === "social_tick_key_sync");
  assert.equal(sync.args.p_hash, await R.sha256Hex(SECRET));
  assert.match(sync.args.p_hash, /^[0-9a-f]{64}$/);
  assert.equal(sync.auth, `Bearer ${OWNER_JWT}`, "asked as the owner, not the publishable key");
  assert.ok(!JSON.stringify(w.rpcs).includes(SECRET), "the secret itself never goes to the database from /status");
});

await test("routes: Post now claims, posts and marks as the owner", async () => {
  const w = world({ claimRow: { id: "bsky-launch", site: "bluesky", body: "Live now. onus.social", parts: null } });
  const r = await R.handleSocial(req("/api/social/post", { method: "POST", jwt: OWNER_JWT, body: { id: "bsky-launch" } }), ENV, ctx, CFG, w.f);
  assert.equal(r.status, 200);
  const out = await r.json();
  assert.equal(out.ok, true);
  assert.equal(out.url, "https://bsky.app/profile/onus.social/post/3demo1");
  assert.deepEqual(
    w.rpcs.map((c) => c.name),
    ["radio_is_admin", "social_post_claim", "social_post_done"],
  );
  const done = w.rpcs.at(-1);
  assert.deepEqual(done.args, { p_id: "bsky-launch", p_ok: true, p_url: "https://bsky.app/profile/onus.social/post/3demo1", p_error: null });
  const bad = await R.handleSocial(req("/api/social/post", { method: "POST", jwt: OWNER_JWT, body: { id: "../x" } }), ENV, ctx, CFG, w.f);
  assert.equal(bad.status, 400);
  const w2 = world();
  const busy = await R.handleSocial(req("/api/social/post", { method: "POST", jwt: OWNER_JWT, body: { id: "x-thread" } }), ENV, ctx, CFG, w2.f);
  assert.equal(busy.status, 409);
});

await test("routes: tick needs the secret, and is 409 until linked", async () => {
  const w = world();
  assert.equal((await R.handleSocial(req("/api/social/tick", { method: "POST" }), ENV, ctx, CFG, w.f)).status, 401);
  assert.equal((await R.handleSocial(req("/api/social/tick", { method: "POST", tick: `${SECRET}x` }), ENV, ctx, CFG, w.f)).status, 401);
  assert.equal((await R.handleSocial(req("/api/social/tick", { method: "POST", tick: SECRET }), { ...ENV, SOCIAL_TICK_SECRET: undefined }, ctx, CFG, w.f)).status, 404);
  assert.equal((await R.handleSocial(req("/api/social/tick", { method: "GET", tick: SECRET }), ENV, ctx, CFG, w.f)).status, 405);
  const r = await R.handleSocial(req("/api/social/tick", { method: "POST", tick: SECRET }), ENV, ctx, CFG, w.f);
  assert.equal(r.status, 409);
});

await test("routes: tick posts each due post once and marks it with the secret", async () => {
  const w = world({ due: [{ id: "bsky-launch", site: "bluesky", body: "Live now. onus.social", parts: null }, { id: "challenge-bsky", site: "bluesky", body: "x".repeat(301), parts: null }] });
  w.setHash("linked");
  const r = await R.handleSocial(req("/api/social/tick", { method: "POST", tick: SECRET }), ENV, ctx, CFG, w.f);
  assert.equal(r.status, 200);
  const out = await r.json();
  assert.equal(out.posted, 1);
  assert.equal(out.ok, false);
  const claim = w.rpcs.find((c) => c.name === "social_tick_claim");
  assert.equal(claim.auth, `Bearer ${CFG.supabaseKey}`);
  assert.equal(claim.args.p_secret, SECRET);
  const dones = w.rpcs.filter((c) => c.name === "social_post_done");
  assert.deepEqual(
    dones.map((d) => [d.args.p_id, d.args.p_ok, d.args.p_secret === SECRET]),
    [
      ["bsky-launch", true, true],
      ["challenge-bsky", false, true],
    ],
  );
  // A second tick finds nothing (the database handed each due post out once).
  const again = await (await R.handleSocial(req("/api/social/tick", { method: "POST", tick: SECRET }), ENV, ctx, CFG, w.f)).json();
  assert.equal(again.posted, 0);
  assert.equal(w.bsky.calls.filter((c) => c.url.endsWith("createRecord")).length, 1);
});

await test("routes: thread parts go out before the body", () => {
  assert.deepEqual(R.textsOf({ body: "b", parts: ["1", " ", "2"] }), ["1", "2"]);
  assert.deepEqual(R.textsOf({ body: "b", parts: null }), ["b"]);
  assert.deepEqual(R.textsOf({ body: "b", parts: [] }), ["b"]);
});

/* ---------------- cron Worker ---------------- */

await test("discord-tick Worker: posts the social secret, skips without it", async () => {
  const seen = [];
  const f = async (url, init) => {
    seen.push({ url, init });
    return new Response('{"ok":true}', { status: 200 });
  };
  const off = await TICK.socialTick({ TICK_SECRET: "only-discord" }, f);
  assert.equal(off.skipped, true);
  assert.equal(seen.length, 0);
  const r = await TICK.socialTick({ SOCIAL_TICK_SECRET: SECRET }, f);
  assert.equal(r.ok, true);
  assert.equal(seen[0].url, "https://onus.social/api/social/tick");
  assert.equal(seen[0].init.method, "POST");
  assert.equal(seen[0].init.headers["x-onus-tick"], SECRET);
  // The scheduled handler starts both calls.
  const waits = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = f;
  try {
    await TICK.default.scheduled({}, { TICK_SECRET: "d", SOCIAL_TICK_SECRET: SECRET }, { waitUntil: (p) => waits.push(p) });
    await Promise.all(waits);
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.equal(waits.length, 2);
  assert.deepEqual(seen.slice(1).map((s) => s.url).sort(), ["https://onus.social/api/discord/tick", "https://onus.social/api/social/tick"]);
});

console.log(`${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.error(failures.join("\n\n"));
  process.exit(1);
}
