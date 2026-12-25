import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const HERE = dirname(fileURLToPath(import.meta.url));
const { songs } = JSON.parse(readFileSync(join(HERE, "..", "onus-songs.json"), "utf8"));

test("each kind of file lands in the right place", () => {
  const out = mkdtempSync(join(tmpdir(), "pccmp-"));
  const has = songs.find((s) => s.title === "swervin");
  const link = songs.find((s) => !s.audio && s.title === "zoom zoom");
  let g = 0;
  const f = (path, ms, o = {}) => ({ path, size: 5e6, ms, codec: "mp3", kbps: 190, tags: {}, suno: null, kind: "song-length", group: ++g, ...o });
  const files = [
    f("C:\\m\\swervin (1).mp3", has.ms),
    f("C:\\m\\swervin (Vocals).wav", has.ms),
    f("C:\\m\\swervin.mp3", has.ms - 60000),
    f("C:\\m\\zoom zoom.mp3", link.ms),
    f("C:\\m\\some name.mp3", 90000, { suno: link.id }),
    f("C:\\m\\Old Gem.mp3", 181000),
    f("C:\\m\\Band - Hit.mp3", 200000, { tags: { artist: "Some Band", album: "Hits" } }),
    f("C:\\m\\who knows.mp3", 200000),
    f("C:\\m\\new link.mp3", 200000, { suno: "11111111-2222-3333-4444-555555555555" }),
    { path: "C:\\OneDrive\\zoom zoom.mp3", size: 5e6, kind: "online-only" },
  ];
  const clip = { id: "aaaaaaaa-2222-3333-4444-555555555555", title: "old gem!", handle: "funkfuture", play_count: 1, duration_ms: 180900 };
  const res = { version: 1, summary: {}, files, small: {}, zips: [], videos: [], packed: [], imports: [{ dir: "x", done: null, suno: { funkfuture: { fetched_at: "2026-12-21T00:00:00Z", clips: [clip] }, xperimentalist: null } }] };
  writeFileSync(join(out, "pc-songs-result.json.gz"), gzipSync(JSON.stringify(res)));
  execFileSync(process.execPath, [join(HERE, "..", "compare.mjs"), out]);
  const c = JSON.parse(readFileSync(join(out, "compared.json"), "utf8"));
  const where = (n) => c.songs.find((s) => s.files.some((p) => p.endsWith(`\\${n}`)))?.where;
  assert.equal(where("swervin (1).mp3"), "on-onus");
  assert.equal(where("swervin (Vocals).wav"), "part");
  assert.equal(where("swervin.mp3"), "other-version");
  assert.equal(where("zoom zoom.mp3"), "needs-audio");
  assert.equal(where("some name.mp3"), "needs-audio");
  assert.equal(where("Old Gem.mp3"), "not-on-onus");
  assert.equal(where("Band - Hit.mp3"), "other-people");
  assert.equal(where("who knows.mp3"), "cant-tell");
  assert.equal(where("new link.mp3"), "suno-unknown");
  assert.equal(c.online[0].where, "needs-audio");
  assert.match(readFileSync(join(out, "songs-to-pick.txt"), "utf8"), /ONUS Rush/);
  rmSync(out, { recursive: true, force: true });
});
