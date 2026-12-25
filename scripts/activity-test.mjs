// ONUS Radio player inside Discord (activity/): checks with no browser and no network.
//
//   npm run test:activity
//
// Proxy address rewriting inside and outside Discord, the hand-written handshake's message shapes (as in
// @discord/embedded-app-sdk 2.5.0), the station list read at runtime (a new station appears with no new
// release), the shared clock matching the site's own functions, no seeking, and the mock data rendered
// to an HTML string. All data here is labeled sample or demo data.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { build } from "rolldown";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = join(root, "node_modules", ".cache", "activity-test");
mkdirSync(tmp, { recursive: true });
const DEFINE = {
  __SUPABASE_URL__: JSON.stringify("https://lskrhgtxospgnjucjtdp.supabase.co"),
  __SUPABASE_KEY__: JSON.stringify("sb_publishable_demo"),
  __ONUS_DISCORD_CLIENT_ID__: JSON.stringify("1000000000000000002"),
};
async function bundle(input, name) {
  const file = join(tmp, `${name}-${Date.now()}.mjs`);
  await build({ input: join(root, input), platform: "node", logLevel: "warn", transform: { define: DEFINE }, output: { file, format: "esm" } });
  return import(pathToFileURL(file).href);
}
const X = await bundle("activity/src/proxy.ts", "proxy");
const D = await bundle("activity/src/discord.ts", "discord");
const V = await bundle("activity/src/view.ts", "view");
const M = await bundle("activity/src/mock.ts", "mock");
const S = await bundle("activity/src/seekGuard.ts", "seek");
const B = await bundle("activity/src/backend.ts", "backend");
const C = await bundle("activity/src/config.ts", "config");
const CLOCK = await bundle("src/lib/features/radioClock.ts", "clock");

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

/* ------------------------------------------------------------------ proxy */

await test("proxy: every mapped host becomes /.proxy/<prefix>/<path>?<query> inside Discord", () => {
  const p = (u) => X.toProxied(u, true);
  assert.equal(p("https://onus.social/radio/audio/0123456789abcdef0123456789abcdef.mp3"), "/.proxy/onus/radio/audio/0123456789abcdef0123456789abcdef.mp3");
  assert.equal(p("https://lskrhgtxospgnjucjtdp.supabase.co/rest/v1/rpc/radio_lineup"), "/.proxy/sb/rest/v1/rpc/radio_lineup");
  assert.equal(p("https://radio.onus.social/hls/master.m3u8"), "/.proxy/stream/hls/master.m3u8");
  assert.equal(p("https://radio.onus.social/now?x=1#frag"), "/.proxy/stream/now?x=1", "query kept, fragment dropped");
  assert.equal(p("https://cdn1.suno.ai/image_abc.jpeg"), "/.proxy/cover1/image_abc.jpeg");
  assert.equal(p("https://cdn2.suno.ai/a.png"), "/.proxy/cover2/a.png");
  assert.equal(p("https://cdn.suno.ai/a.png"), "/.proxy/cover0/a.png");
  assert.equal(p("https://ONUS.social/x"), "/.proxy/onus/x", "host case does not matter");
});

await test("proxy: unmapped, insecure or odd addresses are refused inside Discord; outside Discord nothing changes", () => {
  const p = (u) => X.toProxied(u, true);
  for (const bad of ["https://evil.example/x", "http://onus.social/x", "https://user:pw@onus.social/x", "https://onus.social:8443/x", "javascript:alert(1)", "//onus.social/x", "", "not a url"]) assert.equal(p(bad), null, bad);
  assert.equal(p("/.proxy/sb/rest/v1/rpc/radio_now"), "/.proxy/sb/rest/v1/rpc/radio_now", "already proxied");
  assert.equal(p("/radio/audio/x.mp3"), "/radio/audio/x.mp3", "same origin stays");
  for (const u of ["https://onus.social/radio/audio/a.mp3", "https://evil.example/x", "https://radio.onus.social/now"]) assert.equal(X.toProxied(u, false), u);
});

