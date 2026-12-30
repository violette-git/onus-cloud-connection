// What a visitor may ask for. No Cloudflare parts in here, so the tests run it as it is.
const enc = new TextEncoder(), hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export class Say extends Error { constructor(code, text) { super(text); this.code = code; } }
async function same(a, b) { const [x, y] = await Promise.all([a, b].map((s) => crypto.subtle.digest('SHA-256', enc.encode(String(s || ''))))); const p = new Uint8Array(x), q = new Uint8Array(y); let d = 0; for (let i = 0; i < 32; i++) d |= p[i] ^ q[i]; return d === 0; }
async function sign(token, text) { const k = await crypto.subtle.importKey('raw', enc.encode(token), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); return hex(await crypto.subtle.sign('HMAC', k, enc.encode(text))); }

/** Where the station's files live. The hls part is under hls/online/, which the stream worker already hands out; the rest is not public. */
export function placeFor(key) {
  if (/^hls\/(master\.m3u8|hi\/(index\.m3u8|seg_[0-9a-z]+-\d+\.ts))$/.test(key)) return 'hls/online/' + key.slice(4);
  if (/^(now|heartbeat)\.json$/.test(key)) return 'online/' + key;
  if (/^recordings\/[\w-]{1,120}\/(\d{5}\.mp3|show\.json)$/.test(key)) return 'online/' + key;
  return null;
}
/** Ask ONUS as the person themselves. ONUS decides, this worker only passes it on. */
export async function rpc(env, auth, name, body) {
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth || '')) throw new Say(401, 'Sign in first.');
  let r; try { r = await (env.fetch || fetch)(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`, { method: 'POST', headers: { apikey: env.SUPABASE_KEY, authorization: auth, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) }); } catch { throw new Say(503, 'ONUS does not answer. Try again in a moment.'); }
  const a = await r.json().catch(() => null); if (r.ok) return a;
  if (r.status === 401) throw new Say(401, 'Your sign-in ran out. Sign in again.'); if (r.status >= 500) throw new Say(503, 'ONUS does not answer. Try again in a moment.');
  throw new Say(a?.code === '42501' ? 403 : 409, a?.code === 'P0001' || a?.code === '42501' ? a.message : 'That did not work.');
}
const forStation = (s, user) => ({ id: s.id, guest: s.guest_name, user, title: s.title, start_at: s.start_ms, minutes: s.minutes, openMin: s.open_min, autoStart: s.auto_start });

export async function handle(req, env, station) {
  const url = new URL(req.url), p = url.pathname, origin = req.headers.get('origin'), allowed = env.ORIGINS.split(',').map((s) => s.trim());
  const cors = origin && allowed.includes(origin) ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, DELETE', 'access-control-max-age': '600', vary: 'origin' } : {};
  const json = (code, o) => new Response(JSON.stringify(o), { status: code, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' } });
  try {
    if (p.startsWith('/internal/')) { // the station's own files
      if (!env.STATION_TOKEN || env.STATION_TOKEN.length < 32 || !(await same(req.headers.get('authorization'), 'Bearer ' + env.STATION_TOKEN))) throw new Say(401, 'Not allowed.');
      const to = placeFor(p.slice(10)); if (!to) throw new Say(400, 'Not a file this station makes.');
      if (req.method === 'PUT') { await env.BUCKET.put(to, await req.arrayBuffer(), { httpMetadata: { contentType: req.headers.get('content-type') || undefined, cacheControl: req.headers.get('cache-control') || undefined } }); return json(200, { ok: true }); }
      if (req.method === 'DELETE') { await env.BUCKET.delete(to); return json(200, { ok: true }); } throw new Say(405, 'No.');
    }
    if (p === '/ws') { if (req.headers.get('upgrade') !== 'websocket') throw new Say(426, 'This door is for the deck.'); if (!allowed.includes(origin)) throw new Say(403, 'Not from this page.'); return await station.fetch(req); }
    if (p.startsWith('/recording/')) return await recording(req, env, url);
    if (origin && !allowed.includes(origin)) throw new Say(403, 'Not from this page.');
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const auth = req.headers.get('authorization');
    if (p === '/pass' && req.method === 'POST') { // who are you, and may you come in right now? Answers with a key that works once, for a minute
      const b = await req.json().catch(() => ({})), pass = await rpc(env, auth, 'live_pass', b.role === 'owner' ? { p_role: 'owner' } : { p_role: 'guest', p_show: String(b.show || '') });
      const shows = pass.role === 'owner' ? pass.shows : [pass.show];
      return json(200, await station.pass({ role: pass.role, user: pass.user, show: pass.role === 'guest' ? pass.show.id : null, shows: shows.map((s) => forStation(s, s.guest_id)) }));
    }
    if (p === '/feed' && req.method === 'POST') { // the guest's own streaming app: an address and a key for this show only
      const b = await req.json().catch(() => ({})), pass = await rpc(env, auth, 'live_pass', { p_role: 'guest', p_show: String(b.show || '') });
      return json(200, await station.feed({ show: pass.show.id, on: b.on !== false, shows: [forStation(pass.show, pass.show.guest_id)] }));
    }
    if (p === '/withdraw' && req.method === 'POST') { const b = await req.json().catch(() => ({})); await rpc(env, auth, 'live_pass', { p_role: 'owner' }); return json(200, await station.withdraw(String(b.show || ''))); }
    if (p === '/machine' && req.method === 'GET') { await rpc(env, auth, 'live_pass', { p_role: 'owner' }); return json(200, await station.machine()); }
    if (p === '/recordings' && req.method === 'GET') { await rpc(env, auth, 'live_pass', { p_role: 'owner' }); return json(200, { recordings: await recordings(env, url.origin) }); }
    if (p.startsWith('/recordings/') && req.method === 'DELETE') { await rpc(env, auth, 'live_pass', { p_role: 'owner' }); const at = folder(p.slice(12)); for (;;) { const l = await env.BUCKET.list({ prefix: at }); if (l.objects.length) await env.BUCKET.delete(l.objects.map((o) => o.key)); if (!l.truncated) break; } return json(200, { ok: true }); }
    throw new Say(404, 'Nothing here.');
  } catch (e) { if (!(e instanceof Say) && !e.code) console.error(e.stack || e.message); return json(Number.isInteger(e.code) ? e.code : 500, { error: Number.isInteger(e.code) ? e.message : 'Something broke. Try again.' }); }
}

function folder(id) { if (!/^[\w-]{1,120}$/.test(id)) throw new Say(400, 'Which recording?'); return `online/recordings/${id}/`; }
async function pieces(env, id) { const out = []; let cursor; do { const l = await env.BUCKET.list({ prefix: folder(id), cursor }); out.push(...l.objects.filter((o) => o.key.endsWith('.mp3')).map((o) => ({ key: o.key, size: o.size }))); cursor = l.truncated ? l.cursor : null; } while (cursor); return out.sort((a, b) => (a.key < b.key ? -1 : 1)); }
async function recordings(env, home) {
  const ids = []; let cursor; do { const l = await env.BUCKET.list({ prefix: 'online/recordings/', delimiter: '/', cursor }); ids.push(...l.delimitedPrefixes.map((k) => k.slice(18, -1))); cursor = l.truncated ? l.cursor : null; } while (cursor);
  const till = Date.now() + 12 * 3600000;
  return Promise.all(ids.sort().reverse().slice(0, 100).map(async (id) => { const o = await env.BUCKET.get(folder(id) + 'show.json'), about = o ? await o.json().catch(() => ({})) : {}; return { id, ...about, link: `${home}/recording/${id}.mp3?till=${till}&s=${await sign(env.STATION_TOKEN, id + till)}` }; }));
}
/** The pieces, joined, for the player and for saving. The link is made for the owner and stops working after 12 hours. */
async function recording(req, env, url) {
  const id = url.pathname.slice(11).replace(/\.mp3$/, ''), till = url.searchParams.get('till'); folder(id);
  if (!(Number(till) > Date.now()) || !(await same(url.searchParams.get('s'), await sign(env.STATION_TOKEN, id + till)))) throw new Say(403, 'This link has run out. Open the recording from the deck again.');
  const all = await pieces(env, id), size = all.reduce((n, o) => n + o.size, 0); if (!size) throw new Say(404, 'That recording is gone.');
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || ''); let from = 0, to = size - 1;
  if (m && (m[1] || m[2])) { if (m[1]) { from = Number(m[1]); if (m[2]) to = Math.min(to, Number(m[2])); } else from = Math.max(0, size - Number(m[2])); if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } }); }
  const headers = { 'content-type': 'audio/mpeg', 'accept-ranges': 'bytes', 'content-length': String(to - from + 1), 'cache-control': 'private, no-store', ...(m ? { 'content-range': `bytes ${from}-${to}/${size}` } : {}), ...(url.searchParams.has('save') ? { 'content-disposition': `attachment; filename="${id}.mp3"` } : {}) };
  if (req.method === 'HEAD') return new Response(null, { status: m ? 206 : 200, headers });
  const { readable, writable } = globalThis.FixedLengthStream ? new FixedLengthStream(to - from + 1) : new TransformStream();
  const run = (async () => { let at = 0; try { for (const o of all) { const a = Math.max(from, at), b = Math.min(to, at + o.size - 1); if (a <= b) { const g = await env.BUCKET.get(o.key, { range: { offset: a - at, length: b - a + 1 } }); if (!g) throw new Error('a piece is gone'); await g.body.pipeTo(writable, { preventClose: true }); } at += o.size; if (at > to) break; } await writable.close(); } catch (e) { await writable.abort(e).catch(() => {}); } })();
  env.waitUntil?.(run); return new Response(readable, { status: m ? 206 : 200, headers });
}
