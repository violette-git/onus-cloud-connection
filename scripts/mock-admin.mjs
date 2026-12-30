// Labeled demo data for the ONUS admin console (/admin/*). Local checks (ssr-check, screenshots --mock)
// and the private demo build (VITE_ADMIN_DEMO=1) only. Every name and title starts with "Demo".
// Shapes follow /mnt/project-files/onus-admin/CONTRACT.md. The demo user (Demo You, uuid 1) is an owner.
//
// Plain JavaScript with no imports, so node (mock-data.mjs) and Vite (src/lib/features/adminDemo.ts) both load it.

const NOW = Date.now();
const MIN = 60_000;
const DAY = 86_400_000;
const iso = (minsAgo) => new Date(NOW - minsAgo * MIN).toISOString();
const dayStr = (daysAgo) => new Date(NOW - daysAgo * DAY).toISOString().slice(0, 10);
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
/** Smooth made-up numbers, the same on every run. */
const wave = (i, base, amp, k = 0.7, trend = 0) => Math.max(0, Math.round(base + amp * Math.sin(i * k + 1) + amp * 0.4 * Math.cos(i * k * 2.3) + i * trend));

export const ADMIN_ALL_CAPS = ["overview", "moderate", "users", "ban", "songs", "audit", "errors", "health", "provenance", "analytics", "listeners", "radio", "flags", "roles", "emails"];

const HANDLES = ["demo_you", "demo_creator", "demo_listener", "demo_newcomer", "demo_tidewater", "demo_static_bloom", "demo_porchlight", "demo_nightbus", "demo_mira", "demo_kestrel", "demo_lowtide", "demo_fieldnotes"];
const TITLES = ["Porch Light", "Night Bus Home", "Paper Boats", "Kitchen Radio", "Seventh Floor", "Harbor Lights", "Slow Motor", "Paper Lanterns", "Moon Errand", "Tidewater", "Glass Orchard", "Dry Season", "Second Ferry", "Laundromat Hymn", "Orange Room", "Last Bus Out"];
const TOOLS = ["suno", "suno", "suno", "treblo", "eleven_music", "flow_music", "udio", "suno"];
const GENRES = [["Country", "Folk"], [], ["Electronic", "Experimental"], ["Hip hop"], [], ["Indie", "Rock", "Swamp rock"], ["Soul"], []];
const STYLES = ["dusty porch country, brushed drums, close harmony vocals, slow waltz, late summer", null, "tape loops, broken music box, field recordings", "smoky, half time, deep voice", null, "jangly guitars, group vocals", "warm organ, tight horns", "slow build, wide choir"];
/** Most genres a song can have, as in the database. */
const GENRE_MAX = 6;
const PLANS = ["pro", "premier", "free", "pro", null];

/* ---------------- people ---------------- */
const users = Array.from({ length: 84 }, (_, i) => {
  const handle = i < HANDLES.length ? HANDLES[i] : `demo_member_${i + 1}`;
  return {
    id: uuid(i + 1),
    handle,
    display_name: `Demo ${handle.replace(/^demo_/, "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}`,
    avatar_url: null,
    // Newest first: about three a day for the last two weeks, then one every day or two.
    created_at: iso(60 * 24 * (i < 42 ? 0.15 + i * 0.33 : 14 + (i - 42) * 1.4)),
    last_active_at: i % 7 === 5 ? null : iso(30 + i * 97),
    songs: wave(i, 6, 5, 1.3),
    files: wave(i, 3, 3, 0.9),
    reports_against: i === 9 ? 3 : i === 22 ? 1 : 0,
    role: i === 0 ? "owner" : i === 1 ? "moderator" : i === 4 ? "curator" : null,
    banned_until: i === 22 ? iso(-60 * 24 * 6) : null,
    email: `demo${i + 1}@example.com`,
  };
});
const userById = (id) => users.find((u) => u.id === id);

/* ---------------- songs ---------------- */
const songs = Array.from({ length: 132 }, (_, i) => {
  const tool = TOOLS[i % TOOLS.length];
  const hasFile = tool !== "udio" && i % 3 !== 2;
  const owner = users[i % 30];
  return {
    id: uuid(9000 + i),
    title: `Demo song: ${TITLES[i % TITLES.length]}${i >= TITLES.length ? ` ${Math.floor(i / TITLES.length) + 1}` : ""}`,
    handle: owner.handle,
    owner_id: owner.id,
    created_at: iso(60 * (3 + i * 9)),
    made_with: tool,
    made_plan: tool === "suno" ? PLANS[i % PLANS.length] : null,
    ai_level: ["ai_generated", "ai_core", "ai_production", null][i % 4],
    radio_ok: hasFile && i % 5 !== 0,
    provenance_status: hasFile ? (i % 5 === 0 ? "unclear" : "verified") : null,
    has_file: hasFile,
    file_status: hasFile ? (i % 11 === 4 ? "hidden" : "active") : null,
    plays_30d: wave(i, 40, 35, 0.37),
    likes: wave(i, 9, 8, 0.53),
    hidden_at: i === 13 ? iso(60 * 5) : null,
    genres: GENRES[i % GENRES.length],
    style: STYLES[i % STYLES.length],
  };
});

