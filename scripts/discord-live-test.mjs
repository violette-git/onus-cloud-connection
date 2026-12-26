// ONUS live Discord checks: panel building, Discord's limits, escaping, edit in place vs post, the
// unchanged skip, the tick secret and its once-a-minute guard, the Ed25519 check (a keypair made here),
// PING, /onus commands, the role button allow list (Mod and Curator refused), owner-only setup and its
// idempotency (a second run creates nothing), the /chat widget parser and the cron Worker.
//
//   npm run test:discord-live
//
// Everything here is local: a fake Discord and a fake Supabase, no network. All data is labeled demo data.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { build } from "rolldown";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = join(root, "node_modules", ".cache", "discord-live-test");
mkdirSync(tmp, { recursive: true });

async function bundle(input, name) {
  const file = join(tmp, `${name}-${Date.now()}.mjs`);
  await build({ input: join(root, input), platform: "node", logLevel: "warn", output: { file, format: "esm" } });
  return import(pathToFileURL(file).href);
}
const P = await bundle("src/discord/panels.ts", "panels");
const R = await bundle("src/discord/routes.ts", "routes");
const W = await bundle("src/lib/features/discordWidget.ts", "widget");
const T = await bundle("src/discord/testers.ts", "testers");
const A = await bundle("src/lib/features/discordStatus.ts", "status");
const C = await bundle("src/discord/testerCall.ts", "tester-call");
const TICK = await import(pathToFileURL(join(root, "discord-tick/worker.js")).href);

let passed = 0;
const failures = [];
async function test(name, fn) {
  try {
    R.resetDiscordState();
    await fn();
    passed++;
  } catch (e) {
    failures.push(`${name}: ${e?.stack ?? e}`);
  }
}

const G = "1584665726160212010";
const BOT = "1000000000000000001";
const APP = "1000000000000000002";
const ADMIN_TOKEN = "demo-admin-access-token-0123456789";
const USER_TOKEN = "demo-user-access-token-0123456789";
const CFG = { supabaseUrl: "https://demo-project.supabase.co", supabaseKey: "sb_publishable_demo" };
const SECRET = "demo-tick-secret-0123456789abcdef";
const SONG = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const toHex = (b) => Buffer.from(b).toString("hex");
const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const PUB = toHex(await crypto.subtle.exportKey("raw", pair.publicKey));
const ENV = { DISCORD_BOT_TOKEN: "demo.bot.token", DISCORD_TICK_SECRET: SECRET, DISCORD_PUBLIC_KEY: PUB };
const ctx = () => {
  const waits = [];
  return { waits, waitUntil: (p) => waits.push(p) };
};

/* ------------------------------------------------------------------ the fake world */

let nextId = 2000000000000000000n;
const newId = () => String(nextId++);

const OWNER = "1300000000000000099";
function world(opts = {}) {
  const ch = (id, name, type = 0, parent = null) => ({ id, name, type, parent_id: parent, permission_overwrites: [] });
  const channels = [
    ch("1100000000000000001", "START HERE", 4),
    ch("1100000000000000002", "ONUS RADIO", 4),
    ch("1100000000000000003", "COMMUNITY", 4),
    ch("1100000000000000004", "VOICE", 4),
    ch("1100000000000000010", "welcome", 0, "1100000000000000001"),
    ch("1100000000000000011", "now-playing", 0, "1100000000000000002"),
    ch("1100000000000000012", "general", 0, "1100000000000000003"),
  ];
  const d = {
    channels,
    messages: new Map(),
    pins: new Map(),
    roles: [
      { id: G, name: "@everyone" },
      { id: "1200000000000000001", name: "Mod" },
      { id: "1200000000000000002", name: "Curator" },
      { id: "1200000000000000003", name: "Artist" },
      { id: "1200000000000000004", name: "Listener" },
    ],
    widget: false,
    app: { id: APP, verify_key: PUB, interactions_endpoint_url: null, bot: { id: BOT } },
    commands: [],
    memberRoles: [],
    threads: [],
    followUps: [],
    nowTitle: "Demo Porch Song",
    hot: true,
  };
  const calls = [];
  const ok = (body, status = 200) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const fetcher = async (input, init = {}) => {
    const url = String(input);
    const method = (init.method ?? "GET").toUpperCase();
    const headers = new Headers(init.headers ?? {});
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ url, method, body });
    // ---------- Supabase
    if (url.startsWith(CFG.supabaseUrl)) {
      const p = url.slice(CFG.supabaseUrl.length);
      if (p === "/auth/v1/user") {
        const t = headers.get("authorization");
        if (t === `Bearer ${ADMIN_TOKEN}`) return ok({ id: "11111111-1111-4111-8111-111111111111" });
        if (t === `Bearer ${USER_TOKEN}`) return ok({ id: "22222222-2222-4222-8222-222222222222" });
        return ok({ msg: "bad" }, 401);
      }
      if (p === "/rest/v1/rpc/radio_is_admin") return ok(headers.get("authorization") === `Bearer ${ADMIN_TOKEN}`);
      if (p === "/rest/v1/rpc/radio_lineup") return ok({ channels: [{ id: "onus", name: "ONUS Radio 24/7" }, { id: "heavy", name: "Heavy" }, { id: "beats", name: "Beats" }, { id: "drift", name: "Drift" }] });
      if (p === "/rest/v1/rpc/radio_channel_now") {
        return ok({ server_now_ms: 1000, block: { name: "Late Night" }, items: [{ kind: "song", starts_ms: 500, ends_ms: 9000, track: { song_id: SONG(body.p_channel.length), title: `${d.nowTitle} (${body.p_channel})`, handle: "demo_artist" } }] });
      }
      if (p === "/rest/v1/rpc/hot_songs") return d.hot ? ok([1, 2, 3].map((n) => ({ song_id: SONG(100 + n), score: 10 - n }))) : ok({ message: "missing" }, 404);
      if (p === "/rest/v1/rpc/trending_songs") return ok([{ song_id: SONG(201), recent_likes: 4 }]);
      if (p.startsWith("/rest/v1/songs?")) {
        const ids = decodeURIComponent(p).match(/in\.\(([^)]*)\)/)[1].split(",");
        return ok(ids.map((id) => ({ id, title: `Demo trending ${id.slice(-3)}`, owner: { handle: "demo_maker" } })));
      }
      if (p.startsWith("/rest/v1/collab_posts")) return ok([]);
      if (p.startsWith("/rest/v1/feature_flags?")) {
        const key = (decodeURIComponent(p).match(/key=eq\.([a-z_]+)/) ?? [])[1];
        if (key === "discord_testers_play") {
          d.playReads = (d.playReads ?? 0) + 1;
          return d.playFlag === "error" ? ok({ message: "down" }, 500) : d.playFlag ? ok([{ enabled: d.playFlag === "on" }]) : ok([]);
        }
        d.flagReads = (d.flagReads ?? 0) + 1;
        if (d.flag === "error") return ok({ message: "down" }, 500);
        if (d.flag === "throw") throw new TypeError("fetch failed");
        if (d.flag === "on" || d.flag === "off") return ok([{ enabled: d.flag === "on" }]);
        if (d.flag === "weird") return ok([{ enabled: "yes" }]);
        return ok([]);
      }
      return ok({}, 404);
    }
    // ---------- Discord
    assert.ok(url.startsWith("https://discord.com/api/v10/"), url);
    const p = url.slice("https://discord.com/api/v10".length);
    if (p.startsWith("/webhooks/")) {
      assert.equal(headers.get("authorization"), null, "follow-ups do not carry the bot token");
      d.followUps.push(body);
      return ok({});
    }
    if (!p.endsWith("/widget.json")) assert.equal(headers.get("authorization"), "Bot demo.bot.token");
    if (opts.rate) return ok({ retry_after: 3 }, 429);
    let m;
    if (p === "/applications/@me" && method === "GET") return ok(d.app);
    if (p === "/applications/@me" && method === "PATCH") {
      d.app.interactions_endpoint_url = body.interactions_endpoint_url;
      return ok(d.app);
    }
    if (p === "/users/@me") return ok({ id: BOT, bot: true });
    if (p === `/guilds/${G}/channels` && method === "GET") return ok(d.channels);
    if (p === `/guilds/${G}/channels` && method === "POST") {
      const c = { id: newId(), name: body.name, type: body.type, parent_id: body.parent_id ?? null, permission_overwrites: body.permission_overwrites ?? [], available_tags: body.available_tags };
      d.channels.push(c);
      return ok(c);
    }
    if ((m = p.match(/^\/channels\/(\d+)\/threads$/))) {
      d.threads.push({ channel: m[1], ...body });
      return ok({ id: newId() });
    }
    if ((m = p.match(/^\/channels\/(\d+)\/messages\?limit=(?:50|100)$/))) return ok([...(d.messages.get(m[1]) ?? [])].slice(-50).reverse());
    if ((m = p.match(/^\/channels\/(\d+)\/pins$/))) return ok(d.pins.get(m[1]) ?? []);
    if ((m = p.match(/^\/channels\/(\d+)\/messages$/)) && method === "POST") {
      if (d.refusePostIn === m[1]) return ok({ message: "Missing Permissions" }, 403);
      if (body.enforce_nonce && body.nonce) {
        const dup = (d.messages.get(m[1]) ?? []).find((x) => x.nonce === body.nonce);
        if (dup) return ok(dup);
      }
      const msg = { id: newId(), author: { id: BOT }, timestamp: new Date(d.clock ?? Date.now()).toISOString(), ...body };
      d.messages.set(m[1], [...(d.messages.get(m[1]) ?? []), msg]);
      return ok(msg);
    }
    if ((m = p.match(/^\/channels\/(\d+)\/messages\/(\d+)$/)) && method === "PATCH") {
      const list = d.messages.get(m[1]) ?? [];
      const i = list.findIndex((x) => x.id === m[2]);
      if (i < 0) return ok({ code: 10008 }, 404);
      list[i] = { ...list[i], ...body };
      return ok(list[i]);
    }
    if ((m = p.match(/^\/channels\/(\d+)\/messages\/(\d+)$/)) && method === "DELETE") {
      const list = d.messages.get(m[1]) ?? [];
      const i = list.findIndex((x) => x.id === m[2]);
      if (i < 0) return ok({ code: 10008 }, 404);
      d.deleted = [...(d.deleted ?? []), list[i]];
      list.splice(i, 1);
      return ok(null, 204);
    }
    if ((m = p.match(/^\/channels\/(\d+)\/pins\/(\d+)$/)) && method === "PUT") return ok(null, 204);
    if ((m = p.match(/^\/channels\/(\d+)\/permissions\/(\d+)$/)) && method === "PUT") {
      const c = d.channels.find((x) => x.id === m[1]);
      c.permission_overwrites = [...c.permission_overwrites.filter((o) => o.id !== m[2]), { id: m[2], ...body }];
      return ok(null, 204);
    }
    if (p === `/guilds/${G}/widget` && method === "GET") return ok({ enabled: d.widget, channel_id: null });
    if (p === `/guilds/${G}/widget` && method === "PATCH") {
      d.widget = body.enabled;
      return ok({ enabled: d.widget });
    }
    if (p === `/guilds/${G}/widget.json`) return d.widget ? ok({ id: G, name: "ONUS SOCIAL", presence_count: 7 }) : ok({ code: 50004 }, 403);
    if (p === `/applications/${APP}/guilds/${G}/commands` && method === "GET") return ok(d.commands);
    if (p === `/applications/${APP}/guilds/${G}/commands` && method === "PUT") {
      d.commands = body.map((c) => ({ id: newId(), application_id: APP, guild_id: G, version: "1", ...c }));
      return ok(d.commands);
    }
    if (p === `/guilds/${G}`) return ok({ id: G, owner_id: OWNER });
    if (p === `/guilds/${G}/roles` && method === "POST") {
      const r = { id: newId(), name: body.name, permissions: body.permissions };
      d.roles.push(r);
      return ok(r);
    }
    if (p === `/guilds/${G}/roles`) return ok(d.roles);
    if ((m = p.match(/^\/guilds\/\d+\/members\/(\d+)\/roles\/(\d+)$/))) {
      d.memberRoles.push({ method, user: m[1], role: m[2] });
      return ok(null, 204);
    }
    return ok({ message: `fake: ${method} ${p}` }, 404);
  };
  return { d, calls, fetcher };
}
const call = (w, path, init = {}, env = ENV, c = ctx()) => R.handleDiscord(new Request(`https://onus.social${path}`, init), env, c, CFG, w.fetcher);
const tickReq = (secret = SECRET) => ({ method: "POST", headers: secret === null ? {} : { "x-onus-tick": secret } });

