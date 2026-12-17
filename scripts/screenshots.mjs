// Screenshot every route at desktop (1280x800) and phone (390x844) sizes.
//
//   npm run build && node scripts/screenshots.mjs            -> real network (errors and empty states when Supabase is unreachable)
//   npm run build && node scripts/screenshots.mjs --mock     -> Supabase answered with clearly fake demo data and a fake signed-in user
//
// Output: OUT_DIR (default /mnt/project-files/onus/screenshots/local or .../local-mocked) plus console-report.json.
// The mock data lives only in this script. The app itself never shows fake data.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const MOCK = process.argv.includes("--mock");
const PORT = Number(process.env.PORT ?? 4173);
const BASE = `http://localhost:${PORT}`;
const OUT = process.env.OUT_DIR ?? `/mnt/project-files/onus/screenshots/${MOCK ? "local-mocked" : "local"}`;
const SUPABASE = "https://lskrhgtxospgnjucjtdp.supabase.co";
const STORAGE_KEY = "sb-lskrhgtxospgnjucjtdp-auth-token";

/* ---------------- demo fixtures (mock mode only) ---------------- */
const now = Date.now();
const iso = (minsAgo) => new Date(now - minsAgo * 60000).toISOString();
const day = (daysAhead) => new Date(now + daysAhead * 86400000).toISOString().slice(0, 10);
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const ME = { id: uuid(1), handle: "demo_you", display_name: "Demo You", avatar_url: null, suno_handle: "demo.you" };
const P2 = { id: uuid(2), handle: "demo_creator", display_name: "Demo Creator", avatar_url: null, suno_handle: "demo.creator" };
const P3 = { id: uuid(3), handle: "demo_listener", display_name: "Demo Listener", avatar_url: null, suno_handle: null };
const fullProfile = (p, extra = {}) => ({
  ...p,
  bio: "Demo profile used only for local screenshots.",
  genres: ["Pop", "R&B", "Lo-fi"],
  skills: ["Songwriting", "Vocals"],
  open_to_requests: true,
  open_to_collabs: true,
  created_at: iso(60 * 24 * 40),
  ...extra,
});
const profiles = [fullProfile(ME), fullProfile(P2), fullProfile(P3, { open_to_requests: false })];
const mini = (p) => ({ id: p.id, handle: p.handle, display_name: p.display_name, avatar_url: p.avatar_url, suno_handle: p.suno_handle });

const requests = [
  { id: uuid(101), requester_id: ME.id, title: "Demo request: a birthday song for my sister", brief: "Demo brief. She loves 90s R&B and road trips.\nPlease mention her dog.", occasion: "Birthday", genres: ["R&B", "Pop"], mood: "Warm, playful", budget_cents: 4000, deadline: day(9), status: "open", creator_id: null },
  { id: uuid(102), requester_id: P3.id, title: "Demo request: first dance song", brief: "Demo brief for a slow first dance.", occasion: "Wedding", genres: ["Soul", "Indie"], mood: "Tender", budget_cents: null, deadline: null, status: "open", creator_id: null },
  { id: uuid(103), requester_id: P3.id, title: "Demo request: team launch anthem with a very long title to test wrapping", brief: "Demo brief.", occasion: "Product launch", genres: ["Electronic", "House", "Pop", "Cinematic", "Rock"], mood: "Big", budget_cents: 12550, deadline: day(3), status: "open", creator_id: null },
  { id: uuid(104), requester_id: ME.id, title: "Demo request: delivered example", brief: "Demo brief for a delivered request.", occasion: null, genres: ["Lo-fi"], mood: null, budget_cents: 2500, deadline: null, status: "delivered", creator_id: P2.id },
].map((r, i) => ({ ...r, created_at: iso(30 + i * 180), updated_at: iso(10) }));
const withReqProfiles = (r) => ({ ...r, requester: mini(profiles.find((p) => p.id === r.requester_id)), creator: r.creator_id ? mini(profiles.find((p) => p.id === r.creator_id)) : null });

