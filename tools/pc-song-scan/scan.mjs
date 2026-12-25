#!/usr/bin/env node
/**
 * PC song scan (owner-only tool, runs on his own PC, not part of the website).
 *
 *   node scan.mjs [--out <folder>] [--roots "D:\;E:\Music"] [--ffmpeg <exe>] [--ffprobe <exe>]
 *                 [--also-user <windows user>] [--again]
 *
 * Looks through every drive for audio files and writes down what they are. It ONLY READS: it never
 * moves, renames, changes, deletes, uploads or downloads anything, and it never goes online. The only
 * things it writes are its own results, in the --out folder.
 *
 * For each file: name, folder, size, dates, length, tags (title, artist, album, genre, comment), a Suno
 * song link or id if the file or its Windows download note holds one, and a sound fingerprint so the same
 * recording saved twice (also as MP3 and WAV) counts as one song.
 *
 * - Files that OneDrive, Dropbox or Google Drive keep online only are listed by name and never opened,
 *   because opening one would download it.
 * - Songs inside zip files are listed by name (the zip's own table of contents is read, nothing is unpacked).
 * - Windows and program folders, developer folders and other people's Windows accounts are left out and
 *   written down as left out.
 * - Stop it any time (Ctrl+C, sleep, restart). The same command carries on where it stopped.
 *   --again looks through the drives from the start (files already measured are not measured twice).
 */
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, createReadStream, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { lstat, open, readFile, readdir, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { constants, homedir, hostname, platform, setPriority } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { gzipSync } from "node:zlib";
import { RATE, fingerprint, group, pack } from "./fingerprint.mjs";

const run = promisify(execFile);
const WIN = platform() === "win32";
const HERE = dirname(fileURLToPath(import.meta.url));
const AUDIO = new Set([".mp3", ".wav", ".wave", ".flac", ".m4a", ".aac", ".ogg", ".oga", ".opus", ".wma", ".aif", ".aiff", ".alac", ".caf", ".amr", ".mp2", ".ape", ".wv"]);
const VIDEO = new Set([".mp4", ".m4v", ".mov", ".webm", ".mkv"]);
const PACKED = new Set([".rar", ".7z", ".tar", ".gz"]);
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const HEAD = 512 * 1024;
/** Under this a file can't hold 30 seconds of music worth looking at. */
const TINY = 150 * 1024;
const MIN_MS = 30_000;
const MAX_MS = 4 * 3600 * 1000;
const WORKERS = 2;

/* ------------------------------------------------------------------ settings and small helpers */

function parseArgs(argv) {
  const o = { out: null, roots: null, ffmpeg: null, ffprobe: null, users: [], again: false };
  const need = (i, a) => {
    if (argv[i] === undefined || argv[i].startsWith("--")) throw new Error(`${a} needs a value`);
    return argv[i];
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--out") o.out = need(++i, a);
    else if (a === "--roots") o.roots = need(++i, a).split(";").map((s) => s.trim()).filter(Boolean);
    else if (a === "--ffmpeg") o.ffmpeg = need(++i, a);
    else if (a === "--ffprobe") o.ffprobe = need(++i, a);
    else if (a === "--also-user") o.users.push(need(++i, a).toLowerCase());
    else if (a === "--again") o.again = true;
    else throw new Error(`Unknown option ${a}`);
  }
  return o;
}

const readJson = (p, d) => {
  try {
    return JSON.parse(readFileSync(p, "utf8"));
  } catch {
    return d;
  }
};
const writeJson = (p, v) => {
  writeFileSync(`${p}.tmp`, JSON.stringify(v));
  renameSync(`${p}.tmp`, p);
};
/** Windows programs other than node need this in front of very long paths. */
const longPath = (p) => (WIN && p.length > 240 && !p.startsWith("\\\\") ? `\\\\?\\${p}` : p);

let progressFile = null;
let lastShown = 0;
function progress(text, force = false) {
  if (!force && Date.now() - lastShown < 30_000) return;
  lastShown = Date.now();
  const line = `${new Date().toLocaleTimeString()}  ${text}`;
  console.log(line);
  if (progressFile) writeFileSync(progressFile, `${line}\n`);
}

/** Runs a short PowerShell script (Windows only) and returns what it prints. */
async function powershell(script) {
  const enc = Buffer.from(`$ProgressPreference='SilentlyContinue';[Console]::OutputEncoding=[Text.Encoding]::UTF8;${script}`, "utf16le").toString("base64");
  const { stdout } = await run("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", enc], {
    windowsHide: true,
    maxBuffer: 256 * 1024 * 1024,
    timeout: 10 * 60 * 1000,
  });
  return stdout.replace(/^\ufeff/, "").trim();
}

