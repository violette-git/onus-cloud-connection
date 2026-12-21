// Checks the pure add-song rules for every tool (src/lib/features/songToolRules.ts) against the
// database's own rules in 20261221060000_onus_multitool_core.sql. Local only, demo data.
//
//   npm run test:song-tools
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { build } from "rolldown";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = join(root, "node_modules", ".cache", "song-tools-test");
mkdirSync(tmp, { recursive: true });
const file = join(tmp, `rules-${Date.now()}.mjs`);
await build({ input: join(root, "src/lib/features/songToolRules.ts"), platform: "node", logLevel: "warn", output: { file, format: "esm" } });
const R = await import(pathToFileURL(file).href);

const ID = "0f0e0d0c-0b0a-4908-8706-050403020100";
let passed = 0;
const failures = [];
const test = (name, fn) => {
  try {
    fn();
    passed++;
  } catch (e) {
    failures.push(`${name}: ${e?.stack ?? e}`);
  }
};

test("suno: needs a full song link, saved in its canonical form", () => {
  assert.ok(R.validateSongTool({ tool: "suno", sunoUrl: "" }).sunoUrl);
  assert.match(R.validateSongTool({ tool: "suno", sunoUrl: "https://suno.com/s/abc" }).sunoUrl, /Short links/);
  assert.deepEqual(R.validateSongTool({ tool: "suno", sunoUrl: `https://www.suno.com/song/${ID.toUpperCase()}?sh=1` }), {});
  const c = R.songToolColumns({ tool: "suno", sunoUrl: `https://www.suno.com/song/${ID}?sh=1`, sourceUrl: "https://x.example/" });
  assert.equal(c.suno_url, `https://suno.com/song/${ID}`);
  assert.equal(c.source_url, null, "Suno songs never carry source_url (songs_link_by_tool)");
});
test("other tools: link optional, on the tool's own site; Udio's link is required", () => {
  assert.deepEqual(R.validateSongTool({ tool: "treblo" }), {});
  assert.ok(R.validateSongTool({ tool: "treblo", sourceUrl: "https://evil.example/song" }).sourceUrl);
  assert.deepEqual(R.validateSongTool({ tool: "flow_music", sourceUrl: "https://flowmusic.app/s/1" }), {});
  assert.ok(R.validateSongTool({ tool: "udio" }).sourceUrl);
  assert.ok(R.validateSongTool({ tool: "udio", sourceUrl: "https://www.udio.com/about" }).sourceUrl);
  assert.deepEqual(R.validateSongTool({ tool: "udio", sourceUrl: "https://www.udio.com/songs/abc" }), {});
  assert.ok(R.validateSongTool({ tool: "other", sourceUrl: "http://plain.example/" }).sourceUrl, "https only");
  assert.ok(R.validateSongTool({ tool: "other", sourceUrl: "https://a.example/../b" }).sourceUrl);
  const c = R.songToolColumns({ tool: "treblo", sunoUrl: `https://suno.com/song/${ID}`, sourceUrl: "  " });
  assert.equal(c.suno_url, null);
  assert.equal(c.source_url, null);
});
test("plans, model version and AI label mirror the database checks", () => {
  assert.deepEqual(R.validateSongTool({ tool: "eleven_music", madePlan: "creator", modelVersion: "v1.5", aiLevel: "ai_core" }), {});
  assert.ok(R.validateSongTool({ tool: "suno", sunoUrl: `https://suno.com/song/${ID}`, madePlan: "creator" }).madePlan);
  assert.ok(R.validateSongTool({ tool: "other", madePlan: "pro" }).madePlan, "another tool has no plan list");
  assert.ok(R.validateSongTool({ tool: "treblo", modelVersion: "v6<script>" }).modelVersion);
  assert.ok(R.validateSongTool({ tool: "treblo", modelVersion: "x".repeat(41) }).modelVersion);
  assert.ok(R.validateSongTool({ tool: "treblo", aiLevel: "mostly" }).aiLevel);
  assert.ok(R.validateSongTool({ tool: "napster" }).tool);
});
test("the Enterprise box only counts for Eleven Music", () => {
  assert.equal(R.songToolColumns({ tool: "treblo", elevenEnterpriseLicense: true }).eleven_enterprise_license, false);
  assert.equal(R.songToolColumns({ tool: "eleven_music", elevenEnterpriseLicense: true }).eleven_enterprise_license, true);
});
test("radio preview follows tool_radio_ok and the plan's streaming rule", () => {
  assert.equal(R.radioPreview({ tool: "udio" }).ok, false);
  assert.equal(R.radioPreview({ tool: "eleven_music", madePlan: "creator" }).ok, false);
  assert.equal(R.radioPreview({ tool: "eleven_music", madePlan: "creator", elevenEnterpriseLicense: true }).ok, true);
  assert.equal(R.radioPreview({ tool: "suno", madePlan: "free" }).ok, false);
  assert.equal(R.radioPreview({ tool: "treblo", madePlan: "free" }).ok, true);
  for (const t of ["suno", "treblo", "flow_music", "eleven_music", "udio", "other"]) {
    assert.doesNotMatch(R.radioPreview({ tool: t }).text, /[\u2013\u2014]/, "no dashes in words people read");
  }
});

console.log(`song tool rules: ${passed} passed, ${failures.length} failed`);
if (failures.length) {
  for (const f of failures) console.error(`\nFAIL ${f}`);
  process.exit(1);
}
