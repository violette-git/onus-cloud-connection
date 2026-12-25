import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { isOnlineOnly, skipReason, sunoIn } from "../scan.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const SCAN = join(HERE, "..", "scan.mjs");
const WIN = process.platform === "win32";
const FFMPEG = process.env.FFMPEG || "ffmpeg";
const ID = "0aebf4bd-460b-4862-8d39-08569531f8a4";
const ID2 = "e67ec028-172b-4e2d-89fb-08f079e8d463";

const ff = (...a) => execFileSync(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", ...a]);
/** A made-up tune: notes picked by a seed, so two seeds are two different songs. */
const tune = (seed, secs) =>
  `aevalsrc='0.4*sin(2*PI*t*(220+40*mod(floor(t*3)*${seed}+${seed},17)))+0.3*sin(2*PI*t*(500+60*mod(floor(t*5)*${seed + 3},13)))+0.15*sin(2*PI*t*(1100+50*mod(floor(t*7)*${seed + 5},11)))':d=${secs}:s=44100`;

function everything(dir, out = {}) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) everything(p, out);
    else if (e.isFile()) out[p] = `${statSync(p).mtimeMs}|${createHash("sha256").update(readFileSync(p)).digest("hex")}`;
  }
  return out;
}

test("what is left out", () => {
  const c = { me: "sam", users: [] };
  assert.equal(skipReason(["windows"], c), "system or program folder");
  assert.equal(skipReason(["users", "sam"], c), null);
  assert.equal(skipReason(["users", "kid"], c), "another Windows account");
  assert.equal(skipReason(["users", "kid"], { me: "sam", users: ["kid"] }), null);
  assert.equal(skipReason(["users", "public"], c), null);
  assert.equal(skipReason(["windows.old", "users", "sam"], c), null);
  assert.equal(skipReason(["windows.old", "windows"], c), "system or program folder");
  assert.equal(skipReason(["users", "sam", "music", "windows"], c), null);
});

test("online-only files are never opened, and a cloud file we can't tell about isn't either", () => {
  assert.equal(isOnlineOnly("C:\\Users\\sam\\OneDrive\\a.mp3", 5248544), true);
  assert.equal(isOnlineOnly("C:\\Users\\sam\\OneDrive\\a.mp3", 0x20), false);
  assert.equal(isOnlineOnly("C:\\Users\\sam\\OneDrive - Work\\a.mp3", -1), true);
  assert.equal(isOnlineOnly("C:\\Users\\sam\\Music\\a.mp3", -1), false);
});

test("Suno ids", () => {
  assert.equal(sunoIn(`x https://suno.com/song/${ID} y`), ID);
  assert.equal(sunoIn(`HostUrl=https://cdn1.suno.ai/${ID2}.mp3`), ID2);
  assert.equal(sunoIn(`https://example.com/${ID2}`), null);
});

test("a whole folder: repeats, samples, links, zips, resume, and nothing changed", { timeout: 300_000 }, () => {
  const top = mkdtempSync(join(tmpdir(), "pcscan-"));
  const music = join(top, "music");
  const out = join(top, "out");
  mkdirSync(join(music, "sub ü 音", "node_modules"), { recursive: true });
  const deep = join(music, ...Array.from({ length: 9 }, (_, i) => `a rather long folder name number ${i}`));
  mkdirSync(deep, { recursive: true });
  const p = (...a) => join(music, ...a);
  ff("-f", "lavfi", "-i", tune(5, 80), p("one.wav"));
  ff("-i", p("one.wav"), "-b:a", "192k", "-metadata", "title=One", "-metadata", `comment=https://suno.com/song/${ID}`, p("one (1).mp3"));
  ff("-i", p("one.wav"), "-c:a", "aac", "-b:a", "160k", p("sub ü 音", "renamed.m4a"));
  ff("-f", "lavfi", "-i", tune(8, 80), "-b:a", "192k", join(top, "two.mp3"));
  writeFileSync(p("two.mp3"), readFileSync(join(top, "two.mp3")));
  writeFileSync(join(deep, "two copy.mp3"), readFileSync(join(top, "two.mp3")));
  ff("-f", "lavfi", "-i", tune(11, 12), p("kick.wav"));
  writeFileSync(p("broken.mp3"), Buffer.alloc(300_000, 7));
  writeFileSync(p("tiny.ogg"), "x");
  writeFileSync(p("sub ü 音", "node_modules", "no.mp3"), "x");
  const zip = spawnSync(WIN ? "tar" : "zip", WIN ? ["-a", "-c", "-f", p("stems.zip"), "-C", music, "kick.wav", "two.mp3"] : ["-q", "-j", p("stems.zip"), p("kick.wav"), p("two.mp3")]);
  assert.equal(zip.status, 0, String(zip.stderr));
  symlinkSync(music, p("loop"), "junction");
  if (WIN) writeFileSync(`${p("two.mp3")}:Zone.Identifier`, `[ZoneTransfer]\r\nZoneId=3\r\nReferrerUrl=https://suno.com/\r\nHostUrl=https://cdn1.suno.ai/${ID2}.mp3?token=secret\r\n`);
  const before = everything(music);

  const args = [SCAN, "--roots", music, "--out", out];
  if (process.env.FFMPEG) args.push("--ffmpeg", process.env.FFMPEG, "--ffprobe", process.env.FFPROBE);
  const go = () => execFileSync(process.execPath, args, { encoding: "utf8" });
  console.log(go());
  const load = () => JSON.parse(gunzipSync(readFileSync(join(out, "pc-songs-result.json.gz"))));
  const r = load();
  const by = Object.fromEntries(r.files.map((f) => [basename(f.path), f]));
  assert.equal(r.summary.song_length, 5);
  assert.equal(r.summary.different_songs, 2);
  assert.equal(by["one.wav"].group, by["renamed.m4a"].group);
  assert.equal(by["one.wav"].group, by["one (1).mp3"].group);
  assert.equal(by["two.mp3"].group, by["two copy.mp3"].group);
  assert.notEqual(by["one.wav"].group, by["two.mp3"].group);
  assert.equal(by["one (1).mp3"].suno, ID);
  assert.equal(by["one (1).mp3"].tags.title, "One");
  if (WIN) {
    assert.equal(by["two.mp3"].suno, ID2);
    assert.ok(!JSON.stringify(r).includes("secret"));
  }
  assert.equal(by["broken.mp3"].kind, "unreadable");
  assert.equal(r.summary.short, 1);
  assert.equal(r.summary.tiny, 1);
  assert.equal(r.summary.folders_left_out["developer or system folder"], 1);
  assert.deepEqual(r.zips[0].songs.map((s) => s.name).sort(), ["kick.wav", "two.mp3"]);

  // a stop in the middle of a line, then the same command again
  const jl = join(out, "files.jsonl");
  const lines = readFileSync(jl, "utf8").trimEnd().split("\n");
  writeFileSync(jl, `${lines.slice(0, 2).join("\n")}\n${lines[2].slice(0, 40)}\n`);
  go();
  const again = load();
  assert.equal(again.summary.different_songs, 2);
  assert.equal(again.summary.audio_files, r.summary.audio_files);
  assert.deepEqual(everything(music), before, "his files must be exactly as they were");
  assert.ok(existsSync(p("loop")));
  rmSync(top, { recursive: true, force: true });
});