/* ------------------------------------------------------------------ drives */

const DRIVE_TYPE = { 0: "unknown", 1: "no root", 2: "removable", 3: "local disk", 4: "network", 5: "CD or DVD", 6: "RAM disk" };

async function drives() {
  const out = await powershell(
    "@(Get-CimInstance Win32_LogicalDisk | Select-Object DeviceID,DriveType,VolumeName,FileSystem,Size) | ConvertTo-Json -Compress",
  );
  const j = JSON.parse(out || "[]");
  return (Array.isArray(j) ? j : [j]).map((d) => {
    const r = { root: `${d.DeviceID}\\`, type: DRIVE_TYPE[d.DriveType] ?? "unknown", label: d.VolumeName || "", size: d.Size ?? null, look: true, why: null };
    if (![2, 3, 6].includes(d.DriveType)) Object.assign(r, { look: false, why: `${r.type} drive` });
    else if (d.Size === null || d.Size === undefined) Object.assign(r, { look: false, why: "empty, locked or not readable" });
    // Google Drive shows up as its own drive letter; opening a file there downloads it
    r.online = /google\s*drive/i.test(r.label);
    return r;
  });
}

/* ------------------------------------------------------------------ walking the folders */

const ROOT_SKIP = new Set(["windows", "program files", "program files (x86)", "$recycle.bin", "system volume information", "recovery", "perflogs", "config.msi", "$windows.~bt", "$windows.~ws", "$winreagent", "msocache"]);
const ANY_SKIP = new Set(["node_modules", ".git", "site-packages", "__pycache__", "windowsapps", ".gradle", ".cargo", ".rustup"]);
const CLOUD = /[\\/](onedrive[^\\/]*|dropbox[^\\/]*|iclouddrive|icloud drive|icloudphotos|google drive|googledrive|my drive|box|pcloud[^\\/]*|mega)([\\/]|$)/i;

/** Why a folder is left out, or null to go in. parts = folder names below the drive, lower case. */
export function skipReason(parts, { me, users = [] }) {
  const p = parts[0] === "windows.old" ? parts.slice(1) : parts;
  const last = parts[parts.length - 1];
  if (p.length === 1 && ROOT_SKIP.has(p[0])) return "system or program folder";
  if (ANY_SKIP.has(last)) return "developer or system folder";
  if (p.length === 2 && p[0] === "users" && ![me, "public", ...users].includes(p[1])) {
    return ["default", "default user", "all users", "defaultappprofile", "wdagutilityaccount"].includes(p[1]) ? "system or program folder" : "another Windows account";
  }
  if (last === "temp" && parts[parts.length - 2] === "local" && parts.includes("appdata")) return "temporary files";
  if (last === "microsoft" && parts.includes("appdata")) return "system or program folder";
  return null;
}

