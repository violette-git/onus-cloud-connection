// npm run test:chunk-reload
import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "rolldown";

const here = dirname(fileURLToPath(import.meta.url));
const tmp = join(here, "..", "..", "node_modules", ".cache", "chunk-reload-test");
mkdirSync(tmp, { recursive: true });
const out = join(tmp, `chunk-${Date.now()}.mjs`);
await build({ input: join(here, "chunkReload.ts"), platform: "node", logLevel: "warn", output: { file: out, format: "esm" } });
const { isChunkLoadError, shouldReload, RELOAD_GAP_MS } = await import(pathToFileURL(out).href);

const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };

test("spots version-change errors only", () => {
  assert.ok(isChunkLoadError(new TypeError("Failed to fetch dynamically imported module: https://onus.social/assets/Explore-x.js")));
  assert.ok(isChunkLoadError(new TypeError("Importing a module script failed.")));
  assert.ok(isChunkLoadError(new Error("error loading dynamically imported module: https://x/y.js")));
  assert.ok(!isChunkLoadError(new Error("Cannot read properties of undefined")));
  assert.ok(!isChunkLoadError(null));
});

test("reloads once, then not again for 10 minutes, so it can never loop", () => {
  const s = mem();
  assert.equal(shouldReload(s, 1_000_000), true);
  assert.equal(shouldReload(s, 1_000_500), false);
  assert.equal(shouldReload(s, 1_000_000 + RELOAD_GAP_MS - 1), false);
  assert.equal(shouldReload(s, 1_000_000 + RELOAD_GAP_MS + 1), true);
});

test("never reloads when storage is missing, blocked or does not keep the value", () => {
  assert.equal(shouldReload(null, 5), false);
  assert.equal(shouldReload({ getItem: () => { throw new Error("blocked"); }, setItem: () => {} }, 5), false);
  assert.equal(shouldReload({ getItem: () => null, setItem: () => {} }, 5), false);
});
