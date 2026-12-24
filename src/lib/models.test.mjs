// npm run test:models
import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "rolldown";

const here = dirname(fileURLToPath(import.meta.url));
const tmp = join(here, "..", "..", "node_modules", ".cache", "models-test");
mkdirSync(tmp, { recursive: true });
const out = join(tmp, `models-${Date.now()}.mjs`);
await build({ input: join(here, "models.ts"), platform: "node", logLevel: "warn", output: { file: out, format: "esm" } });
const { aiTag, modelFromBytes, modelTag, normalizeModel } = await import(pathToFileURL(out).href);

test("normalizes Suno spellings to one", () => {
  assert.equal(normalizeModel("suno", "V5"), "v5");
  assert.equal(normalizeModel("suno", "suno v5.5"), "v5.5");
  assert.equal(normalizeModel("suno", "v6-mini"), "v6 mini");
  assert.equal(normalizeModel("suno", "v4.5+"), "v4.5+");
  assert.equal(normalizeModel("suno", "chirp-bluejay-t2"), "v4.5+");
  assert.equal(normalizeModel("suno", "chirp-crow"), "v5");
  assert.equal(normalizeModel("suno", "chirp-somethingnew"), null);
  assert.equal(normalizeModel("suno", "  "), null);
  assert.equal(normalizeModel("suno", null), null);
  assert.equal(normalizeModel("suno", "<b>"), null);
});

test("other tools keep their own words", () => {
  assert.equal(normalizeModel("udio", "Udio v1.5"), "v1.5");
  assert.equal(normalizeModel("other", "MusicGen large"), "MusicGen large");
});

test("tag words", () => {
  assert.equal(modelTag("suno", "v5"), "Suno v5");
  assert.equal(modelTag("flow_music", "2"), "Flow v2");
  assert.equal(modelTag("other", "Lyria 2"), "Lyria 2");
  assert.equal(modelTag("suno", null), null);
  assert.equal(aiTag("ai_generated").short, "AI");
  assert.equal(aiTag("ai_core").short, "AI+Human");
  assert.equal(aiTag(null), null);
});

test("reads systemVersion from a content credential", () => {
  const enc = new TextEncoder();
  const v = enc.encode("v5.5");
  const bytes = new Uint8Array([...enc.encode("xxjsystemNamedSunomsystemVersion"), 0x60 + v.length, ...v, 0, 1, 2]);
  assert.equal(modelFromBytes(bytes), "v5.5");
  const old = enc.encode("chirp-bluejay-t2");
  assert.equal(modelFromBytes(new Uint8Array([...enc.encode("msystemVersion"), 0x60 + old.length, ...old])), "v4.5+");
  assert.equal(modelFromBytes(enc.encode("no credential here")), null);
});

test("shows the tool when the model version is not known", async () => {
  const { madeTag, toolTag } = await import(pathToFileURL(out).href);
  assert.deepEqual(madeTag("suno", "v5"), { text: "Suno v5", exact: true });
  assert.deepEqual(madeTag("suno", null), { text: "Suno", exact: false });
  assert.deepEqual(madeTag("flow_music", null), { text: "Flow", exact: false });
  assert.equal(madeTag("other", null), null);
  assert.equal(madeTag(null, null), null);
  assert.equal(toolTag("not-a-tool"), null);
});
