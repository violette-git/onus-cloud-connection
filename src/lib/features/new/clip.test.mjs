import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { registerHooks } from "node:module";
import * as c from "./clip.ts";

// flyer.ts imports its neighbours without an ending, as the site's build does.
registerHooks({
  resolve(name, ctx, next) {
    if (name.startsWith(".") && ctx.parentURL && !/\.\w+$/.test(name)) {
      const ts = new URL(`${name}.ts`, ctx.parentURL);
      if (existsSync(fileURLToPath(ts))) return next(ts.href, ctx);
    }
    return next(name, ctx);
  },
});
const { ellipsize, fitTitle, flyerFilename } = await import("../../flyer.ts");

test("the clip always lies inside the song", () => {
  assert.equal(c.clampStart(200, 151), 136);
  assert.equal(c.clampStart(-3, 151), 0);
  assert.equal(c.clampStart(12.34, 151), 12.3);
  assert.equal(c.clampStart(NaN, 151), 0);
  assert.equal(c.clampStart(5, 9), 0);
  assert.equal(c.clampStart(5, Infinity), 0);
  for (const d of [15, 15.04, 63.77, 1932.5]) assert.ok(c.clampStart(1e6, d) + c.CLIP_S <= d + 1e-9, String(d));
});

test("opens on the part picked for the game, else a quarter in", () => {
  assert.equal(c.firstStart(184, 62000), 62);
  assert.equal(c.firstStart(184, 0), 0);
  assert.equal(c.firstStart(184, null), 46);
  assert.equal(c.firstStart(184, undefined), 46);
  assert.equal(c.firstStart(70, 62000), 55);
  assert.equal(c.firstStart(0, null), 0);
});

test("short songs give short clips", () => {
  assert.equal(c.clipLength(100), 15);
  assert.equal(c.clipLength(9), 9);
  assert.equal(c.clipLength(NaN), 15);
});

test("the sound fades in and out", () => {
  assert.equal(c.fade(0), 0);
  assert.equal(c.fade(0.125), 0.5);
  assert.equal(c.fade(5), 1);
  assert.ok(Math.abs(c.fade(14.7) - 0.5) < 1e-9);
  assert.equal(c.fade(15), 0);
  assert.equal(c.fade(9, 9), 0);
});

test("picks MP4 first and WebM when that is all there is", () => {
  assert.equal(c.clipType(() => true), "video/mp4;codecs=avc1.42E028,mp4a.40.2");
  assert.equal(c.clipType((t) => t.startsWith("video/webm")), "video/webm;codecs=vp9,opus");
  assert.equal(c.clipType((t) => t === "video/mp4"), "video/mp4");
  assert.equal(c.clipType(() => false), null);
  assert.equal(c.clipEnding("video/mp4"), "mp4");
  assert.equal(c.clipEnding("video/webm;codecs=vp9,opus"), "webm");
});

const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
const apart = (a, b) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;

test("every word and the cover stay where the apps leave room", () => {
  for (const shape of ["tall", "square"])
    for (const look of ["signal", "print", "tape"]) {
      const l = c.clipLayout(shape, look);
      const name = `${shape} ${look}`;
      assert.deepEqual([l.w, l.h], shape === "tall" ? [1080, 1920] : [1080, 1080], name);
      if (shape === "tall") assert.ok(l.safe.y >= 220 && l.h - (l.safe.y + l.safe.h) >= 380, name);
      const handle = { x: l.handle.x, y: l.handle.y - 34, w: l.handle.w, h: 44 };
      const tags = { x: l.tags.x, y: l.tags.y - 34, w: l.tags.right - l.tags.x, h: 68 };
      for (const [what, box] of Object.entries({ art: l.art, title: l.title, handle, tags })) assert.ok(inside(box, l.safe), `${name}: ${what}`);
      assert.ok(apart(l.title, l.art) && apart(l.title, handle) && apart(l.title, tags) && apart(tags, handle), `${name}: nothing overlaps`);
    }
});

/** Every letter is 0.45 of the type size wide. */
const pen = () => ({
  font: "",
  fontStretch: "",
  measureText(t) {
    return { width: Array.from(t).length * 0.45 * Number(/(\d+)px/.exec(this.font)[1]) };
  },
});

test("titles fit their box at any length", () => {
  for (const shape of ["tall", "square"])
    for (const look of ["signal", "print", "tape"])
      for (const title of ["Yo", "Night Bus Home", "A deliberately long title to test how it wraps on a phone", "W".repeat(140), "word ".repeat(60)]) {
        const l = c.clipLayout(shape, look);
        const ctx = pen();
        const fit = fitTitle(ctx, title, l.title.w, l.title.h, l.titleLines, ...l.type);
        assert.ok(fit.lines.length <= l.titleLines && fit.size >= l.type[1] && fit.size <= l.type[0]);
        assert.ok(fit.lines.length * fit.size * 0.94 <= l.title.h + 1, `${shape} ${look} ${title.slice(0, 20)} is ${fit.lines.length} lines of ${fit.size}`);
        for (const line of fit.lines) assert.ok(ctx.measureText(line).width * fit.squeeze <= l.title.w + 1);
      }
  const ctx = pen();
  ctx.font = "600 100px x";
  assert.equal(ellipsize(ctx, "abcdef", 200, 1), "abc…");
});

test("file names and the address the phone app opens", () => {
  assert.equal(flyerFilename("Night Bus: Home!"), "onus-flyer-night-bus-home.png");
  assert.equal(flyerFilename("Night Bus: Home!", "clip", "mp4"), "onus-clip-night-bus-home.mp4");
  assert.equal(c.clipPage("abc"), "https://onus.social/songs/abc#clip");
});

test("the still picture shows a hit, away from the end card", () => {
  const hit = (t) => (Math.abs(t - 70) < 0.06 ? 1 : 0);
  assert.ok(Math.abs(c.bestMoment(hit, 62, 15) - 70) < 0.1);
  assert.equal(c.bestMoment(() => 0, 0, 15), 6);
  assert.ok(c.bestMoment((t) => t, 0, 15) < 15 - c.END_S);
});

test("no long dashes in the maker's words", () => {
  for (const f of ["./clip.ts", "../../clip/draw.ts", "../../clip/record.ts", "../../../components/ClipMaker.tsx"]) assert.doesNotMatch(readFileSync(new URL(f, import.meta.url), "utf8"), /[\u2013\u2014]/);
});