/* ---------------- moderation ---------------- */
const modItems = [
  { kind: "song", target_id: uuid(9013), report_count: 3, reasons: ["Not their song", "Copied lyrics"], first_at: iso(60 * 20), last_at: iso(12), preview: "Demo song: Orange Room", author_id: uuid(14), author_handle: users[13].handle, hidden: false, status: "open" },
  { kind: "comment", target_id: uuid(6101), report_count: 2, reasons: ["Rude or hateful"], first_at: iso(60 * 3), last_at: iso(48), preview: "Demo comment: this is the worst chorus I have heard all year and you should stop making music.", author_id: uuid(10), author_handle: users[9].handle, hidden: false, status: "open" },
  { kind: "chat", target_id: uuid(6102), report_count: 1, reasons: ["Spam"], first_at: iso(140), last_at: iso(140), preview: "Demo chat message: buy followers at demo dot example", author_id: uuid(23), author_handle: users[22].handle, hidden: false, status: "open" },
  { kind: "radio_track", target_id: uuid(6103), report_count: 2, reasons: ["Wrong song file", "Bad audio"], first_at: iso(60 * 30), last_at: iso(60 * 2), preview: "Demo song: Glass Orchard (song file)", author_id: uuid(6), author_handle: users[5].handle, hidden: false, status: "open" },
  { kind: "profile", target_id: uuid(10), report_count: 1, reasons: ["Pretending to be someone"], first_at: iso(60 * 50), last_at: iso(60 * 50), preview: "Demo Kestrel", author_id: uuid(10), author_handle: users[9].handle, hidden: false, status: "open" },
  { kind: "post", target_id: uuid(6104), report_count: 1, reasons: ["Other"], first_at: iso(60 * 80), last_at: iso(60 * 79), preview: "Demo post: dropping a new one tonight, link in bio", author_id: uuid(8), author_handle: users[7].handle, hidden: false, status: "dismissed" },
  { kind: "song", target_id: uuid(9014), report_count: 4, reasons: ["Not their song"], first_at: iso(60 * 200), last_at: iso(60 * 150), preview: "Demo song: Last Bus Out", author_id: uuid(15), author_handle: users[14].handle, hidden: true, status: "actioned" },
];

/* ---------------- provenance ---------------- */
const provenance = [
  { song_id: uuid(9000), title: "Demo song: Porch Light", handle: "demo_you", made_with: "suno", made_plan: "free", model_version: "v4.5", ai_level: "ai_generated", radio_ok: false, provenance_status: "unclear", provenance_source: "c2pa", file_id: uuid(7000), file_status: "active", rights_confirmed_at: iso(60 * 30), stream_license_at: iso(60 * 30), created_at: iso(60 * 40), blockers: ["Made on Suno's free plan, which does not allow commercial use", "The file's Suno watermark could not be read"] },
  { song_id: uuid(9005), title: "Demo song: Harbor Lights", handle: "demo_static_bloom", made_with: "suno", made_plan: "pro", model_version: "v5", ai_level: "ai_core", radio_ok: false, provenance_status: "no_record", provenance_source: "c2pa", file_id: uuid(7001), file_status: "active", rights_confirmed_at: iso(60 * 8), stream_license_at: null, created_at: iso(60 * 9), blockers: ["No streaming permission yet", "Suno has no record of this file"] },
  { song_id: uuid(9010), title: "Demo song: Glass Orchard", handle: "demo_kestrel", made_with: "eleven_music", made_plan: null, model_version: null, ai_level: "ai_production", radio_ok: false, provenance_status: null, provenance_source: null, file_id: uuid(7002), file_status: "active", rights_confirmed_at: iso(60 * 3), stream_license_at: iso(60 * 3), created_at: iso(60 * 3), blockers: ["Not checked yet"] },
  { song_id: uuid(9020), title: "Demo song: Seventh Floor 2", handle: "demo_mira", made_with: "treblo", made_plan: null, model_version: null, ai_level: "ai_generated", radio_ok: false, provenance_status: "error", provenance_source: "c2pa", file_id: uuid(7003), file_status: "active", rights_confirmed_at: null, stream_license_at: null, created_at: iso(60 * 26), blockers: ["Rights not confirmed by the artist", "The check failed, try again later"] },
];

/* ---------------- song checks ---------------- */
const songChecks = [
  { id: uuid(7101), kind: "file", reason: "other_name", at: iso(35), song_id: uuid(9002), title: "Demo song: Paper Boats", suno_song_id: uuid(7201), handle: "demo_listener", names: ["Demo Listener"], file_name: "Demo Somebody Else", file_suno_id: uuid(7201), has_file: true, other_song: null, other_handle: null },
  { id: uuid(7102), kind: "file", reason: "name_taken", at: iso(60 * 4), song_id: uuid(9003), title: "Demo song: Kitchen Radio", suno_song_id: uuid(7202), handle: "demo_newcomer", names: [], file_name: "Demo Tidewater", file_suno_id: uuid(7202), has_file: true, other_song: null, other_handle: "demo_tidewater" },
  { id: uuid(7103), kind: "file", reason: "same_song", at: iso(60 * 7), song_id: uuid(9005), title: "Demo song: Harbor Lights", suno_song_id: uuid(7203), handle: "demo_static_bloom", names: ["Demo Static Bloom"], file_name: null, file_suno_id: uuid(7203), has_file: true, other_song: { id: uuid(9006), title: "Demo song: Slow Motor", at: iso(60 * 90) }, other_handle: "demo_porchlight" },
  { id: uuid(7104), kind: "note", reason: "other_link", at: iso(60 * 20), song_id: uuid(9008), title: "Demo song: Moon Errand", suno_song_id: uuid(7204), handle: "demo_mira", names: ["Demo Mira"], file_name: "Demo Mira", file_suno_id: uuid(7205), has_file: true, other_song: null, other_handle: null },
  { id: uuid(7105), kind: "link", reason: "same_song", at: iso(60 * 26), song_id: uuid(9011), title: "Demo song: Dry Season", suno_song_id: uuid(7206), handle: "demo_fieldnotes", names: [], file_name: null, file_suno_id: null, has_file: false, other_song: { id: uuid(9012), title: "Demo song: Second Ferry", at: iso(60 * 200) }, other_handle: "demo_you" },
];
const songChecksDone = [{ id: uuid(7100), reason: "other_name", status: "kept_off", at: iso(60 * 30), song_id: uuid(9014), title: "Demo song: Last Bus Out", handle: "demo_kestrel", by: "demo_you" }];

