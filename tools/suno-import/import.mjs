#!/usr/bin/env node
/**
 * ONUS song import (owner-only tool, runs on his PC, not part of the website).
 *
 *   node import.mjs "<folder>" [--dry-run] [--limit N] [--only funkfuture|xperimentalist]
 *                              [--refresh-suno] [--manifest-all] [--plan plans/<name>.json]
 *
 * With --plan the songs come from a list made ahead of time (which songs want a file, which already
 * have one, which wait for him), so Suno is not read at all, songs that have audio are not uploaded
 * again, a file whose length is wrong for its song is left out, and a dropped connection is waited out.
 *
 * 1. Finds every mp3, m4a, wav, flac and aiff file under <folder> (sub folders too) and measures it.
 * 2. Reads the clip lists of his two public Suno profiles (cached for 12 hours in .state/suno/).
 * 3. Matches each file name to a clip title (match.mjs). Ties: closest length, then most plays.
 * 4. For each matched file: makes the stored file and the smaller car copy (ffmpeg), the same kinds
 *    the site stores (mp3 or m4a up to 20 MB, wav up to 64 MB with a car copy, car copy MP3 up to
 *    20 MB); songs too long for that get an MP3 sized to fit (and, past about 29 minutes, the wider
 *    import-only limit of 64 MB). Uploads both to R2 (bucket onus-radio, keys radio/<32 hex>.<ext>)
 *    with wrangler, and writes one manifest entry.
 * 5. Uploads the manifest to R2 as imports/<time>.json. The database applies it with
 *    select public.admin_import_manifest(<manifest json>) (service role only), which adds each
 *    file to the right ONUS account's song (made from the Suno link when it is not on ONUS yet).
 *
 * Resumable: files already uploaded are in .state/done.json and are not uploaded again.
 * --dry-run reads and matches only: nothing is converted or uploaded.
 */