async function walk(roots, opt, outDir) {
  const found = { audio: [], zips: [], packed: [], videos: [], tools: [], skipped: {}, otherAccounts: [], unreadable: 0, unreadableSample: [], folders: 0 };
  const ctx = { me: basename(homedir()).toLowerCase(), users: opt.users };
  const own = [resolve(outDir), HERE].map((s) => s.toLowerCase());
  const stack = roots.map((r) => ({ dir: r, parts: [] })).reverse();
  while (stack.length) {
    const { dir, parts } = stack.pop();
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      found.unreadable++;
      if (found.unreadableSample.length < 40) found.unreadableSample.push(dir);
      continue;
    }
    found.folders++;
    progress(`Looking through folders: ${found.folders} so far, ${found.audio.length} audio files found`);
    for (const e of entries) {
      const p = join(dir, e.name);
      let isDir = e.isDirectory();
      let isFile = e.isFile();
      if (!isDir && !isFile) {
        // a shortcut-like folder link is not followed (its target is found on its own); an online-only item is kept
        const s = await lstat(p).catch(() => null);
        if (!s || s.isSymbolicLink()) continue;
        isDir = s.isDirectory();
        isFile = s.isFile();
      }
      if (isDir) {
        const sub = [...parts, e.name.toLowerCase()];
        if (own.includes(p.toLowerCase())) continue;
        const why = skipReason(sub, ctx);
        if (why) {
          found.skipped[why] = (found.skipped[why] ?? 0) + 1;
          if (why === "another Windows account") found.otherAccounts.push(p);
          continue;
        }
        if (e.name === "suno-import") found.tools.push(p);
        stack.push({ dir: p, parts: sub });
      } else if (isFile) {
        const ext = extname(e.name).toLowerCase();
        if (e.name.startsWith("._")) continue;
        if (AUDIO.has(ext)) found.audio.push(p);
        else if (ext === ".zip") found.zips.push(p);
        else if (VIDEO.has(ext)) found.videos.push(p);
        else if (PACKED.has(ext)) found.packed.push(p);
      }
    }
  }
  return found;
}

/* ------------------------------------------------------------------ online-only files */

/** Offline, RecallOnOpen, RecallOnDataAccess: the file's contents are not on this PC. */
const ONLINE_BITS = 0x1000 | 0x40000 | 0x400000;

/** Windows file attributes for each path (-1 when they can't be read). Does not open the files. */
async function attributes(paths, outDir) {
  if (!WIN) return paths.map(() => 0);
  const list = join(outDir, "attributes.tmp.txt");
  const res = [];
  for (let i = 0; i < paths.length; i += 4000) {
    const part = paths.slice(i, i + 4000);
    writeFileSync(list, part.join("\n"), "utf8");
    const out = await powershell(
      `[IO.File]::ReadAllLines('${list.replace(/'/g, "''")}') | ForEach-Object { $p=$_; if($p.Length -gt 240){$p='\\\\?\\'+$p}; try{[int][IO.File]::GetAttributes($p)}catch{-1} }`,
    ).catch(() => "");
    const nums = out.split(/\r?\n/).filter(Boolean).map(Number);
    part.forEach((_, k) => res.push(nums.length === part.length && Number.isFinite(nums[k]) ? nums[k] : -1));
  }
  return res;
}
/** When in doubt about a file in a cloud folder, it is not opened. */
export const isOnlineOnly = (path, attr) => (attr === -1 ? CLOUD.test(path) : (attr & ONLINE_BITS) !== 0);

/* ------------------------------------------------------------------ reading one file */

/** Suno's id for the song, from any text: a song link, or a file address on Suno's own servers. */
export function sunoIn(text) {
  const link = text.match(new RegExp(`suno\\.(?:com|ai)/(?:song|s|embed)/(${UUID})`, "i"));
  if (link) return link[1].toLowerCase();
  const cdn = text.match(new RegExp(`suno\\.(?:com|ai)/[^\\s"']{0,120}?(${UUID})`, "i"));
  return cdn ? cdn[1].toLowerCase() : null;
}

/** Windows keeps a note of where a downloaded file came from. Only the site's name and a Suno id are kept. */
async function downloadNote(path) {
  if (!WIN) return null;
  const text = await readFile(`${path}:Zone.Identifier`, "utf8").catch(() => null);
  if (!text) return null;
  const hosts = [...text.matchAll(/^(?:HostUrl|ReferrerUrl)=(?:blob:)?https?:\/\/([^/\s:?]+)/gim)].map((m) => m[1].toLowerCase());
  return hosts.length ? { from: [...new Set(hosts)], suno: sunoIn(text) } : null;
}