async function signed(obj, ts = String(Math.floor(Date.now() / 1000))) {
  const body = JSON.stringify(obj);
  const sig = await crypto.subtle.sign({ name: "Ed25519" }, pair.privateKey, new TextEncoder().encode(ts + body));
  return { method: "POST", body, headers: { "x-signature-ed25519": toHex(sig), "x-signature-timestamp": ts } };
}
const buttonPress = (customId, roles = [], guild = G) => ({ type: 3, application_id: APP, token: "demo-interaction-token", guild_id: guild, data: { custom_id: customId, component_type: 2 }, member: { user: { id: "1300000000000000001" }, roles } });
const slash = (sub, opts = {}) => ({ type: 2, application_id: APP, token: "demo-interaction-token", guild_id: G, data: { name: "onus", options: [{ name: sub, type: 1, options: Object.entries(opts).map(([name, value]) => ({ name, value, type: 3 })) }] } });

const allButtons = (msg) => msg.components.flatMap((r) => r.components);
function assertWithinLimits(msg) {
  assert.ok(msg.embeds.length <= 10, "at most 10 embeds");
  assert.ok(P.embedChars(msg.embeds) <= 6000, "embed total within 6000");
  for (const e of msg.embeds) {
    assert.ok((e.title ?? "").length <= 256);
    assert.ok((e.description ?? "").length <= 4096);
    assert.ok((e.footer?.text ?? "").length <= 2048);
    for (const f of e.fields ?? []) assert.ok(f.name.length <= 256 && f.value.length <= 1024);
  }
  assert.ok(msg.components.length <= 5, "at most 5 rows");
  for (const r of msg.components) assert.ok(r.components.length <= 5, "at most 5 buttons a row");
  for (const b of allButtons(msg)) {
    assert.ok(b.label.length <= 80);
    if (b.style === 5) assert.match(b.url, /^https:\/\//);
  }
  assert.deepEqual(msg.allowed_mentions, { parse: [] });
  assert.ok(msg.content.length <= 2000);
}

/* ------------------------------------------------------------------ pure parts */

const NOW = [
  { id: "onus", name: "ONUS Radio 24/7", block: "Late Night", song: { song_id: SONG(1), title: "Demo Porch Song", handle: "demo_artist", playing: true } },
  { id: "heavy", name: "Heavy", block: null, song: { song_id: SONG(2), title: "Demo Riff", handle: null, playing: false } },
  { id: "beats", name: "Beats", block: null, song: null },
  { id: "drift", name: "Drift", block: null, song: { song_id: null, title: "Demo Haze", handle: "demo_drift", playing: true } },
];

await test("now playing: one embed per channel, Listen and Add your song link buttons", () => {
  const m = P.buildNowPlaying(NOW);
  assertWithinLimits(m);
  assert.equal(m.embeds.length, 4);
  assert.equal(m.embeds[0].title, "ONUS Radio 24/7");
  assert.equal(m.embeds[0].url, "https://onus.social/radio?ch=onus");
  assert.match(m.embeds[0].description, new RegExp(`^Now: \\*\\*Demo Porch Song\\*\\* by @demo\\\\_artist · \\[Open\\]\\(https://onus\\.social/songs/${SONG(1)}\\)\\nShow: Late Night$`));
  assert.match(m.embeds[1].description, /^Up next: \*\*Demo Riff\*\*/);
  assert.equal(m.embeds[2].description, "Nothing on air right now.");
  assert.match(m.embeds[3].description, /\*\*Demo Haze\*\*/);
  assert.ok(!/\]\(/.test(m.embeds[3].description), "no song id means no link");
  const b = allButtons(m);
  assert.equal(b.length, 5);
  assert.ok(b.every((x) => x.type === 2 && x.style === 5 && !x.custom_id), "link buttons only");
  assert.deepEqual(b.map((x) => x.url), ["onus", "heavy", "beats", "drift"].map((c) => `https://onus.social/radio?ch=${c}`).concat("https://onus.social/songs/new"));
  assert.equal(b[4].label, "Add your song");
  assert.equal(P.readMarker(m).kind, "now-playing");
  assert.match(m.embeds[3].footer.text, /onus-panel:now-playing v=[0-9a-f]{8}$/);
});

await test("trending: Top 10 with rank, title, artist and link, See all to /explore", () => {
  const rows = Array.from({ length: 14 }, (_, i) => ({ song_id: SONG(i + 1), title: `Demo hit ${i + 1}`, handle: i % 2 ? "demo_a" : null }));
  const m = P.buildTrending(rows);
  assertWithinLimits(m);
  const lines = m.embeds[0].description.split("\n");
  assert.equal(lines.length, 10);
  assert.match(lines[0], new RegExp(`^\\*\\*1\\.\\*\\* \\*\\*Demo hit 1\\*\\* · \\[Open\\]\\(https://onus\\.social/songs/${SONG(1)}\\)$`));
  assert.match(lines[9], /^\*\*10\.\*\* \*\*Demo hit 10\*\* by @demo\\_a · \[Open\]/);
  const see = allButtons(m).find((b) => b.label === "See all");
  assert.equal(see.url, "https://onus.social/explore");
  assert.match(P.buildTrending([]).embeds[0].description, /Nothing is trending yet/);
  assert.equal(P.readMarker(m).kind, "trending");
});

await test("limits: long names and many channels stay inside Discord's limits", () => {
  const huge = "Demo ".repeat(2000);
  const chans = Array.from({ length: 20 }, (_, i) => ({ id: `demo${i}`, name: huge, block: huge, song: { song_id: SONG(i), title: huge, handle: "demo_x", playing: true } }));
  const m = P.buildNowPlaying(chans);
  assertWithinLimits(m);
  assert.ok(m.embeds.length <= 9);
  assert.equal(P.readMarker(m).kind, "now-playing", "the marker survives trimming");
  const t = P.buildTrending(Array.from({ length: 30 }, (_, i) => ({ song_id: SONG(i), title: huge, handle: "demo_y" })));
  assertWithinLimits(t);
  assert.ok(P.readMarker(t));
  assert.equal(P.rows(Array.from({ length: 40 }, (_, i) => ({ type: 2, style: 5, label: `${i}`, url: "https://onus.social/" }))).length, 5);
  assertWithinLimits(P.buildRolePicker());
});

await test("escaping: titles with brackets never put a backslash inside the words of a link", () => {
  const m = P.buildNowPlaying([{ id: "heavy", name: "ONUS Heavy", block: null, song: { song_id: SONG(3), title: "bugs in the system - [creepy crawlies remix @pegasus remix]", handle: "xperimentalist", playing: true } }]);
  const d = m.embeds[0].description;
  for (const label of d.matchAll(/\[([^\]]*)\]\(/g)) assert.ok(!label[1].includes("\\"), `link words without backslashes: ${label[1]}`);
  assert.ok(d.includes("**bugs in the system - \\[creepy crawlies remix @pegasus remix\\]**"), "the title keeps its brackets, escaped outside any link");
  const tr = P.buildTrending([{ song_id: SONG(4), title: "song_name [live] *take 2*", handle: "a_b" }]).embeds[0].description;
  for (const label of tr.matchAll(/\[([^\]]*)\]\(/g)) assert.ok(!label[1].includes("\\"));
});

await test("escaping: markdown, @everyone and @here are neutralised", () => {
  const evil = [{ id: "onus", name: "@everyone radio", block: "@here **show**", song: { song_id: SONG(1), title: "@everyone [click](https://evil.example) **bold** `x`", handle: "demo_artist", playing: true } }];
  const m = P.buildNowPlaying(evil);
  const text = JSON.stringify(m);
  assert.ok(!/@everyone|@here/.test(text.replace(/@\u200b(everyone|here)/g, "")), "no live mass mention anywhere");
  assert.ok(!m.embeds[0].description.includes("[click](https://evil.example)"), "no injected link");
  assert.match(m.embeds[0].description, /\\\*\\\*bold\\\*\\\*/);
  assert.equal(P.safe("@here *a*"), "@\u200bhere \\*a\\*");
  assert.equal(P.plain("@everyone hi", 80), "@\u200beveryone hi");
  // ids and handles from the database that are not what they should be are not put into URLs
  const bad = P.buildNowPlaying([{ id: "../../x", name: "x", block: null, song: null }]);
  assert.ok(!JSON.stringify(bad).includes("../"));
  assert.equal(P.pickOnAir({ server_now_ms: 1, items: [{ kind: "song", starts_ms: 0, ends_ms: 9, track: { song_id: "nope", handle: "a b", title: "Demo" } }] }).song_id, null);
});

await test("hash: same panel same hash, changed panel new hash; findPanel only takes the bot's own message", () => {
  const a = P.buildNowPlaying(NOW);
  const b = P.buildNowPlaying(NOW);
  assert.equal(P.panelHash(a), P.panelHash(b));
  const c = P.buildNowPlaying([{ ...NOW[0], song: { ...NOW[0].song, title: "Demo other song" } }, ...NOW.slice(1)]);
  assert.notEqual(P.panelHash(a), P.panelHash(c));
  const stranger = { id: "1400000000000000001", author: { id: "1400000000000000009" }, embeds: a.embeds };
  const mine = { id: "1400000000000000002", author: { id: BOT }, embeds: a.embeds };
  assert.equal(P.findPanel([[stranger]], BOT, "now-playing"), null);
  assert.equal(P.findPanel([[stranger, mine]], BOT, "now-playing").id, mine.id);
  assert.equal(P.findPanel([[mine]], BOT, "trending"), null);
  assert.deepEqual(P.readPins({ items: [{ message: mine, pinned_at: "x" }] }), [mine]);
});

await test("role buttons: only Artist and Listener, never Mod or Curator", () => {
  assert.equal(P.parseRoleButton("role:Artist"), "Artist");
  assert.equal(P.parseRoleButton("role:Listener"), "Listener");
  for (const bad of ["role:Mod", "role:Curator", "role:artist", "role:Admin", "role:", "Artist", "role:Artist:x", null, 5]) assert.equal(P.parseRoleButton(bad), null, String(bad));
  const picker = P.buildRolePicker();
  assert.deepEqual(allButtons(picker).map((b) => b.custom_id), ["role:Artist", "role:Listener"]);
  assert.equal(P.readMarker(picker).kind, "roles");
});

await test("secret compare", () => {
  assert.equal(P.sameSecret("abc", "abc"), true);
  assert.equal(P.sameSecret("abc", "abd"), false);
  assert.equal(P.sameSecret("abc", "abcd"), false);
  assert.equal(P.sameSecret("", "x"), false);
});

/* ------------------------------------------------------------------ routes */

await test("no bot token: every route answers 503 {discord:off} and calls nothing", async () => {
  const w = world();
  for (const [path, method] of [["/api/discord/tick", "POST"], ["/api/discord/interactions", "POST"], ["/api/admin/discord/setup", "POST"], ["/api/admin/discord/status", "GET"]]) {
    const res = await call(w, path, { method }, {});
    assert.equal(res.status, 503, path);
    assert.deepEqual(await res.json(), { discord: "off" });
  }
  assert.equal(w.calls.length, 0);
  assert.equal(R.isDiscordApi("/api/discord/tick"), true);
  assert.equal(R.isDiscordApi("/api/discord/other"), false);
});

await test("tick secret: 404 when unset, 401 when wrong, then runs once a minute", async () => {
  const w = world();
  assert.equal((await call(w, "/api/discord/tick", tickReq(), { DISCORD_BOT_TOKEN: "demo.bot.token" })).status, 404);
  assert.equal((await call(w, "/api/discord/tick", tickReq("wrong"))).status, 401);
  assert.equal((await call(w, "/api/discord/tick", tickReq(null))).status, 401);
  assert.equal((await call(w, "/api/discord/tick", { method: "GET", headers: { "x-onus-tick": SECRET } })).status, 405);
  assert.equal(w.calls.length, 0, "nothing ran before the secret matched");
  w.d.channels.push({ id: "1100000000000000013", name: "trending", type: 0, parent_id: null, permission_overwrites: [] });
  const first = await (await call(w, "/api/discord/tick", tickReq())).json();
  assert.equal(first.ok, true, JSON.stringify(first));
  assert.deepEqual(first.panels.map((p) => [p.panel, p.action, p.pinned]), [["now-playing", "posted", true], ["trending", "posted", true]]);
  const n = w.calls.length;
  const again = await (await call(w, "/api/discord/tick", tickReq())).json();
  assert.match(again.skipped, /less than a minute/);
  assert.equal(w.calls.length, n, "the guard stops a second run");
});

await test("the tick also syncs the chat rooms when the bridge is on", async () => {
  R.resetDiscordState();
  const w = world();
  const asked = [];
  const f = async (input, init) => {
    const url = String(input);
    if (url.includes("/rest/v1/chat_rooms?")) return new Response(JSON.stringify([{ slug: "general" }]), { status: 200 });
    if (url.endsWith("/rpc/chat_bridge_begin")) {
      asked.push(JSON.parse(init.body).p_room);
      return new Response(JSON.stringify({ linked: true, busy: true }), { status: 200 });
    }
    return w.fetcher(input, init);
  };
  const env = { ...ENV, CHAT_BRIDGE: "1", RADIO_UPLOAD_SECRET: "demo-secret-demo-secret-demo-secret-0123" };
  const out = await (await call({ fetcher: f }, "/api/discord/tick", tickReq(), env)).json();
  assert.deepEqual(out.chat, [{ room: "general", ok: true }]);
  assert.deepEqual(asked, ["general"]);
  R.resetDiscordState();
});

await test("panels are edited in place: post once, skip unchanged, edit on change, find in pins", async () => {
  const w = world();
  w.d.channels.push({ id: "1100000000000000013", name: "trending", type: 0, parent_id: null, permission_overwrites: [] });
  const run = async () => {
    R.resetDiscordState();
    return (await call(w, "/api/discord/tick", tickReq())).json();
  };
  await run();
  const np = "1100000000000000011";
  assert.equal(w.d.messages.get(np).length, 1);
  const id = w.d.messages.get(np)[0].id;
  const same = await run();
  assert.deepEqual(same.panels.map((p) => p.action), ["unchanged", "unchanged"]);
  assert.ok(!w.calls.some((c) => c.method === "PATCH"), "no edit when nothing changed");
  w.d.nowTitle = "Demo next song";
  const changed = await run();
  assert.deepEqual(changed.panels.map((p) => p.action), ["edited", "unchanged"]);
  assert.equal(changed.panels[0].message_id, id);
  assert.equal(w.d.messages.get(np).length, 1, "never re-posted");
  assert.match(w.d.messages.get(np)[0].embeds[0].description, /Demo next song/);
  for (const c of w.calls.filter((x) => x.url.includes("/messages") && x.body)) assert.deepEqual(c.body.allowed_mentions, { parse: [] });
  // the panel scrolled out of the last 50 messages but is pinned: still found, still edited in place
  w.d.pins.set(np, { items: [{ message: w.d.messages.get(np)[0] }] });
  w.d.messages.set(np, [w.d.messages.get(np)[0], ...Array.from({ length: 60 }, (_, i) => ({ id: String(1500000000000000000n + BigInt(i)), author: { id: "1400000000000000009" }, embeds: [] }))]);
  w.d.nowTitle = "Demo third song";
  const pinned = await run();
  assert.equal(pinned.panels[0].action, "edited");
  assert.equal(pinned.panels[0].message_id, id);
  assert.ok(w.calls.some((c) => c.url.endsWith(`/channels/${np}/pins`)), "looked in the pins");
  // trending falls back to the older likes ranking when hot_songs is missing
  w.d.hot = false;
  const old = await run();
  assert.equal(old.panels[1].action, "edited");
});

await test("a 429 from Discord ends the tick with a 429 answer", async () => {
  const w = world({ rate: true });
  const res = await call(w, "/api/discord/tick", tickReq());
  assert.equal(res.status, 429);
  assert.equal((await res.json()).retry_after, 3);
});

await test("interactions: bad signatures get 401, PING gets PONG", async () => {
  const w = world();
  assert.equal((await call(w, "/api/discord/interactions", { method: "POST", body: '{"type":1}' })).status, 401);
  const req = await signed({ type: 1 });
  const tampered = { ...req, body: '{"type":1,"x":1}' };
  assert.equal((await call(w, "/api/discord/interactions", tampered)).status, 401);
  const res = await call(w, "/api/discord/interactions", await signed({ type: 1 }));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { type: 1 });
  assert.equal(w.calls.length, 0, "with DISCORD_PUBLIC_KEY set, Discord is not asked");
});