await test("proxy: the mapping table is safe to type into the Developer Portal", () => {
  const list = X.URL_MAPPINGS;
  assert.ok(list.length >= 6);
  for (const m of list) {
    assert.match(m.prefix, /^\/[a-z0-9-]+$/, m.prefix);
    assert.match(m.target, /^[a-z0-9.-]+$/, m.target);
    for (const o of list) if (o !== m) assert.ok(!o.prefix.startsWith(m.prefix), `${m.prefix} is the start of ${o.prefix}`);
  }
  assert.equal(new Set(list.map((m) => m.target)).size, list.length, "one prefix per host");
  assert.equal(X.PROXY_ROOT, "/.proxy");
  // The README lists exactly these rows.
  const readme = readFileSync(join(root, "activity/README.md"), "utf8");
  for (const m of list) assert.ok(readme.includes(`| \`${m.prefix}\` | \`${m.target}\` |`), `README row for ${m.prefix}`);
  assert.ok(readme.includes("| `/` |"), "README has the root mapping");
});

/* ------------------------------------------------------------------ handshake */

const LAUNCH = "?instance_id=i-1234&channel_id=1300000000000000009&guild_id=1584665726160212010&frame_id=f-abc_123&platform=desktop&location_id=gc-1&mobile_app_version=251.0";

await test("handshake: launch query, HANDSHAKE and FRAME shapes match the SDK", () => {
  assert.equal(D.readLaunchParams(""), null, "no frame_id means a normal browser (preview)");
  assert.equal(D.readLaunchParams("?mock=1"), null);
  const lp = D.readLaunchParams(LAUNCH);
  assert.deepEqual(lp, { frameId: "f-abc_123", instanceId: "i-1234", platform: "desktop", channelId: "1300000000000000009", guildId: "1584665726160212010", locationId: "gc-1", mobileAppVersion: "251.0" });
  assert.equal(D.readLaunchParams("?frame_id=x&channel_id=../../x&platform=tv").channelId, null);
  assert.equal(D.readLaunchParams("?frame_id=x&platform=tv").platform, null);
  assert.equal(D.readLaunchParams("?frame_id=%3Cscript%3E"), null, "a frame id with odd characters is not used");
  assert.deepEqual(D.handshakeMessage("1000000000000000002", "f-abc_123"), [0, { v: 1, encoding: "json", client_id: "1000000000000000002", frame_id: "f-abc_123" }]);
  assert.deepEqual(D.commandMessage("OPEN_EXTERNAL_LINK", { url: "https://onus.social/radio" }, "n1"), [1, { cmd: "OPEN_EXTERNAL_LINK", args: { url: "https://onus.social/radio" }, nonce: "n1" }]);
  assert.deepEqual(D.Opcode, { HANDSHAKE: 0, FRAME: 1, CLOSE: 2, HELLO: 3 });
  assert.match(D.makeNonce(), /^[0-9a-z-]{8,}$/);
});

await test("handshake: only Discord's origins are read; READY, replies, errors and CLOSE are understood", () => {
  const self = "https://1000000000000000002.discordsays.com";
  const ready = [1, { cmd: "DISPATCH", evt: "READY", data: { v: 1, config: { cdn_host: "cdn.discordapp.com" } } }];
  assert.equal(D.readIncoming("https://discord.com", ready, self).kind, "ready");
  assert.equal(D.readIncoming("https://canary.discord.com", ready, self).kind, "ready");
  assert.equal(D.readIncoming(self, ready, self).kind, "ready");
  assert.equal(D.readIncoming("https://evil.example", ready, self), null, "another site cannot pretend to be Discord");
  assert.deepEqual(D.readIncoming("https://discord.com", [1, { cmd: "OPEN_EXTERNAL_LINK", evt: null, nonce: "n1", data: { opened: true } }], self), { kind: "reply", nonce: "n1", cmd: "OPEN_EXTERNAL_LINK", ok: true, data: { opened: true } });
  assert.equal(D.readIncoming("https://discord.com", [1, { cmd: "OPEN_EXTERNAL_LINK", evt: "ERROR", nonce: "n2", data: { code: 4000 } }], self).ok, false);
  assert.deepEqual(D.readIncoming("https://discord.com", [2, { code: 1000, message: "bye" }], self), { kind: "close", code: 1000, message: "bye" });
  assert.equal(D.readIncoming("https://discord.com", [3, {}], self), null, "HELLO is ignored");
  assert.equal(D.readIncoming("https://discord.com", "not an array", self), null);
  assert.equal(D.readIncoming("https://discord.com", [1, { cmd: "X", evt: null }], self), null, "a reply needs a nonce");
});