async function ends(path, size) {
  const fh = await open(path, "r");
  try {
    const grab = async (at, len) => {
      const b = Buffer.alloc(len);
      const { bytesRead } = await fh.read(b, 0, len, at);
      return b.subarray(0, bytesRead);
    };
    const head = await grab(0, Math.min(HEAD, size));
    const tail = size > HEAD ? await grab(Math.max(HEAD, size - HEAD), Math.min(HEAD, size - HEAD)) : Buffer.alloc(0);
    const mid = size > 4 * HEAD ? await grab(Math.floor(size / 2), 65536) : Buffer.alloc(0);
    return { head, tail, hash: createHash("sha256").update(String(size)).update(head).update(mid).update(tail).digest("hex").slice(0, 24) };
  } finally {
    await fh.close();
  }
}

/** Length of a plain WAV from its header, so thousands of short samples need no other program. */
export function wavMs(head, size) {
  if (head.length < 44 || head.toString("latin1", 0, 4) !== "RIFF" || head.toString("latin1", 8, 12) !== "WAVE") return null;
  let at = 12;
  let rate = 0;
  while (at + 8 <= head.length) {
    const id = head.toString("latin1", at, at + 4);
    const len = head.readUInt32LE(at + 4);
    if (id === "fmt " && at + 20 <= head.length) rate = head.readUInt32LE(at + 16);
    if (id === "data") return rate ? Math.round((Math.min(len, size - at - 8) / rate) * 1000) : null;
    at += 8 + len + (len % 2);
  }
  return null;
}

const TAGS = ["title", "artist", "album_artist", "album", "genre", "comment", "date", "track", "encoder", "encoded_by", "software", "TBPM", "bpm"];
async function probe(ffprobe, path) {
  const { stdout } = await run(ffprobe, ["-v", "error", "-show_entries", "format=duration,format_name,bit_rate:format_tags:stream=codec_type,codec_name,sample_rate:stream_tags", "-of", "json", longPath(path)], {
    windowsHide: true,
    maxBuffer: 16 * 1024 * 1024,
    timeout: 60_000,
  });
  const j = JSON.parse(stdout);
  const a = (j.streams ?? []).find((s) => s.codec_type === "audio");
  if (!a) return null;
  const all = {};
  for (const [k, v] of [...Object.entries(a.tags ?? {}), ...Object.entries(j.format?.tags ?? {})]) all[k.toLowerCase()] = String(v);
  const tags = {};
  for (const k of TAGS) if (all[k.toLowerCase()]) tags[k.toLowerCase()] = all[k.toLowerCase()].slice(0, 300);
  const secs = Number(j.format?.duration);
  return { ms: Number.isFinite(secs) && secs > 0 ? Math.round(secs * 1000) : null, codec: a.codec_name, kbps: Math.round(Number(j.format?.bit_rate) / 1000) || null, tags, suno: sunoIn(Object.values(all).join(" ")) };
}

/** The first 75 seconds as small mono sound, for the fingerprint. */
function soundOf(ffmpeg, path) {
  return new Promise((done) => {
    const p = spawn(ffmpeg, ["-hide_banner", "-loglevel", "error", "-nostdin", "-i", longPath(path), "-map", "0:a:0", "-vn", "-t", "75", "-ac", "1", "-ar", String(RATE), "-f", "s16le", "-"], { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
    const parts = [];
    const timer = setTimeout(() => p.kill("SIGKILL"), 120_000);
    p.stdout.on("data", (d) => parts.push(d));
    p.on("error", () => (clearTimeout(timer), done(null)));
    p.on("close", () => {
      clearTimeout(timer);
      const b = Buffer.concat(parts);
      done(new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~1))));
    });
  });
}

