// Server-render every route without a browser, to catch crashes, React warnings and broken data paths.
//
//   node scripts/ssr-check.mjs
//
// Runs three passes over the routes:
//   mock-in   signed in, Supabase answered from scripts/mock-data.mjs (labeled demo data)
//   live-out  signed out, network blocked (every Supabase call fails like it does in this sandbox)
//   live-in   signed in, network blocked (error states for signed-in pages)
//
// Effects do not run on the server, so this script plays the part of the browser for data:
// after each render it runs every enabled query the page created, then renders again,
// until no new queries appear. The final HTML must contain the route's expected text
// (mock pass), must not still be loading, and must contain no em or en dashes.
//
// Options (environment variables):
//   PASS=mock-in          run one pass only
//   ONLY=home-feed,forum  run only these route slugs
//   DUMP=1 | DUMP=text    print each rendered page (HTML or plain text)
//   DEBUGQ=1              print the query cache state after each render
import { Writable } from "node:stream";
import { createServer } from "vite";
import { LIVE_ROUTES, MOCK_ROUTES, ME, fullMe, mockRest } from "./mock-data.mjs";
import { adminStreamNowRaw } from "./mock-admin.mjs";

const realFetch = globalThis.fetch;
let mode = "mock";
globalThis.fetch = async (input, init = {}) => {
  const url = typeof input === "string" ? input : input.url;
  // Late Night Radio asks the Pages worker whether the transmitter is on (a relative URL in the browser).
  if (url.startsWith("/radio/")) {
    if (mode !== "mock") throw new TypeError("fetch failed");
    return new Response(JSON.stringify({ on: true, uploads: true }), { headers: { "content-type": "application/json" } });
  }
  // The ONUS server stream's /now (Tape Deck status on the admin pages): demo answer in mock mode.
  // Other routes keep their old behavior.
  if (url.startsWith("https://radio.onus.social/") && / \/admin(\/|$|\?)/.test(current)) {
    if (mode !== "mock") throw new TypeError("fetch failed");
    return new Response(JSON.stringify(adminStreamNowRaw()), { headers: { "content-type": "application/json" } });
  }
  if (!url.includes("supabase.co")) return realFetch(input, init);
  if (mode !== "mock") throw new TypeError("fetch failed");
  const headers = new Headers(init.headers ?? (typeof input === "string" ? undefined : input.headers));
  const body = typeof init.body === "string" ? init.body : null;
  const res = mockRest((init.method ?? "GET").toUpperCase(), url, headers.get("accept") ?? "", ME, body);
  return new Response(res.body, { status: res.status, headers: res.headers });
};

const problems = [];
const origError = console.error;
const origWarn = console.warn;
let current = "";
// React Router's MemoryRouter uses useLayoutEffect; React warns about that on the server, which is harmless here.
const ignorable = (args) => /useLayoutEffect does nothing on the server/.test(String(args[0]));
console.error = (...args) => ignorable(args) || problems.push(`[${current}] console.error: ${args.map(String).join(" ").slice(0, 400)}`);
console.warn = (...args) => problems.push(`[${current}] console.warn: ${args.map(String).join(" ").slice(0, 400)}`);

const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: "custom", logLevel: "error" });
const entry = await vite.ssrLoadModule("/scripts/ssr-entry.tsx");

function renderOnce(element) {
  return new Promise((resolve, reject) => {
    let html = "";
    const sink = new Writable({
      write(chunk, _enc, cb) {
        html += chunk.toString();
        cb();
      },
    });
    sink.on("finish", () => resolve(html));
    const stream = entry.renderToPipeableStream(element, {
      onAllReady() {
        stream.pipe(sink);
      },
      onShellError: reject,
      onError(err) {
        problems.push(`[${current}] render error: ${err?.stack ?? err}`);
      },
    });
  });
}

function isEnabled(q) {
  const e = q.options.enabled;
  if (typeof e === "function") return e(q) !== false;
  return e !== false;
}

async function renderRoute(url, auth) {
  const client = entry.makeClient();
  const fetched = new Set();
  let html = "";
  for (let pass = 0; pass < 8; pass++) {
    html = await renderOnce(entry.app(url, client, auth));
    const pending = client
      .getQueryCache()
      .getAll()
      .filter((q) => !fetched.has(q.queryHash) && q.state.status === "pending" && isEnabled(q) && q.options.queryFn);
    if (process.env.DEBUGQ) origError(pass, client.getQueryCache().getAll().map((q) => `${q.queryHash} ${q.state.status} ${q.state.fetchStatus} ${isEnabled(q)} ${String(q.state.error).slice(0, 120)}`).join("\n"));
    if (!pending.length) break;
    await Promise.all(
      pending.map((q) => {
        fetched.add(q.queryHash);
        return q.fetch().catch(() => undefined);
      }),
    );
  }
  return html;
}

