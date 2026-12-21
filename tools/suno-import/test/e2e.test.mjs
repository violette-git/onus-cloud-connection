// End to end with made-up audio files, the fixture clips as the Suno cache and a stand-in for wrangler.
// Nothing leaves this machine.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ffmpeg from "ffmpeg-static";

const here = dirname(fileURLToPath(import.meta.url));
const tool = join(here, "..", "import.mjs");
const fixture = JSON.parse(readFileSync(join(here, "fixtures/suno-clips.json"), "utf8")).clips;

function tone(path, secs, args) {
  execFileSync(ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", `sine=frequency=440:duration=${secs}`, "-ac", "2", ...args, path]);
}

test("dry run plans, real run uploads and writes the manifest, a second run adds nothing", () => {
  const root = mkdtempSync(join(tmpdir(), "suno-import-"));
  const music = join(root, "music to be sorted");
  mkdirSync(join(music, "sub folder"), { recursive: true });
  tone(join(music, "morpheus.mp3"), 35, ["-c:a", "libmp3lame", "-b:a", "128k"]);
  tone(join(music, "sub folder", "hollow.wav"), 40, ["-c:a", "pcm_s16le"]);
  tone(join(music, "half price.flac"), 31, ["-c:a", "flac"]);
  tone(join(music, "house on the moon.m4a"), 32, ["-c:a", "aac", "-b:a", "256k"]);
  tone(join(music, "too short.mp3"), 10, ["-c:a", "libmp3lame"]);
  tone(join(music, "nothing like this title.mp3"), 33, ["-c:a", "libmp3lame"]);
  tone(join(music, "morpheus (1).mp3"), 35, ["-c:a", "libmp3lame"]);
  writeFileSync(join(music, "broken.mp3"), "not audio at all");

  const state = join(root, "state");
  const out = join(root, "out");
  const r2 = join(root, "r2");
  mkdirSync(join(state, "suno"), { recursive: true });
  mkdirSync(out);
  for (const handle of ["funkfuture", "xperimentalist"]) {
    const clips = fixture
      .filter((c) => c.handle === handle)
      .map((c) => ({ id: c.id, title: c.title, handle, play_count: c.play_count, duration_ms: Math.round(c.metadata.duration * 1000), explicit: c.explicit, created_at: c.created_at }));
    writeFileSync(join(state, "suno", `${handle}.json`), JSON.stringify({ handle, fetched_at: new Date().toISOString(), clips }));
  }
  const env = { ...process.env, SUNO_IMPORT_STATE: state, SUNO_IMPORT_OUT: out, SUNO_IMPORT_WRANGLER: join(here, "fake-wrangler.mjs"), FAKE_R2_DIR: r2 };

  const dry = execFileSync(process.execPath, [tool, music, "--dry-run"], { env, encoding: "utf8" });
  assert.match(dry, /matched to funkfuture\s+2/);
  assert.match(dry, /matched to xperimentalist\s+2/);
  assert.ok(!existsSync(r2), "dry run uploads nothing");
  assert.ok(!existsSync(join(state, "done.json")));
  const unmatched = readFileSync(join(out, "unmatched.txt"), "utf8");
  assert.match(unmatched, /nothing like this title\.mp3/);
  assert.match(unmatched, /morpheus \(1\)\.mp3\t\(same Suno song/);
  const skipped = readFileSync(join(out, "skipped.txt"), "utf8");
  assert.match(skipped, /broken\.mp3\tcould not be read/);
  assert.match(skipped, /too short\.mp3\tshorter than 30 seconds/);

  const real = execFileSync(process.execPath, [tool, music], { env, encoding: "utf8" });
  assert.match(real, /uploaded this run:\s+4/);
  const m = real.match(/manifest:\s+onus-radio\/(imports\/\d{8}T\d{6}Z\.json)/);
  assert.ok(m, real);
  const manifest = JSON.parse(readFileSync(join(r2, "onus-radio", m[1]), "utf8"));
  assert.equal(manifest.batch, m[1]);
  assert.equal(manifest.entries.length, 4);
  const calls = readFileSync(join(r2, "calls.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.ok(calls.every((c) => c.remote));
  for (const e of manifest.entries) {
    assert.match(e.key, /^radio\/[0-9a-f]{32}\.(mp3|m4a|wav)$/);
    assert.ok(existsSync(join(r2, "onus-radio", e.key)));
    assert.ok(e.duration_ms >= 30000);
    assert.ok(["9c592475-f8f6-448c-9a17-eafe7a322f90", "e7bd7daf-3ca9-4448-994e-96b903674b58"].includes(e.account_id));
    if (e.car_key) {
      assert.match(e.car_key, /^radio\/[0-9a-f]{32}\.mp3$/);
      assert.ok(existsSync(join(r2, "onus-radio", e.car_key)));
    }
    assert.equal(calls.find((c) => c.target === `onus-radio/${e.key}`).cache, "public, max-age=31536000, immutable");
  }
  const by = Object.fromEntries(manifest.entries.map((e) => [e.title, e]));
  assert.equal(by.morpheus.type, "audio/mpeg");
  assert.equal(by.morpheus.car_key, null, "a 128 kbps mp3 is its own car copy");
  assert.equal(by.hollow.type, "audio/wav");
  assert.ok(by.hollow.car_key, "a wav has a car copy");
  assert.equal(by.hollow.handle, "xperimentalist");
  assert.equal(by["half price"].type, "audio/mpeg", "flac becomes mp3");
  assert.equal(by["house on the moon"].type, "audio/mp4");
  assert.ok(by["house on the moon"].car_key, "an m4a has a car copy");
  assert.equal(by.hollow.file, "sub folder/hollow.wav");
  assert.deepEqual(readdirSync(join(state, "work")), [], "work files are cleaned up");

  const again = execFileSync(process.execPath, [tool, music], { env, encoding: "utf8" });
  assert.match(again, /done in an earlier run:\s+4/);
  assert.match(again, /uploaded this run:\s+0/);
  assert.match(again, /manifest:\s+none/);
});