/* ---------------- errors ---------------- */
const errorGroups = [
  { fingerprint: "demo-fp-1", source: "web", message: "Demo error: Cannot read properties of undefined (reading 'title')", count: 41, first_seen: iso(60 * 24 * 5), last_seen: iso(9), last_path: "/songs/:id", last_release: "onus-v2 6cd6719", status: "open", spark: [2, 4, 3, 8, 6, 9, 9] },
  { fingerprint: "demo-fp-2", source: "tapedeck", message: "Demo error: R2 upload timed out after 30 s", count: 12, first_seen: iso(60 * 24 * 2), last_seen: iso(60 * 3), last_path: null, last_release: "tapedeck 0.1.12", status: "open", spark: [0, 0, 0, 0, 5, 4, 3] },
  { fingerprint: "demo-fp-3", source: "android", message: "Demo error: MediaSession lost focus during a host break", count: 5, first_seen: iso(60 * 24 * 6), last_seen: iso(60 * 20), last_path: "/radio", last_release: "android build 36", status: "open", spark: [1, 0, 1, 2, 0, 1, 0] },
  { fingerprint: "demo-fp-4", source: "worker", message: "Demo error: host break cache miss for channel heavy", count: 3, first_seen: iso(60 * 24 * 4), last_seen: iso(60 * 24), last_path: "/radio/host-break", last_release: "worker 36fd29e", status: "resolved", spark: [0, 1, 1, 1, 0, 0, 0] },
  { fingerprint: "demo-fp-5", source: "web", message: "Demo error: ResizeObserver loop completed with undelivered notifications", count: 220, first_seen: iso(60 * 24 * 7), last_seen: iso(30), last_path: "/explore", last_release: "onus-v2 6cd6719", status: "ignored", spark: [30, 28, 35, 31, 33, 29, 34] },
];
const errorEvents = (fp) =>
  Array.from({ length: fp === "demo-fp-1" ? 6 : 3 }, (_, i) => ({
    at: iso(9 + i * 130),
    path: errorGroups.find((g) => g.fingerprint === fp)?.last_path ?? null,
    release: errorGroups.find((g) => g.fingerprint === fp)?.last_release ?? null,
    stack: `Demo stack\n    at SongHeader (assets/SongDetail-demo.js:12:${40 + i})\n    at renderWithHooks (assets/react-dom-demo.js:1:2210)\n    at beginWork (assets/react-dom-demo.js:1:5531)`,
  }));

/* ---------------- flags, team, audit ---------------- */
export const ADMIN_FLAGS = [
  { key: "discord_link", enabled: true, label: "Discord link", description: "Off hides the Discord link and bridge mentions on the site.", updated_at: iso(60 * 24 * 3), updated_by: uuid(1) },
  { key: "hosts", enabled: true, label: "AI radio hosts", description: "Off skips host breaks on the radio even when the keys are set.", updated_at: iso(60 * 5), updated_by: uuid(1) },
  { key: "signups", enabled: true, label: "New sign-ups", description: "Off hides the sign-up form (sign-in still works).", updated_at: null, updated_by: null },
  { key: "song_files", enabled: true, label: "Song file uploads", description: "Off pauses song files for everyone except owners. Songs can still be added as links.", updated_at: iso(45), updated_by: uuid(1) },
];

const team = [
  { user_id: uuid(1), handle: "demo_you", display_name: "Demo You", role: "owner", added_at: iso(60 * 24 * 40), added_by_handle: null },
  { user_id: uuid(2), handle: "demo_creator", display_name: "Demo Creator", role: "moderator", added_at: iso(60 * 24 * 6), added_by_handle: "demo_you" },
  { user_id: uuid(5), handle: "demo_tidewater", display_name: "Demo Tidewater", role: "curator", added_at: iso(60 * 24 * 2), added_by_handle: "demo_you" },
];

const AUDIT_ACTIONS = [
  ["mod.hide", "song", () => uuid(9014), { note: "Demo note: reported 4 times as not their song" }],
  ["mod.dismiss", "post", () => uuid(6104), {}],
  ["provenance.approve", "song", () => uuid(9003), { note: "Demo note: Pro plan receipt checked" }],
  ["flag.set", "flag", () => "song_files", { from: false, to: true }],
  ["user.ban", "user", () => uuid(23), { days: 7, reason: "Demo reason: spam in chat" }],
  ["role.set", "user", () => uuid(5), { handle: "demo_tidewater", to: "curator" }],
  ["error.set", "error", () => "demo-fp-4", { from: "open", to: "resolved" }],
  ["provenance.reset", "song", () => uuid(9001), { note: "Demo note: new file uploaded, check again" }],
  ["stream.set", "radio", () => "stream", { on: true }],
];
let auditRows = Array.from({ length: 236 }, (_, i) => {
  const [action, target_type, target, detail] = AUDIT_ACTIONS[i % AUDIT_ACTIONS.length];
  return { id: 236 - i, at: iso(20 + i * 47), actor_handle: i % 4 === 1 ? "demo_creator" : "demo_you", action, target_type, target_id: target(), detail };
});
let auditNext = 237;
const audit = (action, target_type, target_id, detail = {}) => {
  auditRows = [{ id: auditNext++, at: new Date().toISOString(), actor_handle: "demo_you", action, target_type, target_id, detail }, ...auditRows];
};

