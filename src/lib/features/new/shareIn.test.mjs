// Songs shared from another app: the name only where it is plainly said, the links, and taken once.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
registerHooks({
  resolve(name, ctx, next) {
    if (name.startsWith(".") && ctx.parentURL && !/\.\w+$/.test(name)) {
      const ts = new URL(`${name}.ts`, ctx.parentURL);
      if (existsSync(fileURLToPath(ts))) return next(ts.href, ctx);
    }
    return next(name, ctx);
  },
});
const { SHARED_EVENT, SHARED_PATH, giveBack, readShared, registerShareSource, sharedTitle, takeShared, tellShared } = await import("./shareIn.ts");
const { isSafeNext } = await import("../../safeNext.ts");
const L = "https://suno.com/song/0f0e0d0c-0b0a-4908-8706-000000000001";
const S = "https://suno.com/s/DemoShort1";
const share = (text, title = "", files = []) => ({ text, title, files });

test("the name is taken where the share plainly says it", () => {
  for (const [title, text, want] of [
    ["Demo Porch Light", L, "Demo Porch Light"],
    ["Demo Porch Light | Suno", S, "Demo Porch Light"],
    ["Demo Porch Light by @demo.maker | Suno", S, "Demo Porch Light"],
    ["Demo Porch Light - Suno", S, "Demo Porch Light"],
    ["Suno", `"Demo Porch Light" on Suno ${S}`, "Demo Porch Light"],
    ["", `\u201cDemo Porch Light\u201d by @demo on Suno\n${S}`, "Demo Porch Light"],
    ["", `Check out "Demo Stand by Me" by Demo Maker on Suno: ${S}`, "Demo Stand by Me"],
    ["", `Check out this song "Demo Porch Light" ${S}`, "Demo Porch Light"],
    ["", `Listen to Demo Porch Light on Suno ${S}`, "Demo Porch Light"],
    ["", `Listen to Demo Porch Light\n${S}`, "Demo Porch Light"],
    ["Listen to Demo Porch Light", S, "Demo Porch Light"],
    ["", `Check out Demo Porch Light: ${S}`, "Demo Porch Light"],
    ["", `Demo Porch Light on Suno\n\n${S}`, "Demo Porch Light"],
    ["For You", S, "For You"],
    ["Demo \u200bPorch\tLight\u202e", S, "Demo Porch Light"],
    ["\u00c9t\u00e9 \u{1F31E} 夏の歌", S, "\u00c9t\u00e9 \u{1F31E} 夏の歌"],
  ]) assert.equal(sharedTitle(title, text), want, `${title} / ${text}`);
});

test("anything unclear leaves the name to the person", () => {
  for (const [title, text] of [
    ["", S],
    ["", ""],
    ["Suno", S],
    ["suno ai", S],
    [S, S],
    ["suno.com/s/DemoShort1", ""],
    ["Share", S],
    ["Shared from Suno", S],
    ["Check out this song", S],
    ["Check out this song on Suno", S],
    ["Listen to my new song", S],
    ["A song made with Suno", S],
    ["Untitled", S],
    ["", `Check it out ${S}`],
    ["", `Listen to my new song about trains ${S}`],
    ["", `hey I made this last night ${S}`],
    ["", `Demo Porch Light\n${S}`], // could be a message
    ["", `Demo Maker made "Demo Porch Light" for you ${S}`],
    ["", `Listen to Demo Stand by Me on Suno ${S}`], // the name, or its maker? nobody can tell
    ["Demo Porch Light by Demo Maker | Suno", S],
    ["", `Check out Demo one. It took all night ${S}`],
    ["\u{1F3B5}", S],
    ["...", `*** ${S}`],
  ]) assert.equal(sharedTitle(title, text), "", `${title} / ${text}`);
});

test("shared words are only text, and short", () => {
  assert.equal(sharedTitle(`<img src=x onerror=alert(1)>`, S), `<img src=x onerror=alert(1)>`);
  assert.ok(sharedTitle(`"${"a".repeat(500)}"`, S).length <= 120);
  assert.ok(sharedTitle("b".repeat(5000), S).length <= 120);
  const t = Date.now();
  sharedTitle(`"${" by ".repeat(5000)}`, `listen to ${"- ".repeat(50_000)}${"\u201c".repeat(9000)}`);
  readShared({ title: "a ".repeat(90_000), text: "suno.com/".repeat(90_000) });
  assert.ok(Date.now() - t < 1000, "a silly share doesn't hold the page up");
});

test("one link with its name, a link in the title, and a list", () => {
  const one = (text, title) => readShared({ text, title }).links.map((l) => [l.url, l.title]);
  assert.deepEqual(one(`${S}?sh=x`, "Demo Porch Light"), [[S, "Demo Porch Light"]]);
  assert.deepEqual(one("", `Listen to Demo Porch Light on Suno ${L}`), [[L, "Demo Porch Light"]]);
  assert.deepEqual(one("Demo", S), [[S, ""]]);
  assert.deepEqual(one(`1. Demo one ${L}\n2. Demo two ${S}`, "My list"), [[L, "Demo one"], [S, "Demo two"]]);
  assert.deepEqual(one("https://suno.com/@demo.maker", "Demo Maker"), []);
  assert.deepEqual(one("https://example.com/x", "Demo page"), []);
});

test("a share is handed out once, whoever caught it", async () => {
  assert.equal(await takeShared(), null);
  let web = share(S, "Demo one");
  let app = null;
  const out = [registerShareSource(async () => { const s = web; web = null; await null; return s; }), registerShareSource(async () => { throw new Error("demo"); }), registerShareSource(async () => { const s = app; app = null; return s; })];
  const [a, b] = await Promise.all([takeShared(), takeShared()]);
  assert.deepEqual([a, b], [share(S, "Demo one"), null]);
  // Two shares before the box asked: both links, each with its own name.
  const file = new File(["demo"], "Demo.mp3", { type: "audio/mpeg" });
  web = share(`Listen to Demo two on Suno ${L}`, "", [file]);
  app = share(S, "Demo one");
  const both = await takeShared();
  assert.deepEqual(readShared(both).links.map((l) => [l.url, l.title]), [[L, "Demo two"], [S, "Demo one"]]);
  assert.deepEqual(both.files, [file]);
  web = share("", "", [file]);
  app = share(S, "Demo one");
  assert.deepEqual(readShared(await takeShared()).links.map((l) => l.title), ["Demo one"]);
  // The page went away while asking.
  giveBack(share(S, "Demo back"));
  assert.equal((await takeShared()).title, "Demo back");
  assert.equal(await takeShared(), null);
  app = { text: 5, title: null, files: undefined, lost: true };
  assert.deepEqual(await takeShared(), { text: "", title: "", files: [], lost: true });
  app = share("x".repeat(90_000), "y".repeat(9000), Array.from({ length: 90 }, () => file));
  const big = await takeShared();
  assert.ok(big.text.length <= 4000 && big.title.length <= 300 && big.files.length <= 20);
  const stuck = registerShareSource(async () => share(S));
  assert.equal((await takeShared()).title, "", "a source that never forgets doesn't hang the page");
  stuck();
  for (const off of out) off();
  web = share(S);
  assert.equal(await takeShared(), null);
});

test("an open box hears about a share, and the address survives signing in", () => {
  assert.equal(tellShared(), false);
  globalThis.window = new EventTarget();
  assert.equal(tellShared(), false);
  window.addEventListener(SHARED_EVENT, (e) => e.preventDefault());
  assert.equal(tellShared(), true);
  delete globalThis.window;
  assert.ok(isSafeNext(SHARED_PATH));
});
