// The importer working from a plan file: which files go up, which are left out and why, and a dropped connection.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ffmpeg from "ffmpeg-static";
import { readPlan } from "../import.mjs";
import { matchFile, buildIndex, sunoIdIn } from "../match.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const tool = join(here, "..", "import.mjs");
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function tone(path, secs, link) {
  const tags = link ? ["-metadata", `comment=https://suno.com/song/${link}`] : [];
  execFileSync(ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", `sine=frequency=440:duration=${secs}`, "-ar", "8000", ...tags, path]);
}

test("the link inside a file wins over its name", () => {
  assert.equal(sunoIdIn(`WOAS\0https://suno.com/song/${id(7)}TPE1`), id(7));
  assert.equal(sunoIdIn("no link"), null);
  const index = buildIndex([{ id: id(1), title: "all the lights", handle: "funkfuture" }, { id: id(2), title: "give you all of the lights", handle: "funkfuture" }]);
  assert.equal(matchFile("all the lights.mp3", 1000, index, id(2)).clip.id, id(2));
  assert.equal(matchFile("all the lights.mp3", 1000, index).clip.id, id(1));
});

test("the phone plan is well formed", async () => {
  const plan = await readPlan(join(here, "..", "plans", "phone-songs.json"));
  assert.equal(new Set(plan.clips.map((c) => c.id)).size, plan.clips.length);
  assert.ok(plan.clips.every((c) => c.duration_ms > 0 && c.title));
});

test("a plan run uploads only the songs that want a file, and carries on after a dropped connection", () => {
  const root = mkdtempSync(join(tmpdir(), "plan-import-"));
  const music = join(root, "ONUS phone songs");
  mkdirSync(music);
  const clip = (n, title, secs, file, note) => ({ id: id(n), title, handle: "funkfuture", duration_ms: secs * 1000, explicit: false, play_count: 1, file, note });
  writeFileSync(
    join(root, "plan.json"),
    JSON.stringify({
      made_at: "test",
      first: [id(3)],
      leave_out: ["not this one _.wav", "long nam*"],
      clips: [clip(1, "two takes", 31, "wants"), clip(2, "two takes", 45, "wants"), clip(3, "renamed since", 33, "wants"), clip(4, "done already", 32, "has"), clip(5, "ask first", 32, "hold", "someone else's song"), clip(6, "wrong length", 90, "wants"), clip(7, "not this one", 34, "wants"), clip(8, "long name, cut short", 35, "wants")],
    }),
  );
  tone(join(music, "two takes.wav"), 45);
  tone(join(music, "two takes (1).wav"), 31);
  tone(join(music, "two takes (2).wav"), 45);
  tone(join(music, "old name.mp3"), 33, id(3));
  tone(join(music, "done already.wav"), 32);
  tone(join(music, "ask first.wav"), 32);
  tone(join(music, "wrong length.wav"), 40);
  tone(join(music, "two takes (3).mp3"), 31, id(99));
  tone(join(music, "merged-audio.wav"), 40);
  tone(join(music, "not this one _.wav"), 34);
  tone(join(music, "long name, cut short.wav"), 35);

  const out = join(root, "out");
  mkdirSync(out);
  const r2 = join(root, "r2");
  const env = { ...process.env, SUNO_IMPORT_STATE: join(root, "state"), SUNO_IMPORT_OUT: out, SUNO_IMPORT_WRANGLER: join(here, "fake-wrangler.mjs"), FAKE_R2_DIR: r2, SUNO_IMPORT_WAITS: "0.01,0.01" };
  const go = (more) => spawnSync(process.execPath, [tool, music, "--plan", join(root, "plan.json")], { env: { ...env, ...more }, encoding: "utf8" });

  // the connection is gone: nothing is lost, nothing counts as done
  const off = go({ FAKE_R2_FAIL: "all" });
  assert.match(off.stdout, /uploaded this run:\s+0/);
  assert.ok(!existsSync(join(r2, "onus-radio")));

  // it comes back, but every first try still fails
  const on = go({ FAKE_R2_FAIL: "first" });
  assert.match(on.stdout, /uploaded this run:\s+3/, on.stdout + on.stderr);
  const keys = [...new Set([...on.stdout.matchAll(/onus-radio\/(imports\/[^\s,]+\.json)/g)].map((m) => m[1]))];
  const lists = keys.map((k) => JSON.parse(readFileSync(join(r2, "onus-radio", k), "utf8")).entries);
  assert.deepEqual(lists.map((l) => l.length), [1, 2], "the first song goes live before the rest");
  assert.equal(lists[0][0].suno_id, id(3));
  const entries = lists.flat();
  const got = Object.fromEntries(entries.map((e) => [e.file, e.suno_id]));
  assert.deepEqual(got, { "two takes.wav": id(2), "two takes (1).wav": id(1), "old name.mp3": id(3) });

  const skipped = readFileSync(join(out, "skipped.txt"), "utf8");
  assert.match(skipped, /two takes \(2\)\.wav\trepeat of another file/);
  assert.match(skipped, /done already\.wav\tONUS already has/);
  assert.match(skipped, /ask first\.wav\twaits for him: someone else's song/);
  assert.match(skipped, /not this one _\.wav\the said to leave/);
  assert.match(skipped, /long name, cut short\.wav\the said to leave/);
  assert.match(skipped, /wrong length\.wav\tlength does not fit/);
  const unmatched = readFileSync(join(out, "unmatched.txt"), "utf8");
  assert.match(unmatched, /merged-audio\.wav/);
  assert.match(unmatched, /two takes \(3\)\.mp3\t\(its Suno link is not in the plan/);

  // running it again adds nothing
  assert.match(go().stdout, /uploaded this run:\s+0/);
});