await test("interactions: without DISCORD_PUBLIC_KEY the key comes from /applications/@me once", async () => {
  const w = world();
  const env = { DISCORD_BOT_TOKEN: "demo.bot.token" };
  assert.deepEqual(await (await call(w, "/api/discord/interactions", await signed({ type: 1 }), env)).json(), { type: 1 });
  assert.deepEqual(await (await call(w, "/api/discord/interactions", await signed({ type: 1 }), env)).json(), { type: 1 });
  assert.equal(w.calls.filter((c) => c.url.endsWith("/applications/@me")).length, 1, "cached");
  w.d.app.verify_key = "00".repeat(32);
  R.resetDiscordState();
  assert.equal((await call(w, "/api/discord/interactions", await signed({ type: 1 }), env)).status, 401, "wrong key fails");
});

await test("interactions: /onus find answers at once, /onus radio defers and fills in", async () => {
  const w = world();
  const find = await (await call(w, "/api/discord/interactions", await signed(slash("find", { role: "Vocals" })))).json();
  assert.equal(find.type, 4);
  assert.match(find.data.embeds[0].url, /onus\.social\/find\?role=Vocals/);
  const real = globalThis.fetch;
  globalThis.fetch = w.fetcher; // the bot's data reads use the global fetch
  try {
    const c = ctx();
    const radio = await (await call(w, "/api/discord/interactions", await signed(slash("radio")), ENV, c)).json();
    assert.deepEqual(radio, { type: 5 });
    await Promise.all(c.waits);
  } finally {
    globalThis.fetch = real;
  }
  assert.equal(w.d.followUps.length, 1);
  assert.deepEqual(w.d.followUps[0].allowed_mentions, { parse: [] });
  assert.match(w.d.followUps[0].embeds[0].fields[0].value, /Demo Porch Song/);
  assert.ok(w.calls.some((c) => c.url.endsWith(`/webhooks/${APP}/demo-interaction-token/messages/@original`) && c.method === "PATCH"));
});

