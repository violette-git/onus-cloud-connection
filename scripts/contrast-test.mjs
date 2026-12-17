// Checks for the custom profile color helpers (src/lib/contrast.ts and accentStyle in src/lib/accent.ts).
//
//   npm run test:contrast
//
// Pure math, no network, no database.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { build } from "rolldown";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tmp = join(root, "node_modules", ".cache", "contrast-test");
mkdirSync(tmp, { recursive: true });

async function bundle(input, name) {
  const file = join(tmp, `${name}-${Date.now()}.mjs`);
  await build({ input: join(root, input), platform: "node", logLevel: "warn", external: ["react"], output: { file, format: "esm" } });
  return import(pathToFileURL(file).href);
}

const C = await bundle("src/lib/contrast.ts", "contrast");
const A = await bundle("src/lib/accent.ts", "accent");

let passed = 0;
const failures = [];
function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (e) {
    failures.push(`${name}: ${e?.stack ?? e}`);
  }
}
const near = (a, b, eps = 0.01) => Math.abs(a - b) <= eps;

/** "H S% L%" channels back to hex, the way the browser reads hsl(var(--acc-text)). */
function channelsToHex(ch) {
  const [h, s, l] = ch.replace(/%/g, "").split(/\s+/).map(Number);
  return C.hslToHex({ h, s, l });
}

test("normalizeHex accepts the usual ways to write a color", () => {
  assert.equal(C.normalizeHex("#ABCDEF"), "#abcdef");
  assert.equal(C.normalizeHex("abcdef"), "#abcdef");
  assert.equal(C.normalizeHex(" #a1b2c3 "), "#a1b2c3");
  assert.equal(C.normalizeHex("#abc"), "#aabbcc");
  assert.equal(C.normalizeHex("#abcd"), null);
  assert.equal(C.normalizeHex("red"), null);
  assert.equal(C.normalizeHex("#ggg000"), null);
  assert.equal(C.normalizeHex(""), null);
  assert.equal(C.normalizeHex(null), null);
});

