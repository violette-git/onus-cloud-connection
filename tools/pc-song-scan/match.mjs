/**
 * Matches song file names on this PC to clips on the owner's Suno profiles.
 *
 * The normalizing rules are the ones the site's "Add song files" screen uses (src/lib/fileMatch.ts):
 * lower case, accents off, apostrophes dropped, every other mark, emoji and space removed, the audio
 * extension and a browser copy counter such as " (1)" left off. This file adds Windows copy names
 * (" - Copy", " - Copy (2)") and version tails (" v2", " (v2)", "_v3"), and, unlike the site, it picks
 * one clip when several share a title (the owner asked for that): the clip whose length is closest to
 * the file's, then the one with the most plays. Every such pick is written down (tie).
 *
 * No dependencies: test/match.test.mjs and import.mjs import it directly.
 */

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const AUDIO_EXT = /\.(mp3|m4a|wav|wave|flac|aif|aiff|aac|mp4|ogg|opus)$/i;
/** " (1)", "[2]" at the end (browser and Suno download counters). */
const COUNTER = /\s*[([]\s*\d{1,3}\s*[)\]]\s*$/;
/** " - Copy", " - Copy (2)" (Windows Explorer copies). */
const COPY = /\s+-\s+copy(\s*[([]\s*\d{1,3}\s*[)\]])?\s*$/i;
/** One trailing bracket group such as "(Remastered)" or "[v2]". */
const TRAILING_GROUP = /\s*[([][^()[\]]*[)\]]\s*$/;
/** A trailing version tail such as " v2", " - v3", "_ver2", " version 2". */
const VERSION = /[\s_-]+(v|ver|version)\s*\.?\s*\d{1,2}\s*$/i;

/** The file name without folders or its audio extension. */
export function baseName(fileName) {
  const name = String(fileName).split(/[\\/]/).pop() ?? String(fileName);
  return name.replace(AUDIO_EXT, "");
}