await test("role buttons: add, remove, and Mod or Curator refused with no Discord call", async () => {
  const w = world();
  const add = await (await call(w, "/api/discord/interactions", await signed(buttonPress("role:Artist")))).json();
  assert.equal(add.type, 4);
  assert.equal(add.data.flags, 64);
  assert.equal(add.data.content, "Added Artist");
  assert.deepEqual(w.d.memberRoles.at(-1), { method: "PUT", user: "1300000000000000001", role: "1200000000000000003" });
  const rm = await (await call(w, "/api/discord/interactions", await signed(buttonPress("role:Listener", ["1200000000000000004"])))).json();
  assert.equal(rm.data.content, "Removed Listener");
  assert.deepEqual(w.d.memberRoles.at(-1), { method: "DELETE", user: "1300000000000000001", role: "1200000000000000004" });
  const before = w.calls.length;
  for (const bad of ["role:Mod", "role:Curator", "role:Admin"]) {
    const r = await (await call(w, "/api/discord/interactions", await signed(buttonPress(bad)))).json();
    assert.equal(r.data.flags, 64);
    assert.doesNotMatch(r.data.content, /^Added|^Removed/);
  }
  const other = await (await call(w, "/api/discord/interactions", await signed(buttonPress("role:Artist", [], "1999999999999999999")))).json();
  assert.match(other.data.content, /only work in the ONUS server/);
  assert.equal(w.calls.length, before, "refused buttons call nothing");
  assert.equal(w.d.memberRoles.length, 2);
});

/* ------------------------------------------------------------------ app testers */

const MEMBER = "1300000000000000001";
const setupRun = (w) => call(w, "/api/admin/discord/setup", { method: "POST", headers: { authorization: `Bearer ${ADMIN_TOKEN}` } }).then((r) => r.json());
const press = async (w, it, env = ENV) => {
  const c = ctx();
  const res = await call(w, "/api/discord/interactions", await signed(it), env, c);
  assert.equal(res.status, 200);
  const now = await res.json();
  await Promise.all(c.waits);
  return { now, later: w.d.followUps.at(-1) };
};
const form = (phone, extra = {}) => ({ ...buttonPress("tester:form"), type: 5, data: { custom_id: "tester:form", components: [{ type: 1, components: [{ type: 4, custom_id: "phone", value: phone }] }] }, ...extra });
const chan = (w, name) => w.d.channels.find((c) => c.name === name);
const inChan = (w, name) => w.d.messages.get(chan(w, name).id) ?? [];
const admin = (it, message, permissions = "32") => ({ ...it, message, member: { user: { id: OWNER }, roles: [], permissions } });
const MANY = String(1n << 3n);

await test("testers: ask, the owner approves, then the download opens for that person only", async () => {
  R.resetDiscordState();
  const w = world();
  assert.equal((await setupRun(w)).ok, true);
  const role = w.d.roles.find((r) => r.name === "Tester");
  assert.equal(role.permissions, "0", "the role itself carries no server powers");
  const open = await press(w, buttonPress("tester:ask"));
  assert.equal(open.now.type, 9);
  assert.equal(open.now.data.custom_id, "tester:form");
  const sent = await press(w, form("Galaxy Z Fold @everyone **x**"));
  assert.deepEqual(sent.now, { type: 5, data: { flags: 64 } });
  assert.match(sent.later.content, /request is in/);
  const [req] = inChan(w, "tester-requests");
  assert.deepEqual(req.allowed_mentions, { users: [OWNER] }, "only the owner is pinged");
  assert.ok(!/@everyone/.test(JSON.stringify(req.embeds)));
  assert.deepEqual(req.components[0].components.map((b) => b.custom_id), [`tester:yes:${MEMBER}`, `tester:no:${MEMBER}`]);
  // no role yet: no link
  const early = await press(w, buttonPress("tester:download"));
  assert.match(early.now.data.content, /approved testers/);
  assert.ok(!JSON.stringify(early.now).includes("github.com"));
  // asking twice does not post twice
  assert.match((await press(w, form("Pixel 9"))).later.content, /already in/);
  assert.equal(inChan(w, "tester-requests").length, 1);
  // the owner presses Approve
  const yes = await press(w, admin(buttonPress(`tester:yes:${MEMBER}`), req));
  assert.deepEqual(yes.now, { type: 6 });
  assert.deepEqual(w.d.memberRoles.at(-1), { method: "PUT", user: MEMBER, role: role.id });
  assert.equal(yes.later.embeds[0].title, "Approved");
  assert.equal(yes.later.embeds[0].description.split("\n")[1], req.embeds[0].description.split("\n")[1], "the phone stays as it was");
  assert.ok(yes.later.embeds[0].description.includes(`<@${OWNER}>`));
  const hello = inChan(w, "tester-lounge").at(-1);
  assert.deepEqual(hello.allowed_mentions, { users: [MEMBER] });
  assert.ok(!JSON.stringify([...w.d.messages.values()]).includes("github.com"), "the link is never in a message others see");
  const real = w.fetcher;
  w.fetcher = async (u, i) => (String(u).startsWith("https://api.github.com/") ? new Response("[]", { status: 200 }) : real(u, i));
  const dl = await press(w, buttonPress("tester:download", [role.id]));
  assert.equal(dl.now.data.flags, 64, "only the person who pressed sees it");
  assert.equal(dl.now.data.components[0].components[0].url, T.FIRST_BUILD.url);
});