import { execFile, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { copyFile, mkdir, open, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { baseName, buildIndex, clipFromApi, lengthSlackMs, matchAll, normalizeTitle, stripCopies, sunoIdIn, usableClip } from "./match.mjs";

const run = promisify(execFile);
const HERE = dirname(fileURLToPath(import.meta.url));
/** Where caches, the done list and local manifest copies live (tests point these elsewhere). */
const STATE = process.env.SUNO_IMPORT_STATE ? resolve(process.env.SUNO_IMPORT_STATE) : join(HERE, ".state");
/** Where unmatched.txt, skipped.txt and dry-run.json are written. */
const OUT = process.env.SUNO_IMPORT_OUT ? resolve(process.env.SUNO_IMPORT_OUT) : HERE;

/* ------------------------------------------------------------------ settings */

export const BUCKET = "onus-radio";
export const CF_ACCOUNT = "46dc8e0b61a6e20a01f9752662fa9b1f";
/** His Suno profiles and the ONUS accounts their songs go to. */
export const PROFILES = [
  { handle: "funkfuture", account_id: "9c592475-f8f6-448c-9a17-eafe7a322f90" },
  { handle: "xperimentalist", account_id: "e7bd7daf-3ca9-4448-994e-96b903674b58" },
];
const SUNO_API = "https://studio-api.prod.suno.com/api/profiles/";
const SUNO_CACHE_HOURS = 12;
const SUNO_PAGE_DELAY_MS = 700;

export const MIN_MS = 30_000;
export const MAX_MS = 4 * 60 * 60 * 1000;
export const MB20 = 20 * 1024 * 1024;
export const MB64 = 64 * 1024 * 1024;
/** Aim a little under a size limit: MP3 frames and tags add a few percent. */
const FIT = 0.95;
const LAME_KBPS = [320, 256, 224, 192, 160, 128, 112, 96, 80, 64, 56, 48];
const MAIN_MIN_KBPS = 96;
const MAIN_MAX_KBPS = 320;
/** Long songs on the wider import limit: good enough quality without filling 64 MB. */
const WIDE_MAX_KBPS = 160;
const CAR_KBPS = 128;
const CAR_MIN_KBPS = 48;
/** The site uses an MP3 at or under 160 kbps (plus room for tags) as its own car copy. */
const CAR_REUSE_MAX_KBPS = 165;
const AUDIO_CACHE = "public, max-age=31536000, immutable";
/** With --plan: how long to wait before each new try when an upload fails (a dropped connection). */
const PATIENT_WAITS_S = [5, 15, 30, 60, 120, 300, 300, 300, 600, 600];
/** With --plan: a manifest is written after this many songs. */
const GROUP = 8;
/** One upload may take this long (64 MB on a very slow line) before it counts as stuck. */
const UPLOAD_TIMEOUT_MS = 30 * 60 * 1000;
/** Suno writes the song's link near the start of its MP3s; other files may keep it near the end. */
const TAG_BYTES = 512 * 1024;
const EXTS = new Set([".mp3", ".m4a", ".wav", ".wave", ".flac", ".aif", ".aiff"]);
const TYPES = { mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav" };

/* ------------------------------------------------------------------ small helpers */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hex32 = () => randomBytes(16).toString("hex");
const log = (...a) => console.log(...a);

async function readJson(path, fallback) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    return fallback;
  }
}
async function writeJson(path, value) {
  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.tmp`;
  await writeFile(tmp, JSON.stringify(value, null, 2));
  await rename(tmp, path);
}

/** Highest LAME bitrate at or under max whose file of `secs` seconds fits `capBytes`, or null under min. */
export function fitKbps(capBytes, secs, max, min) {
  const k = (capBytes * FIT * 8) / secs / 1000;
  const pick = LAME_KBPS.find((b) => b <= Math.min(k, max));
  return pick !== undefined && pick >= min ? pick : null;
}

/* ------------------------------------------------------------------ ffmpeg / ffprobe */

async function binaries() {
  const ffmpeg = (await import("ffmpeg-static")).default;
  const ffprobe = (await import("ffprobe-static")).default.path;
  if (!ffmpeg || !existsSync(ffmpeg)) throw new Error("ffmpeg is missing. Run npm ci in tools/suno-import first.");
  if (!ffprobe || !existsSync(ffprobe)) throw new Error("ffprobe is missing. Run npm ci in tools/suno-import first.");
  return { ffmpeg, ffprobe };
}

/** Length and codec of one file, or null when it can't be read as audio. */
export async function probe(ffprobe, file) {
  try {
    const { stdout } = await run(ffprobe, ["-v", "error", "-show_entries", "format=duration,format_name:stream=codec_type,codec_name", "-of", "json", file], {
      maxBuffer: 4 * 1024 * 1024,
      windowsHide: true,
    });
    const j = JSON.parse(stdout);
    const audio = (j.streams ?? []).find((s) => s.codec_type === "audio");
    const secs = Number(j.format?.duration);
    if (!audio || !Number.isFinite(secs) || secs <= 0) return null;
    return { duration_ms: Math.round(secs * 1000), format: String(j.format?.format_name ?? ""), codec: String(audio.codec_name ?? "") };
  } catch {
    return null;
  }
}

/** The Suno clip id written inside the file itself (Suno's own downloads carry the song's link), or null. */
export async function embeddedSunoId(file, bytes) {
  let fh;
  try {
    fh = await open(file, "r");
    const spots = bytes > TAG_BYTES ? [0, bytes - TAG_BYTES] : [0];
    for (const at of spots) {
      const buf = Buffer.alloc(Math.min(TAG_BYTES, bytes));
      const { bytesRead } = await fh.read(buf, 0, buf.length, at);
      const id = sunoIdIn(buf.subarray(0, bytesRead).toString("latin1"));
      if (id) return id;
    }
  } catch {
    /* unreadable tags are not an error: the name is used instead */
  } finally {
    await fh?.close();
  }
  return null;
}

/** What kind of file the site could keep as it is: "mp3", "m4a", "wav", or null (needs converting). */
export function keepableKind(p, ext) {
  if (!p) return null;
  if (ext === ".mp3" && p.format.split(",").includes("mp3") && p.codec === "mp3") return "mp3";
  if (ext === ".m4a" && p.format.includes("mp4") && p.codec === "aac") return "m4a";
  if ((ext === ".wav" || ext === ".wave") && p.format.split(",").includes("wav") && p.codec.startsWith("pcm_")) return "wav";
  return null;
}

/**
 * The plan for one file: how the stored file and the car copy are made.
 * wavCap: a wav over this many bytes is stored as an MP3 at up to 320 kbps instead. wrangler gives up on an
 * upload after 3 minutes, so on a slow line a 40 MB wav can never go up; with --plan every wav becomes an MP3.
 * main: { mode: "asis", kind } or { mode: "mp3", kbps }; car: null or { kbps }; wide: true when a file
 * is over the site's own size limits (allowed for imports only, up to 64 MB).
 */
export function planFile({ bytes, duration_ms, kind }, wavCap = MB64) {
  const secs = duration_ms / 1000;
  if (duration_ms < MIN_MS) return { skip: "shorter than 30 seconds" };
  if (duration_ms > MAX_MS) return { skip: "longer than 4 hours" };
  let main = null;
  let wide = false;
  if ((kind === "mp3" || kind === "m4a") && bytes <= MB20) main = { mode: "asis", kind };
  else if (kind === "wav" && bytes <= wavCap) main = { mode: "asis", kind };
  else {
    const k = fitKbps(MB20, secs, MAIN_MAX_KBPS, MAIN_MIN_KBPS);
    if (k) main = { mode: "mp3", kbps: k };
    else if ((kind === "mp3" || kind === "m4a") && bytes <= MB64) {
      main = { mode: "asis", kind };
      wide = true;
    } else {
      const w = fitKbps(MB64, secs, WIDE_MAX_KBPS, MAIN_MIN_KBPS);
      if (!w) return { skip: "too long to store (over about 90 minutes)" };
      main = { mode: "mp3", kbps: w };
      wide = true;
    }
  }
  const storedKind = main.mode === "asis" ? main.kind : "mp3";
  const storedKbps = main.mode === "asis" ? (bytes * 8) / secs / 1000 : main.kbps;
  const storedBytes = main.mode === "asis" ? bytes : (main.kbps * 1000 * secs) / 8;
  let car = null;
  // like the site: an MP3 at about 160 kbps or less is its own car copy, unless it is over 20 MB
  if (!(storedKind === "mp3" && storedKbps <= CAR_REUSE_MAX_KBPS && storedBytes <= MB20)) {
    const k = fitKbps(MB20, secs, CAR_KBPS, CAR_MIN_KBPS);
    if (k) car = { kbps: k };
    else if ((CAR_MIN_KBPS * 1000 * secs) / 8 <= MB64 * FIT) {
      car = { kbps: CAR_MIN_KBPS };
      wide = true;
    } else return { skip: "too long for the car copy" };
  }
  return { main, car, wide, kind: storedKind };
}

async function encodeMp3(ffmpeg, input, output, kbps) {
  await run(
    ffmpeg,
    ["-hide_banner", "-loglevel", "error", "-nostdin", "-y", "-i", input, "-map", "0:a:0", "-vn", "-map_metadata", "-1", "-ac", "2", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", `${kbps}k`, output],
    { windowsHide: true, maxBuffer: 16 * 1024 * 1024 },
  );
}

/* ------------------------------------------------------------------ wrangler */

function quoteWin(a) {
  return /^[A-Za-z0-9_./:=@-]+$/.test(a) ? a : `"${a.replace(/"/g, '\\"')}"`;
}