/** Same as normalizeTitle in src/lib/fileMatch.ts: "Don't Fake It!" and "dont_fake_it" both give "dontfakeit". */
export function normalizeTitle(s) {
  return String(s ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['\u2018\u2019\u02bc`]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

/** The name with copy counters and Windows "- Copy" tails taken off (repeatedly: "x (1) - Copy"). */
export function stripCopies(s) {
  let t = String(s).trim();
  for (let i = 0; i < 4; i++) {
    const next = t.replace(COUNTER, "").replace(COPY, "").trim();
    if (next === t || !next) break;
    t = next;
  }
  return t;
}

/** The title with one trailing bracket group or version tail left off, or null when it has none. */
export function withoutSuffix(s) {
  const t = String(s).trim();
  let rest = null;
  if (TRAILING_GROUP.test(t)) rest = t.replace(TRAILING_GROUP, "");
  else if (VERSION.test(t)) rest = t.replace(VERSION, "");
  return rest && rest.trim() ? rest.trim() : null;
}

/** The clip id of the first suno.com song link in a piece of text (a file's tags), or null. */
export function sunoIdIn(s) {
  const m = String(s).match(/suno\.com\/song\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
  return m ? m[1].toLowerCase() : null;
}

export function uuidsIn(s) {
  return (String(s).match(UUID_RE) ?? []).map((u) => u.toLowerCase());
}

/**
 * The clip index: clips from every profile, by normalized full title and by normalized short title
 * (title without its trailing group or version tail).
 * A clip: { id, title, handle, play_count, duration_ms, explicit, created_at }.
 */
export function buildIndex(clips) {
  const byId = new Map();
  const full = new Map();
  const short = new Map();
  const add = (m, k, c) => {
    if (!k) return;
    const list = m.get(k);
    if (list) list.push(c);
    else m.set(k, [c]);
  };
  for (const c of clips) {
    if (!c || !c.id || byId.has(c.id)) continue;
    byId.set(c.id, c);
    add(full, normalizeTitle(c.title), c);
    const s = withoutSuffix(c.title ?? "");
    if (s) add(short, normalizeTitle(s), c);
  }
  return { byId, full, short, size: byId.size };
}

/** How close a clip's length must be to the file's to count as "the same length". */
export function lengthSlackMs(ms) {
  return Math.max(2000, ms * 0.02);
}

/**
 * Picks one clip from several with the same title: those about as long as the file first, then the
 * most plays, then the newest. Returns { clip, tie } where tie is null for a single candidate.
 */
export function pickClip(candidates, durationMs) {
  const uniq = [...new Map(candidates.map((c) => [c.id, c])).values()];
  if (uniq.length === 1) return { clip: uniq[0], tie: null };
  let pool = uniq;
  let by = "plays";
  if (Number.isFinite(durationMs) && durationMs > 0) {
    const close = uniq.filter((c) => Number.isFinite(c.duration_ms) && Math.abs(c.duration_ms - durationMs) <= lengthSlackMs(durationMs));
    if (close.length >= 1 && close.length < uniq.length) {
      pool = close;
      by = close.length === 1 ? "length" : "length+plays";
    }
  }
  const sorted = [...pool].sort(
    (a, b) => (b.play_count ?? 0) - (a.play_count ?? 0) || String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")),
  );
  const clip = sorted[0];
  return {
    clip,
    tie: {
      candidates: uniq.length,
      chosen_by: by,
      others: uniq.filter((c) => c.id !== clip.id).slice(0, 5).map((c) => ({ id: c.id, handle: c.handle, plays: c.play_count ?? 0, duration_ms: c.duration_ms ?? null })),
    },
  };
}

/**
 * Matches one file. Returns { kind: "matched", clip, how, tie } or { kind: "none" }.
 * how: "suno-link" (the song's link is in the file's tags), "suno-id" (the clip id is in the file name), "title" (normalized name equals the title),
 * "title-suffix" (equal once a trailing "(Remastered)" style group or " v2" tail is left off one side).
 */
export function matchFile(fileName, durationMs, index, embeddedId = null) {
  const base = baseName(fileName);

  // 0. the Suno link inside the file itself, which stays right when a song was renamed
  const own = embeddedId ? index.byId.get(embeddedId) : null;
  if (own) return { kind: "matched", clip: own, how: "suno-link", tie: null };

  // 1. a Suno clip id in the name
  const ids = uuidsIn(base);
  for (const id of ids) {
    const c = index.byId.get(id);
    if (c) return { kind: "matched", clip: c, how: "suno-id", tie: null };
  }

  const named = ids.length ? base.replace(UUID_RE, " ").replace(/^[\s._-]+|[\s._-]+$/g, "") : base;
  const tries = [...new Set([named.trim(), stripCopies(named)].filter(Boolean))];

  // 2. exact normalized title
  for (const t of tries) {
    const hits = index.full.get(normalizeTitle(t));
    if (hits && hits.length) return { kind: "matched", how: "title", ...pickClip(hits, durationMs) };
  }

  // 3. one side without its trailing group or version tail
  for (const t of tries) {
    const hits = [];
    // the file equals a title without its group: "song" vs "song (Remastered)"
    hits.push(...(index.short.get(normalizeTitle(t)) ?? []));
    // the file without its group equals a full title: "song (radio edit)" vs "song"
    const fs = withoutSuffix(t);
    if (fs) hits.push(...(index.full.get(normalizeTitle(fs)) ?? []));
    if (hits.length) return { kind: "matched", how: "title-suffix", ...pickClip(hits, durationMs) };
  }

  return { kind: "none" };
}

/**
 * Matches many files: when two files fit the same clip, the first keeps it and the rest are "taken".
 * files: [{ name, duration_ms, suno_id? }]. claimed: clip ids already used (by an earlier run).
 */
export function matchAll(files, index, claimed = []) {
  const used = new Set(claimed);
  return files.map((f) => {
    const r = matchFile(f.name, f.duration_ms, index, f.suno_id);
    if (r.kind !== "matched") return r;
    if (used.has(r.clip.id)) return { kind: "taken", clip: r.clip, how: r.how };
    used.add(r.clip.id);
    return r;
  });
}

/** A short clip record from a Suno profile API clip. */
export function clipFromApi(c, handle) {
  const secs = Number(c?.metadata?.duration);
  return {
    id: String(c.id).toLowerCase(),
    title: typeof c.title === "string" ? c.title : "",
    handle: c.handle || handle,
    play_count: Number(c.play_count) || 0,
    duration_ms: Number.isFinite(secs) && secs > 0 ? Math.round(secs * 1000) : null,
    explicit: c.explicit === true,
    created_at: c.created_at ?? null,
  };
}

/** Clips that can be songs on ONUS: finished, public, not in the trash. */
export function usableClip(c) {
  return c && typeof c.id === "string" && /^[0-9a-f-]{36}$/i.test(c.id) && (c.status ?? "complete") === "complete" && c.is_trashed !== true;
}
