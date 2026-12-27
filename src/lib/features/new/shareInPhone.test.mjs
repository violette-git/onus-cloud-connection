// The phone's half of songs shared from another app (src/native/shareIn.ts): files come over whole, each share once, and
// an app without the plugin runs none of it. Capacitor is a stand-in here.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
const CAP = `data:text/javascript,${encodeURIComponent("export const Capacitor = globalThis.__cap; export const registerPlugin = (name) => globalThis.__cap.Plugins[name];")}`;
registerHooks({
  resolve(name, ctx, next) {
    if (name === "@capacitor/core") return { url: CAP, shortCircuit: true };
    if (name.startsWith(".") && ctx.parentURL && !/\.\w+$/.test(name)) {
      const ts = new URL(`${name}.ts`, ctx.parentURL);
      if (existsSync(fileURLToPath(ts))) return next(ts.href, ctx);
    }
    return next(name, ctx);
  },
});

const waiting = [];
const done = [];
let heard = null;
let has = false;
const OnusShareIn = {
  take: async () => (waiting[0] ? { ...waiting[0] } : { id: null }),
  done: async ({ id }) => (done.push(id), void waiting.splice(0, waiting.findIndex((w) => w.id === id) + 1)),
  addListener: async (event, fn) => ((heard = event === "shared" ? fn : null), { remove: async () => void (heard = null) }),
};
globalThis.__cap = {
  isNativePlatform: () => true,
  isPluginAvailable: () => has,
  get PluginHeaders() { return has ? [{ name: "OnusShareIn", methods: [{ name: "take" }, { name: "done" }] }] : []; },
  convertFileSrc: (path) => `http://localhost/_capacitor_file_${path}`,
  Plugins: { OnusShareIn, OnusPlayer: {} },
};
const disk = { "/data/a": "demo song", "/data/b": "short" };
const asked = [];
globalThis.fetch = async (url) => {
  asked.push(url);
  const body = disk[url.replace("http://localhost/_capacitor_file_", "")];
  return new Response(body ?? "", { status: body ? 200 : 404 });
};
const { canShareIn, setUpShareIn, watchShareIn } = await import("../../../native/shareIn.ts");
const { SHARED_EVENT, SHARED_PATH, readShared, takeShared } = await import("./shareIn.ts");
const file = (path, name, size) => ({ path, name, mime: "audio/mpeg", size });

test("an app without the plugin runs none of it", async () => {
  assert.equal(canShareIn(), false);
  setUpShareIn();
  watchShareIn(() => assert.fail("nothing to hear"))();
  waiting.push({ id: "1", text: "x" });
  assert.equal(await takeShared(), null);
  waiting.length = 0;
});

test("a share comes over with its files, once, and the phone lets go of it", async () => {
  has = true;
  setUpShareIn();
  waiting.push({ id: "1", text: "https://suno.com/s/DemoShort1", title: "Demo song", lost: 0, files: [file("/data/a", "Demo.mp3", 9)] });
  const [a, b] = await Promise.all([takeShared(), takeShared()]);
  assert.deepEqual([a.text, a.title, a.lost ?? false, b], ["https://suno.com/s/DemoShort1", "Demo song", false, null]);
  assert.deepEqual([a.files[0].name, a.files[0].type, await a.files[0].text()], ["Demo.mp3", "audio/mpeg", "demo song"]);
  assert.deepEqual(done, ["1"]);
  assert.equal(await takeShared(), null);
});

test("a file that did not come over whole is said to be lost, and the rest still comes", async () => {
  waiting.push({ id: "2", text: "", title: "", lost: 0, files: [file("/data/gone", "Gone.mp3", 4), file("/data/b", "Cut.mp3", 500), file("/data/a", "Demo.mp3", 9)] });
  const s = await takeShared();
  assert.deepEqual([s.files.map((f) => f.name), s.lost], [["Demo.mp3"], true]);
  waiting.push({ id: "3", lost: 1 });
  assert.equal((await takeShared()).lost, true);
});

test("two shares that wait both come, each with its own words, and the phone lets go of both", async () => {
  waiting.push({ id: "4", text: "https://suno.com/s/DemoShort1", title: "Demo one" }, { id: "5", text: "https://suno.com/s/DemoShort2", title: "Demo two" });
  assert.deepEqual(readShared(await takeShared()).links.map((l) => l.title), ["Demo one", "Demo two"]);
  assert.deepEqual([waiting.length, done.slice(-2)], [0, ["4", "5"]]);
});

test("an open box takes it, and any other page goes to the box", async () => {
  globalThis.window = new EventTarget();
  const went = [];
  const stop = watchShareIn((path) => went.push(path));
  heard();
  assert.deepEqual(went, [SHARED_PATH]);
  let told = 0;
  window.addEventListener(SHARED_EVENT, (e) => { e.preventDefault(); told++; });
  heard();
  assert.deepEqual([went.length, told], [1, 1]);
  stop();
  await null;
  await new Promise((r) => setTimeout(r));
  assert.equal(heard, null);
  delete globalThis.window;
});
