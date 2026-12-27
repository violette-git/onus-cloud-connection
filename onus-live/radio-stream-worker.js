// onus-radio-stream Worker: serves the station's HLS files from R2 and a now-playing JSON.
// GET /hls/*  -> files from the bucket (playlists cached about 2 s, segments cached long)
// GET /now    -> now.json plus "fresh" (true when the station heartbeat is under 60 s old)
// Edge caching (Dec 19, 2026): on a custom domain (radio.onus.social) responses are kept in
// Cloudflare's cache, so every listener in a city shares one copy of each audio piece and R2 is
// read about once per file per data center. On workers.dev the cache API does nothing, so that
// address keeps working exactly as before.
const TYPES = {
  m3u8: ["application/vnd.apple.mpegurl", "public, max-age=1"], // 2 s segments: a playlist older than 1 s can miss one
  ts: ["video/mp2t", "public, max-age=31536000, immutable"],
  aac: ["audio/aac", "public, max-age=31536000, immutable"],
  m4s: ["audio/mp4", "public, max-age=31536000, immutable"],
  mp4: ["audio/mp4", "public, max-age=31536000, immutable"],
};
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Range, Content-Type",
  "Access-Control-Expose-Headers": "Content-Length, Content-Range, X-Edge-Cache",
};

async function readJson(env, key) {
  const obj = await env.BUCKET.get(key);
  if (!obj) return null;
  try { return await obj.json(); } catch { return null; }
}

// Whose stream listeners get (radio_settings.air_source): 'windows' = the deck on the PC, files where they always were;
// 'online' = the online deck, same file names under hls/online/ and online/; 'songs' = nobody's. Before that column
// exists it counts as 'windows', so this file can go up first and changes nothing.
const keyFor = (source, key) => source !== "online" ? key : key.startsWith("hls/") ? (key.startsWith("hls/online/") ? key : "hls/online/" + key.slice(4)) : "online/" + key;

// The ONUS admin switch (Supabase radio_settings.stream_enabled), read with ONUS's public
// publishable key and cached about 15 s per data center. Any failure counts as off.
const SUPABASE_URL = "https://lskrhgtxospgnjucjtdp.supabase.co";
const SUPABASE_KEY = "sb_publishable_lmoWel7GD5zgg_wYZwP_1Q_S_cPRvOJ";
async function adminSwitch(origin, ctx) {
  const key = new Request(origin + "/__admin", { method: "GET" });
  const hit = await caches.default.match(key);
  if (hit) { try { const h = await hit.json(); return { on: h.on === true, source: h.source || "windows" }; } catch {} }
  let on = false, source = "windows";
  try {
    const r = await fetch(SUPABASE_URL + "/rest/v1/radio_settings?select=*&id=eq.1",
      { headers: { apikey: SUPABASE_KEY, Accept: "application/json" } });
    if (r.ok) { const rows = await r.json(); on = !!(rows && rows[0] && rows[0].stream_enabled === true); source = (rows && rows[0] && rows[0].air_source) || "windows"; }
  } catch {}
  ctx.waitUntil(caches.default.put(key, new Response(JSON.stringify({ on, source }), {
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=15" } })));
  return { on, source };
}

function withHeader(resp, name, value) {
  const r = new Response(resp.body, resp);
  r.headers.set(name, value);
  return r;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (request.method !== "GET" && request.method !== "HEAD")
      return new Response("Method not allowed", { status: 405, headers: CORS });
    const cache = caches.default;

    if (url.pathname === "/now") {
      // now.json + heartbeat.json are read from R2 at most about once a second per data center.
      const { on: adminOn, source } = await adminSwitch(url.origin, ctx);
      const stateKey = new Request(url.origin + "/__state" + (source === "online" ? "-online" : ""), { method: "GET" });
      let state = null;
      const hit = await cache.match(stateKey);
      if (hit) { try { state = await hit.json(); } catch { state = null; } }
      if (!state) {
        state = { now: (await readJson(env, keyFor(source, "now.json"))) || {}, beat: await readJson(env, keyFor(source, "heartbeat.json")) };
        ctx.waitUntil(cache.put(stateKey, new Response(JSON.stringify(state), {
          headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=1" } })));
      }
      const beat = state.beat;
      const age = beat ? Date.now() - beat.updated_ms : null;
      const heartbeatFresh = age !== null && age < 60000;
      const deckOn = !!(beat && beat.on_stream === true);
      // "fresh" tells every player (web and Android, old builds too) to use the stream. It is true only
      // when the deck is on air, the Tape Deck's "send listeners" switch is on and the ONUS admin switch is on.
      const body = { ...state.now, heartbeat_ms: beat ? beat.updated_ms : null, heartbeat_age_ms: age,
        heartbeat_fresh: heartbeatFresh, deck_on_stream: deckOn, admin_stream_enabled: adminOn, air_source: source,
        fresh: heartbeatFresh && deckOn && adminOn && source !== "songs", server_now_ms: Date.now() };
      // now.json passes through whole, so "history" (items timed to the audio) and "segment_seconds" reach players as is
      return new Response(request.method === "HEAD" ? null : JSON.stringify(body), {
        headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "public, max-age=1" },
      });
    }

    if (url.pathname.startsWith("/hls/")) {
      const asked = decodeURIComponent(url.pathname.slice(1));
      if (asked.includes("..")) return new Response("Bad path", { status: 400, headers: CORS });
      const key = keyFor((await adminSwitch(url.origin, ctx)).source, asked);
      const ranged = request.headers.has("range");
      // Cache key ignores query strings and request headers, so all listeners share one entry.
      const cacheKey = new Request(url.origin + "/" + key, { method: "GET" });
      if (!ranged) {
        const hit = await cache.match(cacheKey);
        if (hit) {
          const r = withHeader(hit, "X-Edge-Cache", "HIT");
          return request.method === "HEAD" ? new Response(null, r) : r;
        }
      }
      const obj = await env.BUCKET.get(key, ranged ? { range: request.headers, onlyIf: request.headers } : { onlyIf: request.headers });
      if (!obj) return new Response("Not found", { status: 404, headers: { ...CORS, "Cache-Control": "no-store" } });
      const ext = key.split(".").pop().toLowerCase();
      const [ctype, cacheControl] = TYPES[ext] || ["application/octet-stream", "public, max-age=60"];
      const headers = new Headers(CORS);
      obj.writeHttpMetadata(headers);
      headers.set("Content-Type", ctype);
      headers.set("Cache-Control", cacheControl);
      headers.set("ETag", obj.httpEtag);
      if (!("body" in obj) || !obj.body) return new Response(null, { status: 304, headers });
      if (ranged && obj.range) {
        const off = obj.range.offset ?? 0;
        const len = obj.range.length ?? obj.size - off;
        headers.set("Content-Range", `bytes ${off}-${off + len - 1}/${obj.size}`);
        return new Response(request.method === "HEAD" ? null : obj.body, { status: 206, headers });
      }
      headers.set("X-Edge-Cache", "MISS");
      const resp = new Response(obj.body, { status: 200, headers });
      if (request.method === "GET") {
        ctx.waitUntil(cache.put(cacheKey, resp.clone()));
        return resp;
      }
      return new Response(null, { status: 200, headers });
    }

    if (url.pathname === "/") {
      return new Response("ONUS radio stream. Playlist: /hls/master.m3u8  Now playing: /now\n",
        { headers: { ...CORS, "Content-Type": "text/plain" } });
    }
    return new Response("Not found", { status: 404, headers: CORS });
  },
};
