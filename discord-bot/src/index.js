/**
 * ONUS Discord bot: one Cloudflare Worker that answers Discord slash commands over HTTP.
 *
 * It never reads messages and has no gateway connection. Discord sends each slash command to this
 * Worker (the Interactions Endpoint URL), signed with Ed25519; the Worker checks the signature with
 * DISCORD_PUBLIC_KEY, answers PING, and answers these commands with public ONUS data:
 *
 *   /onus lookingfor [role] [genre]   latest open collab posts
 *   /onus find [role] [genre]         a link to the artist search on onus.social/find
 *   /onus radio                       what is on each ONUS Radio channel now
 *   /onus song <title>                songs whose title matches
 *
 * Data comes from ONUS's public REST API with the publishable key (row level security applies).
 * Commands that read data answer "thinking" at once and fill in the answer within a few seconds,
 * so Discord's 3 second limit is never missed. Mentions are switched off in every answer.
 */

export const ROLES = ["Vocals", "Lyrics", "Beat/arrangement", "Cover art", "Video", "Mixing/mastering", "Feature verse", "Other"];
const BRAND = 0x8b5cf6;

/* ------------------------------------------------------------------ signature */

export function hexToBytes(hex) {
  if (typeof hex !== "string" || hex.length % 2 !== 0 || !/^[0-9a-f]*$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/** True when Discord signed timestamp + body with the app's key. */
export async function verifyDiscord(publicKeyHex, signatureHex, timestamp, body) {
  const key = hexToBytes(publicKeyHex);
  const sig = hexToBytes(signatureHex);
  if (!key || key.length !== 32 || !sig || sig.length !== 64 || !timestamp) return false;
  try {
    const k = await crypto.subtle.importKey("raw", key, { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "Ed25519" }, k, sig, new TextEncoder().encode(timestamp + body));
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ helpers */

/** Plain text safe in an embed: no markdown tricks, no mass mentions, short. */
export function safe(text, max = 100) {
  return String(text ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[\\*_`~|>#[\]()]/g, (c) => `\\${c}`)
    .replace(/@(everyone|here)/gi, "@\u200b$1")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** Letters, digits, spaces and a few marks only: safe inside a PostgREST filter. */
export function cleanQuery(text, max = 60) {
  return String(text ?? "")
    .replace(/[^\p{L}\p{N} '&-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function options(data) {
  const sub = (data?.options ?? [])[0];
  const out = { sub: sub?.name ?? null };
  for (const o of sub?.options ?? []) out[o.name] = typeof o.value === "string" ? o.value : String(o.value ?? "");
  return out;
}

const site = (env) => (env.ONUS_SITE || "https://onus.social").replace(/\/+$/, "");

async function rest(env, path, init = {}) {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, accept: "application/json", "content-type": "application/json", ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`ONUS answered ${res.status}`);
  return res.json();
}

const message = (content, embeds = []) => ({ content, embeds, allowed_mentions: { parse: [] } });

/* ------------------------------------------------------------------ commands */

export function findLink(env, role, genre) {
  const u = new URL(`${site(env)}/find`);
  if (role) u.searchParams.set("role", cleanQuery(role, 40));
  if (genre) u.searchParams.set("genre", cleanQuery(genre, 40));
  return u.toString();
}

export function findReply(env, opts) {
  const link = findLink(env, opts.role, opts.genre);
  const what = [opts.role && `role: ${safe(opts.role, 40)}`, opts.genre && `genre: ${safe(opts.genre, 40)}`].filter(Boolean).join(", ");
  return message("", [{ title: "Find artists on ONUS", url: link, description: `${what ? `Search with ${what}. ` : ""}Open the artist search on ONUS.`, color: BRAND }]);
}

export async function lookingForReply(env, opts) {
  const rows = await rest(env, "collab_posts?status=eq.open&select=id,title,looking_for,genres,created_at&order=created_at.desc&limit=40");
  const role = (opts.role ?? "").toLowerCase();
  const genre = (opts.genre ?? "").toLowerCase();
  const hits = (Array.isArray(rows) ? rows : [])
    .filter((p) => !role || (p.looking_for ?? []).some((r) => String(r).toLowerCase() === role))
    .filter((p) => !genre || (p.genres ?? []).some((g) => String(g).toLowerCase().includes(genre)))
    .slice(0, 5);
  const boardUrl = `${site(env)}/collabs`;
  if (!hits.length) return message("", [{ title: "No open collab posts match", url: boardUrl, description: "Try another role or genre, or open the collab board on ONUS.", color: BRAND }]);
  return message("", [
    {
      title: "Open collabs on ONUS",
      url: boardUrl,
      color: BRAND,
      fields: hits.map((p) => ({
        name: safe(p.title, 80) || "Untitled",
        value: `${(p.looking_for ?? []).length ? `Looking for ${safe((p.looking_for ?? []).join(", "), 120)}. ` : ""}[Open the post](${site(env)}/collabs/${encodeURIComponent(p.id)})`,
      })),
    },
  ]);
}

/** The song on air now (or next) from radio_channel_now()'s answer. */
export function onAirNow(now) {
  const t = Number(now?.server_now_ms ?? Date.now());
  const songs = (Array.isArray(now?.items) ? now.items : []).filter((i) => i?.kind === "song" && i.ends_ms > t);
  const cur = songs[0];
  if (!cur) return null;
  return { title: cur.track?.title ?? "A song", handle: cur.track?.handle ?? null, playing: cur.starts_ms <= t };
}

export async function radioReply(env) {
  let channels = [{ id: "onus", name: "ONUS Radio" }];
  try {
    const lineup = await rest(env, "rpc/radio_lineup", { method: "POST", body: "{}" });
    if (Array.isArray(lineup?.channels) && lineup.channels.length) channels = lineup.channels.filter((c) => c && typeof c.id === "string").slice(0, 4);
  } catch {
    /* one station */
  }
  const lines = await Promise.all(
    channels.map(async (c) => {
      try {
        const now = await rest(env, "rpc/radio_channel_now", { method: "POST", body: JSON.stringify({ p_channel: c.id }) });
        const on = onAirNow(now);
        const show = now?.block?.name ? ` (${safe(now.block.name, 40)})` : "";
        const what = on ? `${on.playing ? "Now" : "Up next"}: ${safe(on.title, 80)}${on.handle ? ` by @${safe(on.handle, 40)}` : ""}` : "Nothing on air right now";
        return { name: `${safe(c.name ?? c.id, 40)}${show}`, value: `${what}. [Listen](${site(env)}/radio?ch=${encodeURIComponent(c.id)})` };
      } catch {
        return { name: safe(c.name ?? c.id, 40), value: `[Listen](${site(env)}/radio?ch=${encodeURIComponent(c.id)})` };
      }
    }),
  );
  return message("", [{ title: "On ONUS Radio now", url: `${site(env)}/radio`, color: BRAND, fields: lines }]);
}

export async function songReply(env, opts) {
  const q = cleanQuery(opts.title);
  if (q.length < 2) return message("Type at least two letters of the song title.");
  const filter = encodeURIComponent(`*${q}*`);
  const rows = await rest(env, `songs?title=ilike.${filter}&select=id,title,owner:profiles!songs_owner_id_fkey(handle)&order=created_at.desc&limit=5`);
  const hits = Array.isArray(rows) ? rows : [];
  if (!hits.length) return message("", [{ title: "No songs found", description: `No ONUS song title matches "${safe(q, 60)}".`, color: BRAND }]);
  return message("", [
    {
      title: `Songs matching "${safe(q, 60)}"`,
      color: BRAND,
      description: hits
        .map((s) => `[${safe(s.title, 80) || "Untitled"}](${site(env)}/songs/${encodeURIComponent(s.id)})${s.owner?.handle ? ` by @${safe(s.owner.handle, 40)}` : ""}`)
        .join("\n"),
    },
  ]);
}

/** Which answer a command gets. Returns { now } for an instant answer or { later } for one that reads data. */
export function route(interaction, env) {
  const data = interaction?.data;
  if (data?.name !== "onus") return { now: message("I do not know that command.") };
  const opts = options(data);
  switch (opts.sub) {
    case "find":
      return { now: findReply(env, opts) };
    case "lookingfor":
      return { later: () => lookingForReply(env, opts) };
    case "radio":
      return { later: () => radioReply(env) };
    case "song":
      return { later: () => songReply(env, opts) };
    default:
      return { now: message("Try /onus lookingfor, /onus find, /onus radio or /onus song.") };
  }
}

/* ------------------------------------------------------------------ the worker */

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

async function followUp(interaction, build) {
  let body;
  try {
    body = await build();
  } catch {
    body = message("ONUS did not answer just now. Try again in a minute.");
  }
  await fetch(`https://discord.com/api/v10/webhooks/${interaction.application_id}/${interaction.token}/messages/@original`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => undefined);
}

export async function handle(request, env, ctx) {
  if (request.method !== "POST") return new Response("ONUS Discord bot. Add it to a server from the ONUS guide.", { status: 200 });
  const body = await request.text();
  const ok = await verifyDiscord(env.DISCORD_PUBLIC_KEY, request.headers.get("x-signature-ed25519") ?? "", request.headers.get("x-signature-timestamp") ?? "", body);
  if (!ok) return new Response("Bad request signature.", { status: 401 });
  let interaction;
  try {
    interaction = JSON.parse(body);
  } catch {
    return new Response("Bad request.", { status: 400 });
  }
  if (interaction.type === 1) return json({ type: 1 }); // PING
  if (interaction.type !== 2) return json({ type: 4, data: message("This bot only answers slash commands.") });
  const r = route(interaction, env);
  if (r.now) return json({ type: 4, data: r.now });
  ctx.waitUntil(followUp(interaction, r.later));
  return json({ type: 5 }); // "thinking", then the answer replaces it
}

export default {
  fetch: (request, env, ctx) => handle(request, env, ctx),
};