await test("testers: Google Play links only with the switch on and both links good, else build 60", async () => {
  const GROUP = "https://groups.google.com/g/onus-testers";
  const PLAY = "https://play.google.com/apps/testing/social.onus.app";
  // the pure pick
  assert.deepEqual(T.pickWay(true, GROUP, PLAY), { kind: "play", group: GROUP, play: PLAY });
  assert.deepEqual(T.pickWay(true, GROUP, "https://play.google.com/store/apps/details?id=social.onus.app"), { kind: "play", group: GROUP, play: "https://play.google.com/store/apps/details?id=social.onus.app" });
  assert.equal(T.pickWay(false, GROUP, PLAY).kind, "apk", "switch off");
  for (const [g, p] of [["", PLAY], [GROUP, ""], ["https://groups.google.com.evil.example/g/x", PLAY], ["http://groups.google.com/g/onus-testers", PLAY], [GROUP, "https://play.google.com/apps/testing/x"], [GROUP, "https://evil.example/apps/testing/social.onus.app"], [GROUP, `${PLAY}?ref=x`], ["https://groups.google.com/g/onus testers", PLAY]]) {
    assert.equal(T.pickWay(true, g, p).kind, "apk", `${g} ${p}`);
  }
  // the answer
  const play = T.downloadAnswer({ kind: "play", group: GROUP, play: PLAY }, T.FIRST_BUILD);
  assert.deepEqual(play.components[0].components.map((b) => [b.label, b.url]), [["Join the testers group", GROUP], ["Get it on Google Play", PLAY]]);
  assert.match(play.content, /Already have test build 60\? Uninstall it first/);
  assert.ok(!/github|\.apk/i.test(JSON.stringify(play)));
  assert.ok(!/\u2014/.test(JSON.stringify(play)) && !/\u2014/.test(JSON.stringify(T.buildLoungePanel({ kind: "play", group: GROUP, play: PLAY }))), "no em-dashes");
  assert.match(T.buildLoungePanel({ kind: "play", group: GROUP, play: PLAY }).embeds[0].description, /Google Play brings new versions by itself/);
  assert.ok(!JSON.stringify(T.buildLoungePanel({ kind: "play", group: GROUP, play: PLAY })).includes(GROUP), "the panel everyone in the lounge sees has no links");
  // live, through the worker
  R.resetDiscordState();
  const w = world();
  assert.equal((await setupRun(w)).ok, true);
  const role = w.d.roles.find((r) => r.name === "Tester");
  const real = w.fetcher;
  w.fetcher = async (u, i) => (String(u).startsWith("https://api.github.com/") ? new Response("[]", { status: 200 }) : real(u, i));
  const LINKS = { ...ENV, TESTER_GROUP_URL: GROUP, TESTER_PLAY_URL: PLAY };
  const urls = async (env) => (await press(w, buttonPress("tester:download", [role.id]), env)).now.data.components[0].components.map((b) => b.url);
  assert.deepEqual(await urls(ENV), [T.FIRST_BUILD.url], "no links set: build 60, switch not even read");
  assert.equal(w.d.playReads ?? 0, 0);
  assert.deepEqual(await urls(LINKS), [T.FIRST_BUILD.url], "links set, switch row missing: build 60");
  w.d.playFlag = "off";
  assert.deepEqual(await urls(LINKS), [T.FIRST_BUILD.url], "switch off: build 60");
  w.d.playFlag = "error";
  assert.deepEqual(await urls(LINKS), [T.FIRST_BUILD.url], "switch unreadable: build 60");
  w.d.playFlag = "on";
  assert.deepEqual(await urls(LINKS), [GROUP, PLAY], "switch on: the two links");
  assert.deepEqual(await urls({ ...LINKS, TESTER_PLAY_URL: "https://evil.example/x" }), [T.FIRST_BUILD.url], "an odd link: build 60");
  // still only for approved testers, and only to the person who pressed
  const stranger = await press(w, buttonPress("tester:download"), LINKS);
  assert.match(stranger.now.data.content, /approved testers/);
  assert.ok(!JSON.stringify(stranger.now).includes("groups.google.com"));
  assert.equal((await press(w, buttonPress("tester:download", [role.id]), LINKS)).now.data.flags, 64);
  assert.ok(!JSON.stringify([...w.d.messages.values()]).includes("groups.google.com"), "the links are never in a message others see");
});

await test("testers: only an admin can approve, decline keeps the role off, remove takes it back", async () => {
  R.resetDiscordState();
  const w = world();
  await setupRun(w);
  const role = w.d.roles.find((r) => r.name === "Tester");
  await press(w, form("Pixel 9"));
  const [req] = inChan(w, "tester-requests");
  for (const p of [null, "0", "2048", "junk"]) {
    const r = await press(w, admin(buttonPress(`tester:yes:${MEMBER}`), req, p));
    assert.match(r.now.data.content, /Only a server admin/);
  }
  // an admin pressing a button that does not match the message does nothing
  await press(w, admin(buttonPress("tester:yes:1300000000000000002"), req, MANY));
  assert.equal(w.d.memberRoles.length, 0);
  const no = await press(w, admin(buttonPress(`tester:no:${MEMBER}`), req, MANY));
  assert.equal(no.later.embeds[0].title, "Declined");
  assert.equal(w.d.memberRoles.length, 0);
  Object.assign(req, no.later);
  assert.match((await press(w, form("Pixel 9"))).later.content, /already looked at/);
  const late = await press(w, admin(buttonPress(`tester:yes:${MEMBER}`), req, MANY));
  assert.equal(late.later.embeds[0].title, "Approved");
  Object.assign(req, late.later);
  const off = await press(w, admin(buttonPress(`tester:off:${MEMBER}`), req, MANY));
  assert.equal(off.later.embeds[0].title, "Removed from testers");
  assert.deepEqual(w.d.memberRoles.at(-1), { method: "DELETE", user: MEMBER, role: role.id });
  assert.match((await press(w, buttonPress("tester:ask", [], "1999999999999999999"))).now.data.content, /only works in the ONUS server/);
});

await test("testers: private channels are hidden, the public one is read-only", async () => {
  R.resetDiscordState();
  const w = world();
  await setupRun(w);
  const role = w.d.roles.find((r) => r.name === "Tester");
  const can = (name, id) => chan(w, name).permission_overwrites.find((o) => o.id === id);
  const VIEW = 1n << 10n;
  for (const n of ["tester-requests", "tester-lounge"]) assert.ok((BigInt(can(n, G).deny) & VIEW) !== 0n, `${n} hidden`);
  assert.equal(can("tester-requests", role.id), undefined, "testers do not see requests");
  assert.ok((BigInt(can("tester-lounge", role.id).allow) & VIEW) !== 0n);
  assert.ok((BigInt(can("app-testers", G).deny) & (1n << 11n)) !== 0n);
  for (const m of [T.buildAskPanel(), T.buildLoungePanel()]) {
    assertWithinLimits(m);
    assert.ok(!/[\u2013\u2014]/.test(JSON.stringify(m)), "no dashes");
  }
});

await test("testers: only builds marked for testers are handed out", () => {
  const rel = (n, prerelease, url) => ({ tag_name: `onus-android-test-${n}`, prerelease, draft: false, assets: [{ browser_download_url: url ?? T.FIRST_BUILD.url.replaceAll(String(T.FIRST_BUILD.n), String(n)) }] });
  assert.equal(T.pickBuild([rel(903, true), rel(902, false), rel(901, false)]).n, 902);
  assert.equal(T.pickBuild([rel(58, false)]).n, T.FIRST_BUILD.n); // never back to an older one
  assert.equal(T.pickBuild([rel(903, false, "https://evil.example/x.apk")]).n, T.FIRST_BUILD.n);
  assert.equal(T.pickBuild({ message: "rate limited" }).n, T.FIRST_BUILD.n);
});

await test("setup and status are owner only", async () => {
  const w = world();
  assert.equal((await call(w, "/api/admin/discord/setup", { method: "POST" })).status, 401);
  assert.equal((await call(w, "/api/admin/discord/setup", { method: "POST", headers: { authorization: `Bearer ${USER_TOKEN}` } })).status, 403);
  assert.equal((await call(w, "/api/admin/discord/status", { headers: { authorization: `Bearer ${USER_TOKEN}` } })).status, 403);
  assert.equal((await call(w, "/api/admin/discord/setup", { headers: { authorization: `Bearer ${ADMIN_TOKEN}` } })).status, 405);
  assert.ok(!w.calls.some((c) => c.url.startsWith("https://discord.com")), "Discord is never asked for a non-owner");
});