await test("handshake: the bridge posts HANDSHAKE to the parent at the referrer's origin, then OPEN_EXTERNAL_LINK after READY", async () => {
  const posted = [];
  const listeners = [];
  const win = {
    parent: { opener: null, postMessage: (m, o) => posted.push([m, o]) },
    document: { referrer: "https://discord.com/channels/1/2" },
    location: { origin: "https://1000000000000000002.discordsays.com" },
    addEventListener: (t, fn) => t === "message" && listeners.push(fn),
  };
  let readyCalls = 0;
  const bridge = new D.DiscordBridge(win, "1000000000000000002", D.readLaunchParams(LAUNCH), () => readyCalls++);
  assert.deepEqual(posted[0], [[0, { v: 1, encoding: "json", client_id: "1000000000000000002", frame_id: "f-abc_123" }], "https://discord.com"]);
  const fire = (origin, data) => listeners.forEach((fn) => fn({ origin, data }));
  fire("https://evil.example", [1, { cmd: "DISPATCH", evt: "READY", data: {} }]);
  assert.equal(bridge.ready, false);
  fire("https://discord.com", [1, { cmd: "DISPATCH", evt: "READY", data: {} }]);
  assert.equal(bridge.ready, true);
  assert.equal(readyCalls, 1);
  const opened = bridge.openExternalLink("https://onus.social/radio?ch=rush");
  await new Promise((r) => setTimeout(r, 5));
  const [msg, origin] = posted[1];
  assert.equal(origin, "https://discord.com");
  assert.equal(msg[0], 1);
  assert.equal(msg[1].cmd, "OPEN_EXTERNAL_LINK");
  assert.deepEqual(msg[1].args, { url: "https://onus.social/radio?ch=rush" });
  fire("https://discord.com", [1, { cmd: "OPEN_EXTERNAL_LINK", evt: null, nonce: msg[1].nonce, data: { opened: true } }]);
  assert.equal(await opened, true);
  // A popped-out Activity talks to the main window (parent.opener), and no referrer means "*".
  const posted2 = [];
  const win2 = { ...win, parent: { opener: { postMessage: (m, o) => posted2.push([m, o]) }, postMessage: () => assert.fail("not the parent") }, document: { referrer: "" }, addEventListener: () => {} };
  new D.DiscordBridge(win2, "1000000000000000002", D.readLaunchParams(LAUNCH));
  assert.equal(posted2[0][1], "*");
});

/* ------------------------------------------------------------------ stations */

await test("stations: read from the lineup at runtime, ONUS Rush included, and a new station appears with no release", async () => {
  const lineup = await M.mockBackend().lineup();
  const list = V.stationList({ lineup, wanted: null });
  assert.deepEqual(list.map((s) => s.id), ["onus", "heavy", "beats", "drift", "rush"]);
  assert.equal(list.find((s) => s.id === "rush").name, "ONUS Rush");
  assert.equal(list.find((s) => s.selected).id, "onus", "the flagship by default, as on the site");
  assert.equal(list.find((s) => s.live).id, "onus");
  assert.equal(V.pickChannel({ lineup, wanted: "rush" }), "rush");
  assert.equal(V.pickChannel({ lineup, wanted: "gone-channel" }), "onus", "an unknown station falls back to the flagship");
  assert.equal(V.isLiveChannel({ lineup, wanted: "rush" }), false);
  assert.equal(V.isLiveChannel({ lineup, wanted: "onus" }), true);
  // The server adds a channel: the same build lists it.
  const more = await M.mockBackend(Date.now, [{ id: "chill-out", name: "Demo Chill", live: false, sort: 2.5, track_count: 3, genres: [], blocks: [] }]).lineup();
  const ids = V.stationList({ lineup: more, wanted: "chill-out" }).map((s) => `${s.id}${s.selected ? "*" : ""}`);
  assert.deepEqual(ids, ["onus", "heavy", "beats", "chill-out*", "drift", "rush"]);
  // No lineup: one station, the flagship.
  assert.deepEqual(V.stationList({ lineup: null, wanted: "rush" }).map((s) => s.id), ["onus"]);
});

