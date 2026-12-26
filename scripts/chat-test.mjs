// ONUS chat <-> Discord bridge checks: tickets, Discord markup, which messages are copied in, the
// deletion window, webhook names and posts (never pinging anyone), the switch, and full sync rounds
// against a fake Discord and a fake Supabase.
//
//   npm run test:chat
//
// Everything here is local: no network, no real Discord, no real database. All data is labeled demo data.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { build } from "rolldown";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = join(root, "node_modules", ".cache", "chat-test");
mkdirSync(tmp, { recursive: true });
const SECRET = "demo-secret-demo-secret-demo-secret-0123";
const TOKEN = "demo.bot.token";
const CFG = { supabaseUrl: "https://demo-project.supabase.co", supabaseKey: "sb_publishable_demo" };
const ENV = { DISCORD_BOT_TOKEN: TOKEN, CHAT_BRIDGE: "1", RADIO_UPLOAD_SECRET: SECRET };

async function bundle(input, name) {
  const file = join(tmp, `${name}-${Date.now()}.mjs`);
  await build({ input: join(root, input), platform: "node", logLevel: "warn", output: { file, format: "esm" } });
  return import(pathToFileURL(file).href);
}
const B = await bundle("src/chat/bridge.ts", "bridge");
const R = await bundle("src/chat/routes.ts", "routes");
const L = await bundle("src/lib/features/chatLogic.ts", "chat-logic");
const T = await bundle("src/lib/features/chatThemes.ts", "chat-themes");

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

const ID = (n) => String(1000000000000000000n + BigInt(n));
const user = (n, extra = {}) => ({ id: ID(900 + n), username: `demo_user${n}`, global_name: `Demo Discord ${n}`, avatar: null, ...extra });
const msg = (n, extra = {}) => ({ id: ID(n), type: 0, content: `Demo message ${n}`, timestamp: "2026-12-21T08:00:00.000Z", edited_timestamp: null, author: user(1), mentions: [], attachments: [], ...extra });

/* ------------------------------------------------------------------ pure parts */

await test("ticket is the HMAC the database expects", async () => {
  const t = await B.chatTicket(SECRET, "ingest", "general", '{"a":1}', 1900000000);
  const want = createHmac("sha256", SECRET).update('cb1|ingest|general|1900000000|{"a":1}').digest("hex");
  assert.equal(t, `1900000000.${want}`);
  assert.match(t, /^[0-9]{10}\.[0-9a-f]{64}$/);
});

await test("snowflakes compare as numbers", () => {
  assert.ok(B.compareSnowflakes("99999999999999999", "100000000000000000") < 0);
  assert.ok(B.compareSnowflakes(ID(5), ID(4)) > 0);
  assert.equal(B.oldestId([ID(5), ID(2), ID(9)]), ID(2));
  assert.equal(B.oldestId([]), null);
});

await test("Discord markup becomes plain words", () => {
  const out = B.cleanDiscordContent(`hey <@${ID(901)}> and <@!${ID(902)}> in <#${ID(3)}> <@&${ID(4)}> <:wave:${ID(5)}> <a:dance:${ID(6)}>`, [user(1), user(2)]);
  assert.equal(out, "hey @Demo Discord 1 and @Demo Discord 2 in #channel @role :wave: :dance:");
  assert.equal(B.cleanDiscordContent(`<@${ID(999)}>`), "@someone");
});

await test("avatars: own picture, or Discord's default", () => {
  assert.equal(B.discordAvatarUrl(user(1, { avatar: "a".repeat(32) })), `https://cdn.discordapp.com/avatars/${ID(901)}/${"a".repeat(32)}.png?size=64`);
  assert.match(B.discordAvatarUrl(user(1)), /^https:\/\/cdn\.discordapp\.com\/embed\/avatars\/[0-5]\.png$/);
  assert.equal(B.discordAvatarUrl({ id: "nope" }), null);
  // a hash that is not a hash is never put into a URL
  assert.match(B.discordAvatarUrl(user(1, { avatar: "../../evil" })), /embed\/avatars/);
});