const text = (html) => html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");

const signedIn = entry.makeAuth({ id: ME.id, email: "demo@example.com" }, fullMe);
const signedOut = entry.makeAuth(null, null);
const APP_ROUTES = [
  ["listen", "/", "Up next"],
  ["radio", "/radio", "Up next"],
  ["player", "/player", "On the radio"],
  ["station", "/radio/station", "Send a song to the radio"],
  ["station-featured", "/radio/station?ch=featured", "One song a month, and you choose it"],
  ["explore", "/explore", "Flip the crate"],
  ["trending", "/explore?tab=trending", "How trending works"],
  ["genre", "/explore?tab=genres&genre=Pop", "Pop"],
  ["search", "/search?q=demo", "Songs"],
  ["library", "/library", "Demo playlist: late night"],
  ["liked", "/liked", "it can't be deleted"],
  ["played", "/played", "This list stays on this phone"],
  ["my-songs", "/my-songs", "Add a song"],
  ["community", "/community", "Also on the wall"],
  ["feed", "/feed", ""],
  ["you", "/you", "Notifications"],
];
/** Site pages that say something else inside the app: there a song's player opens at the bottom of the app. */
const IN_APP = { "song-detail-human-link": "Press play to load the SoundCloud player" };
const passes = [
  { name: "mock-in", mode: "mock", auth: signedIn, routes: MOCK_ROUTES },
  { name: "live-out", mode: "live", auth: signedOut, routes: LIVE_ROUTES },
  { name: "live-in", mode: "live", auth: signedIn, routes: LIVE_ROUTES },
  // The phone app's frame (src/app): its own screens, and a few of the site's pages inside it.
  { name: "app-in", mode: "mock", auth: signedIn, routes: APP_ROUTES, app: true },
  { name: "app-site", mode: "mock", auth: signedIn, routes: MOCK_ROUTES.filter(([slug, url]) => !["reset", "not-found"].includes(slug) && !url.startsWith("/admin") && !/^\/(\?|$)|^\/radio(\?|$)|^\/explore/.test(url)).map(([slug, url, expect]) => [slug, url, IN_APP[slug] ?? expect]), app: true },
  { name: "app-out", mode: "live", auth: signedOut, routes: APP_ROUTES, app: true },
];

let count = 0;
for (const pass of passes) {
  if (process.env.PASS && process.env.PASS !== pass.name) continue;
  mode = pass.mode;
  globalThis.__ONUS_APP_SHELL__ = pass.app === true;
  for (const [slug, url, expect] of pass.routes) {
    if (process.env.ONLY && !process.env.ONLY.split(",").includes(slug)) continue;
    current = `${pass.name} ${url}`;
    const before = problems.length;
    let html = "";
    try {
      html = await renderRoute(url, pass.auth);
    } catch (err) {
      problems.push(`[${current}] crashed: ${err?.stack ?? err}`);
    }
    const body = text(html);
    if (!html) problems.push(`[${current}] rendered nothing`);
    if (/[\u2013\u2014]/.test(body)) problems.push(`[${current}] contains an em or en dash`);
    if (html.includes('aria-busy="true"')) problems.push(`[${current}] still loading after data passes`);
    if (pass.mode === "mock") {
      if (expect && !body.includes(expect)) problems.push(`[${current}] expected text missing: ${expect}`);
      if (/Something went wrong|Can't reach ONUS|Can&#x27;t reach ONUS/.test(html)) problems.push(`[${current}] shows an error state with mock data`);
    } else if (pass.mode === "live" && /\/(explore|forum|requests|collabs)(\?|$)/.test(url) && !/reach ONUS|went wrong/.test(body)) {
      problems.push(`[${current}] expected a friendly error state with the network blocked`);
    }
    if (process.env.DUMP) origError(process.env.DUMP === "text" ? text(html) : html);
    count++;
    const mine = problems.slice(before);
    origError(`${mine.length ? "!!" : "ok"} ${pass.name.padEnd(8)} ${slug.padEnd(36)} ${(body.length / 1000).toFixed(1)}k chars${mine.length ? `\n   ${mine.join("\n   ")}` : ""}`);
  }
}

await vite.close();
console.error = origError;
console.warn = origWarn;
console.log(`\n${count} route renders, ${problems.length} problems.`);
process.exit(problems.length ? 1 : 0);