/* ---------------- the public API ---------------- */
const apiSettings = { enabled: true, per_key_daily: 1000, total_daily: 20000, per_key_minute: 60, updated_at: iso(600) };
const apiDemoKeys = [
  { id: uuid(9801), owner_id: uuid(2), handle: "demo_creator", name: "Demo app: song finder", hint: "k7mp", created_at: iso(60 * 24 * 12), last_used_on: dayStr(0), daily_cap: null, reason: null, off_at: null, calls_today: 412, calls_7d: 2310, state: "on" },
  { id: uuid(9802), owner_id: uuid(1), handle: "demo_you", name: "Demo app: radio light", hint: "x2qd", created_at: iso(60 * 24 * 5), last_used_on: dayStr(1), daily_cap: 5000, reason: null, off_at: null, calls_today: 0, calls_7d: 96, state: "on" },
  { id: uuid(9803), owner_id: uuid(3), handle: "demo_kestrel", name: "Demo app: copier", hint: "9vva", created_at: iso(60 * 24 * 20), last_used_on: dayStr(8), daily_cap: null, reason: "Demo reason: it copied every page.", off_at: iso(60 * 24 * 8), calls_today: 0, calls_7d: 0, state: "off_admin" },
];
const apiKeyChange = (id, action, change) => {
  const k = apiDemoKeys.find((x) => x.id === id);
  if (k) Object.assign(k, change);
  audit(action, "api_key", id, {});
  return null;
};

/* ---------------- radio ---------------- */
const CHANNELS = [
  { channel_id: "onus", name: "ONUS Radio" },
  { channel_id: "experimental", name: "ONUS Experimental" },
  { channel_id: "heavy", name: "ONUS Heavy" },
  { channel_id: "beats", name: "ONUS Beats" },
  { channel_id: "drift", name: "ONUS Drift" },
  { channel_id: "indie", name: "ONUS Indie" },
  { channel_id: "country", name: "ONUS Backroads" },
  { channel_id: "human", name: "ONUS Human" },
  { channel_id: "picks", name: "Curator Picks" },
];
const radioSettings = { id: 1, stream_enabled: true, updated_at: iso(60 * 6), updated_by: uuid(1) };

/** Raw /now answer from the stream Worker, the way the Tape Deck reports it. */
export function adminStreamNowRaw() {
  const t = Date.now();
  return {
    kind: "song",
    song_id: uuid(9001),
    title: "Demo song: Night Bus Home",
    handle: "demo_creator",
    artist: null,
    starts_ms: t - 72_000,
    ends_ms: t + 128_000,
    lead_ms: 6000,
    updated_ms: t - 4000,
    heartbeat_ms: t - 6000,
    heartbeat_age_ms: 6000,
    fresh: true,
    server_now_ms: t,
    segment_seconds: 6,
    channel: "onus",
    block: { id: "late", name: "Late Night", ends_ms: t + 3 * 3600_000 },
    history: [
      { kind: "song", song_id: uuid(9002), title: "Demo song: Paper Boats", handle: "demo_listener", started_at: t - 300_000 },
      { kind: "voice", title: "Demo host break", artist: "Hosts, voiced by elevenlabs.io", started_at: t - 90_000 },
      { kind: "song", song_id: uuid(9001), title: "Demo song: Night Bus Home", handle: "demo_creator", started_at: t - 72_000 },
    ],
  };
}

/* ---------------- read helpers ---------------- */
const search = (rows, q, keys) => {
  const s = String(q ?? "").trim().toLowerCase().replace(/^@/, "");
  return s ? rows.filter((r) => keys.some((k) => String(r[k] ?? "").toLowerCase().includes(s))) : rows;
};
const page = (rows, args) => {
  const offset = Number(args.p_offset ?? 0);
  const limit = Number(args.p_limit ?? 50);
  return { total: rows.length, rows: rows.slice(offset, offset + limit) };
};

function overview() {
  const series = Array.from({ length: 30 }, (_, i) => ({
    day: dayStr(29 - i),
    signups: wave(i, 6, 4, 0.8, 0.25),
    songs: wave(i, 18, 10, 0.55, 0.6),
    plays: wave(i, 220, 90, 0.45, 6),
    listen_minutes: wave(i, 900, 380, 0.4, 22),
  }));
  const last = series[series.length - 1];
  return {
    kpis: {
      members: users.length + 1180,
      members_7d: 46,
      songs: 4210,
      songs_7d: 188,
      files: 1312,
      files_7d: 97,
      listeners_now: 23,
      plays_24h: last.plays,
      listen_minutes_24h: last.listen_minutes,
      open_reports: modItems.filter((m) => m.status === "open").length,
      open_errors: errorGroups.filter((g) => g.status === "open").length,
      provenance_waiting: provenance.length,
    },
    series,
    recent: [
      ["file", 4, 9003],
      ["signup", 11, null, 12],
      ["song", 26, 9008],
      ["song", 40, 9011],
      ["file", 63, 9004],
      ["signup", 90, null, 10],
      ["song", 130, 9012],
      ["file", 190, 9009],
      ["signup", 260, null, 11],
      ["song", 320, 9013],
    ].map(([kind, mins, songN, userN]) => {
      const song = songN ? songs[songN - 9000] : null;
      const user = userN ? users[userN - 1] : null;
      return song
        ? { at: iso(mins), kind, label: song.title, handle: song.handle, song_id: song.id, user_id: song.owner_id }
        : { at: iso(mins), kind, label: `${user.display_name} joined`, handle: user.handle, user_id: user.id };
    }),
  };
}