await test("names prefer the display name", () => {
  assert.equal(B.discordName(user(1)), "Demo Discord 1");
  assert.equal(B.discordName({ id: ID(1), username: "demo_only", global_name: null }), "demo_only");
  assert.equal(B.discordName(undefined), "Discord user");
});

await test("which Discord messages are copied in", () => {
  assert.equal(B.discordToIngest(msg(1, { webhook_id: ID(77) }), ID(77)), null, "our own webhook posts are ONUS messages already");
  assert.ok(B.discordToIngest(msg(1, { webhook_id: ID(78) }), ID(77)), "another webhook is copied");
  assert.equal(B.discordToIngest(msg(1, { type: 7 }), null), null, "joins are skipped");
  assert.equal(B.discordToIngest(msg(1, { content: "   " }), null), null, "nothing to show");
  const withFile = B.discordToIngest(msg(2, { content: "", attachments: [{ url: "https://cdn.discordapp.com/attachments/1/2/demo.png" }, { url: "javascript:alert(1)" }] }), null);
  assert.equal(withFile.body, "https://cdn.discordapp.com/attachments/1/2/demo.png");
  const reply = B.discordToIngest(msg(3, { type: 19, message_reference: { message_id: ID(2) } }), null);
  assert.equal(reply.reply_to_id, ID(2));
  const long = B.discordToIngest(msg(4, { content: "x".repeat(4000) }), null);
  assert.equal(long.body.length, 2000);
  const m = B.discordToIngest(msg(5), null);
  assert.deepEqual(Object.keys(m).sort(), ["author_name", "avatar_url", "body", "created_at", "edited_at", "id", "reply_to_id"]);
});

await test("the bot's tester call stays on Discord; other bot and human messages are copied", () => {
  const bot = { id: ID(950), username: "ONUS", bot: true };
  const footer = { text: "onus-panel:tester-call tc-20261226-1200" };
  const call = msg(10, { content: "", author: bot, embeds: [{ title: "Help test the ONUS app", description: "x", footer }] });
  assert.equal(B.discordToIngest(call, null), null, "the tester call is not copied");
  // even if it ever carried text, the marker keeps it on Discord
  assert.equal(B.discordToIngest({ ...call, content: "Help test the ONUS app" }, null), null);
  // the same bot's other posts, and a person typing the same words, are copied as before
  assert.ok(B.discordToIngest(msg(11, { author: bot, content: "Demo bot hello" }), null), "a normal bot post is copied");
  assert.ok(B.discordToIngest(msg(12, { author: bot, content: "Demo panel", embeds: [{ footer: { text: "onus-panel:now-playing v=0123abcd" } }] }), null), "another bot post with text is copied");
  const human = msg(13, { content: "onus-panel:tester-call tc-20261226-1200 Help test the ONUS app", embeds: [{ footer }] });
  assert.ok(B.discordToIngest(human, null), "a person is never skipped, whatever they type");
  // a webhook post with the marker is not ours either (only the bot posts the call)
  assert.ok(B.discordToIngest(msg(14, { author: { ...bot, id: ID(951) }, webhook_id: ID(951), content: "Demo hook", embeds: [{ footer }] }), ID(77)));
  // in a sync round the call is seen (so deleting it later changes nothing on ONUS) but never sent in
  const round = B.buildIngest([call, msg(15)], [], null);
  assert.deepEqual(round.messages.map((m) => m.id), [ID(15)]);
  assert.ok(round.seen.includes(ID(10)));
});

await test("deletion window: a full page starts at its oldest id, a short page covers the whole channel", () => {
  const full = Array.from({ length: 50 }, (_, i) => msg(100 + i)).reverse();
  const a = B.buildIngest(full, [], null);
  assert.equal(a.window_from, ID(100));
  assert.equal(a.seen.length, 50);
  assert.equal(a.messages[0].id, ID(100), "oldest first");
  const b = B.buildIngest([msg(1), msg(2, { type: 7 })], [], null);
  assert.equal(b.window_from, "0");
  assert.deepEqual(b.seen, [ID(1), ID(2)], "skipped messages still count as seen");
  assert.equal(b.messages.length, 1);
  const c = B.buildIngest([msg(5)], [msg(5), msg(6)], null);
  assert.equal(c.messages.length, 2, "pages are merged by id");
});