await test("setup: builds everything once; a second run creates nothing", async () => {
  const w = world();
  const owner = { method: "POST", headers: { authorization: `Bearer ${ADMIN_TOKEN}` } };
  const first = await (await call(w, "/api/admin/discord/setup", owner)).json();
  assert.equal(first.ok, true, JSON.stringify(first, null, 1));
  assert.ok(first.steps.every((s) => s.status === "ok"), JSON.stringify(first.steps));
  const byName = (n) => w.d.channels.find((c) => c.name === n);
  const forum = byName("song-showcase");
  assert.equal(forum.type, 15);
  assert.equal(forum.parent_id, "1100000000000000003");
  assert.deepEqual(forum.available_tags.map((t) => t.name), ["Suno", "Udio", "Eleven Music", "Other tool", "Feedback wanted"]);
  assert.deepEqual(byName("collab-board").available_tags.map((t) => t.name), ["Vocals", "Lyrics", "Beat", "Cover art", "Video", "Mixing"]);
  assert.equal(byName("trending").parent_id, "1100000000000000002");
  assert.equal(byName("ONUS Live").type, 13);
  assert.equal(byName("ONUS Live").parent_id, "1100000000000000004");
  const roles = byName("pick-your-roles");
  assert.equal(roles.parent_id, "1100000000000000001");
  const everyone = roles.permission_overwrites.find((o) => o.id === G);
  assert.ok((BigInt(everyone.deny) & (1n << 11n)) !== 0n, "@everyone cannot send");
  assert.ok((BigInt(everyone.allow) & ((1n << 10n) | (1n << 16n))) === ((1n << 10n) | (1n << 16n)), "@everyone can view and read history");
  const bot = roles.permission_overwrites.find((o) => o.id === BOT);
  assert.equal(bot.type, 1);
  assert.ok((BigInt(bot.allow) & (1n << 11n)) !== 0n, "the bot can send");
  assert.equal(w.d.threads.length, 2, "a how-to post in each new forum");
  for (const t of w.d.threads) assert.deepEqual(t.message.allowed_mentions, { parse: [] });
  assert.ok(byName("now-playing").permission_overwrites.some((o) => o.id === BOT));
  for (const n of ["now-playing", "trending", "pick-your-roles", "app-testers", "tester-lounge"]) assert.equal(w.d.messages.get(byName(n).id).length, 1, n);
  assert.equal(w.d.widget, true);
  assert.equal(w.d.app.interactions_endpoint_url, "https://onus.social/api/discord/interactions");
  assert.deepEqual(w.d.commands.map((c) => c.name), ["onus"]);
  assert.equal(w.d.commands[0].contexts, undefined, "guild commands carry no contexts");
  const channelCount = w.d.channels.length;

  R.resetDiscordState();
  const mark = w.calls.length;
  const second = await (await call(w, "/api/admin/discord/setup", owner)).json();
  assert.equal(second.ok, true);
  const rest = second.steps.filter((s) => s.step !== "Read the server");
  assert.ok(rest.every((s) => s.status === "skipped"), JSON.stringify(second.steps));
  const later = w.calls.slice(mark).filter((c) => c.url.startsWith("https://discord.com"));
  assert.deepEqual(later.filter((c) => c.method !== "GET").map((c) => `${c.method} ${c.url}`), [], "nothing written on the second run");
  assert.equal(w.d.channels.length, channelCount);
  assert.ok(!later.some((c) => c.method === "DELETE"), "never deletes");
});

await test("status: says what is configured, never the token", async () => {
  const w = world();
  w.d.widget = true;
  const res = await call(w, "/api/admin/discord/status", { headers: { authorization: `Bearer ${ADMIN_TOKEN}` } });
  const s = await res.json();
  assert.equal(res.status, 200);
  assert.equal(s.discord, "on");
  assert.equal(s.tick_secret, true);
  assert.equal(s.interactions_ok, false);
  assert.deepEqual(s.widget, { enabled: true, online: 7 });
  assert.ok(!JSON.stringify(s).includes("demo.bot.token"));
  assert.equal(A.readStatus(200, s).widget.online, 7);
  assert.equal(A.readStatus(503, { discord: "off" }).on, false);
  assert.throws(() => A.readStatus(403, { error: "Only the ONUS owner can do this." }), /owner/);
});

/* ------------------------------------------------------------------ the site widget and the cron Worker */

await test("widget.json parser: online count, or null when off", () => {
  assert.deepEqual(W.parseWidget({ id: G, name: "ONUS SOCIAL", presence_count: 12, members: [] }), { name: "ONUS SOCIAL", online: 12 });
  assert.equal(W.parseWidget({ code: 50004, message: "Widget Disabled" }), null);
  assert.equal(W.parseWidget(null), null);
  assert.equal(W.parseWidget({ presence_count: -1 }), null);
  assert.equal(W.onlineLabel(1234), "1,234 online");
  assert.equal(W.DISCORD_WIDGET_URL, `https://discord.com/api/guilds/${G}/widget.json`);
});

/* ------------------------------------------------------------------ the Discord player (Activity) */

await test("activity: the Open player button shows only with DISCORD_ACTIVITY=1, first, as a component button", () => {
  const off = P.buildNowPlaying(NOW);
  assert.ok(!allButtons(off).some((b) => b.custom_id), "off: link buttons only, the panel is as before");
  const on = P.buildNowPlaying(NOW, P.SITE, { activity: true });
  assertWithinLimits(on);
  const b = allButtons(on);
  assert.equal(b.length, 6);
  assert.deepEqual(b[0], { type: 2, style: 1, label: "Open player in Discord", custom_id: "activity:open" });
  assert.equal(P.ACTIVITY_BUTTON_ID, "activity:open");
  assert.deepEqual(b.slice(1).map((x) => x.url), allButtons(off).map((x) => x.url), "the other buttons stay the same");
  assert.notEqual(P.panelHash(on), P.panelHash(off), "switching it on edits the panel once");
  // with nine channels the panel still fits Discord's limits
  const nine = Array.from({ length: 9 }, (_, i) => ({ id: `demo${i}`, name: `Demo ${i}`, block: null, song: null }));
  const big = P.buildNowPlaying(nine, P.SITE, { activity: true });
  assertWithinLimits(big);
  assert.equal(allButtons(big)[0].custom_id, "activity:open");
  assert.equal(allButtons(big).length, 11);
});

await test("activity: the button answers LAUNCH_ACTIVITY (type 12) when on, a private note when off, no Discord call", async () => {
  const w = world();
  const on = await (await call(w, "/api/discord/interactions", await signed(buttonPress("activity:open")), { ...ENV, DISCORD_ACTIVITY: "1" })).json();
  assert.deepEqual(on, { type: 12 });
  for (const env of [ENV, { ...ENV, DISCORD_ACTIVITY: "0" }, { ...ENV, DISCORD_ACTIVITY: "yes" }]) {
    const off = await (await call(w, "/api/discord/interactions", await signed(buttonPress("activity:open")), env)).json();
    assert.equal(off.type, 4);
    assert.equal(off.data.flags, 64);
    assert.equal(off.data.content, "The player is not switched on yet.");
  }
  assert.equal(w.calls.length, 0, "pressing it calls nothing");
  // a role button still works with the player on
  const role = await (await call(w, "/api/discord/interactions", await signed(buttonPress("role:Artist")), { ...ENV, DISCORD_ACTIVITY: "1" })).json();
  assert.equal(role.data.content, "Added Artist");
  assert.equal(R.activityOn({ DISCORD_ACTIVITY: "1" }), true);
  assert.equal(R.activityOn({}), false);
});

await test("activity: the tick posts the button only when DISCORD_ACTIVITY=1", async () => {
  for (const [env, want] of [[ENV, false], [{ ...ENV, DISCORD_ACTIVITY: "1" }, true]]) {
    R.resetDiscordState();
    const w = world();
    const first = await (await call(w, "/api/discord/tick", tickReq(), env)).json();
    assert.equal(first.panels[0].panel, "now-playing");
    assert.equal(first.panels[0].action, "posted", JSON.stringify(first));
    const ch = w.d.channels.find((c) => c.name === "now-playing");
    const msg = w.d.messages.get(ch.id).at(-1);
    const has = (msg.components ?? []).some((r) => r.components.some((b) => b.custom_id === "activity:open"));
    assert.equal(has, want);
  }
});

/* ------------------------------------------------------------------ tester call in #general */

const Z = (iso) => Date.parse(iso);
const MIN = 60_000;