async function readOne(path, s, bins) {
  const r = { path, size: s.size, changed: Math.round(s.mtimeMs), made: Math.round(s.birthtimeMs) };
  const note = await downloadNote(path);
  if (note) r.note = note;
  if (s.size < TINY) return { ...r, kind: "tiny" };
  let e;
  try {
    e = await ends(path, s.size);
  } catch (err) {
    return { ...r, kind: "unreadable", why: err.code ?? "error" };
  }
  r.hash = e.hash;
  const text = e.head.toString("latin1") + e.tail.toString("latin1");
  r.suno = sunoIn(text) ?? note?.suno ?? null;
  // Suno signs its newer files ("content credentials"): the name shows up even when there is no link
  if (/suno/i.test(text)) r.saysSuno = true;
  const quick = wavMs(e.head, s.size);
  if (quick !== null && quick < MIN_MS) return { ...r, ms: quick, codec: "wav", kind: "short" };
  if (bins.ffprobe) {
    const p = await probe(bins.ffprobe, path).catch(() => null);
    if (!p) return { ...r, kind: "unreadable", why: "not readable as audio" };
    const { suno, ...rest } = p;
    Object.assign(r, rest);
    r.suno ??= suno;
  } else r.ms = quick;
  if (r.ms !== null && r.ms < MIN_MS) return { ...r, kind: "short" };
  if (bins.ffmpeg && (r.ms ?? 0) <= MAX_MS) {
    const pcm = await soundOf(bins.ffmpeg, path);
    // some broken files pass for audio until they are played
    if (pcm && pcm.length < RATE * 5) return { ...r, kind: "unreadable", why: "no sound could be read from it" };
    const fp = pcm && fingerprint(pcm);
    if (fp) r.fp = pack(fp);
  }
  return { ...r, kind: "song-length" };
}

/* ------------------------------------------------------------------ zip files (table of contents only) */

export async function zipList(path, size) {
  const fh = await open(path, "r");
  try {
    const tailLen = Math.min(size, 66_000);
    const tail = Buffer.alloc(tailLen);
    await fh.read(tail, 0, tailLen, size - tailLen);
    const end = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
    if (end < 0) return null;
    let len = tail.readUInt32LE(end + 12);
    let at = tail.readUInt32LE(end + 16);
    if (at === 0xffffffff || len === 0xffffffff) {
      const loc = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 6, 7]), end);
      if (loc < 0) return null;
      const z = Buffer.alloc(56);
      await fh.read(z, 0, 56, Number(tail.readBigUInt64LE(loc + 8)));
      len = Number(z.readBigUInt64LE(40));
      at = Number(z.readBigUInt64LE(48));
    }
    if (len > 200 * 1024 * 1024) return null;
    const dir = Buffer.alloc(len);
    await fh.read(dir, 0, len, at);
    const songs = [];
    for (let i = 0; i + 46 <= dir.length && dir.readUInt32LE(i) === 0x02014b50; ) {
      const n = dir.readUInt16LE(i + 28);
      const name = dir.toString("utf8", i + 46, i + 46 + n);
      if (AUDIO.has(extname(name).toLowerCase()) && !name.includes("__MACOSX")) songs.push({ name, size: dir.readUInt32LE(i + 24) });
      i += 46 + n + dir.readUInt16LE(i + 30) + dir.readUInt16LE(i + 32);
    }
    return songs;
  } finally {
    await fh.close();
  }
}

/* ------------------------------------------------------------------ main */

async function binaries(opt, tools) {
  const bins = { ffmpeg: opt.ffmpeg, ffprobe: opt.ffprobe };
  // the song import tool on this PC already has both programs
  for (const dir of [...tools, join(HERE, "..", "suno-import")]) {
    if (!existsSync(join(dir, "package.json"))) continue;
    const req = createRequire(pathToFileURL(join(dir, "package.json")));
    try {
      bins.ffmpeg ??= req("ffmpeg-static");
      bins.ffprobe ??= req("ffprobe-static").path;
    } catch {
      /* not installed there */
    }
  }
  for (const name of ["ffmpeg", "ffprobe"]) {
    const exe = bins[name] ?? name;
    const ok = await run(exe, ["-version"], { windowsHide: true }).then(() => true, () => false);
    bins[name] = ok ? exe : null;
  }
  return bins;
}

async function loadDone(path) {
  const done = new Map();
  if (!existsSync(path)) return done;
  for await (const line of createInterface({ input: createReadStream(path, "utf8"), crlfDelay: Infinity })) {
    try {
      const r = JSON.parse(line);
      done.set(`${r.path}|${r.size}|${r.changed}`, r);
    } catch {
      /* a line cut off by a stop: that file is read again */
    }
  }
  return done;
}