await test("webhook names are safe for Discord", () => {
  assert.equal(B.webhookUsername("Demo You", "demo_you"), "Demo You (ONUS)");
  assert.equal(B.webhookUsername("My Discord @everyone", "demo"), "My everyone (ONUS)");
  assert.equal(B.webhookUsername("everyone", "demo_x"), "demo_x (ONUS)");
  assert.equal(B.webhookUsername("", "demo_y"), "demo_y (ONUS)");
  assert.equal(B.webhookUsername(null, null), "ONUS member (ONUS)");
  assert.ok(B.webhookUsername("a".repeat(200), "x").length <= 80);
  assert.ok(!/discord|clyde/i.test(B.webhookUsername("Clyde Discord fan", "demo")));
});

await test("webhook posts never ping anyone", () => {
  const p = B.webhookPost({ id: "x", body: "@everyone hi <@&123456789012345678>", display_name: "Demo You", handle: "demo_you", avatar_url: "https://demo.example/a.png" });
  assert.deepEqual(p.allowed_mentions, { parse: [] });
  assert.equal(p.avatar_url, "https://demo.example/a.png");
  const q = B.webhookPost({ id: "x", body: "hi", display_name: null, handle: "demo", avatar_url: "http://insecure.example/a.png" });
  assert.equal(q.avatar_url, undefined);
});

await test("ONUS replies show a Replying to line on Discord", () => {
  const base = { id: "x", body: "thanks!", display_name: "Demo You", handle: "demo_you", avatar_url: null };
  const where = { guildId: "112233445566778899", channelId: "223344556677889900" };
  const linked = B.webhookPost({ ...base, reply: { discord_message_id: "334455667788990011", author_name: "Sam", body: "love this" } }, where);
  assert.equal(linked.content, "-# ↪ [Replying to Sam](<https://discord.com/channels/112233445566778899/223344556677889900/334455667788990011>): love this\nthanks!");
  const plain = B.webhookPost({ ...base, reply: { discord_message_id: null, author_name: "a_b", body: "hi <@123>\nthere" } }, where);
  assert.equal(plain.content, "-# ↪ Replying to a\\_b: hi \\<\\@123\\> there\nthanks!");
  assert.equal(B.webhookPost({ ...base, reply: null }, where).content, "thanks!");
  assert.equal(B.webhookPost(base).content, "thanks!");
  assert.ok(B.webhookPost({ ...base, body: "y".repeat(2000), reply: { discord_message_id: null, author_name: "S", body: "z" } }, where).content.length <= 2000);
});

await test("retry wait and the switch", () => {
  assert.equal(B.retryAfterSeconds({ retry_after: 1.5 }, null), 1.5);
  assert.equal(B.retryAfterSeconds(null, "3"), 3);
  assert.equal(B.retryAfterSeconds(null, null), 5);
  assert.equal(B.relayOn(ENV), true);
  assert.equal(B.relayOn({ ...ENV, CHAT_BRIDGE: "0" }), false);
  assert.equal(B.relayOn({ ...ENV, DISCORD_BOT_TOKEN: undefined }), false);
  assert.equal(B.relayOn({ ...ENV, RADIO_UPLOAD_SECRET: "short" }), false);
});

/* ------------------------------------------------------------------ full rounds */