await test("tester call: slot math on normal days, Central time", () => {
  // Dec 26 2026 is standard time (UTC-6): noon is 18:00 UTC, 7 PM is 01:00 UTC the next day
  const noon = Z("2026-12-26T18:00:00Z");
  assert.equal(C.chicagoSlot(noon - MIN), null, "11:59 is not due");
  assert.deepEqual(C.chicagoSlot(noon), { key: "tc-20261226-1200", startMs: noon }, "12:00 is due");
  assert.equal(C.chicagoSlot(noon + 49 * MIN).key, "tc-20261226-1200", "12:49 is still due");
  assert.equal(C.chicagoSlot(noon + 50 * MIN), null, "12:50 is over");
  assert.equal(C.chicagoSlot(noon + 51 * MIN), null, "12:51 is over");
  const seven = Z("2026-12-27T01:00:00Z");
  assert.equal(C.chicagoSlot(seven).key, "tc-20261226-1900", "7 PM keeps its Central date");
  assert.equal(C.chicagoSlot(seven - MIN), null);
  assert.equal(C.chicagoSlot(seven + 30 * MIN).key, "tc-20261226-1900");
  assert.equal(C.chicagoSlot(Z("2026-12-26T08:00:00Z")), null, "2 AM nothing");
  // summer is daylight time (UTC-5)
  assert.equal(C.chicagoSlot(Z("2027-07-01T17:00:00Z")).key, "tc-20270701-1200");
  assert.equal(C.chicagoSlot(Z("2027-07-01T18:00:00Z")), null, "an hour late in summer is past the window");
  for (const t of [noon, seven, Z("2027-07-01T17:00:00Z")]) assert.ok(C.chicagoSlot(t).key.length <= 25, "fits a Discord nonce");
  // the times come from one list
  assert.deepEqual([...C.TESTER_CALL_TIMES], ["12:00", "19:00"]);
  assert.equal(C.chicagoSlot(Z("2026-12-26T15:30:00Z"), ["09:30"]).key, "tc-20261226-0930");
  // a late time whose window runs past midnight still counts for its own date
  assert.equal(C.chicagoSlot(Z("2026-12-27T06:10:00Z"), ["23:40"]).key, "tc-20261226-2340");
});

await test("tester call: slot math across both 2027 daylight saving changes", () => {
  // Mar 14 2027: clocks go forward at 2 AM. Noon is 18:00 UTC the day before and 17:00 UTC that day.
  assert.equal(C.chicagoSlot(Z("2027-03-13T18:00:00Z")).key, "tc-20270313-1200");
  assert.equal(C.chicagoSlot(Z("2027-03-13T17:00:00Z")), null);
  assert.equal(C.chicagoSlot(Z("2027-03-14T17:00:00Z")).key, "tc-20270314-1200");
  assert.equal(C.chicagoSlot(Z("2027-03-14T16:59:00Z")), null, "11:59 CDT");
  assert.equal(C.chicagoSlot(Z("2027-03-14T17:49:00Z")).key, "tc-20270314-1200", "12:49 CDT");
  assert.equal(C.chicagoSlot(Z("2027-03-14T17:51:00Z")), null, "12:51 CDT");
  assert.equal(C.chicagoSlot(Z("2027-03-14T18:00:00Z")), null, "the old offset would be an hour late");
  assert.equal(C.chicagoSlot(Z("2027-03-15T00:00:00Z")).key, "tc-20270314-1900", "7 PM CDT");
  // Nov 7 2027: clocks go back at 2 AM. Noon is 17:00 UTC the day before and 18:00 UTC that day.
  assert.equal(C.chicagoSlot(Z("2027-11-06T17:00:00Z")).key, "tc-20271106-1200");
  assert.equal(C.chicagoSlot(Z("2027-11-07T17:00:00Z")), null, "11:00 CST is not noon");
  assert.equal(C.chicagoSlot(Z("2027-11-07T17:59:00Z")), null, "11:59 CST");
  assert.equal(C.chicagoSlot(Z("2027-11-07T18:00:00Z")).key, "tc-20271107-1200");
  assert.equal(C.chicagoSlot(Z("2027-11-07T18:51:00Z")), null, "12:51 CST");
  assert.equal(C.chicagoSlot(Z("2027-11-08T01:00:00Z")).key, "tc-20271107-1900", "7 PM CST");
  // next post times
  assert.equal(C.nextSlot(Z("2027-03-14T08:00:00Z")).startMs, Z("2027-03-14T17:00:00Z"));
  assert.equal(C.nextSlot(Z("2027-11-07T17:30:00Z")).startMs, Z("2027-11-07T18:00:00Z"));
  assert.equal(C.nextSlot(Z("2026-12-26T18:00:00Z")).key, "tc-20261226-1900", "the next one after a start is the next start");
  assert.equal(C.nextSlot(Z("2026-12-27T02:00:00Z")).key, "tc-20261227-1200");
});

await test("tester call: the owner's approved words, plain text, #app-testers as a link, never a download", () => {
  const ASK = "1100000000000000020";
  const noon = C.buildTesterCall("tc-20261226-1200", ASK);
  const seven = C.buildTesterCall("tc-20261226-1900", ASK);
  assert.deepEqual(noon, { content: `Got an Android phone? Help test the ONUS app before anyone else gets it. Request a spot in <#${ASK}>. iPhone is on the way.`, allowed_mentions: { parse: [] } });
  assert.equal(seven.content, `We're looking for people to try the ONUS app on Android and tell us what breaks. Ask to join in <#${ASK}> and we'll get you in.`);
  assert.equal(noon.embeds, undefined, "no embed");
  assert.equal(noon.components, undefined, "no button");
  for (const m of [noon, seven]) {
    const text = JSON.stringify(m);
    for (const bad of [/https?:/i, /github/i, /\.apk/i, /releases/i, /download/i]) assert.ok(!bad.test(text), `no ${bad}`);
    assert.ok(!/\u2014/.test(text), "no em-dashes");
  }
  // without the channel id the words stay exactly as approved
  assert.equal(C.buildTesterCall("tc-20261226-1200", null).content, C.TESTER_CALL_TEXTS["12:00"]);
  // the bot's own call is recognised by its author and its exact words, with the link or the plain tag
  const ts = "2026-12-26T18:03:00.000Z";
  assert.equal(C.isTesterCall({ ...noon, id: "1", author: { id: BOT }, timestamp: ts }, BOT), true);
  assert.equal(C.isTesterCall({ content: C.TESTER_CALL_TEXTS["19:00"], id: "1", author: { id: BOT } }, BOT), true);
  assert.equal(C.isTesterCall({ ...noon, id: "1", author: { id: "1400000000000000009" } }, BOT), false, "a person posting the same words");
  assert.equal(C.isTesterCall({ ...noon, id: "1", author: { id: BOT }, webhook_id: "1" }, BOT), false);
  assert.equal(C.isTesterCall({ content: noon.content + " extra", id: "1", author: { id: BOT } }, BOT), false);
  // its slot comes from when it was posted
  assert.equal(C.readCallKey({ ...noon, timestamp: ts }), "tc-20261226-1200");
  assert.equal(C.readCallKey({ ...noon, timestamp: "2026-12-26T20:40:00.000Z" }), "tc-20261226-1200", "a late noon post still counts as noon");
  assert.equal(C.readCallKey({ ...noon, timestamp: "2026-12-27T01:01:00.000Z" }), "tc-20261226-1900");
  assert.equal(C.readCallKey({ ...noon, timestamp: "2026-12-27T15:00:00.000Z" }), "tc-20261226-1900", "the next morning is still the 7 PM slot");
});

const TC_ASK = "1100000000000000020";
function callWorld() {
  const w = world();
  w.d.channels.push({ id: "1100000000000000013", name: "trending", type: 0, parent_id: null, permission_overwrites: [] });
  w.d.channels.push({ id: TC_ASK, name: "app-testers", type: 0, parent_id: null, permission_overwrites: [] });
  return w;
}
const GEN = "1100000000000000012";
const at = (ms) => ({ ...ctx(), now: () => ms });
const tickAt = async (w, ms, env = ENV) => {
  R.resetDiscordState();
  w.d.clock = ms;
  return (await call(w, "/api/discord/tick", tickReq(), env, at(ms))).json();
};
const NOON = Z("2026-12-26T18:00:00Z");
const posts = (w) => (w.d.messages.get(GEN) ?? []).filter((m) => C.isCallText(m.content));

await test("tester call: no post when the switch is off, missing, odd or unreadable", async () => {
  for (const flag of [undefined, "off", "error", "throw", "weird"]) {
    const w = callWorld();
    w.d.flag = flag;
    const out = await tickAt(w, NOON + 5 * MIN);
    assert.equal(out.tester_call.action, "off", `flag ${flag}`);
    assert.equal(posts(w).length, 0);
    assert.equal(out.panels.length, 2, "the panels still ran");
  }
  // and when no slot is due, the switch is not even read
  const w = callWorld();
  w.d.flag = "on";
  const out = await tickAt(w, NOON - 2 * MIN);
  assert.equal(out.tester_call.action, "not-due");
  assert.equal(w.d.flagReads ?? 0, 0);
});