function analytics(args) {
  const days = [7, 30, 90].includes(Number(args.p_days)) ? Number(args.p_days) : 30;
  const series = Array.from({ length: days }, (_, i) => ({
    day: dayStr(days - 1 - i),
    page_views: wave(i, 1400, 520, 0.45, 9),
    visitors: wave(i, 380, 140, 0.45, 2.4),
    song_plays: wave(i, 230, 90, 0.5, 2),
    radio_minutes: wave(i, 920, 400, 0.38, 8),
    signups: wave(i, 6, 4, 0.8, 0.1),
    songs: wave(i, 18, 9, 0.6, 0.2),
    likes: wave(i, 75, 30, 0.5, 0.8),
  }));
  const signed = days === 7 ? 44 : days === 30 ? 182 : 506;
  return {
    days,
    series,
    funnel: [
      { step: "Signed up", n: signed },
      { step: "Added a song", n: Math.round(signed * 0.61) },
      { step: "Added a song file", n: Math.round(signed * 0.34) },
      { step: "Came back after a week", n: Math.round(signed * 0.27) },
    ],
    retention: Array.from({ length: 8 }, (_, c) => ({
      cohort_week: dayStr(7 * (8 - c)),
      size: wave(c, 42, 14, 1.1),
      weeks: Array.from({ length: 8 }, (_, w) => (w > 7 - c ? null : w === 0 ? 100 : Math.max(4, Math.round(58 * Math.pow(0.8, w - 1) + Math.sin(c + w) * 5)))),
    })),
    top_songs: songs.slice(0, 10).map((s, i) => ({ song_id: s.id, title: s.title, handle: s.handle, plays: 420 - i * 31 })),
    top_pages: [
      ["/radio", 9120],
      ["/", 7610],
      ["/explore", 4402],
      ["/songs/:id", 3988],
      ["/u/:handle", 2210],
      ["/chat/:slug", 1180],
      ["/me/song-files", 860],
      ["/challenges", 702],
      ["/forum", 515],
      ["/help", 233],
    ].map(([path, views]) => ({ path, views: Math.round((views * days) / 30) })),
    sources: [
      ["discord.com", 1210],
      ["suno.com", 880],
      ["tiktok.com", 640],
      ["google.com", 420],
      ["android-app", 390],
      ["instagram.com", 210],
      ["reddit.com", 160],
      [null, 2400],
    ].map(([ref, visits]) => ({ ref, visits: Math.round((visits * days) / 30) })),
  };
}

function listeners() {
  const now = [11, 6, 5, 4, 2, 3, 2, 2, 0];
  const channels = CHANNELS.map((c, i) => ({
    ...c,
    listeners_now: now[i],
    minutes_today: [1840, 700, 610, 520, 230, 310, 180, 140, 0][i],
    sessions_7d: [912, 300, 260, 240, 118, 150, 84, 61, 0][i],
    avg_session_min_7d: [24.6, 22.1, 18.2, 31.5, 41.0, 19.8, 16.4, 20.3, 0][i],
    peak_7d: [38, 14, 12, 9, 6, 7, 5, 4, 0][i],
  }));
  const hourStart = Math.floor(NOW / 3600_000) * 3600_000;
  return {
    channels,
    total_now: now.reduce((a, b) => a + b, 0),
    hourly: Array.from({ length: 24 }, (_, i) => ({ hour: new Date(hourStart - (23 - i) * 3600_000).toISOString(), listeners: wave(i, 14, 10, 0.27) })),
  };
}

function songDetail(args) {
  const s = songs.find((x) => x.id === args.p_song);
  if (!s) return null;
  const n = Number(s.id.slice(-4)) - 9000;
  const p = provenance.find((x) => x.song_id === s.id);
  const reports = modItems.filter((m) => m.kind === "song" && m.target_id === s.id);
  return {
    song: {
      ...s,
      model_version: s.made_with === "suno" ? "v5" : null,
      provenance_source: p?.provenance_source ?? (s.provenance_status ? "c2pa" : null),
      provenance_checked_at: s.provenance_status ? iso(60 * (2 + n)) : null,
      suno_url: s.made_with === "suno" ? `https://suno.com/song/${s.id}` : null,
      source_url: s.made_with === "udio" ? "https://www.udio.com/songs/demo" : null,
      hidden_reason: s.hidden_at ? "Demo reason: reported as not their song" : null,
      on_radio_now: s.radio_ok && s.file_status === "active" && !s.hidden_at,
      comments: wave(n, 6, 5, 0.9),
    },
    file: s.has_file
      ? { id: uuid(7100 + n), status: s.file_status, on_radio: s.radio_ok, rights_confirmed_at: iso(60 * (3 + n * 9)), stream_license_at: s.radio_ok ? iso(60 * (3 + n * 9)) : null, has_car: n % 6 !== 1, duration_ms: 150_000 + n * 1700, report_count: 0, created_at: iso(60 * (2 + n * 9)) }
      : null,
    blockers: p ? p.blockers : s.has_file && !s.radio_ok ? ["The artist has not given ONUS the streaming permission yet"] : [],
    reports: { open: reports.filter((r) => r.status === "open").reduce((a, r) => a + r.report_count, 0), total: reports.reduce((a, r) => a + r.report_count, 0), reasons: [...new Set(reports.flatMap((r) => r.reasons))] },
    plays_daily: Array.from({ length: 14 }, (_, i) => ({ day: dayStr(13 - i), plays: wave(i + n, 3, 3, 0.6) })),
    audit: auditRows.filter((r) => r.target_type === "song" && r.target_id === s.id).slice(0, 20),
  };
}

function userDetail(args) {
  const u = userById(args.p_user);
  if (!u) return null;
  return {
    profile: u,
    counts: { songs: u.songs, files: u.files, comments: 14, posts: 6, likes_given: 92, follows: 31, followers: 48 },
    bans: u.banned_until ? [{ id: 1, reason: "Demo reason: spam in chat", banned_at: iso(60 * 24), until: u.banned_until, lifted_at: null, banned_by_handle: "demo_you" }] : [],
    audit: auditRows.filter((r) => r.target_id === u.id).slice(0, 20),
  };
}