const pitches = [
  { id: uuid(201), request_id: uuid(101), creator_id: P2.id, message: "Demo pitch. I would build it around a road trip chorus.", price_cents: 3500, sample_url: "https://suno.com/song/" + uuid(901), status: "pending", created_at: iso(20) },
  { id: uuid(202), request_id: uuid(101), creator_id: P3.id, message: "Demo pitch with no price or sample.", price_cents: null, sample_url: null, status: "pending", created_at: iso(15) },
];
const deliveries = [
  { id: uuid(301), request_id: uuid(104), creator_id: P2.id, suno_url: "https://suno.com/song/" + uuid(902), suno_song_id: uuid(902), note: "Demo delivery note.", created_at: iso(12) },
  { id: uuid(302), request_id: uuid(104), creator_id: P2.id, suno_url: "https://suno.com/s/demoShort", suno_song_id: null, note: null, created_at: iso(300) },
];
const collabs = [
  { id: uuid(401), author_id: P2.id, title: "Demo collab: need a soulful hook", description: "Demo description for a lo-fi track that needs vocals.", looking_for: ["Vocals", "Lyrics"], genres: ["Lo-fi", "Soul"], suno_url: "https://suno.com/song/" + uuid(903), status: "open" },
  { id: uuid(402), author_id: ME.id, title: "Demo collab: cover art for an EP", description: "Demo description for cover art.", looking_for: ["Cover art"], genres: ["Indie"], suno_url: null, status: "open" },
].map((c, i) => ({ ...c, created_at: iso(45 + i * 200) }));
const replies = [{ id: uuid(501), post_id: uuid(401), author_id: ME.id, message: "Demo reply. I can try a hook.", suno_url: "https://suno.com/s/demoReply", created_at: iso(5) }];
const messages = [
  { id: uuid(601), sender_id: P2.id, recipient_id: ME.id, body: "Demo message: thanks for picking my pitch!", created_at: iso(90), read_at: iso(80) },
  { id: uuid(602), sender_id: ME.id, recipient_id: P2.id, body: "Demo reply: can you make the chorus a bit longer?", created_at: iso(60), read_at: null },
  { id: uuid(603), sender_id: P3.id, recipient_id: ME.id, body: "Demo unread message.", created_at: iso(4), read_at: null },
];

const tables = {
  profiles,
  song_requests: requests.map(withReqProfiles),
  request_pitches: pitches.map((p) => ({ ...p, creator: mini(profiles.find((x) => x.id === p.creator_id)) })),
  deliveries: deliveries.map((d) => {
    const r = requests.find((x) => x.id === d.request_id);
    return { ...d, creator: mini(P2), request: { id: r.id, title: r.title, status: r.status } };
  }),
  collab_posts: collabs.map((c) => ({ ...c, author: mini(profiles.find((p) => p.id === c.author_id)) })),
  collab_replies: replies.map((r) => ({ ...r, author: mini(ME) })),
  messages: messages.map((m) => ({ ...m, sender: mini(profiles.find((p) => p.id === m.sender_id)), recipient: mini(profiles.find((p) => p.id === m.recipient_id)) })),
};