await test("tester call: posts once a slot with its nonce, then only the bot's own older calls go", async () => {
  const w = callWorld();
  w.d.flag = "on";
  const old = C.buildTesterCall("tc-20261225-1900", TC_ASK);
  w.d.messages.set(GEN, [
    { id: "1600000000000000001", author: { id: BOT }, timestamp: "2026-12-26T01:01:00.000Z", ...old },
    { id: "1600000000000000002", author: { id: "1400000000000000009" }, timestamp: "2026-12-26T02:00:00.000Z", ...old },
    { id: "1600000000000000003", author: { id: "1400000000000000010", bot: true }, timestamp: "2026-12-26T02:00:00.000Z", ...old },
    { id: "1600000000000000004", author: { id: BOT }, timestamp: "2026-12-26T02:00:00.000Z", content: "Demo other bot post", embeds: [] },
  ]);
  const first = await tickAt(w, NOON + 3 * MIN);
  assert.equal(first.tester_call.action, "posted", JSON.stringify(first.tester_call));
  assert.equal(first.tester_call.slot, "tc-20261226-1200");
  assert.equal(first.tester_call.deleted, 1);
  assert.deepEqual(w.d.deleted.map((m) => m.id), ["1600000000000000001"], "only the bot's own older call was deleted");
  const sent = w.calls.find((c) => c.method === "POST" && c.url.endsWith(`/channels/${GEN}/messages`));
  assert.equal(sent.body.nonce, "tc-20261226-1200");
  assert.equal(sent.body.enforce_nonce, true);
  assert.deepEqual(sent.body.allowed_mentions, { parse: [] });
  assert.equal(sent.body.content, C.TESTER_CALL_TEXTS["12:00"].replace("#app-testers", `<#${TC_ASK}>`));
  assert.ok(!w.calls.some((c) => c.method === "DELETE" && !c.url.endsWith("/messages/1600000000000000001")), "nothing else was deleted");
  assert.equal(first.ok, true, "panels fine");
  // a later tick in the same slot (new isolate, so it looks in Discord) does not post again
  const n = posts(w).length;
  const again = await tickAt(w, NOON + 10 * MIN);
  assert.equal(again.tester_call.action, "already-posted");
  assert.equal(posts(w).length, n);
  // within a minute the tick's own guard stops it before anything is asked
  const before = w.calls.length;
  const guarded = await (await call(w, "/api/discord/tick", tickReq(), ENV, at(NOON + 20 * MIN))).json();
  assert.match(guarded.skipped ?? "", /less than a minute/, "the 60 s guard");
  assert.equal(w.calls.length, before);
  // two ticks racing past the list: Discord's nonce hands back the same message
  const race = posts(w).at(-1);
  R.resetDiscordState();
  const dupe = await R.handleDiscord(new Request("https://onus.social/api/discord/tick", tickReq()), ENV, at(NOON + 12 * MIN), CFG, async (input, init) => {
    if (String(input).endsWith(`/channels/${GEN}/messages?limit=50`)) return new Response("[]", { status: 200 });
    return w.fetcher(input, init);
  });
  const body = await dupe.json();
  assert.equal(body.tester_call.action, "posted");
  assert.equal(body.tester_call.message_id, race.id, "the same message, not a second one");
  assert.equal(posts(w).length, n);
  // the 7 PM slot posts the 7 PM words and takes the noon one down
  const seven = await tickAt(w, Z("2026-12-27T01:02:00Z"));
  assert.equal(seven.tester_call.action, "posted");
  const mine = posts(w).filter((m) => m.author.id === BOT);
  assert.equal(mine.length, 1, "one call of the bot's own left");
  assert.equal(mine[0].content, C.TESTER_CALL_TEXTS["19:00"].replace("#app-testers", `<#${TC_ASK}>`));
  assert.ok(w.d.messages.get(GEN).some((m) => m.id === "1600000000000000002"), "the person's message is still there");
  assert.ok(w.d.messages.get(GEN).some((m) => m.id === "1600000000000000003"), "the other bot's message is still there");
  assert.ok(w.d.messages.get(GEN).some((m) => m.id === "1600000000000000004"), "the bot's other post is still there");
});

await test("tester call: the owner's Post now button posts the missed noon call once, and 7 PM replaces it", async () => {
  const w = callWorld();
  w.d.flag = "on";
  const LATE = Z("2026-12-26T20:40:00Z"); // 2:40 PM Central, noon's window is over
  R.resetDiscordState();
  w.d.clock = LATE;
  assert.equal((await tickAt(w, LATE)).tester_call.action, "not-due", "the timer does not post late on its own");
  w.d.clock = LATE;
  const res = await call(w, "/api/admin/discord/tester-call", { method: "POST", headers: { authorization: `Bearer ${ADMIN_TOKEN}` } }, ENV, at(LATE));
  const b = await res.json();
  assert.equal(b.tester_call.action, "posted", JSON.stringify(b));
  assert.equal(b.tester_call.slot, "tc-20261226-1200");
  assert.equal(posts(w).at(-1).content, C.TESTER_CALL_TEXTS["12:00"].replace("#app-testers", `<#${TC_ASK}>`), "the noon words");
  const again = await (await call(w, "/api/admin/discord/tester-call", { method: "POST", headers: { authorization: `Bearer ${ADMIN_TOKEN}` } }, ENV, at(LATE + 60_000))).json();
  assert.equal(again.tester_call.action, "already-posted", "a second press does nothing");
  assert.equal(posts(w).length, 1);
  // only the owner
  assert.equal((await call(w, "/api/admin/discord/tester-call", { method: "POST" }, ENV, at(LATE))).status, 401);
  // switched off, the button does nothing
  w.d.flag = undefined;
  const off = await (await call(w, "/api/admin/discord/tester-call", { method: "POST", headers: { authorization: `Bearer ${ADMIN_TOKEN}` } }, ENV, at(LATE))).json();
  assert.equal(off.tester_call.action, "off");
  w.d.flag = "on";
  const seven = await tickAt(w, Z("2026-12-27T01:01:00Z"));
  assert.equal(seven.tester_call.action, "posted");
  assert.equal(seven.tester_call.deleted, 1, "the 7 PM call replaced the late noon one");
  assert.equal(posts(w).length, 1);
});

await test("tester call: a failed post never stops the panels or the chat sync", async () => {
  const w = callWorld();
  w.d.flag = "on";
  w.d.refusePostIn = GEN;
  const out = await tickAt(w, NOON + 1 * MIN);
  assert.equal(out.tester_call.action, "failed");
  assert.match(out.tester_call.detail, /refused the post \(403\)/);
  assert.deepEqual(out.panels.map((p) => p.action), ["posted", "posted"]);
  assert.equal(out.ok, true);
  // Discord or ONUS throwing while it runs is caught too
  const w2 = callWorld();
  w2.d.flag = "on";
  R.resetDiscordState();
  const res = await R.handleDiscord(new Request("https://onus.social/api/discord/tick", tickReq()), ENV, at(NOON + 1 * MIN), CFG, async (input, init) => {
    if (String(input).includes(`/channels/${GEN}/`)) throw new TypeError("network down");
    return w2.fetcher(input, init);
  });
  assert.equal(res.status, 200);
  const b2 = await res.json();
  assert.equal(b2.tester_call.action, "failed");
  assert.equal(b2.panels.length, 2);
  // no #general: reported, nothing else breaks
  const w3 = callWorld();
  w3.d.flag = "on";
  w3.d.channels = w3.d.channels.filter((c) => c.name !== "general");
  const b3 = await tickAt(w3, NOON + 1 * MIN);
  assert.equal(b3.tester_call.action, "failed");
  assert.equal(b3.panels.length, 2);
});

await test("tester call: /admin/discord status says on or off, the next post and the last one", async () => {
  const w = callWorld();
  w.d.flag = "on";
  await tickAt(w, NOON + 3 * MIN);
  R.resetDiscordState();
  const res = await call(w, "/api/admin/discord/status", { headers: { authorization: `Bearer ${ADMIN_TOKEN}` } }, ENV, at(NOON + 30 * MIN));
  const body = await res.json();
  assert.equal(body.tester_call.on, true);
  assert.equal(body.tester_call.next_at, "2026-12-27T01:00:00.000Z");
  assert.ok(body.tester_call.last_at, "the newest call's time, read from #general");
  const s = A.readStatus(200, body);
  assert.equal(s.tester_call.on, true);
  assert.equal(A.centralTime(s.tester_call.next_at), "Sat, Dec 26, 7:00 PM");
  w.d.flag = undefined;
  R.resetDiscordState();
  const off = await (await call(w, "/api/admin/discord/status", { headers: { authorization: `Bearer ${ADMIN_TOKEN}` } }, ENV, at(NOON + 30 * MIN))).json();
  assert.equal(off.tester_call.on, false, "a missing switch reads as off");
  assert.equal(A.readStatus(200, { discord: "on" }).tester_call, null, "an older worker that says nothing");
});

await test("discord-tick Worker: POSTs the secret header, does nothing without it", async () => {
  const seen = [];
  const f = async (url, init) => {
    seen.push({ url, init });
    return new Response('{"ok":true}', { status: 200 });
  };
  assert.equal((await TICK.tick({}, f)).ok, false);
  assert.equal(seen.length, 0);
  const r = await TICK.tick({ TICK_SECRET: SECRET }, f);
  assert.equal(r.ok, true);
  assert.equal(seen[0].url, "https://onus.social/api/discord/tick");
  assert.equal(seen[0].init.method, "POST");
  assert.equal(seen[0].init.headers["x-onus-tick"], SECRET);
  assert.equal(typeof TICK.default.scheduled, "function");
});

console.log(`${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.error(failures.join("\n\n"));
  process.exit(1);
}