/** A fake Supabase (bridge RPCs) and a fake Discord. Records every call. */
function world({ linked = true, busy = false, webhook = null, discordPage = [msg(1), msg(2)], pending = [], deletes = [], rate = false, hookGone = false } = {}) {
  const calls = [];
  const db = { ingested: null, marked: null, webhookSet: null };
  let posted = 0;
  const fetcher = async (input, init = {}) => {
    const url = String(input);
    const method = init.method ?? "GET";
    const headers = new Headers(init.headers ?? {});
    calls.push({ url, method, headers, body: init.body });
    if (url.startsWith(CFG.supabaseUrl)) {
      const name = url.split("/rpc/")[1];
      const args = JSON.parse(init.body);
      assert.match(args.p_ticket, /^[0-9]{10}\.[0-9a-f]{64}$/);
      const answer = (v) => new Response(JSON.stringify(v), { status: 200, headers: { "content-type": "application/json" } });
      if (name === "chat_bridge_begin") return answer(linked ? { linked: true, busy, channel_id: ID(555), webhook_id: webhook?.id ?? null, newest_id: null } : { linked: false });
      if (name === "chat_bridge_ingest") {
        db.ingested = JSON.parse(args.p_payload);
        return answer({ inserted: db.ingested.messages.length, updated: 0, deleted: 0 });
      }
      if (name === "chat_bridge_pending") return answer({ linked: true, channel_id: ID(555), webhook, messages: pending, deletes });
      if (name === "chat_bridge_set_webhook") {
        db.webhookSet = [args.p_webhook_id, args.p_webhook_token];
        return answer(null);
      }
      if (name === "chat_bridge_mark_relayed") {
        db.marked = JSON.parse(args.p_results);
        return answer(db.marked.length);
      }
      return new Response("{}", { status: 404 });
    }
    assert.ok(url.startsWith("https://discord.com/api/v10/"), url);
    if (url.includes(`/channels/${ID(555)}/messages`)) {
      assert.equal(headers.get("authorization"), `Bot ${TOKEN}`);
      if (rate) return new Response(JSON.stringify({ retry_after: 2.5 }), { status: 429 });
      return new Response(JSON.stringify(discordPage), { status: 200 });
    }
    if (url.endsWith(`/channels/${ID(555)}/webhooks`) && method === "POST") {
      return new Response(JSON.stringify({ id: ID(777), token: "demo_webhook_token_0123456789" }), { status: 200 });
    }
    if (url.includes("/webhooks/") && method === "POST") {
      assert.equal(headers.get("authorization"), null, "webhook posts do not carry the bot token");
      if (hookGone) return new Response(JSON.stringify({ code: 10015 }), { status: 404 });
      posted++;
      return new Response(JSON.stringify({ id: ID(800 + posted) }), { status: 200 });
    }
    if (url.includes("/webhooks/") && method === "DELETE") return new Response(null, { status: 204 });
    return new Response("{}", { status: 404 });
  };
  return { fetcher, calls, db };
}
const sync = (w, env = ENV, room = "general", method = "POST") =>
  R.handleChat(new Request(`https://onus.example/api/chat/sync?room=${room}`, { method }), env, CFG, w.fetcher).then((r) => r.json());

await test("relay off: no calls at all, the chat still works", async () => {
  const w = world();
  assert.deepEqual(await sync(w, { ...ENV, CHAT_BRIDGE: undefined }), { relay: "off" });
  assert.deepEqual(await sync(w, { CHAT_BRIDGE: "1" }), { relay: "off" });
  assert.equal(w.calls.length, 0);
  const st = await R.handleChat(new Request("https://onus.example/api/chat/status"), {}, CFG, w.fetcher).then((r) => r.json());
  assert.deepEqual(st, { relay: "off" });
});

await test("bad room or method is refused before anything runs", async () => {
  const w = world();
  const bad = await R.handleChat(new Request("https://onus.example/api/chat/sync?room=../x", { method: "POST" }), ENV, CFG, w.fetcher);
  assert.equal(bad.status, 400);
  const get = await R.handleChat(new Request("https://onus.example/api/chat/sync?room=general"), ENV, CFG, w.fetcher);
  assert.equal(get.status, 405);
  assert.equal(w.calls.length, 0);
});

await test("unlinked and busy rooms stop after the claim", async () => {
  const a = world({ linked: false });
  assert.deepEqual(await sync(a), { relay: "on", linked: false });
  assert.equal(a.calls.length, 1);
  const b = world({ busy: true });
  assert.deepEqual(await sync(b), { relay: "on", linked: true, busy: true });
  assert.equal(b.calls.length, 1);
});

