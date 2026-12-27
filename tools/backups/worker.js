/**
 * onus-backups: the nightly safety copy of ONUS. Runs on Cloudflare's own timer, once an hour.
 *
 * 1. Once a night (after 09:00 UTC, about 3 AM in Birmingham) it asks the database for a copy. The
 *    database locks the copy to the owner's public key before it hands it over, so this script and the
 *    storage only ever hold locked bytes. A night that fails is tried again every hour.
 * 2. It keeps a second copy of the song files and pictures. A file deleted from ONUS stays in the copy
 *    for the same number of days, then goes.
 * 3. It tells the database how it went. The admin Health page turns red when a night is missing.
 *
 * It has no web address. Settings: SOURCE and COPIES (storage), SUPABASE_URL, SUPABASE_KEY (the public
 * site key), BACKUP_SECRET (made inside Cloudflare; the database only knows its SHA-256).
 */
const HOUR = 3600e3;
const DAY = 24 * HOUR;
const COPY_HOUR_UTC = 9;
const KEEP_AT_LEAST = 7; // Old copies are never cleared below this many, even if new ones stop.
const FREE_SPACE = 9.5e9; // Cloudflare's free storage is 10 GB for the whole account.
const OTHER_BUCKETS = 0.2e9; // Room left for the other buckets.
const MAX_FILES = 150; // Per run, so one run stays inside the free plan's limits.
const MAX_BYTES = 600e6;
const MAX_COPY_BYTES = 25e6; // The script's memory is 128 MB, and the text form takes four times this.

export default {
  async scheduled(event, env) {
    await run(env, event.scheduledTime);
  },
};

export async function run(env, now) {
  let plan;
  try {
    plan = await rpc(env, "backup_plan", {});
  } catch (e) {
    console.log("plan failed", String(e)); // Nothing to report to: the admin page notices the silence.
    return "no plan";
  }
  const keepMs = plan.keep_days * DAY;
  let failed = false;
  // Until the owner has made a key there is nothing to lock a copy with, so only the files are copied.
  // PAUSE_DATABASE=yes holds the database copies back while the key is being changed or tested.
  if (plan.ready && env.PAUSE_DATABASE !== "yes" && due(plan.last_copy_at, now)) {
    try {
      const copy = await copyDatabase(env, now, keepMs);
      await report(env, true, { ...copy, not_covered: plan.not_covered });
      return "database";
    } catch (e) {
      // Tried again next hour. The files still get their turn below.
      await report(env, false, { error: clean(e), step: "database" });
      failed = true;
    }
  }
  try {
    const files = await copyFiles(env, now, keepMs);
    if (files) await report(env, true, { files });
    return failed ? "database failed" : files ? "files" : "rest";
  } catch (e) {
    await report(env, false, { error: clean(e), step: "files" });
    return "files failed";
  }
}

/** Has tonight's copy been made yet? */
export function due(last, now) {
  const today = new Date(now).setUTCHours(COPY_HOUR_UTC, 0, 0, 0);
  const start = now >= today ? today : today - DAY;
  return !last || new Date(last).getTime() < start;
}

async function copyDatabase(env, now, keepMs) {
  // The data service sends the locked bytes as text: "\\x" and two characters for each byte.
  const text = await rpc(env, "backup_copy", {});
  if (typeof text !== "string" || !text.startsWith("\\x")) throw new Error("The database did not send a locked copy");
  if (text.length > 2 * MAX_COPY_BYTES) throw new Error("The copy is getting too big for this timer");
  const bytes = Uint8Array.fromHex(text.slice(2));
  // An OpenPGP message starts with a "locked for this key" packet. Anything else is not stored.
  const first = bytes[0];
  if (bytes.byteLength < 1000 || ![0x84, 0x85, 0xc1].includes(first)) throw new Error("The database did not send a locked copy");
  const key = `db/onus-${new Date(now).toISOString().slice(0, 16).replace(":", "")}Z.sql.pgp`;
  await env.COPIES.put(key, bytes, { httpMetadata: { contentType: "application/pgp-encrypted" } });
  const saved = await env.COPIES.head(key);
  if (!saved || saved.size !== bytes.byteLength) throw new Error("The copy was not stored whole");

  const copies = (await list(env.COPIES, "db/")).sort((a, b) => b.uploaded - a.uploaded);
  const old = copies.filter((o, i) => i >= KEEP_AT_LEAST && now - o.uploaded.getTime() > keepMs).map((o) => o.key);
  if (old.length) await env.COPIES.delete(old);
  return { copy: key, bytes: saved.size, copies: copies.length - old.length, cleared: old.length };
}

async function copyFiles(env, now, keepMs) {
  const stored = await env.COPIES.get("state.json");
  const state = stored ? await stored.json() : { gone: {}, checked: 0, waiting: 1 };
  // Caught up: look every 6 hours. Still catching up: every hour.
  if (!state.waiting && now - state.checked < 5.5 * HOUR) return null;

  const source = await list(env.SOURCE, "");
  const copies = await list(env.COPIES, "files/");
  const have = new Map(copies.map((o) => [o.key, o.size]));
  const want = new Map(source.map((o) => [`files/${o.key}~${o.etag}`, o]));
  let used = sum(source) + sum(copies) + OTHER_BUCKETS;
  let files = 0;
  let bytes = 0;
  let waiting = 0;
  let full = false;
  for (const [key, o] of want) {
    if (have.get(key) === o.size) continue;
    if (used + o.size > FREE_SPACE) {
      full = true;
      waiting++;
      continue;
    }
    if (files >= MAX_FILES || bytes + o.size > MAX_BYTES) {
      waiting++;
      continue;
    }
    const body = await env.SOURCE.get(o.key, { onlyIf: { etagMatches: o.etag } });
    if (!body || !body.body) continue; // Changed or deleted in the last second: next time.
    await env.COPIES.put(key, body.body, { httpMetadata: body.httpMetadata, customMetadata: body.customMetadata });
    files++;
    bytes += o.size;
    used += o.size;
  }

  // Deleted or replaced on ONUS: keep for keep_days, then clear.
  const gone = {};
  const drop = [];
  for (const o of copies) {
    if (want.has(o.key)) continue;
    const since = state.gone[o.key] ?? now;
    if (now - since > keepMs && drop.length < 900) drop.push(o.key);
    else gone[o.key] = since;
  }
  if (drop.length) await env.COPIES.delete(drop);
  await env.COPIES.put("state.json", JSON.stringify({ gone, checked: now, waiting: full ? 0 : waiting }));
  return { total: source.length, saved: source.length - waiting, waiting, full, bytes: sum(source), kept_deleted: Object.keys(gone).length, cleared: drop.length };
}

async function list(bucket, prefix) {
  const out = [];
  let cursor;
  do {
    const page = await bucket.list({ prefix, cursor, limit: 1000 });
    out.push(...page.objects);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return out;
}

const sum = (objects) => objects.reduce((n, o) => n + o.size, 0);

async function call(env, fn, args) {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: env.SUPABASE_KEY, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ p_secret: env.BACKUP_SECRET, ...args }),
  });
  if (!res.ok) throw new Error(`${fn}: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res;
}
const rpc = async (env, fn, args) => (await call(env, fn, args)).json();

async function report(env, ok, detail) {
  try {
    await call(env, "backup_report", { p_ok: ok, p_detail: detail });
  } catch (e) {
    console.log("report failed", String(e));
  }
}
const clean = (e) => String(e?.message ?? e).slice(0, 300);
