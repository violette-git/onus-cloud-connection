// Instant chat, end to end on this computer: the real chat routes and the real always-on listener in Cloudflare's
// own runtime (workerd, through miniflare), the real database functions in a throwaway PostgreSQL, and a stand-in
// Discord (Gateway and REST). Nothing here reaches the live site, the live database or Discord. Demo data only.
//   CHAT_LIVE_TOOLS=<folder with miniflare 4, ws and pg installed> COMPAT=2026-07-30 node scripts/chat-live-test.mjs [hop delay in ms]
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { chmodSync, chownSync, copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "rolldown";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const need = createRequire(join(process.env.CHAT_LIVE_TOOLS ?? root, "x.js"));
const { Miniflare } = need("miniflare");
const { WebSocketServer } = need("ws");
const pg = need("pg");
const HOP = Number(process.argv[2] ?? 0);
const TOKEN = "demo.bot.token";
const SECRET = "demo-secret-demo-secret-demo-secret-0123";
const CH = { general: "1000000000000000555", collabs: "1000000000000000556", feedback: "1000000000000000557" };
const GUILD = "1000000000000000001";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, fn, ms = 8000) => {
  const t0 = performance.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (performance.now() - t0 > ms) throw new Error(`timed out: ${what}`);
    await sleep(3);
  }
};

/* ---------------------------------------------------------------- a throwaway PostgreSQL */
const BIN = process.env.PG_BIN ?? "/usr/lib/postgresql/16/bin";
const dir = mkdtempSync("/tmp/onus-chatlive-");
const asPg = process.getuid?.() === 0;
const run = (cmd, args) => (asPg ? execFileSync("runuser", ["-u", "postgres", "--", cmd, ...args], { stdio: "ignore" }) : execFileSync(cmd, args, { stdio: "ignore" }));
if (asPg) chownSync(dir, Number(execFileSync("id", ["-u", "postgres"])), Number(execFileSync("id", ["-g", "postgres"])));
const PORT = Number(process.env.PG_PORT ?? 55471);
run(`${BIN}/initdb`, ["-D", `${dir}/data`, "-U", "postgres", "-A", "trust"]);
run(`${BIN}/pg_ctl`, ["-D", `${dir}/data`, "-o", `-p ${PORT} -k ${dir} -c listen_addresses='' -c fsync=off`, "-l", `${dir}/log`, "-w", "start"]);
const sqlFile = (f) => {
  const to = join(dir, "f.sql");
  copyFileSync(f, to);
  chmodSync(to, 0o644);
  const r = spawnSync("psql", ["-h", dir, "-p", String(PORT), "-U", "postgres", "-X", "-q", "-v", "ON_ERROR_STOP=1", "-f", to], { encoding: "utf8" });
  if (r.status) throw new Error(`${f}: ${r.stderr}`);
};
const pool = new pg.Pool({ host: dir, port: PORT, user: "postgres", database: "postgres", max: 12 });
pool.on("error", () => undefined);
const q = async (text, args) => (await pool.query(text, args)).rows;