await test("a full round: copy in, make the webhook, post, record", async () => {
  const pending = [
    { id: "m1", body: "Demo hello from ONUS @everyone", display_name: "Demo You", handle: "demo_you", avatar_url: null },
    { id: "m2", body: "Demo second", display_name: "Demo Creator", handle: "demo_creator", avatar_url: "https://demo.example/a.png" },
  ];
  const w = world({ pending, deletes: [{ id: "m0", discord_message_id: ID(42) }] });
  const out = await sync(w);
  assert.equal(out.relay, "on");
  assert.equal(w.db.ingested.messages.length, 2);
  assert.deepEqual(w.db.webhookSet, [ID(777), "demo_webhook_token_0123456789"]);
  const posts = w.calls.filter((c) => c.url.includes("/webhooks/") && c.method === "POST");
  assert.equal(posts.length, 2);
  assert.ok(posts[0].url.endsWith("?wait=true"));
  for (const p of posts) assert.deepEqual(JSON.parse(p.body).allowed_mentions, { parse: [] });
  assert.equal(JSON.parse(posts[0].body).username, "Demo You (ONUS)");
  assert.deepEqual(w.db.marked, [
    { id: "m1", kind: "post", ok: true, discord_message_id: ID(801) },
    { id: "m2", kind: "post", ok: true, discord_message_id: ID(802) },
    { id: "m0", kind: "delete", ok: true, discord_message_id: null },
  ]);
  assert.equal(out.out, 3);
  // nothing secret comes back
  const text = JSON.stringify(out);
  assert.ok(!text.includes(TOKEN) && !text.includes("demo_webhook_token"));
});

await test("our own webhook's posts are not copied back in", async () => {
  const w = world({ webhook: { id: ID(777), token: "demo_webhook_token_0123456789" }, discordPage: [msg(1, { webhook_id: ID(777) }), msg(2)] });
  await sync(w);
  assert.deepEqual(w.db.ingested.messages.map((m) => m.id), [ID(2)]);
  assert.ok(!w.calls.some((c) => c.url.endsWith("/webhooks") && c.method === "POST"), "existing webhook reused");
});

await test("a 429 from Discord ends the round quietly", async () => {
  const w = world({ rate: true, pending: [{ id: "m1", body: "x", display_name: "Demo", handle: "demo", avatar_url: null }] });
  const out = await sync(w);
  assert.equal(out.wait, 2.5);
  assert.equal(w.db.ingested, null);
  assert.ok(!w.calls.some((c) => c.url.includes("/webhooks/")));
});

await test("a webhook deleted on Discord is forgotten", async () => {
  const w = world({ webhook: { id: ID(777), token: "demo_webhook_token_0123456789" }, hookGone: true, pending: [{ id: "m1", body: "x", display_name: "Demo", handle: "demo", avatar_url: null }] });
  await sync(w);
  assert.deepEqual(w.db.webhookSet, [null, null]);
  assert.deepEqual(w.db.marked, [{ id: "m1", kind: "release", ok: true, discord_message_id: null }], "the message is given back, unsent, for the next round");
});

await test("a broken database answer never throws", async () => {
  const w = { fetcher: async () => new Response("nope", { status: 500 }) };
  const out = await sync(w);
  assert.equal(out.relay, "on");
});

/** Adds the list of rooms people can open to a world. */
const withRooms = (w, slugs, broken = []) => async (input, init = {}) => {
  const url = String(input);
  if (url.includes("/rest/v1/chat_rooms?")) {
    assert.match(url, /enabled=is\.true/);
    return new Response(JSON.stringify(slugs.map((slug) => ({ slug }))), { status: 200 });
  }
  if (init.body && url.includes("/rpc/") && broken.includes(JSON.parse(init.body).p_room)) return new Response("nope", { status: 500 });
  return w.fetcher(input, init);
};

await test("the timer syncs every room, and one broken room does not stop the rest", async () => {
  const w = world();
  assert.deepEqual(await R.syncAllRooms(ENV, CFG, withRooms(w, ["general", "collabs", "feedback"], ["collabs"])), [
    { room: "general", ok: true },
    { room: "collabs", ok: false },
    { room: "feedback", ok: true },
  ]);
  assert.equal(w.calls.filter((c) => c.url.endsWith("/chat_bridge_ingest")).length, 2);
});

await test("the timer: bridge off does nothing, a 429 stops the run, a dead database never throws", async () => {
  const off = world();
  assert.deepEqual(await R.syncAllRooms({ ...ENV, CHAT_BRIDGE: "0" }, CFG, withRooms(off, ["general"])), []);
  assert.equal(off.calls.length, 0);
  const slow = world({ rate: true });
  assert.deepEqual(await R.syncAllRooms(ENV, CFG, withRooms(slow, ["general", "collabs"])), [{ room: "general", ok: false }]);
  assert.deepEqual(await R.syncAllRooms(ENV, CFG, async () => { throw new Error("down"); }), []);
});