/** Runs a command; on Windows through the shell (wrangler and npx are .cmd files there). */
function runCmd(cmd, args, opts = {}) {
  return new Promise((resolveP) => {
    const win = process.platform === "win32" && !opts.direct;
    const child = win
      ? spawn([cmd, ...args].map(quoteWin).join(" "), { ...opts, shell: true, windowsHide: true })
      : spawn(cmd, args, { ...opts, windowsHide: true });
    let out = "";
    child.stdout?.on("data", (d) => (out += d));
    child.stderr?.on("data", (d) => (out += d));
    // a dead connection can leave an upload hanging: stop it so it can be tried again
    const timer = opts.timeoutMs
      ? setTimeout(() => {
          out += `\nstopped after ${Math.round(opts.timeoutMs / 60000)} minutes`;
          if (win) spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true });
          else child.kill("SIGKILL");
        }, opts.timeoutMs)
      : null;
    child.on("error", (e) => {
      clearTimeout(timer);
      resolveP({ code: -1, out: String(e) });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolveP({ code, out });
    });
  });
}

let wranglerCmd = null;
async function findWrangler() {
  if (wranglerCmd) return wranglerCmd;
  const env = { ...process.env, CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID || CF_ACCOUNT };
  // tests: a node script that stands in for wrangler
  if (process.env.SUNO_IMPORT_WRANGLER) {
    wranglerCmd = { cmd: process.execPath, pre: [resolve(process.env.SUNO_IMPORT_WRANGLER)], env, direct: true };
    return wranglerCmd;
  }
  for (const c of [["wrangler", []], ["npx", ["--yes", "wrangler@4"]]]) {
    const r = await runCmd(c[0], [...c[1], "--version"], { env });
    if (r.code === 0) {
      wranglerCmd = { cmd: c[0], pre: c[1], env };
      return wranglerCmd;
    }
  }
  throw new Error("wrangler was not found. Install it (npm i -g wrangler) and sign in with wrangler login.");
}