/** Very small PostgREST filter subset: eq, neq, is.null, cs, ilike, or(and(...)). */
function applyFilters(rows, params) {
  let out = rows;
  for (const [key, raw] of params) {
    if (["select", "order", "limit", "offset"].includes(key)) continue;
    if (key === "or") {
      // or=(a.eq.1,b.eq.2) or or=(and(a.eq.1,b.eq.2),and(...)): any group may match; all conditions in a group must.
      const inner = raw.replace(/^\(|\)$/g, "");
      const groups = inner.includes("and(") ? [...inner.matchAll(/and\(([^)]*)\)/g)].map((m) => m[1].split(",")) : inner.split(",").map((c) => [c]);
      const test = (r, cond) => {
        const [col, op, ...v] = cond.split(".");
        return op === "eq" && String(r[col]) === v.join(".");
      };
      out = out.filter((r) => groups.some((g) => g.every((c) => test(r, c))));
      continue;
    }
    const [op, ...rest] = raw.split(".");
    const val = rest.join(".");
    if (op === "eq") out = out.filter((r) => String(r[key]).toLowerCase() === val.toLowerCase());
    else if (op === "neq") out = out.filter((r) => String(r[key]) !== val);
    else if (op === "is" && val === "null") out = out.filter((r) => r[key] == null);
    else if (op === "cs") {
      const want = val.replace(/^\{|\}$/g, "").split(",").map((s) => s.replace(/^"|"$/g, ""));
      out = out.filter((r) => want.every((w) => (r[key] ?? []).includes(w)));
    } else if (op === "ilike") {
      const needle = val.replace(/[%*]/g, "").toLowerCase();
      out = out.filter((r) => String(r[key]).toLowerCase().includes(needle));
    }
  }
  const order = params.get("order");
  if (order?.startsWith("created_at")) out = [...out].sort((a, b) => (order.includes("desc") ? b.created_at.localeCompare(a.created_at) : a.created_at.localeCompare(b.created_at)));
  const limit = Number(params.get("limit") ?? 1000);
  return out.slice(0, limit);
}

function base64url(obj) {
  return Buffer.from(JSON.stringify(obj)).toString("base64url");
}

function fakeSession() {
  const exp = Math.floor(now / 1000) + 3600 * 24;
  const jwt = `${base64url({ alg: "HS256", typ: "JWT" })}.${base64url({ sub: ME.id, exp, role: "authenticated", aud: "authenticated", email: "demo@example.com" })}.demo`;
  return {
    access_token: jwt,
    token_type: "bearer",
    expires_in: 3600 * 24,
    expires_at: exp,
    refresh_token: "demo-refresh",
    user: { id: ME.id, aud: "authenticated", role: "authenticated", email: "demo@example.com", app_metadata: {}, user_metadata: {}, created_at: iso(60 * 24 * 40) },
  };
}

async function installMocks(context) {
  await context.addInitScript(([key, value]) => window.localStorage.setItem(key, value), [STORAGE_KEY, JSON.stringify(fakeSession())]);
  await context.route(`${SUPABASE}/**`, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-expose-headers": "content-range" };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (url.pathname.startsWith("/auth/v1/user")) return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify(fakeSession().user) });
    if (url.pathname.startsWith("/rest/v1/rpc/")) return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: "null" });
    const table = url.pathname.replace("/rest/v1/", "");
    const rows = applyFilters(tables[table] ?? [], url.searchParams);
    if (req.method() === "HEAD") return route.fulfill({ status: 200, headers: { ...cors, "content-range": `0-0/${rows.length}` } });
    if (req.method() !== "GET") return route.fulfill({ status: 201, headers: cors, contentType: "application/json", body: JSON.stringify({ id: uuid(999) }) });
    const single = (req.headers()["accept"] ?? "").includes("vnd.pgrst.object");
    return route.fulfill({ status: 200, headers: { ...cors, "content-range": `0-${Math.max(rows.length - 1, 0)}/${rows.length}` }, contentType: "application/json", body: JSON.stringify(single ? (rows[0] ?? null) : rows) });
  });
  // Stand-in for Suno's embed player in screenshots, clearly labeled.
  await context.route("https://suno.com/embed/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: '<body style="margin:0;height:240px;display:flex;align-items:center;justify-content:center;background:#16141d;color:#8d8a97;font:14px system-ui">Suno player loads here (mocked in screenshots)</body>',
    }),
  );
}