/* ---------------- the Android test ---------------- */
const testPerson = (i, state, more = {}) => ({ id: users[i].id, handle: users[i].handle, display_name: users[i].display_name, avatar_url: null, state, email: null, way: null, laters: 0, invited_at: iso(60 * 30), answered_at: state === "asked" ? null : iso(60 * 5), sent_at: null, opened_at: null, ...more });
const androidTest = {
  settings: { way: "list", list_link: "https://play.google.com/apps/internaltest/0000000000", group_page: null, group_link: null },
  off: ["demo.old@example.com"],
  people: [
    testPerson(2, "waiting", { email: "demo.listener@example.com" }),
    testPerson(3, "waiting", { email: "demo.newcomer.with.a.long.address@example.com" }),
    testPerson(1, "sent", { email: "demo.creator@example.com", way: "list", sent_at: iso(90), opened_at: iso(60) }),
    testPerson(8, "asked", { laters: 1 }),
    testPerson(9, "asked", { invited_at: iso(60 * 24 * 9) }),
    testPerson(10, "iphone"),
    testPerson(11, "no"),
  ],
};

/** Admin RPCs by name. Writes change the demo state so the page shows what happened. */
export const ADMIN_RPCS = {
  admin_whoami: () => ({ role: "owner", caps: ADMIN_ALL_CAPS, handle: "demo_you" }),
  admin_role: () => "owner",
  admin_test_list: () => androidTest,
  admin_test_state: ({ p_user }) => androidTest.people.find((p) => p.id === p_user)?.state ?? null,
  admin_test_invite: ({ p_user }) => {
    const i = users.findIndex((u) => u.id === p_user);
    if (i >= 0 && !androidTest.people.some((p) => p.id === p_user)) androidTest.people.push(testPerson(i, "asked", { invited_at: new Date().toISOString() }));
    audit("test.invite", "user", p_user);
    return "asked";
  },
  admin_test_send: ({ p_users = [] }) => {
    const who = androidTest.people.filter((p) => p_users.includes(p.id) && p.state === "waiting");
    for (const p of who) Object.assign(p, { state: "sent", way: androidTest.settings.way, sent_at: new Date().toISOString() });
    return who.length;
  },
  admin_test_taken_off: ({ p_emails = [] }) => void (androidTest.off = androidTest.off.filter((e) => !p_emails.includes(e))),
  admin_test_set: (a) => void (androidTest.settings = { way: a.p_way, list_link: a.p_list_link, group_page: a.p_group_page, group_link: a.p_group_link }),
  admin_can: () => true,
  admin_overview: overview,
  admin_analytics: analytics,
  // Demo answers to "How did you find ONUS?".
  admin_signup_sources: () => ({
    members_all: 42,
    members_30d: 18,
    answered_all: 31,
    answered_30d: 15,
    counts: [
      { found_via: "tiktok", all_time: 11, last_30d: 6 },
      { found_via: "discord", all_time: 7, last_30d: 3 },
      { found_via: "suno", all_time: 5, last_30d: 2 },
      { found_via: "friend", all_time: 4, last_30d: 2 },
      { found_via: "reddit", all_time: 2, last_30d: 1 },
      { found_via: "other", all_time: 2, last_30d: 1 },
    ],
    other_answers: [{ text: "demo podcast", n: 1 }, { text: "demo playlist", n: 1 }],
  }),
  admin_listeners: listeners,
  admin_trending_guard: () => ({
    linked: [["demo_ada", "demo_ben"]],
    left_out: [{ song_id: "00000000-0000-4000-8000-000000000701", title: "Demo song: Porch Light", artist: "demo_ada", handle: "demo_ben", kind: "like", at: new Date().toISOString(), reason: "artist" }],
    bursts: [{ song_id: "00000000-0000-4000-8000-000000000702", title: "Demo song: Night Bus Home", artist: "demo_cy", accounts: 12 }],
  }),
  admin_mod_queue: (args) => modItems.filter((m) => args.p_status === "all" || m.status === (args.p_status ?? "open")).sort((a, b) => b.last_at.localeCompare(a.last_at)),
  admin_mod_resolve: (args) => {
    const m = modItems.find((x) => x.target_id === args.p_target);
    if (m) {
      if (args.p_action === "hide" || args.p_action === "remove_file") m.hidden = true;
      if (args.p_action === "unhide") m.hidden = false;
      m.status = args.p_action === "dismiss" ? "dismissed" : "actioned";
    }
    const song = args.p_kind === "song" ? songs.find((x) => x.id === args.p_target) : null;
    if (song && args.p_action === "hide") song.hidden_at = new Date().toISOString();
    if (song && args.p_action === "unhide") song.hidden_at = null;
    audit(`mod.${args.p_action}`, args.p_kind, args.p_target, args.p_note ? { note: args.p_note } : {});
    return null;
  },
  admin_song_checks: () => ({ waiting: songChecks, decided: songChecksDone }),
  admin_song_check_decide: (args) => {
    const i = songChecks.findIndex((c) => c.id === args.p_id);
    if (i < 0) return null;
    const [c] = songChecks.splice(i, 1);
    const status = args.p_action === "clear" ? "cleared" : "kept_off";
    songChecksDone.unshift({ id: c.id, reason: c.reason, status, at: new Date().toISOString(), song_id: c.song_id, title: c.title, handle: c.handle, by: "demo_you" });
    audit(`song_check.${args.p_action}`, "song", c.song_id, { reason: c.reason, ...(args.p_note ? { note: args.p_note } : {}) });
    return { status, also_cleared: 0 };
  },
  admin_provenance_queue: () => provenance,
  admin_provenance_set: (args) => {
    const i = provenance.findIndex((p) => p.song_id === args.p_song);
    if (i >= 0 && args.p_decision !== "reset") provenance.splice(i, 1);
    audit(`provenance.${args.p_decision}`, "song", args.p_song, args.p_note ? { note: args.p_note } : {});
    return null;
  },
  admin_songs: (args) => {
    const f = args.p_filter ?? "all";
    let rows = search(songs, args.p_query, ["title", "handle"]);
    if (f === "hidden") rows = rows.filter((s) => s.hidden_at);
    if (f === "on_radio") rows = rows.filter((s) => s.radio_ok);
    if (f === "has_file") rows = rows.filter((s) => s.has_file);
    if (f === "no_file") rows = rows.filter((s) => !s.has_file);
    return page(rows, args);
  },
  admin_song_labels: (args) => {
    const m = args.p_missing ?? "any";
    let rows = search(songs, args.p_query, ["title", "handle"]).map((s, i) => ({
      id: s.id, title: s.title, handle: s.handle, created_at: s.created_at, made_with: s.made_with ?? "suno",
      model_version: s.model_version ?? (i % 3 === 0 ? "v5" : null), ai_level: s.ai_level ?? null,
      genres: s.genres, style: s.style, has_file: s.file_status === "active",
    }));
    if (m === "genres") rows = rows.filter((s) => !s.genres.length);
    if (m === "ai_level") rows = rows.filter((s) => !s.ai_level);
    if (m === "model") rows = rows.filter((s) => !s.model_version);
    if (m === "either") rows = rows.filter((s) => !s.ai_level || !s.model_version);
    return page(rows, args);
  },
  admin_song_labels_set: (args) => { const n = Array.isArray(args.p_songs) ? args.p_songs.length : 0; return { songs: n, labeled: args.p_ai_level == null ? 0 : n, model_set: args.p_model == null ? 0 : n }; },
  admin_song_genres_set: (args) => {
    const same = (a, b) => a.toLowerCase() === b.toLowerCase();
    const list = (v) => (Array.isArray(v) ? v : []);
    const style = args.p_style == null ? null : String(args.p_style).trim();
    const out = { songs: 0, changed: 0, capped: 0, previous: [] };
    for (const s of songs.filter((x) => list(args.p_songs).includes(x.id))) {
      out.songs++;
      const all = args.p_replace ? list(args.p_replace) : [...s.genres.filter((g) => !list(args.p_remove).some((r) => same(r, g))), ...list(args.p_add)];
      const full = all.filter((g, i) => all.findIndex((x) => same(x, g)) === i);
      const next = full.slice(0, GENRE_MAX);
      const nextStyle = style === null ? s.style : style || null;
      if (full.length > GENRE_MAX) out.capped++;
      if (next.join("|") === s.genres.join("|") && nextStyle === s.style) continue;
      out.changed++;
      out.previous.push(style === null ? { id: s.id, genres: s.genres } : { id: s.id, genres: s.genres, style: s.style });
      s.genres = next;
      s.style = nextStyle;
    }
    audit("song.genres", "song", "bulk", { count: out.songs, changed: out.changed, capped: out.capped });
    return out;
  },
  admin_users: (args) => page(search(users, args.p_query, ["handle", "display_name", "email"]), args),
  admin_user_detail: userDetail,
  admin_song_detail: songDetail,
  admin_user_ban: (args) => {
    const u = userById(args.p_user);
    if (u) u.banned_until = args.p_days ? new Date(Date.now() + Number(args.p_days) * DAY).toISOString() : "infinity";
    audit("user.ban", "user", args.p_user, { days: args.p_days ?? null, reason: args.p_reason ?? null });
    return null;
  },
  admin_user_unban: (args) => {
    const u = userById(args.p_user);
    if (u) u.banned_until = null;
    audit("user.unban", "user", args.p_user);
    return null;
  },
  admin_errors: (args) => errorGroups.filter((g) => args.p_status === "all" || g.status === (args.p_status ?? "open")),
  admin_error_events: (args) => errorEvents(args.p_fingerprint),
  admin_error_set: (args) => {
    const g = errorGroups.find((x) => x.fingerprint === args.p_fingerprint);
    if (g) g.status = args.p_status;
    audit("error.set", "error", args.p_fingerprint, { status: args.p_status });
    return null;
  },
  admin_health: () => ({
    db_now: new Date().toISOString(),
    last_event_at: iso(1),
    events_24h: 18420,
    errors_24h: 27,
    schedule_ahead_min: 214,
    tracks: { active: 1240, hidden: 38, removed: 34 },
    files_without_car: 17,
    upload_secret_set: true,
    stream_enabled: radioSettings.stream_enabled,
    flags: ADMIN_FLAGS.map((f) => ({ key: f.key, enabled: f.enabled })),
  }),
  admin_roles_list: () => team,
  admin_role_set: (args) => {
    const handle = String(args.p_handle ?? "").replace(/^@/, "");
    const i = team.findIndex((t) => t.handle === handle);
    if (!args.p_role) {
      if (i >= 0) team.splice(i, 1);
    } else if (i >= 0) team[i].role = args.p_role;
    else {
      const u = users.find((x) => x.handle === handle);
      if (!u) throw new Error("No ONUS member has that handle.");
      team.push({ user_id: u.id, handle: u.handle, display_name: u.display_name, role: args.p_role, added_at: new Date().toISOString(), added_by_handle: "demo_you" });
    }
    audit("role.set", "user", handle, { role: args.p_role ?? null });
    return null;
  },
  admin_audit_list: (args) => {
    const before = args.p_before == null ? Infinity : Number(args.p_before);
    return auditRows.filter((r) => r.id < before).slice(0, Number(args.p_limit ?? 100));
  },
  admin_hosts_set: (args) => {
    audit("hosts.set", "radio", "hosts", args.p);
    return { host: "main", second: "second", ...args.p, cast: args.p.cast.map((c) => ({ swap_genres: [], swap_host: null, ...c })) };
  },
  admin_flag_set: (args) => {
    const f = ADMIN_FLAGS.find((x) => x.key === args.p_key);
    if (!f) return null;
    f.enabled = args.p_enabled === true || args.p_enabled === "true";
    f.updated_at = new Date().toISOString();
    f.updated_by = uuid(1);
    audit("flag.set", "flag", f.key, { enabled: f.enabled });
    return f;
  },
  admin_api_overview: () => {
    const days = Array.from({ length: 30 }, (_, i) => ({ day: dayStr(29 - i), calls: 120 + ((i * 37) % 90) * 9, keys: 1 + (i % 3) }));
    return { settings: apiSettings, days, opted_out: 1, keys_total: apiDemoKeys.length, keys: apiDemoKeys };
  },
  admin_api_settings_set: (args) => {
    for (const [from, to] of [["p_enabled", "enabled"], ["p_per_key_daily", "per_key_daily"], ["p_total_daily", "total_daily"], ["p_per_key_minute", "per_key_minute"]]) if (args[from] != null) apiSettings[to] = args[from];
    apiSettings.updated_at = new Date().toISOString();
    audit("api.settings", "api", "settings", { on: apiSettings.enabled });
    return apiSettings;
  },
  admin_api_key_off: (args) => apiKeyChange(args.p_id, "api.key_off", { state: "off_admin", reason: args.p_reason, off_at: new Date().toISOString() }),
  admin_api_key_on: (args) => apiKeyChange(args.p_id, "api.key_on", { state: "on", reason: null, off_at: null }),
  admin_api_key_cap: (args) => apiKeyChange(args.p_id, "api.key_cap", { daily_cap: args.p_cap }),
  /* demo-build stand-ins for the stream and radio_settings reads (not real RPCs) */
  __feature_flags: () => ADMIN_FLAGS,
  __radio_settings: () => radioSettings,
  __radio_set_stream: (args) => {
    radioSettings.stream_enabled = args.p_on === true;
    radioSettings.updated_at = new Date().toISOString();
    audit("stream.set", "radio", "stream", { on: radioSettings.stream_enabled });
    return radioSettings;
  },
};