/** Seconds to wait before each new try of an upload. */
let retryWaits = [3, 6];

/** Puts one local file (in `cwd`, a plain file name) into R2 at key, trying again after each wait. */
async function r2Put(cwd, fileName, key, contentType, cacheControl) {
  const w = await findWrangler();
  const args = [...w.pre, "r2", "object", "put", `${BUCKET}/${key}`, "--file", fileName, "--remote", "--content-type", contentType];
  if (cacheControl) args.push("--cache-control", cacheControl);
  let last = "";
  for (let i = 0; i <= retryWaits.length; i++) {
    const r = await runCmd(w.cmd, args, { cwd, env: w.env, direct: w.direct, timeoutMs: UPLOAD_TIMEOUT_MS });
    if (r.code === 0) return;
    last = r.out.trim().split(/\r?\n/).slice(-4).join(" | ");
    if (i === retryWaits.length) break;
    if (retryWaits[i] >= 30) log(`  upload did not go through, trying again in ${retryWaits[i]} seconds (${last.slice(0, 160)})`);
    await sleep(retryWaits[i] * 1000);
  }
  throw new Error(`R2 upload failed for ${key}: ${last}`);
}

/* ------------------------------------------------------------------ Suno */

async function fetchJson(url) {
  for (let i = 0; i < 6; i++) {
    let res;
    try {
      res = await fetch(url, { headers: { accept: "application/json", "user-agent": "onus-suno-import/1.0" }, signal: AbortSignal.timeout(30000) });
    } catch {
      await sleep(2000 * 2 ** i);
      continue;
    }
    if (res.ok) return res.json();
    if (res.status === 429 || res.status >= 500) {
      const wait = Number(res.headers.get("retry-after")) * 1000 || 2000 * 2 ** i;
      await sleep(Math.min(wait, 60000));
      continue;
    }
    throw new Error(`Suno answered ${res.status} for ${url}`);
  }
  throw new Error(`Suno did not answer for ${url}`);
}

/** Every public clip of one Suno profile, from the cache when it is fresh. */
export async function profileClips(handle, refresh) {
  const cachePath = join(STATE, "suno", `${handle}.json`);
  const cached = await readJson(cachePath, null);
  if (!refresh && cached && Date.now() - Date.parse(cached.fetched_at) < SUNO_CACHE_HOURS * 3600 * 1000) {
    log(`  ${handle}: ${cached.clips.length} clips (cached ${cached.fetched_at})`);
    return cached.clips;
  }
  const clips = [];
  let total = null;
  let seen = 0;
  for (let page = 1; page <= 500; page++) {
    const j = await fetchJson(`${SUNO_API}${encodeURIComponent(handle)}?page=${page}&clips_sort_by=created_at&playlists_sort_by=created_at`);
    if (total === null && Number.isFinite(j.num_total_clips)) total = j.num_total_clips;
    const list = Array.isArray(j.clips) ? j.clips : [];
    if (!list.length) break;
    seen += list.length;
    for (const c of list) if (usableClip(c)) clips.push(clipFromApi(c, handle));
    if (page % 20 === 0) log(`  ${handle}: page ${page}, ${clips.length} clips so far`);
    if (total !== null && seen >= total) break;
    await sleep(SUNO_PAGE_DELAY_MS);
  }
  const uniq = [...new Map(clips.map((c) => [c.id, c])).values()];
  await writeJson(cachePath, { handle, fetched_at: new Date().toISOString(), total, clips: uniq });
  log(`  ${handle}: ${uniq.length} clips${total !== null ? ` (profile says ${total})` : ""}`);
  return uniq;
}

