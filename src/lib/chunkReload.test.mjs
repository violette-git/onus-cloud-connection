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
const { isChunkLoadError, shouldReload, siteFileIn, entryOf, filesReady, sameScreens, RELOAD_GAP_MS } = await import(pathToFileURL(out).href);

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

test("knows a site file and the home page's own script", () => {
  assert.equal(siteFileIn("TypeError: Failed to fetch dynamically imported module: https://app.onus.social/assets/Tabs-Ab_1-.js"), "/assets/Tabs-Ab_1-.js");
  assert.equal(siteFileIn("Unable to preload CSS for /assets/index-x.css"), "/assets/index-x.css");
  assert.equal(siteFileIn("Importing a module script failed."), null);
  assert.equal(entryOf('<script type="module" crossorigin src="/assets/index-1.js"></script>'), "/assets/index-1.js");
});

test("reloads when the files are really there, not when the home page answers in their place", async () => {
  const site = (entry, html = []) => {
    const asked = [];
    const get = async (url, init) => {
      asked.push([url, init?.cache]);
      const page = url === "/" || html.includes(url);
      return { ok: true, headers: new Headers({ "content-type": page ? "text/html; charset=utf-8" : "text/javascript" }), text: async () => `<script type="module" src="${entry}"></script>` };
    };
    return { get, asked };
  };
  const mine = ["/assets/index-1.js", "/assets/Tabs-1.js"];
  const good = site("/assets/index-1.js");
  assert.equal(await filesReady("/assets/index-1.js", mine, good.get), true);
  assert.deepEqual(good.asked.slice(1).map((a) => a[1]), ["reload", "reload"], "past the browser's own copy");
  assert.equal(await filesReady("/assets/index-1.js", mine, site("/assets/index-1.js", ["/assets/Tabs-1.js"]).get), false);
  // A newer version is up: this page's own files may be gone for good, only the new first file counts.
  assert.equal(await filesReady("/assets/index-1.js", mine, site("/assets/index-2.js", mine).get), true);
  assert.equal(await filesReady("/assets/index-1.js", mine, site("/assets/index-2.js", ["/assets/index-2.js"]).get), false);
  assert.equal(await filesReady("/assets/index-1.js", mine, async () => { throw new TypeError("offline"); }), false);
});

test("after an update, waits for the new version of the screen that would not load", async () => {
  const first = 'const d=["assets/Radio-New_2-ab.js","assets/Radio-Cs8nK2jH.css","assets/RadioHosts-abcdefgh.js"]';
  assert.deepEqual(sameScreens(["/assets/Radio-Old1xyzw.js"], first), ["/assets/Radio-New_2-ab.js"]);
  const get = (late) => async (url) => ({
    ok: true,
    headers: new Headers({ "content-type": url === "/" || late.includes(url) ? "text/html" : "text/javascript" }),
    text: async () => (url === "/" ? '<script type="module" src="/assets/index-2.js"></script>' : first),
  });
  const gone = ["/assets/Radio-Old1xyzw.js"];
  assert.equal(await filesReady("/assets/index-1.js", [], get(["/assets/Radio-New_2-ab.js"]), gone), false);
  assert.equal(await filesReady("/assets/index-1.js", [], get([]), gone), true);
});