let mf, web, wss, gate;
const failures = [];
let passed = 0;
const test = async (name, fn) => {
  try {
    await fn();
    passed++;
    console.log(`ok    ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`FAIL  ${name}: ${e?.stack ?? e}`);
  }
};

try {
  await pool.query(`
    create role anon nologin; create role authenticated nologin;
    create schema auth; create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create schema extensions; create extension pgcrypto schema extensions;
    create schema radio_private; create table radio_private.settings (key text primary key, value text);
    insert into radio_private.settings values ('upload_secret', '${SECRET}');
    create function public.radio_is_admin() returns boolean language sql stable as $$ select false $$;
    create table public.profiles (id uuid primary key, handle text not null unique, display_name text, avatar_url text);
    insert into public.profiles values ('11111111-1111-4111-8111-111111111111', 'demo_you', 'Demo You', null);
    create publication supabase_realtime;
    create schema realtime; create table realtime.sent (at timestamptz default clock_timestamp(), event text, topic text, private boolean);
    create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as $$ insert into realtime.sent (event, topic, private) values (event, topic, private) $$;`);
  for (const f of ["20261221090000_onus_chat_bridge.sql", "20261221213000_onus_chat_bridge_replies.sql", "20261225040000_onus_chat_live.sql", "20261225040000_onus_chat_live.sql"]) sqlFile(join(root, "supabase/migrations", f)); // the new one twice: it must be safe to run again
  for (const [slug, id] of Object.entries(CH)) await q("update public.chat_rooms set discord_channel_id = $2, linked_at = now() - interval '1 hour' where slug = $1", [slug, id]);
  const roomId = Object.fromEntries((await q("select slug, id from public.chat_rooms")).map((r) => [r.slug, r.id]));

  /* -------------------------------------------------------------- the stand-in Discord and database address */
  const D = { messages: [], posts: [], hooks: [], identifies: 0, resumes: 0, rest: 0, rate: 0, log: [], events: [], seq: 0, sockets: new Set(), secrets: false, dbDown: 0, nudges: 0, onRead: null, site: "new" };
  let n = 2000000000000000000n;
  const newId = () => String(++n);
  const msg = (channel, content, extra = {}) => ({ id: newId(), channel_id: channel, guild_id: GUILD, type: 0, content, timestamp: new Date().toISOString(), edited_timestamp: null, author: { id: "1000000000000000901", username: "demo_friend", global_name: "Demo Friend", avatar: null }, mentions: [], attachments: [], ...extra });
  const push = (t, d) => {
    const e = { op: 0, t, d, s: ++D.seq };
    D.events.push(e);
    for (const s of D.sockets) if (s.live) setTimeout(() => s.readyState === 1 && s.send(JSON.stringify(e)), HOP);
  };
  const say = (channel, content, extra) => {
    const m = msg(channel, content, extra);
    D.messages.push(m);
    push("MESSAGE_CREATE", m);
    return m;
  };
  const body = async (req) => {
    let s = "";
    for await (const c of req) s += c;
    return s ? JSON.parse(s) : {};
  };
  web = createServer(async (req, res) => {
    const u = new URL(req.url, "http://x");
    const b = await body(req);
    await sleep(HOP);
    const out = (status, v) => {
      setTimeout(() => {
        res.writeHead(status, { "content-type": "application/json" });
        res.end(v === null ? undefined : JSON.stringify(v));
      }, HOP);
    };
    try {
      if (u.pathname === "/api/chat/live") {
        D.nudges++;
        if (D.site === "down") return out(503, {});
        if (D.site === "older") return out(405, null);
        if (D.site === "page") {
          res.writeHead(200, { "content-type": "text/html" });
          return res.end("<!doctype html>");
        }
        if (D.site === "off") return out(200, { live: "off" });
        const r = await mf.dispatchFetch("http://site/api/chat/live", { method: "POST" });
        return out(200, await r.json());
      }
      if (u.pathname === "/rest/v1/chat_rooms") return out(200, await q("select slug, discord_channel_id from public.chat_rooms where enabled order by sort"));
      let m = u.pathname.match(/^\/rest\/v1\/rpc\/(chat_bridge_\w+)$/);
      if (m) {
        if (D.dbDown > 0) {
          D.dbDown--;
          return out(503, {});
        }
        const keys = Object.keys(b);
        const rows = await q(`select to_jsonb(public.${m[1]}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")})) v`, Object.values(b));
        return out(200, rows[0].v);
      }
      const p = u.pathname.replace(/^\/discord/, "");
      D.rest++;
      if (D.rate > 0) {
        D.rate--;
        return out(429, { retry_after: 0.4 });
      }
      if ((m = p.match(/^\/channels\/(\d+)\/messages$/))) {
        const page = D.messages.filter((x) => x.channel_id === m[1]).slice(-50).reverse();
        const held = D.onRead; // a test can hold this answer back while something else happens
        D.onRead = null;
        if (held) await held();
        return out(200, page);
      }
      if ((m = p.match(/^\/channels\/(\d+)\/messages\/(\d+)$/))) {
        const x = D.messages.find((y) => y.id === m[2]);
        return x ? out(200, x) : out(404, {});
      }
      if ((m = p.match(/^\/channels\/(\d+)\/webhooks$/))) {
        const h = { id: newId(), token: `demo_webhook_token_${n}`, channel: m[1] };
        D.hooks.push(h);
        return out(200, { id: h.id, token: h.token });
      }
      if ((m = p.match(/^\/channels\/(\d+)$/))) return out(200, { id: m[1], guild_id: GUILD });
      if ((m = p.match(/^\/webhooks\/(\d+)\/([^/]+)$/)) && req.method === "POST") {
        const h = D.hooks.find((x) => x.id === m[1] && x.token === m[2]);
        if (!h) return out(404, { code: 10015 });
        const x = msg(h.channel, b.content, { webhook_id: h.id, author: { id: h.id, username: b.username, global_name: null, avatar: null, bot: true } });
        D.messages.push(x);
        D.posts.push({ at: performance.now(), content: b.content, name: b.username, channel: h.channel, id: x.id });
        push("MESSAGE_CREATE", x);
        return out(200, { id: x.id });
      }
      if ((m = p.match(/^\/webhooks\/(\d+)\/([^/]+)\/messages\/(\d+)$/)) && req.method === "DELETE") {
        D.messages = D.messages.filter((x) => x.id !== m[3]);
        D.log.push(["removed", m[3]]);
        push("MESSAGE_DELETE", { id: m[3], channel_id: D.hooks.find((x) => x.id === m[1])?.channel });
        return out(204, null);
      }
      out(404, {});
    } catch (e) {
      out(400, { message: String(e?.message ?? e) });
    }
  });
  await new Promise((r) => web.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${web.address().port}`;

  const G = { beat: 1500, refuse: 0, answerBeats: true };
  wss = new WebSocketServer({ port: 0, host: "127.0.0.1" });
  await new Promise((r) => wss.once("listening", r));
  gate = `ws://127.0.0.1:${wss.address().port}`;
  wss.on("connection", (s) => {
    D.sockets.add(s);
    s.send(JSON.stringify({ op: 10, d: { heartbeat_interval: G.beat } }));
    s.on("close", () => D.sockets.delete(s));
    s.on("message", (raw) => {
      const m = JSON.parse(String(raw));
      if (m.op === 1 && G.answerBeats) s.send(JSON.stringify({ op: 11 }));
      if ((m.op === 2 || m.op === 6) && m.d.token !== TOKEN) return s.close(4004, "bad token");
      if (m.op === 2) {
        if (G.refuse) return s.close(G.refuse, "refused");
        D.identifies++;
        D.identify = m.d;
        s.send(JSON.stringify({ op: 0, t: "READY", s: D.seq, d: { session_id: `s${D.identifies}`, resume_gateway_url: gate } }));
        s.live = true;
      }
      if (m.op === 6) {
        if (G.badResume) {
          G.badResume = false;
          return s.send(JSON.stringify({ op: 9, d: false }));
        }
        D.resumes++;
        for (const e of D.events.filter((x) => x.s > m.d.seq)) s.send(JSON.stringify(e));
        s.send(JSON.stringify({ op: 0, t: "RESUMED", s: D.seq, d: {} }));
        s.live = true;
      }
    });
  });

  /* -------------------------------------------------------------- Cloudflare's runtime */
  const bundle = async (input, file) => {
    await build({ input: join(root, input), platform: "browser", logLevel: "warn", output: { file, format: "esm", codeSplitting: false } });
    return readFileSync(file, "utf8");
  };
  const options = async () => ({
    workers: [
      { name: "pages", modules: true, compatibilityDate: process.env.COMPAT ?? "2026-12-17", script: await bundle("scripts/chat-live-pages.ts", join(dir, "pages.js")), bindings: { DISCORD_BOT_TOKEN: TOKEN, CHAT_BRIDGE: "1", RADIO_UPLOAD_SECRET: SECRET, SUPABASE_URL: base, DISCORD_API: `${base}/discord` }, durableObjects: { CHAT_LIVE: { className: "ChatLive", scriptName: "chat-live" } } },
      { name: "chat-live", modules: true, compatibilityDate: process.env.COMPAT ?? "2026-12-17", script: await bundle("src/chat/live.ts", join(dir, "live.js")), bindings: { GATEWAY_URL: gate, DISCORD_API: `${base}/discord`, SITE: base, ALARM_MS: Number(process.env.ALARM_MS ?? 3000), STALE_MS: 2000 }, durableObjects: { CHAT_LIVE: { className: "ChatLive", useSQLite: true } } },
    ],
    durableObjectsPersist: join(dir, "do"),
  });
  mf = new Miniflare(await options());
  const site = (path) => mf.dispatchFetch(`http://site${path}`, { method: "POST" }).then((r) => r.json());
  const rows = (slug) => q("select * from public.chat_messages where room_id = $1 order by created_at, discord_message_id", [roomId[slug]]);
  const row = async (id) => (await q("select *, extract(epoch from (clock_timestamp())) t from public.chat_messages where discord_message_id = $1", [id]))[0];
  const write = async (slug, text) => (await q("insert into public.chat_messages (room_id, source, author_id, body) values ($1, 'onus', '11111111-1111-4111-8111-111111111111', $2) returning id", [roomId[slug], text]))[0].id;
  const noLimit = () => q("update public.chat_messages set created_at = created_at - interval '2 minutes' where source = 'onus'");

  await test("the first timer round starts the listener, invisible and asking for messages only", async () => {
    assert.match((await site("/tick")).live, /starting|on/);
    await until("connected", () => D.identifies === 1 && [...D.sockets].some((s) => s.live));
    assert.equal(D.identify.intents, 512 + 32768);
    assert.equal(D.identify.presence.status, "invisible");
    await until("on", async () => (await site("/tick")).live === "on");
  });

  const inMs = [], outMs = [], goneMs = [];
  await test("Discord to ONUS: 30 messages, each as it happens, with nobody in the room and no round", async () => {
    const rest = D.rest;
    for (let i = 0; i < 30; i++) {
      const t0 = performance.now();
      const m = say(CH.general, `Demo in ${i}`);
      await until("arrived", () => row(m.id));
      inMs.push(performance.now() - t0);
    }
    assert.equal(D.rest, rest, "no reading of Discord was needed");
  });
  await test("ONUS to Discord: 24 messages, each sent as it is written, straight after a round", async () => {
    for (let i = 0; i < 24; i++) {
      if (i % 8 === 0) await noLimit();
      await site("/api/chat/sync?room=general"); // someone's screen just polled: the 5-second guard is closed
      const t0 = performance.now();
      const id = await write("general", `Demo out ${i}`);
      void site("/api/chat/sync?room=general&sent=1");
      const p = await until("posted", () => D.posts.find((x) => x.content === `Demo out ${i}`));
      outMs.push(p.at - t0);
      await until("recorded", async () => (await q("select relayed_at from public.chat_messages where id = $1", [id]))[0].relayed_at);
    }
    assert.equal(D.posts.length, 24);
    assert.ok(D.posts.every((p) => p.name === "Demo You (ONUS)"));
  });
  await test("no echo: what ONUS posted to Discord never comes back as a Discord message", async () => {
    await sleep(200 + HOP * 6);
    await q("update chat_private.room_sync set last_sync_at = '-infinity'");
    await site("/tick");
    assert.equal((await rows("general")).filter((r) => /Demo out/.test(r.body)).length, 24);
  });
  await test("an edit and a delete on Discord reach ONUS, and open screens get a note", async () => {
    const m = say(CH.collabs, "Demo before");
    await until("arrived", () => row(m.id));
    m.content = "Demo after";
    m.edited_timestamp = new Date().toISOString();
    push("MESSAGE_UPDATE", { ...m });
    await until("edited", async () => (await row(m.id)).body === "Demo after" && (await row(m.id)).edited_at);
    // a link preview: an update without the author or the text must not blank anything
    push("MESSAGE_UPDATE", { id: m.id, channel_id: m.channel_id, embeds: [{}] });
    await sleep(150 + HOP * 6);
    assert.equal((await row(m.id)).body, "Demo after");
    const before = (await q("select count(*)::int c from realtime.sent"))[0].c;
    D.messages = D.messages.filter((x) => x.id !== m.id);
    const t0 = performance.now();
    push("MESSAGE_DELETE", { id: m.id, channel_id: m.channel_id });
    await until("gone", async () => (await row(m.id)).deleted_at);
    goneMs.push(performance.now() - t0);
    const notes = await q("select * from realtime.sent order by at");
    assert.equal(notes.length, before + 1);
    assert.deepEqual([notes.at(-1).event, notes.at(-1).topic, notes.at(-1).private], ["gone", `chat-room-${roomId.collabs}`, false]);
    const a = say(CH.collabs, "Demo bulk 1"), b = say(CH.collabs, "Demo bulk 2");
    push("MESSAGE_DELETE_BULK", { ids: [a.id, b.id], channel_id: CH.collabs });
    D.messages = D.messages.filter((x) => x.id !== a.id && x.id !== b.id);
    await until("bulk", async () => (await row(a.id))?.deleted_at && (await row(b.id))?.deleted_at);
  });
  await test("sent and changed in the same moment: they land in order", async () => {
    const m = say(CH.collabs, "Demo quick");
    m.content = "Demo quick 2";
    push("MESSAGE_UPDATE", { ...m });
    push("MESSAGE_DELETE", { id: m.id, channel_id: m.channel_id });
    D.messages = D.messages.filter((x) => x.id !== m.id);
    const r = await until("gone", async () => { const x = await row(m.id); return x?.deleted_at && x; });
    assert.equal(r.body, "Demo quick 2");
  });
  await test("a message removed on ONUS is taken off Discord at once", async () => {
    await noLimit();
    const id = await write("general", "Demo regret");
    await site("/api/chat/sync?room=general&sent=1");
    const p = await until("posted", () => D.posts.find((x) => x.content === "Demo regret"));
    await q("update public.chat_messages set deleted_at = now() where id = $1", [id]);
    await site("/api/chat/sync?room=general&sent=1");
    await until("removed", () => D.log.some((l) => l[1] === p.id));
  });
  await test("no repeats: many senders, screens and rounds at the same time, one post each, in order", async () => {
    await noLimit();
    const from = D.posts.length;
    const jobs = [];
    for (let i = 0; i < 9; i++) {
      await write("general", `Demo crowd ${i}`);
      jobs.push(site("/api/chat/sync?room=general&sent=1"), site("/api/chat/sync?room=general"), site("/tick"));
      await q("update chat_private.room_sync set last_sync_at = '-infinity'"); // take the guard away: the worst case
    }
    await Promise.all(jobs);
    await until("all", () => D.posts.length >= from + 9);
    await sleep(300 + HOP * 8);
    const got = D.posts.slice(from).map((p) => p.content);
    assert.equal(new Set(got).size, 9, JSON.stringify(got));
    assert.equal(got.length, 9, JSON.stringify(got));
  });
  await test("a round never removes a message that arrived while it was reading", async () => {
    for (let i = 0; i < 5; i++) {
      await q("update chat_private.room_sync set last_sync_at = '-infinity'");
      let m;
      D.onRead = async () => {
        m = say(CH.feedback, `Demo race ${i}`);
        await until("arrived", () => row(m.id));
      };
      await site("/api/chat/sync?room=feedback");
      assert.ok(m, "the round read the channel");
      assert.equal((await row(m.id)).deleted_at, null);
    }
    assert.equal((await rows("feedback")).filter((r) => r.deleted_at).length, 0);
  });
  await test("the connection drops: it resumes, and what was said meanwhile arrives", async () => {
    const r = D.resumes, i = D.identifies;
    for (const s of D.sockets) s.terminate();
    await until("down", () => D.sockets.size === 0);
    const m = say(CH.general, "Demo while away");
    await until("arrived", () => row(m.id));
    assert.equal(D.resumes, r + 1);
    assert.equal(D.identifies, i, "same session");
  });
  await test("Discord asks to reconnect: done in the background, nothing lost", async () => {
    const r = D.resumes;
    for (const s of D.sockets) s.send(JSON.stringify({ op: 7 }));
    const m = say(CH.general, "Demo during a reconnect");
    await until("arrived", () => row(m.id));
    await until("resumed", () => D.resumes === r + 1);
  });
  await test("a session that can't resume: a new one, then a read of every room for what was missed", async () => {
    G.badResume = true;
    for (const s of D.sockets) s.terminate();
    await until("down", () => D.sockets.size === 0);
    await q("update chat_private.room_sync set last_sync_at = '-infinity'");
    const m = msg(CH.general, "Demo lost event");
    D.messages.push(m); // said on Discord, never pushed
    await until("arrived", () => row(m.id), 15000);
  });
  await test("a line that went quiet is noticed and replaced", async () => {
    const r = D.resumes;
    G.answerBeats = false;
    await until("resumed", () => D.resumes > r, 10000);
    G.answerBeats = true;
  });
  await test("the database is away for a moment: the message still arrives", async () => {
    await sleep(200);
    D.dbDown = 1;
    const m = say(CH.general, "Demo hiccup");
    await until("arrived", () => row(m.id));
  });
  await test("Discord asks for a pause: the message waits it out, and goes once", async () => {
    await noLimit();
    D.rate = 1;
    await write("general", "Demo pause");
    await site("/api/chat/sync?room=general&sent=1");
    await until("posted", () => D.posts.some((p) => p.content === "Demo pause"));
    await sleep(300 + HOP * 6);
    assert.equal(D.posts.filter((p) => p.content === "Demo pause").length, 1);
  });
  await test("someone deletes the ONUS webhook on Discord: a new one is made and the message goes", async () => {
    D.hooks = [];
    await write("general", "Demo new hook");
    await site("/api/chat/sync?room=general&sent=1");
    await until("posted", () => D.posts.some((p) => p.content === "Demo new hook"));
  });
  await test("Cloudflare restarts it: it asks for its settings again, resumes, and nothing is lost", async () => {
    const r = D.resumes, i = D.identifies, nudges = D.nudges;
    const old = mf;
    await old.dispose();
    await until("down", () => D.sockets.size === 0);
    const m = say(CH.general, "Demo during a restart");
    mf = new Miniflare(await options());
    await mf.ready;
    const t0 = performance.now();
    await until("arrived", () => row(m.id), 45000);
    console.log(`      back by itself after ${((performance.now() - t0) / 1000).toFixed(1)} s`);
    assert.ok(D.nudges > nudges, "it asked by itself");
    assert.equal(D.resumes, r + 1);
    assert.equal(D.identifies, i);
  });
  await test("the site is away for a while: the listener keeps going", async () => {
    D.site = "down";
    const c = D.nudges;
    await until("asked twice", () => D.nudges >= c + 2, 80000);
    const m = say(CH.general, "Demo while the site is down");
    await until("arrived", () => row(m.id));
    D.site = "new";
  });
  for (const undone of ["older", "page", "off"]) {
    await test(`undoing the site's side (${undone}) is enough: the listener hangs up, stays quiet, and starts again when asked`, async () => {
      D.site = undone;
      await until("hung up", () => D.sockets.size === 0, 50000);
      const c = D.nudges, i = D.identifies;
      await sleep(Number(process.env.ALARM_MS ?? 3000) > 5000 ? 1000 : 7000);
      assert.equal(D.sockets.size, 0);
      assert.equal(D.nudges, c, "no more asking");
      const m = msg(CH.general, `Demo by the timer (${undone})`);
      D.messages.push(m);
      D.site = "new";
      await q("update chat_private.room_sync set last_sync_at = '-infinity'");
      await site("/tick");
      await until("the timer still brings messages", () => row(m.id));
      await until("connected again", () => D.identifies === i + 1);
      const l = say(CH.general, `Demo live again (${undone})`);
      await until("live again", () => row(l.id));
    });
  }
  await test("no secret is kept in the listener's storage", () => {
    const hit = spawnSync("grep", ["-rlaE", `${TOKEN.replaceAll(".", "\\.")}|${SECRET}`, join(dir, "do")], { encoding: "utf8" });
    assert.equal(hit.stdout, "");
  });
  await test("a refused token stops the tries instead of knocking forever", async () => {
    G.refuse = 4004;
    G.badResume = true;
    for (const s of D.sockets) s.terminate();
    const s = await until("refused", async () => { const x = (await site("/tick")).live; return x === "refused" && x; }, 15000);
    assert.equal(s, "refused");
    const c = D.identifies;
    await sleep(2500);
    assert.equal(D.identifies, c);
    // the timed rounds still carry messages both ways
    await q("update chat_private.room_sync set last_sync_at = '-infinity'");
    const m = msg(CH.general, "Demo by the round");
    D.messages.push(m);
    await site("/tick");
    await until("arrived", () => row(m.id));
  });

  const stat = (a) => { const s = [...a].sort((x, y) => x - y); return `middle ${s[Math.floor(s.length / 2)].toFixed(0)} ms, slowest ${s.at(-1).toFixed(0)} ms`; };
  console.log(`\nhop delay ${HOP} ms each way\nDiscord to the ONUS database: ${stat(inMs)} (${inMs.length})\nONUS to Discord: ${stat(outMs)} (${outMs.length})\ndelete on Discord to ONUS: ${stat(goneMs)}`);
} catch (e) {
  failures.push("setup");
  console.log(e);
} finally {
  await mf?.dispose().catch(() => undefined);
  wss?.close();
  for (const s of wss?.clients ?? []) s.terminate();
  web?.closeAllConnections?.();
  web?.close();
  await pool.end().catch(() => undefined);
  try { run(`${BIN}/pg_ctl`, ["-D", `${dir}/data`, "-m", "immediate", "stop"]); } catch { /* already down */ }
  rmSync(dir, { recursive: true, force: true });
}
console.log(`${passed} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