/* ------------------------------------------------------------------ files */

async function scan(dir, out = []) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (e) {
    throw new Error(`Can't read the folder ${dir}: ${e.message}`);
  }
  for (const e of entries) {
    const p = join(dir, e.name);
    if (e.isDirectory()) await scan(p, out);
    else if (e.isFile() && EXTS.has(extname(e.name).toLowerCase())) out.push(p);
  }
  return out;
}

/** A title made from the file name, for a clip with no title. */
function fileTitle(name) {
  return stripCopies(baseName(name).replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, " ").replace(/_+/g, " ").replace(/\s+/g, " ").trim()).slice(0, 120);
}

/* ------------------------------------------------------------------ plan file */

const WANTS = new Set(["wants", "has", "hold"]);

/** Reads a plan: { made_at, clips: [{ id, title, handle, duration_ms, explicit, play_count, file, note? }] }. */
export async function readPlan(path) {
  const plan = JSON.parse(await readFile(path, "utf8"));
  if (!Array.isArray(plan.clips) || !plan.clips.length) throw new Error(`No songs in the plan ${path}`);
  for (const c of plan.clips) {
    if (!/^[0-9a-f-]{36}$/.test(c.id ?? "") || !PROFILES.some((p) => p.handle === c.handle) || !WANTS.has(c.file)) {
      throw new Error(`Bad song in the plan: ${JSON.stringify(c)}`);
    }
  }
  return plan;
}

/** Why a matched file is not uploaded under a plan, or null when it should be. */
export function planSkip(clip, durationMs) {
  if (clip.file === "has") return "ONUS already has this song's audio";
  if (Number.isFinite(clip.duration_ms) && Math.abs(clip.duration_ms - durationMs) > lengthSlackMs(clip.duration_ms)) {
    return `length does not fit "${clip.title}" (file ${Math.round(durationMs / 1000)} s, song ${Math.round(clip.duration_ms / 1000)} s)`;
  }
  if (clip.file === "hold") return `waits for him: ${clip.note ?? "check first"}`;
  return null;
}

/* ------------------------------------------------------------------ main */

function parseArgs(argv) {
  const o = { folder: null, dryRun: false, limit: Infinity, only: null, refresh: false, manifestAll: false, plan: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") o.dryRun = true;
    else if (a === "--refresh-suno") o.refresh = true;
    else if (a === "--manifest-all") o.manifestAll = true;
    else if (a === "--limit") o.limit = Number(argv[++i]);
    else if (a === "--only") o.only = argv[++i];
    else if (a === "--plan") {
      o.plan = argv[++i];
      if (!o.plan || o.plan.startsWith("--")) throw new Error("--plan needs the plan file");
    }
    else if (a.startsWith("--")) throw new Error(`Unknown option ${a}`);
    else if (!o.folder) o.folder = a;
    else throw new Error(`One folder only (got ${a} too). Put quotes around a folder name with spaces.`);
  }
  if (!o.folder) throw new Error('Usage: node import.mjs "<folder>" [--dry-run] [--limit N] [--only funkfuture|xperimentalist] [--refresh-suno]');
  if (o.only && !PROFILES.some((p) => p.handle === o.only)) throw new Error(`--only must be one of ${PROFILES.map((p) => p.handle).join(", ")}`);
  if (!(o.limit > 0)) throw new Error("--limit needs a number above 0");
  return o;
}

