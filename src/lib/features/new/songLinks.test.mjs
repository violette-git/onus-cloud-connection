// A pile of pasted links: finding them all, the names people paste with them, and looking short ones up at a pace.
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
const { PASTE_MOST, hasSongLink, makeLine, pageTool, readPaste, readSongPages } = await import("./songLinks.ts");
const id = (n) => `0f0e0d0c-0b0a-4908-8706-${String(n).padStart(12, "0")}`;
const full = (n) => `https://suno.com/song/${id(n)}`;

test("a whole list, short and full links together, each one once", () => {
  const { links, more } = readPaste(`${full(1)}\nsuno.com/s/DemoCode2 , ${full(1)}?sh=x\r\nhttps://www.suno.com/s/DemoCode3.\nhttps://suno.com/@demo https://example.com/x`);
  assert.deepEqual(links.map((l) => [l.url, l.sunoId, l.code]), [[full(1), id(1), null], ["https://suno.com/s/DemoCode2", null, "DemoCode2"], ["https://suno.com/s/DemoCode3", null, "DemoCode3"]]);
  assert.equal(more, 0);
  assert.deepEqual(readPaste("nothing here"), { links: [], more: 0 });
  const long = readPaste(Array.from({ length: PASTE_MOST + 5 }, (_, n) => full(n)).join(" "));
  assert.deepEqual([long.links.length, long.more], [PASTE_MOST, 5]);
});

test("a name said plainly beside the link is kept, a message around it is not", () => {
  const title = (text) => readPaste(text).links[0].title;
  for (const [text, want] of [
    [`Listen to Demo Porch Light on Suno ${full(1)}`, "Demo Porch Light"],
    [`Check out Demo Porch Light by @demo on Suno: ${full(1)}`, "Demo Porch Light"],
    [`Demo Porch Light - ${full(1)}`, "Demo Porch Light"],
    [`Demo Porch Light (live) - part 2: ${full(1)}`, "Demo Porch Light (live) - part 2"],
    [`12. Demo Porch Light ${full(1)}`, "Demo Porch Light"],
    [`- "Demo Porch Light" | ${full(1)}`, "Demo Porch Light"],
    [`Demo Porch Light\t${full(1)}`, "Demo Porch Light"],
    [`4\tDemo Porch Light\t${full(1)}`, "Demo Porch Light"],
    [`first line - \n${full(1)}`, ""],
    [`hey here is one I made last night ${full(1)}`, ""],
    [`Link: ${full(1)}`, ""],
    [`check it out: ${full(1)}`, ""],
    [`${full(2)} ${full(1)}`, ""],
    [full(1), ""],
  ]) assert.equal(title(text), want, text);
});

test("links to songs on other sites are found, with the tool their site stands for", () => {
  const tube = "https://www.youtube.com/watch?v=abcdefghijk";
  const { pages, more } = readSongPages(`Demo Porch Light - ${tube}\nhttps://treblo.com/song/demo, http://www.udio.com/songs/demo.\n${tube} https://flowmusic.app/demo https://elevenlabs.io/demo\n${full(1)} https://example.com/x`);
  assert.deepEqual(pages.map((p) => [p.url, p.tool, p.title]), [
    [tube, "other", "Demo Porch Light"],
    ["https://treblo.com/song/demo", "treblo", ""],
    ["https://www.udio.com/songs/demo", "udio", ""],
    ["https://flowmusic.app/demo", "flow_music", ""],
    ["https://elevenlabs.io/demo", "eleven_music", ""],
  ]);
  assert.equal(more, 0);
  for (const no of [full(1), "https://suno.com/s/DemoCode2", "https://example.com/x", "https://www.youtube.com/@demo", "https://treblo.com.evil.example/song", ""]) assert.equal(pageTool(no), null, no);
  assert.deepEqual([hasSongLink("nothing here"), hasSongLink(full(1)), hasSongLink(`hear ${tube}`)], [false, true, true]);
  const long = readSongPages(Array.from({ length: PASTE_MOST + 2 }, (_, n) => `https://treblo.com/song/${n}`).join("\n"));
  assert.deepEqual([long.pages.length, long.more], [PASTE_MOST, 2]);
});

test("short links go through at a pace, and wait when the minute is used up", async () => {
  let t = 1000;
  const slept = [];
  const asked = [];
  const line = makeLine(async (code) => (asked.push([code, t]), { ok: true, url: `u/${code}` }), { perMinute: 5, atOnce: 1, now: () => t, sleep: async (ms) => void (slept.push(ms), (t += ms)) });
  const got = [];
  const waits = [];
  await line(Array.from({ length: 12 }, (_, n) => `c${n}`), (code, a) => got.push([code, a.ok]), { waiting: (on) => waits.push(on) });
  assert.equal(got.length, 12);
  assert.equal(slept.length, 2);
  for (const [, at] of asked) assert.ok(asked.filter(([, x]) => x > at - 60_000 && x <= at).length <= 5);
  assert.deepEqual(waits, [true, false, true, false]);
  await line(["again"], () => undefined);
  assert.equal(slept.length, 2);
});

test("busy is tried again after a rest, then given up on, and other answers are told at once", async () => {
  let t = 0;
  let busy = 2;
  const opts = { now: () => t, sleep: async (ms) => void (t += ms) };
  const answers = new Map();
  await makeLine(async (code) => (code === "slow" && busy-- > 0 ? { ok: false, problem: "busy" } : code === "gone" ? { ok: false, problem: "not_found" } : { ok: true, url: code }), opts)(["slow", "gone", "good"], (c, a) => answers.set(c, a));
  assert.deepEqual([answers.get("slow").ok, answers.get("gone").problem, answers.get("good").ok], [true, "not_found", true]);
  assert.ok(t >= 60_000);
  let last;
  await makeLine(async () => ({ ok: false, problem: "busy" }), opts)(["never"], (_, a) => (last = a));
  assert.deepEqual(last, { ok: false, problem: "busy" });
});

test("stops when the page is gone", async () => {
  let n = 0;
  await makeLine(async () => (n++, { ok: true, url: "" }), { atOnce: 1 })(["a", "b", "c"], () => assert.fail("told a page that is gone"), { gone: () => n > 0 });
  assert.equal(n, 1);
});