async function main() {
  const opt = parseArgs(process.argv.slice(2));
  const out = resolve(opt.out ?? join(homedir(), "ONUS song search"));
  mkdirSync(out, { recursive: true });
  progressFile = join(out, "progress.txt");
  // everything else on the PC goes first (the radio may be on air from it)
  try {
    setPriority(0, constants.priority.PRIORITY_LOW);
  } catch {
    /* fine without */
  }
  const started = new Date().toISOString();

  // 1. drives and folders
  const foundPath = join(out, "found.json");
  let found = opt.again ? null : readJson(foundPath, null);
  if (!found) {
    let list;
    if (opt.roots) list = opt.roots.map((r) => ({ root: resolve(r), type: "chosen folder", label: "", look: true, online: false }));
    else if (WIN) list = await drives();
    else throw new Error("Give the folders with --roots");
    for (const d of list) console.log(`${d.root}  ${d.type}${d.label ? ` "${d.label}"` : ""}  ${d.look ? "looking" : `left out (${d.why})`}${d.online ? ", names only (kept online)" : ""}`);
    found = await walk(list.filter((d) => d.look).map((d) => d.root), opt, out);
    found.drives = list;
    found.at = started;
    writeJson(foundPath, found);
  }
  progress(`Folders done: ${found.audio.length} audio files, ${found.zips.length} zip files. Measuring next.`, true);
  const bins = await binaries(opt, found.tools);
  if (!bins.ffprobe || !bins.ffmpeg) console.log(`NOTE: ${!bins.ffprobe ? "ffprobe" : "ffmpeg"} was not found, so ${!bins.ffprobe ? "lengths and tags" : "sound fingerprints"} are missing. Give it with --ffprobe / --ffmpeg and run the same command again.`);

  // 2. which files are online only
  const onlineRoots = found.drives.filter((d) => d.online).map((d) => d.root);
  const attrs = await attributes(found.audio, out);
  const online = (p, a) => onlineRoots.some((r) => p.startsWith(r)) || isOnlineOnly(p, a);

  // 3. each audio file
  const donePath = join(out, "files.jsonl");
  const done = await loadDone(donePath);
  // a file measured before the programs were there is measured again
  const enough = (r) => r.kind !== "unreadable" && (r.kind !== "song-length" || ((!bins.ffprobe || r.codec) && (!bins.ffmpeg || r.fp || r.fpTried)));
  const files = [];
  let next = 0;
  let read = 0;
  const begun = Date.now();
  const worker = async () => {
    while (next < found.audio.length) {
      const i = next++;
      const path = found.audio[i];
      const s = await stat(path).catch(() => null);
      if (!s) continue;
      if (online(path, attrs[i])) {
        files.push({ path, size: s.size, changed: Math.round(s.mtimeMs), made: Math.round(s.birthtimeMs), kind: "online-only" });
        continue;
      }
      const old = done.get(`${path}|${s.size}|${Math.round(s.mtimeMs)}`);
      if (old && enough(old)) {
        files.push(old);
        continue;
      }
      const r = await readOne(path, s, bins);
      if (bins.ffmpeg && r.kind === "song-length") r.fpTried = true;
      appendFileSync(donePath, `${JSON.stringify(r)}\n`);
      files.push(r);
      read++;
      const left = Math.round(((Date.now() - begun) / read) * (found.audio.length - next) / 60000);
      progress(`Measured ${files.length} of ${found.audio.length} audio files (about ${left} minutes left at this speed)`);
    }
  };
  await Promise.all(Array.from({ length: WORKERS }, worker));

  // 4. zip files, and videos that came from Suno
  progress("Reading the zip files' lists", true);
  const zips = [];
  const zipAttrs = await attributes(found.zips, out);
  for (const [i, p] of found.zips.entries()) {
    if (online(p, zipAttrs[i])) {
      zips.push({ path: p, online: true });
      continue;
    }
    const s = await stat(p).catch(() => null);
    const songs = s && s.size > 22 ? await zipList(p, s.size).catch(() => null) : [];
    if (songs === null) zips.push({ path: p, size: s?.size, unreadable: true });
    else if (songs.length) zips.push({ path: p, size: s.size, changed: Math.round(s.mtimeMs), note: await downloadNote(p), count: songs.length, songs: songs.slice(0, 400) });
    progress(`Reading the zip files' lists: ${i + 1} of ${found.zips.length}`);
  }
  const videos = [];
  const vidAttrs = await attributes(found.videos, out);
  for (const [i, p] of found.videos.entries()) {
    if (online(p, vidAttrs[i])) continue;
    const s = await stat(p).catch(() => null);
    if (!s || s.size > 300 * 1024 * 1024) continue;
    const note = await downloadNote(p);
    const e = await ends(p, s.size).catch(() => null);
    const suno = note?.suno ?? (e ? sunoIn(e.head.toString("latin1") + e.tail.toString("latin1")) : null);
    if (suno || note?.from.some((h) => /(^|\.)suno\.(com|ai)$/.test(h))) videos.push({ path: p, size: s.size, suno });
    progress(`Checking videos for Suno downloads: ${i + 1} of ${found.videos.length}`);
  }

  // 5. same recording = one group
  progress("Finding repeats by sound", true);
  const songs = files.filter((f) => f.kind === "song-length");
  const groups = group(songs);
  songs.forEach((f, i) => (f.group = groups[i]));

  // 6. what the Dec 21 song import remembers (its Suno title lists, saved on this PC, and what it uploaded)
  const imports = found.tools
    .filter((d) => existsSync(join(d, ".state")))
    .map((d) => ({
      dir: d,
      done: readJson(join(d, ".state", "done.json"), null),
      suno: Object.fromEntries(["funkfuture", "xperimentalist"].map((h) => [h, readJson(join(d, ".state", "suno", `${h}.json`), null)])),
      unmatched: existsSync(join(d, "unmatched.txt")) ? readFileSync(join(d, "unmatched.txt"), "utf8") : null,
      skipped: existsSync(join(d, "skipped.txt")) ? readFileSync(join(d, "skipped.txt"), "utf8") : null,
    }));

  // 7. results
  const count = (k) => files.filter((f) => f.kind === k).length;
  const summary = {
    pc: hostname(),
    walked_at: found.at,
    finished_at: new Date().toISOString(),
    drives: found.drives,
    folders: found.folders,
    audio_files: files.length,
    song_length: songs.length,
    different_songs: new Set(groups).size,
    with_suno_id: songs.filter((f) => f.suno).length,
    short: count("short"),
    tiny: count("tiny"),
    online_only: count("online-only"),
    unreadable_files: count("unreadable"),
    zips_with_audio: zips.filter((z) => z.count).length,
    zips_online_only: zips.filter((z) => z.online).length,
    zips_unreadable: zips.filter((z) => z.unreadable).length,
    other_packed_files: found.packed.length,
    suno_videos: videos.length,
    folders_left_out: found.skipped,
    other_windows_accounts: found.otherAccounts,
    folders_not_readable: found.unreadable,
    folders_not_readable_sample: found.unreadableSample,
    fingerprints: !!bins.ffmpeg,
    lengths: !!bins.ffprobe,
    earlier_import_found: imports.length > 0,
  };
  const slim = files.map(({ fp, fpTried, ...f }) => f);
  // thousands of tiny samples and app sounds are only counted per folder
  const small = {};
  for (const f of slim) if (f.kind === "tiny" || f.kind === "short") small[dirname(f.path)] = (small[dirname(f.path)] ?? 0) + 1;
  const result = { version: 1, summary, files: slim.filter((f) => f.kind !== "tiny" && f.kind !== "short"), small, zips, videos, packed: found.packed.slice(0, 2000), imports };
  const file = join(out, "pc-songs-result.json.gz");
  writeFileSync(file, gzipSync(JSON.stringify(result)));
  writeFileSync(join(out, "summary.json"), JSON.stringify(summary, null, 2));
  progress("Done", true);
  console.log(JSON.stringify(summary, null, 2));
  console.log(`RESULT FILE: ${file}`);
}

const same = (x, y) => (WIN ? x.toLowerCase() === y.toLowerCase() : x === y);
if (process.argv[1] && same(resolve(process.argv[1]), fileURLToPath(import.meta.url))) {
  main().catch((e) => {
    console.error(`Stopped: ${e.message}. Run the same command again to carry on.`);
    process.exit(1);
  });
}