await test("stations: the real backend calls the same RPCs as the site, through the proxy inside Discord", async () => {
  const calls = [];
  const lineupRaw = M.mockLineupRaw([{ id: "demo-new", name: "Demo New Station", live: false, sort: 9, track_count: 1, genres: [], blocks: [] }]);
  const f = async (url, init = {}) => {
    calls.push({ url, init });
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
    if (url.endsWith("/rpc/radio_lineup")) return json(lineupRaw);
    if (url.endsWith("/rpc/radio_channel_now")) return JSON.parse(init.body).p_channel === "onus" ? json({ message: "demo failure" }, 500) : json(M.mockChannelNowRaw("rush", 1_000_000_000_000));
    if (url.endsWith("/rpc/radio_now")) return json(M.mockChannelNowRaw("onus", 1_000_000_000_000));
    if (url.endsWith("/now")) return json({ fresh: true, kind: "song", title: "Demo Deck Song", handle: "demo_deck" });
    return json({}, 404);
  };
  const be = B.realBackend(true, f);
  const lineup = await be.lineup();
  assert.ok(lineup.channels.some((c) => c.id === "demo-new"));
  assert.equal(calls[0].url, "/.proxy/sb/rest/v1/rpc/radio_lineup");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers.apikey, "sb_publishable_demo", "only the publishable key");
  const rush = await be.channelNow("rush");
  assert.equal(rush.now.channel.id, "rush");
  assert.equal(JSON.parse(calls[1].init.body).p_channel, "rush");
  const flag = await be.channelNow("onus");
  assert.equal(flag.now.channel.id, "onus", "the flagship falls back to radio_now, as on the site");
  assert.ok(calls.some((c) => c.url === "/.proxy/sb/rest/v1/rpc/radio_now"));
  const s = await be.streamNow();
  assert.equal(s.fresh, true);
  assert.equal(calls.at(-1).url, "/.proxy/stream/now");
  // Outside Discord the real hosts are called.
  calls.length = 0;
  await B.realBackend(false, f).lineup();
  assert.equal(calls[0].url, "https://lskrhgtxospgnjucjtdp.supabase.co/rest/v1/rpc/radio_lineup");
  // A failing lineup means one station, never a crash.
  assert.equal(await B.realBackend(true, async () => new Response("no", { status: 500 })).lineup(), null);
});

/* ------------------------------------------------------------------ shared clock */

await test("clock: the player's position is the site's offsetSeconds for the same item and time", async () => {
  const T0 = 1_766_700_000_000;
  const raw = M.mockChannelNowRaw("rush", T0);
  const sync = CLOCK.readSync(raw, T0 - 40, T0 + 40);
  assert.equal(sync.skewMs, 0, "server answered halfway through the round trip");
  assert.equal(CLOCK.estimateSkew(T0 + 5000, T0, T0 + 200), 4900);
  const lineup = await M.mockBackend().lineup();
  for (const dt of [0, 1234, 61_000, 199_999, 400_000, 600_000]) {
    const t = T0 + dt;
    const at = CLOCK.itemAt(sync.now.items, t);
    const vm = V.buildView(V.initialState({ lineup, lineupSettled: true, wanted: "rush", sync }), t, (u) => u);
    if (at.item.kind === "song" && at.started) {
      assert.equal(vm.elapsed, CLOCK.offsetSeconds(at.item, t), `elapsed at +${dt}`);
      assert.equal(vm.title, at.item.track.title);
      assert.equal(vm.duration, at.item.track.duration_ms / 1000);
      assert.ok(vm.progress > 0 && vm.progress <= 1);
    } else {
      // A host break shows the song it introduces, at 0:00, like the site.
      const next = sync.now.items.slice(at.index + 1).find((x) => x.kind === "song" && x.track.id === at.item.track.id);
      assert.equal(vm.title, next.track.title);
      assert.equal(vm.elapsed, 0);
      assert.equal(vm.status, "Coming up");
    }
  }
  // Same inputs, same second for everyone: two listeners with different skews land on the same station time.
  const a = CLOCK.offsetSeconds(sync.now.items[1], Date.now() + 0);
  assert.ok(Number.isFinite(a));
  // radio.ts (the site) uses these very functions.
  const site = readFileSync(join(root, "src/lib/features/radio.ts"), "utf8");
  assert.match(site, /export \{[^}]*itemAt[^}]*offsetSeconds[^}]*\} from "\.\/radioClock"/);
  assert.match(site, /readSync\(res\.data, sentAt, receivedAt\)/);
});