async function main() {
  const opt = parseArgs(process.argv.slice(2));
  const folder = resolve(opt.folder);
  const st = await stat(folder).catch(() => null);
  if (!st || !st.isDirectory()) throw new Error(`No folder at ${folder}`);
  const plan = opt.plan ? await readPlan(resolve(opt.plan)) : null;
  if (plan) retryWaits = process.env.SUNO_IMPORT_WAITS ? process.env.SUNO_IMPORT_WAITS.split(",").map(Number) : PATIENT_WAITS_S;
  const { ffmpeg, ffprobe } = await binaries();
  await mkdir(STATE, { recursive: true });
  log(`ONUS song import${opt.dryRun ? " (dry run: nothing is converted or uploaded)" : ""}`);
  log(`Folder: ${folder}`);

  // 1. files
  const paths = (await scan(folder)).sort((a, b) => a.localeCompare(b));
  log(`Found ${paths.length} audio files. Measuring them...`);
  const files = [];
  const skipped = [];
  for (const [i, p] of paths.entries()) {
    const s = await stat(p);
    const pr = await probe(ffprobe, p);
    const rel = relative(folder, p);
    if (!pr) skipped.push({ file: rel, reason: "could not be read as audio" });
    else if (pr.duration_ms < MIN_MS) skipped.push({ file: rel, reason: "shorter than 30 seconds" });
    else if (pr.duration_ms > MAX_MS) skipped.push({ file: rel, reason: "longer than 4 hours" });
    else files.push({ path: p, rel, suno_id: await embeddedSunoId(p, s.size), name: baseName(p), ext: extname(p).toLowerCase(), bytes: s.size, mtime: Math.round(s.mtimeMs), ...pr, kind: keepableKind(pr, extname(p).toLowerCase()) });
    if ((i + 1) % 50 === 0) log(`  measured ${i + 1}/${paths.length}`);
  }

  // 2. Suno clips
  log(plan ? `Using the plan from ${plan.made_at} (${plan.clips.length} songs). Suno is not read.` : "Reading the Suno profiles...");
  const profiles = opt.only ? PROFILES.filter((p) => p.handle === opt.only) : PROFILES;
  const clips = [];
  for (const p of profiles) clips.push(...(plan ? plan.clips.filter((c) => c.handle === p.handle) : await profileClips(p.handle, opt.refresh)));
  const index = buildIndex(clips);
  const accountOf = new Map(PROFILES.map((p) => [p.handle, p.account_id]));

  // 3. match (files done in an earlier run keep their clip)
  const donePath = join(STATE, "done.json");
  const done = await readJson(donePath, { entries: {} });
  const fileKey = (f) => `${f.rel}|${f.bytes}|${f.mtime}`;
  // with a plan, a song that has a file is reported as that, not as "same song as another file"
  const claimed = Object.values(done.entries).map((e) => e.suno_id).filter((id) => !plan || index.byId.get(id)?.file === "wants");
  // files he said to leave out never go up, whatever they match
  // (a name ending in * stands for every name that starts that way)
  const leaveOut = (plan?.leave_out ?? []).map((n) => (n.endsWith("*") ? { start: normalizeTitle(n) } : { name: normalizeTitle(stripCopies(baseName(n))) }));
  const leftOut = (f) => {
    const n = normalizeTitle(stripCopies(f.name));
    return leaveOut.some((l) => (l.start ? n.startsWith(l.start) : n === l.name));
  };
  for (const f of files) if (leftOut(f)) skipped.push({ file: f.rel, reason: "he said to leave this one out" });
  // originals before copies, so "song.mp3" keeps its clip and "song (1).mp3" is the one left over
  const isCopy = (f) => (stripCopies(f.name) !== f.name.trim() ? 1 : 0);
  const pending = files.filter((f) => !done.entries[fileKey(f)] && !leftOut(f)).sort((a, b) => isCopy(a) - isCopy(b) || a.rel.localeCompare(b.rel));
  const already = files.filter((f) => done.entries[fileKey(f)]).length;
  // a file that names its own Suno song is never matched to another one by title alone
  const foreign = (f) => plan && f.suno_id && !index.byId.has(f.suno_id);
  const results = matchAll(pending.map((f) => ({ name: foreign(f) ? "" : f.name, duration_ms: f.duration_ms, suno_id: f.suno_id })), index, claimed);
  const matched = [];
  const unmatched = [];
  results.forEach((r, i) => {
    const f = pending[i];
    const no = plan && r.kind === "matched" ? planSkip(r.clip, f.duration_ms) : null;
    if (no) skipped.push({ file: f.rel, reason: no });
    else if (r.kind === "matched") matched.push({ f, r });
    else if (plan && r.kind === "taken") skipped.push({ file: f.rel, reason: `repeat of another file here: ${r.clip.title}` });
    else if (plan && f.suno_id && !index.byId.has(f.suno_id)) unmatched.push(`${f.rel}\t(its Suno link is not in the plan: ${f.suno_id})`);
    else if (r.kind === "taken") unmatched.push(`${f.rel}\t(same Suno song as another file: ${r.clip.title} ${r.clip.id})`);
    else unmatched.push(f.rel);
  });
  await writeFile(join(OUT, "unmatched.txt"), unmatched.join("\n") + (unmatched.length ? "\n" : ""));
  await writeFile(join(OUT, "skipped.txt"), skipped.map((s) => `${s.file}\t${s.reason}`).join("\n") + (skipped.length ? "\n" : ""));

  // 4. plan, then (real run) convert and upload
  const work = join(STATE, "work");
  await mkdir(work, { recursive: true });
  const plans = [];
  let uploaded = 0;
  let failures = 0;
  // songs the plan asks for first go up first
  const first = new Set(plan?.first ?? []);
  matched.sort((a, b) => first.has(b.r.clip.id) - first.has(a.r.clip.id));
  const todo = matched.slice(0, opt.limit);
  const firstLeft = todo.filter((m) => first.has(m.r.clip.id)).length;

  /** Writes the uploaded files that are in no manifest yet to a new one and uploads it. */
  const manifests = [];
  const writeManifest = async (all = false) => {
    const entries = Object.values(done.entries).filter((e) => all || !e.manifest);
    if (!entries.length) return;
    const at = new Date().toISOString();
    let stamp = at.replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
    if (manifests.some((m) => m.key === `imports/${stamp}.json`)) stamp = stamp.replace("Z", `-${manifests.length + 1}Z`);
    const key = `imports/${stamp}.json`;
    const manifest = { version: 1, batch: key, created_at: at, bucket: BUCKET, entries: entries.map(({ manifest, uploaded_at, ...e }) => e) };
    const localName = `manifest-${stamp}.json`;
    await writeJson(join(STATE, "manifests", localName), manifest);
    await copyFile(join(STATE, "manifests", localName), join(work, localName));
    await r2Put(work, localName, key, "application/json", "no-store");
    await rm(join(work, localName), { force: true });
    for (const e of entries) e.manifest = key;
    await writeJson(donePath, done);
    manifests.push({ key, n: entries.length });
    log(`  manifest: ${BUCKET}/${key} (${entries.length} entries)`);
  };
  for (const [i, { f, r }] of todo.entries()) {
    const pf = planFile(f, plan ? 0 : MB64);
    const handle = r.clip.handle;
    const tag = `[${i + 1}/${todo.length}] ${f.rel} -> ${handle}: ${r.clip.title || "(no title)"}`;
    if (pf.skip) {
      skipped.push({ file: f.rel, reason: pf.skip });
      log(`${tag}  SKIP (${pf.skip})`);
      continue;
    }
    const desc = `${pf.main.mode === "asis" ? `${pf.main.kind} as is` : `mp3 ${pf.main.kbps} kbps`}${pf.car ? `, car ${pf.car.kbps} kbps` : ", no car copy needed"}${pf.wide ? ", import size limit" : ""}`;
    plans.push({ file: f.rel, handle, suno_id: r.clip.id, title: r.clip.title, how: r.how, tie: r.tie, duration_ms: f.duration_ms, plan: desc });
    if (opt.dryRun) {
      log(`${tag}  (${r.how}${r.tie ? `, picked from ${r.tie.candidates} by ${r.tie.chosen_by}` : ""}; ${desc})`);
      continue;
    }
    // with a plan, songs can go live in groups instead of all at the end: before the first song (what an
    // earlier run left over), after the songs that go first, and after every GROUP songs, failed or not
    if (plan && (i === 0 || i === firstLeft || (i > firstLeft && (i - firstLeft) % GROUP === 0))) await writeManifest();
    try {
      const id = hex32();
      const ext = pf.kind;
      const mainName = `${id}.${ext}`;
      const mainPath = join(work, mainName);
      if (pf.main.mode === "asis") await copyFile(f.path, mainPath);
      else await encodeMp3(ffmpeg, f.path, mainPath, pf.main.kbps);
      const mp = await probe(ffprobe, mainPath);
      const mainBytes = (await stat(mainPath)).size;
      const mainCap = ext === "wav" || pf.wide ? MB64 : MB20;
      if (!mp || mainBytes > mainCap) throw new Error(`the stored file came out wrong (${mainBytes} bytes)`);
      let carId = null;
      let carName = null;
      let carBytes = null;
      if (pf.car) {
        carId = hex32();
        carName = `${carId}.mp3`;
        const carPath = join(work, carName);
        await encodeMp3(ffmpeg, f.path, carPath, pf.car.kbps);
        const cp = await probe(ffprobe, carPath);
        carBytes = (await stat(carPath)).size;
        if (!cp || carBytes > (pf.wide ? MB64 : MB20) || Math.abs(cp.duration_ms - mp.duration_ms) > Math.max(3000, mp.duration_ms * 0.03)) {
          throw new Error("the car copy came out wrong");
        }
      }
      const key = `radio/${mainName}`;
      const carKey = carName ? `radio/${carName}` : null;
      await r2Put(work, mainName, key, TYPES[ext], AUDIO_CACHE);
      if (carName) await r2Put(work, carName, carKey, "audio/mpeg", AUDIO_CACHE);
      const entry = {
        account_id: accountOf.get(handle),
        handle,
        suno_id: r.clip.id,
        title: (r.clip.title || "").trim().slice(0, 120) || fileTitle(f.name) || "Untitled",
        explicit: r.clip.explicit === true,
        file: f.rel.replace(/\\/g, "/"),
        how: r.how,
        tie: r.tie,
        key,
        type: TYPES[ext],
        bytes: mainBytes,
        duration_ms: mp.duration_ms,
        car_key: carKey,
        car_bytes: carBytes,
        wide: pf.wide,
        uploaded_at: new Date().toISOString(),
        manifest: null,
      };
      done.entries[fileKey(f)] = entry;
      await writeJson(donePath, done);
      await rm(mainPath, { force: true });
      if (carName) await rm(join(work, carName), { force: true });
      uploaded++;
      failures = 0;
      log(`${tag}  uploaded (${desc})`);
    } catch (e) {
      failures++;
      skipped.push({ file: f.rel, reason: `failed: ${e.message}` });
      log(`${tag}  FAILED: ${e.message}`);
      if (failures >= 3) {
        log("Three files in a row failed. Stopping here; fix the problem and run the same command again to carry on.");
        break;
      }
    }
  }
  await writeFile(join(OUT, "skipped.txt"), skipped.map((s) => `${s.file}\t${s.reason}`).join("\n") + (skipped.length ? "\n" : ""));

  // 5. manifest
  if (opt.dryRun) {
    await writeJson(join(OUT, "dry-run.json"), { folder, at: new Date().toISOString(), plans, unmatched, skipped });
  } else {
    await writeManifest(opt.manifestAll);
  }

  // 6. summary
  const perAccount = {};
  for (const p of plans) perAccount[p.handle] = (perAccount[p.handle] ?? 0) + 1;
  const ties = plans.filter((p) => p.tie).length;
  log("");
  log("Summary");
  log(`  audio files found:        ${paths.length}`);
  log(`  done in an earlier run:   ${already}`);
  for (const p of profiles) log(`  matched to ${p.handle.padEnd(14)} ${perAccount[p.handle] ?? 0}`);
  log(`  picked from a tie:        ${ties}`);
  log(`  not matched:              ${unmatched.length}  (list in ${join(OUT, "unmatched.txt")})`);
  log(`  skipped:                  ${skipped.length}  (list in ${join(OUT, "skipped.txt")})`);
  if (opt.dryRun) log(`  dry run plan:             ${join(OUT, "dry-run.json")}`);
  else {
    log(`  uploaded this run:        ${uploaded}`);
    log(`  manifest:                 ${manifests.length ? manifests.map((m) => `${BUCKET}/${m.key} (${m.n} entries; local copy in .state/manifests)`).join(", ") : "none (nothing new)"}`);
  }
}

const same = (x, y) => (process.platform === "win32" ? x.toLowerCase() === y.toLowerCase() : x === y);
if (process.argv[1] && same(resolve(process.argv[1]), fileURLToPath(import.meta.url))) {
  main().catch((e) => {
    console.error(`Stopped: ${e.message}`);
    process.exit(1);
  });
}