/* ---------------- routes ---------------- */
const missing = "11111111-2222-4333-8444-555555555555";
const ROUTES = MOCK
  ? [
      ["landing", "/"],
      ["requests", "/requests"],
      ["requests-new", "/requests/new"],
      ["request-detail-requester-open", `/requests/${uuid(101)}`],
      ["request-detail-requester-delivered", `/requests/${uuid(104)}`],
      ["request-detail-creator-pitch", `/requests/${uuid(102)}`],
      ["collabs", "/collabs"],
      ["collabs-new", "/collabs/new"],
      ["collab-detail", `/collabs/${uuid(401)}`],
      ["profile-own", `/u/${ME.handle}`],
      ["profile-other", `/u/${P2.handle}`],
      ["inbox", "/inbox"],
      ["inbox-thread", `/inbox/${P2.handle}`],
      ["settings", "/settings"],
      ["auth", "/auth"],
      ["reset", "/reset"],
      ["terms", "/terms"],
      ["privacy", "/privacy"],
      ["not-found", "/this-page-does-not-exist"],
    ]
  : [
      ["landing", "/"],
      ["requests", "/requests"],
      ["requests-new", "/requests/new"],
      ["request-detail", `/requests/${missing}`],
      ["collabs", "/collabs"],
      ["collabs-new", "/collabs/new"],
      ["collab-detail", `/collabs/${missing}`],
      ["profile", "/u/someone"],
      ["inbox", "/inbox"],
      ["inbox-thread", "/inbox/someone"],
      ["settings", "/settings"],
      ["auth", "/auth"],
      ["auth-signup", "/auth?mode=signup"],
      ["reset", "/reset"],
      ["terms", "/terms"],
      ["privacy", "/privacy"],
      ["not-found", "/this-page-does-not-exist"],
    ];

const SIZES = [
  { name: "desktop", viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, isMobile: false },
  { name: "mobile", viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
];

/* ---------------- run ---------------- */
async function serverUp() {
  try {
    const r = await fetch(BASE);
    return r.ok;
  } catch {
    return false;
  }
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  let preview = null;
  if (!(await serverUp())) {
    preview = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], { stdio: "ignore" });
    for (let i = 0; i < 60 && !(await serverUp()); i++) await new Promise((r) => setTimeout(r, 500));
  }

  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
  const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: "localhost,127.0.0.1" } } : {});
  const report = [];
  try {
    for (const size of SIZES) {
      const { name, ...ctxOpts } = size;
      const context = await browser.newContext({ ...ctxOpts, colorScheme: "dark" });
      if (MOCK) await installMocks(context);
      for (const [slug, path] of ROUTES) {
        const page = await context.newPage();
        const problems = [];
        page.on("console", (msg) => {
          if (msg.type() !== "error") return;
          const text = msg.text();
          // Browser-level network failures (Supabase unreachable offline) are expected and handled in the UI.
          if (/Failed to load resource|net::ERR_/i.test(text)) return;
          problems.push(text);
        });
        page.on("pageerror", (err) => problems.push(`pageerror: ${err.message}`));
        await page.goto(BASE + path, { waitUntil: "domcontentloaded" });
        // Wait for loading skeletons to settle into content, empty or error states.
        await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 25000 }).catch(() => problems.push("still loading after 25s"));
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(400);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (overflow > 0) problems.push(`horizontal overflow of ${overflow}px`);
        const file = join(OUT, `${slug}-${name}.png`);
        await page.screenshot({ path: file, fullPage: true });
        report.push({ route: path, size: name, file, finalUrl: page.url().replace(BASE, ""), problems });
        console.log(`${problems.length ? "!!" : "ok"} ${name.padEnd(7)} ${path}${problems.length ? `  ${problems.join(" | ")}` : ""}`);
        await page.close();
      }
      if (name === "mobile") {
        const page = await context.newPage();
        await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
        await page.getByRole("button", { name: "Open menu" }).click();
        await page.waitForTimeout(400);
        await page.screenshot({ path: join(OUT, "menu-drawer-mobile.png") });
        await page.close();
      }
      await context.close();
    }
  } finally {
    await browser.close();
    preview?.kill();
  }
  writeFileSync(join(OUT, "console-report.json"), JSON.stringify(report, null, 2));
  const bad = report.filter((r) => r.problems.length);
  console.log(`\n${report.length} screenshots in ${OUT}. ${bad.length} with problems.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