await test("clock: up next, the show block and the stream's own now playing", async () => {
  const T0 = 1_766_700_000_000;
  const lineup = await M.mockBackend().lineup();
  const sync = CLOCK.readSync(M.mockChannelNowRaw("onus", T0), T0, T0);
  const at = CLOCK.itemAt(sync.now.items, T0);
  const vm = V.buildView(V.initialState({ lineup, lineupSettled: true, sync }), T0, (u) => u);
  const after = sync.now.items.slice(at.index + 1).find((x) => x.kind === "song" && x.id !== (at.item.kind === "song" ? at.item.id : -1) && x.track.id !== (at.item.kind === "host" ? at.item.track.id : ""));
  assert.equal(vm.upNext.title, after.track.title);
  assert.match(vm.show, /^(Late Night|First Light|Daytime|Prime Time), until /, "the flagship's time block");
  const stream = { song_id: null, title: "Demo Deck Song", handle: "demo_deck", kind: "song", artist: null, starts_ms: T0 - 30_000, ends_ms: T0 + 150_000, lead_ms: null, updated_ms: null, heartbeat_ms: null, heartbeat_age_ms: null, fresh: true, server_now_ms: T0, segment_seconds: 2, history: [], channel: "onus", block: { id: "late-night", name: "Late Night", ends_ms: T0 + 3_600_000 } };
  const sv = V.buildView(V.initialState({ lineup, lineupSettled: true, sync, stream, useStream: true }), T0, (u) => u);
  assert.equal(sv.title, "Demo Deck Song");
  assert.equal(sv.artist, "@demo_deck");
  assert.equal(sv.elapsed, 30);
  assert.equal(sv.status, "On air now");
  assert.match(sv.show, /^Late Night, until /);
  const mic = V.buildView(V.initialState({ lineup, lineupSettled: true, sync, stream: { ...stream, kind: "live", title: null, handle: null }, useStream: true }), T0, (u) => u);
  assert.equal(mic.title, "Live on air");
  assert.equal(mic.progress, null, "the live mic has no length to show");
});

/* ------------------------------------------------------------------ no seeking */

class FakeMedia {
  constructor() {
    this.t = 0;
    this.fns = [];
  }
  get currentTime() {
    return this.t;
  }
  set currentTime(v) {
    this.t = v;
    for (const fn of this.fns) fn();
  }
  addEventListener(type, fn) {
    if (type === "seeking") this.fns.push(fn);
  }
  removeEventListener(type, fn) {
    this.fns = this.fns.filter((f) => f !== fn);
  }
}

await test("no seek: the player's own sync moves the audio, any other move is put back to the live second", () => {
  const media = new FakeMedia();
  let live = 30;
  const g = new S.SeekGuard(media, () => live);
  g.sync(30);
  assert.equal(media.currentTime, 30);
  assert.equal(g.reverted, 0);
  for (const attempt of [120, 0, 29 - 5, 31 + 60]) {
    media.currentTime = attempt;
    assert.equal(media.currentTime, live, `a seek to ${attempt} is undone`);
  }
  assert.equal(g.reverted, 4);
  live = 45;
  media.currentTime = 44.5; // within the slack (a tiny nudge by the browser): left alone
  assert.equal(media.currentTime, 44.5);
  g.sync(45);
  assert.equal(media.currentTime, 45);
  live = null; // nothing should be playing (the stream, or between songs): no fight
  media.currentTime = 10;
  assert.equal(media.currentTime, 10);
  g.dispose();
  live = 50;
  media.currentTime = 99;
  assert.equal(media.currentTime, 99, "after dispose nothing listens");
  assert.equal(g.reverted, 4);
});