test("every normalized color matches the database check ^#[0-9a-f]{6}$", () => {
  for (const v of ["#ABCDEF", "fff", "#123456", "00FF7F"]) assert.match(C.normalizeHex(v), /^#[0-9a-f]{6}$/);
});

test("contrast ratio matches known WCAG values", () => {
  assert.ok(near(C.contrastRatio("#000000", "#ffffff"), 21));
  assert.ok(near(C.contrastRatio("#ffffff", "#ffffff"), 1));
  // #767676 on white is the classic 4.54:1
  assert.ok(near(C.contrastRatio("#767676", "#ffffff"), 4.54, 0.01));
  // order does not matter
  assert.equal(C.contrastRatio("#336699", "#1b1a15"), C.contrastRatio("#1b1a15", "#336699"));
});

test("hex and HSL round trip", () => {
  for (const hex of ["#000000", "#ffffff", "#d7ff3f", "#ff5aa8", "#336699", "#7d7563", "#0e0d0b"]) {
    assert.equal(C.hslToHex(C.hexToHsl(hex)), hex, hex);
    assert.equal(channelsToHex(C.hslChannels(hex)), hex, `${hex} channels`);
  }
});

test("blend at 0 and 1 gives the two colors", () => {
  assert.equal(C.blend("#ff0000", "#000000", 1), "#ff0000");
  assert.equal(C.blend("#ff0000", "#000000", 0), "#000000");
  assert.equal(C.blend("#ffffff", "#000000", 0.5), "#808080");
});

test("a bright color is readable as is", () => {
  const c = C.checkAccent("#d7ff3f");
  assert.equal(c.readable, true);
  assert.equal(c.text, "#d7ff3f");
  assert.ok(c.ratio >= 4.5);
});

test("a dark color fails and gets a lighter readable shade", () => {
  for (const hex of ["#123456", "#000000", "#3b0a45", "#7a1f1f", "#0000ff", "#1b1a15"]) {
    const c = C.checkAccent(hex);
    assert.equal(c.readable, false, `${hex} should fail`);
    assert.ok(c.ratio < 4.5, `${hex} ratio ${c.ratio}`);
    assert.notEqual(c.text, c.base);
    const surfaces = C.accentSurfaces(c.base);
    assert.ok(C.worstContrast(c.text, surfaces) >= 4.5, `${hex} -> ${c.text} still fails`);
    // lighter, never darker
    assert.ok(C.luminance(c.text) > C.luminance(c.base), `${hex} -> ${c.text} is not lighter`);
  }
});

test("the readable shade keeps the hue when the color has one", () => {
  const before = C.hexToHsl("#123456");
  const after = C.hexToHsl(C.checkAccent("#123456").text);
  assert.ok(Math.abs(before.h - after.h) < 3, `hue moved from ${before.h} to ${after.h}`);
});

test("the readable shade is the nearest one (a little darker would fail)", () => {
  const c = C.checkAccent("#3b0a45");
  const hsl = C.hexToHsl(c.text);
  const darker = C.hslToHex({ ...hsl, l: hsl.l - 1.5 });
  assert.ok(C.worstContrast(darker, C.accentSurfaces(c.base)) < 4.5 + 0.05);
});

test("the badge fill counts as a surface", () => {
  const s = C.accentSurfaces("#ff0000");
  assert.equal(s.length, 4);
  assert.equal(s[3], C.blend("#ff0000", "#1b1a15", 0.14));
});

test("inkOn picks the readable check mark color", () => {
  assert.equal(C.inkOn("#ffffff"), "#000000");
  assert.equal(C.inkOn("#000000"), "#ffffff");
  assert.equal(C.inkOn("#d7ff3f"), "#000000");
});

test("formatRatio never rounds a failing ratio up to a pass", () => {
  assert.equal(C.formatRatio(4.49), "4.4:1");
  assert.equal(C.formatRatio(4.5), "4.5:1");
  assert.equal(C.formatRatio(21), "21.0:1");
});

test("accentStyle: a custom color always gives readable text, after the CSS round trip", () => {
  for (const hex of ["#123456", "#000000", "#ff0000", "#00ff00", "#0000ff", "#808080", "#ffffff", "#5a3e00", "#d7ff3f"]) {
    const style = A.accentStyle("violet", hex);
    const text = channelsToHex(style["--acc-text"]);
    const base = channelsToHex(style["--acc"]);
    assert.equal(base, hex, `${hex} base kept`);
    assert.ok(C.worstContrast(text, C.accentSurfaces(base)) >= 4.5, `${hex} -> ${text}`);
  }
});

test("accentStyle: presets keep working, and a bad custom value falls back to the preset", () => {
  assert.deepEqual(A.accentStyle("teal"), { "--acc": A.ACCENT_TONES.teal.base, "--acc-text": A.ACCENT_TONES.teal.text });
  assert.deepEqual(A.accentStyle("teal", null), A.accentStyle("teal"));
  assert.deepEqual(A.accentStyle("teal", "not a color"), A.accentStyle("teal"));
  assert.deepEqual(A.accentStyle("nope"), A.accentStyle("violet"));
});

test("every preset text tone is readable on ONUS surfaces", () => {
  for (const [name, tone] of Object.entries(A.ACCENT_TONES)) {
    const text = channelsToHex(tone.text);
    const base = channelsToHex(tone.base);
    const r = C.worstContrast(text, C.accentSurfaces(base));
    assert.ok(r >= 4.5, `${name} text ${text} is ${r.toFixed(2)}:1`);
  }
});

if (failures.length) {
  console.error(`contrast-test: ${failures.length} failed, ${passed} passed`);
  for (const f of failures) console.error(`\n${f}`);
  process.exit(1);
}
console.log(`contrast-test: all ${passed} checks passed`);
