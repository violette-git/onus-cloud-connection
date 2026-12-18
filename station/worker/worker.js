// onus-radio-stream Worker: serves the station's HLS files from R2 and a now-playing JSON.
// GET /hls/*  -> files from the bucket (playlists cached about 2 s, segments cached long)
// GET /now    -> now.json plus "fresh" (true when the station heartbeat is under 60 s old)
const TYPES = {
  m3u8: ["application/vnd.apple.mpegurl", "public, max-age=2"],
  ts: ["video/mp2t", "public, max-age=31536000, immutable"],
  aac: ["audio/aac", "public, max-age=31536000, immutable"],
  m4s: ["audio/mp4", "public, max-age=31536000, immutable"],
  mp4: ["audio/mp4", "public, max-age=31536000, immutable"],
};
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  "Access-Control-Allow-Headers": "Range, Content-Type",
  "Access-Control-Expose-Headers": "Content-Length, Content-Range",
};

async function readJson(env, key) {
  const obj = await env.BUCKET.get(key);
  if (!obj) return null;
  try { return await obj.json(); } catch { return null; }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (request.method !== "GET" && request.method !== "HEAD")
      return new Response("Method not allowed", { status: 405, headers: CORS });

    if (url.pathname === "/now") {
      const now = (await readJson(env, "now.json")) || {};
      const beat = await readJson(env, "heartbeat.json");
      const age = beat ? Date.now() - beat.updated_ms : null;
      const body = { ...now, heartbeat_ms: beat ? beat.updated_ms : null, heartbeat_age_ms: age,
        fresh: age !== null && age < 60000, server_now_ms: Date.now() };
      return new Response(JSON.stringify(body), {
        headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }

    if (url.pathname.startsWith("/hls/")) {
      const key = decodeURIComponent(url.pathname.slice(1));
      if (key.includes("..")) return new Response("Bad path", { status: 400, headers: CORS });
      const obj = await env.BUCKET.get(key, { range: request.headers, onlyIf: request.headers });
      if (!obj) return new Response("Not found", { status: 404, headers: { ...CORS, "Cache-Control": "no-store" } });
      const ext = key.split(".").pop().toLowerCase();
      const [ctype, cache] = TYPES[ext] || ["application/octet-stream", "public, max-age=60"];
      const headers = new Headers(CORS);
      obj.writeHttpMetadata(headers);
      headers.set("Content-Type", ctype);
      headers.set("Cache-Control", cache);
      headers.set("ETag", obj.httpEtag);
      if (!("body" in obj) || !obj.body) return new Response(null, { status: 304, headers });
      let status = 200;
      if (obj.range && request.headers.has("range")) {
        const off = obj.range.offset ?? 0;
        const len = obj.range.length ?? obj.size - off;
        headers.set("Content-Range", `bytes ${off}-${off + len - 1}/${obj.size}`);
        status = 206;
      }
      return new Response(request.method === "HEAD" ? null : obj.body, { status, headers });
    }

    if (url.pathname === "/" ) {
      return new Response("ONUS radio stream. Playlist: /hls/master.m3u8  Now playing: /now\n",
        { headers: { ...CORS, "Content-Type": "text/plain" } });
    }
    return new Response("Not found", { status: 404, headers: CORS });
  },
};