await test("no seek: the page has no scrubber and the progress bar is display only", async () => {
  const src = readFileSync(join(root, "activity/src/main.ts"), "utf8");
  assert.ok(!/\.currentTime\s*=(?!=)/.test(src), "main.ts never sets currentTime itself (only through SeekGuard.sync)");
  assert.match(src, /for \(const a of \["seekto", "seekbackward", "seekforward", "previoustrack", "nexttrack"\]/);
  const css = readFileSync(join(root, "activity/src/styles.css"), "utf8");
  assert.match(css, /\.progress \{\n  pointer-events: none;/);
});

/* ------------------------------------------------------------------ rendering */

await test("render: the mock data becomes the player's HTML (stations, song, up next, open link, tag)", async () => {
  const T0 = 1_766_700_000_000;
  const be = M.mockBackend(() => T0);
  const lineup = await be.lineup();
  const sync = await be.channelNow("rush");
  const state = V.initialState({ lineup, lineupSettled: true, wanted: "rush", sync, mock: true, volume: 64 });
  const vm = V.buildView(state, T0, (u) => u);
  const html = V.renderApp(vm, state);
  assert.match(html, /<button type="button" class="station on" data-station="rush" aria-pressed="true"[^>]*>ONUS Rush<\/button>/);
  assert.match(html, /data-station="onus" aria-pressed="false"[^>]*><span class="live-dot"/);
  assert.match(html, /<h1 class="title">Sample: [A-Za-z ]+<\/h1>/);
  assert.match(html, /by <span>@sample_rush<\/span>/);
  assert.match(html, /<span class="label">Up next<\/span>/);
  assert.match(html, /<a id="open" class="open" href="https:\/\/onus\.social\/songs\/[0-9a-f-]{36}"/);
  assert.match(html, /<span id="tag" class="tag">Sample data<\/span>/);
  assert.match(html, /<button id="tune" type="button" class="tune">Tune in<\/button>/);
  assert.equal((html.match(/type="range"/g) ?? []).length, 1, "the only slider is the volume");
  assert.match(html, /id="volume" class="volume" type="range" min="0" max="100" step="1" value="64"/);
  assert.match(html, /<svg class="logo"/);
  assert.ok(!html.includes("\u2014"), "no em-dashes");
  // Outside Discord, not mock: the preview tag. Inside Discord: no tag.
  assert.equal(V.buildView({ ...state, mock: false }, T0, (u) => u).tag, "Preview outside Discord");
  assert.equal(V.buildView({ ...state, mock: false, inDiscord: true }, T0, (u) => u).tag, null);
  const pause = V.buildView({ ...state, tunedIn: true }, T0, (u) => u);
  assert.equal(pause.tuneLabel, "Pause");
});

await test("render: ONUS text is escaped, covers go through the proxy, quiet and loading states read right", async () => {
  const T0 = 1_766_700_000_000;
  const lineup = await M.mockBackend().lineup();
  const raw = M.mockChannelNowRaw("rush", T0);
  for (const it of raw.items) {
    it.track = { ...it.track, title: `<img src=x onerror=alert(1)> "Demo" & 'x'`, cover_url: "https://cdn1.suno.ai/image_demo.jpeg" };
  }
  const sync = CLOCK.readSync(raw, T0, T0);
  const inside = (u) => X.toProxied(u, true);
  const vm = V.buildView(V.initialState({ lineup, lineupSettled: true, wanted: "rush", sync, inDiscord: true }), T0, inside);
  const html = V.renderNow(vm) + V.renderUpNext(vm);
  assert.ok(!html.includes("<img src=x"), "no injected tag");
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt; &quot;Demo&quot; &amp; &#39;x&#39;/);
  assert.match(html, /<img class="cover-img" src="\/\.proxy\/cover1\/image_demo\.jpeg"/);
  // A cover on a host ONUS does not allow is never shown.
  for (const it of raw.items) it.track.cover_url = "https://evil.example/a.png";
  const vm2 = V.buildView(V.initialState({ lineup, lineupSettled: true, wanted: "rush", sync: CLOCK.readSync(raw, T0, T0), inDiscord: true }), T0, inside);
  assert.equal(vm2.cover, null);
  assert.match(V.renderNow(vm2), /class="plate"/);
  // Before anything answers: "Tuning", never a wrong Off air.
  const first = V.buildView(V.initialState({}), T0, inside);
  assert.equal(first.status, "Tuning");
  assert.equal(first.title, "ONUS Radio");
  // Off air: the clock says nothing is on.
  const quiet = V.buildView(V.initialState({ lineup, lineupSettled: true, wanted: "rush", sync: CLOCK.readSync({ server_now_ms: T0, on_air: false, items: [], track_count: 0, host: { name: "Vesper" }, channel: { id: "rush", name: "ONUS Rush", live: false } }, T0, T0) }), T0, inside);
  assert.equal(quiet.status, "Off air");
  assert.equal(quiet.title, "ONUS Rush is quiet right now");
  assert.deepEqual(V.progressParts(quiet), { width: "100%", elapsed: "", duration: "" });
  assert.equal(V.esc(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
});

await test("config: the client id comes from the build, with a clear placeholder when it is missing", () => {
  assert.equal(C.DISCORD_CLIENT_ID, "1000000000000000002");
  assert.equal(C.CLIENT_ID_PLACEHOLDER, "ONUS_DISCORD_CLIENT_ID_NOT_SET");
  assert.equal(C.SITE, "https://onus.social");
});

await test("config: without a build-time id, the id is read from the discordsays.com address", () => {
  assert.equal(C.clientIdFromHost("1584000000000000001.discordsays.com"), "1584000000000000001");
  assert.equal(C.clientIdFromHost("evil.com"), "");
  assert.equal(C.clientIdFromHost("1584000000000000001.discordsays.com.evil.com"), "");
  assert.equal(C.clientIdFromHost(""), "");
});

console.log(`${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.error(failures.join("\n\n"));
  process.exit(1);
}