/* ------------------------------------------------------------------ chat screen logic */

await test("the app's address asks onus.social to sync; the website and local copies ask themselves", () => {
  assert.deepEqual(L.chatSyncUrl("general", "android-preview.onus-2rv.pages.dev"), { url: "https://onus.social/api/chat/sync?room=general", cross: true });
  for (const h of ["onus.social", "www.onus.social", "localhost", "evil-onus-2rv.pages.dev"]) assert.deepEqual(L.chatSyncUrl("general", h), { url: "/api/chat/sync?room=general", cross: false });
});

const cm = (n, extra = {}) => ({ id: `m${n}`, room_id: "r", source: "onus", author_id: "u1", discord_author_name: null, discord_author_avatar_url: null, body: `Demo ${n}`, reply_to: null, created_at: `2026-12-21T08:0${n}:00Z`, edited_at: null, author: { handle: "demo_you", display_name: "Demo You", avatar_url: null }, ...extra });

await test("who wrote it: ONUS people link to their profile, Discord people do not", () => {
  const a = L.messageAuthor(cm(1));
  assert.deepEqual([a.name, a.profileHandle, a.fromDiscord], ["Demo You", "demo_you", false]);
  const d = L.messageAuthor(cm(2, { source: "discord", author_id: null, author: null, discord_author_name: "Demo Discord", discord_author_avatar_url: "https://cdn.discordapp.com/embed/avatars/1.png" }));
  assert.deepEqual([d.name, d.profileHandle, d.fromDiscord, d.avatar.avatar_url], ["Demo Discord", null, true, "https://cdn.discordapp.com/embed/avatars/1.png"]);
  assert.equal(L.messageAuthor(cm(3, { author: { handle: "demo_x", display_name: null, avatar_url: null } })).name, "@demo_x");
});

await test("visible messages: oldest first, no repeats, blocked people hidden", () => {
  const list = [cm(3), cm(1), cm(2, { author_id: "blocked" }), cm(1)];
  assert.deepEqual(L.visibleMessages(list, new Set(["blocked"])).map((m) => m.id), ["m1", "m3"]);
  assert.equal(L.visibleMessages(list, new Set()).length, 3);
});

await test("composer, Enter and channel ids", () => {
  assert.equal(L.composerError("   "), "Write a message first.");
  assert.match(L.composerError("x".repeat(2001)), /2000/);
  assert.equal(L.composerError(" hi "), null);
  assert.equal(L.enterSends({ key: "Enter", shiftKey: false }), true);
  assert.equal(L.enterSends({ key: "Enter", shiftKey: true }), false);
  assert.equal(L.enterSends({ key: "Enter", shiftKey: false, isComposing: true }), false);
  assert.deepEqual(L.parseChannelInput(" 112233445566778899 "), { ok: true, value: "112233445566778899" });
  assert.deepEqual(L.parseChannelInput(""), { ok: true, value: null });
  assert.equal(L.parseChannelInput("general").ok, false);
  assert.equal(L.snippet("a  b\n c"), "a b c");
  assert.equal(L.snippet("x".repeat(100), 10).length, 10);
});

await test("chat themes: every text color reads on every bubble (WCAG AA)", () => {
  const lum = (h) => {
    const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const t of T.CHAT_THEMES) {
    const bubbles = new Set([t.bg, t.bubble, t.mineBubble, ...t.names.map((n) => T.bubbleColor(t, false, n))]);
    for (const b of bubbles) for (const c of [t.text, t.muted, t.discord, ...t.names]) {
      assert.ok(ratio(c, b) >= 4.5, `${t.id}: ${c} on ${b} is ${ratio(c, b).toFixed(2)}:1`);
    }
  }
  const night = T.chatTheme("night");
  assert.equal(T.nameColor(night, "sam"), T.nameColor(night, "sam"));
  assert.equal(T.chatTheme("nope").id, "night");
});

console.log(`${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.error(failures.join("\n\n"));
  process.exit(1);
}