export const ADMIN_TABLES = { feature_flags: ADMIN_FLAGS, admin_roles: team.map((t) => ({ user_id: t.user_id, role: t.role, added_by: null, added_at: t.added_at })) };

/** Routes for ssr-check (mock pass) and screenshots --mock, with text that must render. */
export const ADMIN_MOCK_ROUTES = [
  ["admin-overview", "/admin", "Listeners now"],
  ["admin-overview-recent", "/admin", "Demo song: Kitchen Radio"],
  ["admin-overview-deck", "/admin", "Demo song: Night Bus Home"],
  ["admin-analytics", "/admin/analytics", "Came back after a week"],
  ["admin-analytics-top", "/admin/analytics", "Demo song: Porch Light"],
  ["admin-listeners", "/admin/listeners", "ONUS Heavy"],
  ["admin-moderation", "/admin/moderation", "Demo song: Orange Room"],
  ["admin-provenance", "/admin/provenance", "Made on Suno's free plan"],
  ["admin-song-checks", "/admin/song-checks", "Demo Somebody Else"],
  ["admin-songs", "/admin/songs", "Demo song: Night Bus Home"],
  ["admin-labels", "/admin/labels", "Demo song: Night Bus Home"],
  ["admin-labels-genres", "/admin/labels?missing=genres", "slow build, wide choir"],
  ["admin-users", "/admin/users", "demo_creator"],
  ["admin-user-detail", `/admin/users/${uuid(2)}`, "Demo Creator"],
  ["admin-errors", "/admin/errors", "Demo error: R2 upload timed out"],
  ["admin-health", "/admin/health", "Tape Deck heartbeat"],
  ["admin-radio", "/admin/radio", "Stream switch"],
  ["admin-flags", "/admin/flags", "Song file uploads"],
  ["admin-api", "/admin/api", "Demo app: song finder"],
  ["admin-team", "/admin/team", "demo_tidewater"],
  ["admin-android-test", "/admin/android-test", "demo.listener@example.com"],
  ["admin-audit", "/admin/audit", "provenance.approve"],
  ["admin-audit-target", `/admin/audit?target=${uuid(9003)}`, "Target 00000000..."],
  ["admin-song-detail", `/admin/songs/${uuid(9001)}`, "Demo song: Night Bus Home"],
  ["admin-song-detail-radio", `/admin/songs/${uuid(9000)}`, "Made on Suno's free plan"],
  ["admin-songs-day", `/admin/songs?day=${dayStr(2)}`, "Added on"],
  ["admin-users-day", `/admin/users?day=${dayStr(1)}`, "Joined on"],
  ["admin-users-since", "/admin/users?since=7d", "Joined in the last 7 days"],
  ["admin-users-step", "/admin/users?step=came_back&days=90", "Came back after a week"],
  ["admin-users-cohort", `/admin/users?cohort=${dayStr(21)}`, "Joined the week of"],
  ["admin-user-by-handle", "/admin/users/@demo_kestrel", "Demo Kestrel"],
  ["admin-listeners-channel", "/admin/listeners?ch=heavy", "Hear ONUS Heavy"],
  ["admin-analytics-day", `/admin/analytics?day=${dayStr(3)}`, "vs the 7 day average"],
  ["admin-moderation-author", "/admin/moderation?status=all&author=demo_kestrel", "Pretending to be someone"],
  ["admin-provenance-rights", "/admin/provenance?show=rights", "Rights not confirmed"],
  ["admin-errors-release", "/admin/errors?status=all&release=tapedeck%200.1.12", "Demo error: R2 upload timed out"],
];
export const ADMIN_LIVE_ROUTES = [
  ["admin-overview", "/admin"],
  ["admin-moderation", "/admin/moderation"],
  ["admin-radio", "/admin/radio"],
];
