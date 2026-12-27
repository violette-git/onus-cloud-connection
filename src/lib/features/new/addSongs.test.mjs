// The "Add songs" list: which song each row belongs to, what it still needs, and the order rows sit in.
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
const { goingNow, nameToAsk, orderRows, planRows, sameName } = await import("./addSongs.ts");
const { matchOne } = await import("../../fileMatch.ts");

const sid = (n) => `0f0e0d0c-0b0a-4908-8706-${String(n).padStart(12, "0")}`;
const link = (n) => `https://suno.com/song/${sid(n)}`;
const known = (id, title, more = {}) => ({ id, title, suno_song_id: null, hasFile: false, otherTool: false, ...more });
const SONGS = [known("porch", "Demo Porch Light", { suno_song_id: sid(1) }), known("lamp", "Demo Salt Lamp", { suno_song_id: sid(2), hasFile: true }), known("roof", "Demo Tin Roof", { otherTool: true }), known("a", "Demo Twins"), known("b", "Demo twins!")];
const rules = (more = {}) => ({ songs: new Map(SONGS.map((s) => [s.id, s])), sendFiles: true, names: null, notMine: [], ...more });
let n = 0;
/** A row as the page makes it: the match is made from the file's name and what is inside it. */
const row = (more = {}) => {
  const r = { key: `r${++n}`, kind: "file", state: "idle", title: "", link: "", linkError: null, finding: false, problem: null, pick: null, out: false, noFile: false, artist: null, anyway: false, madeSongId: null, message: null, ...more };
  const inside = /song\/(\S+)$/.exec(r.link)?.[1] ?? null;
  return { match: matchOne(`${r.title}.mp3`, SONGS.map((s) => ({ ...s })), { title: r.title, sunoId: inside }), ...r };
};
const plan = (rows, more) => {
  const p = planRows(rows, rules(more));
  return rows.map((r) => p.get(r.key));
};
const short = (p) => [p.group, p.need, p.songId, p.withFile];

test("a file with its title and link is ready as a new song", () => {
  assert.deepEqual(short(plan([row({ title: "Demo New", link: link(9) })])[0]), ["ready", null, null, true]);
});

test("a file finds its song by the id inside it, then by title", () => {
  assert.deepEqual(short(plan([row({ title: "another name", link: link(1) })])[0]), ["ready", null, "porch", true]);
  assert.deepEqual(short(plan([row({ title: "demo porch light" })])[0]), ["ready", null, "porch", true]);
  // the same name with another id is another take, so it is a new song
  assert.deepEqual(short(plan([row({ title: "Demo Porch Light", link: link(8) })])[0]), ["ready", null, null, true]);
});

test("already on ONUS says so and does not go", () => {
  const [p] = plan([row({ title: "Demo Salt Lamp", link: link(2) })]);
  assert.deepEqual(short(p), ["settled", null, "lamp", false]);
  assert.match(p.text, /Already on ONUS/);
  assert.equal(plan([row({ kind: "link", link: link(1) })])[0].text, "Already on your page.");
});

test("the same song twice keeps the first, and a file beats a pasted link", () => {
  const [mp3, wav] = plan([row({ title: "Demo New", link: link(9) }), row({ title: "Demo New", link: link(9) })]);
  assert.deepEqual([mp3.group, wav.group], ["ready", "settled"]);
  assert.match(wav.text, /The same song as "Demo New" above/);
  const [l, f] = plan([row({ kind: "link", title: "Demo New", link: link(9) }), row({ title: "Demo New", link: link(9) })]);
  assert.deepEqual([l.group, f.group], ["settled", "ready"]);
  // left out rows hold nothing
  assert.equal(plan([row({ title: "Demo New", link: link(9), out: true }), row({ title: "Demo New", link: link(9) })])[1].group, "ready");
});

test("each missing thing has its own ask", () => {
  const need = (r, more) => plan([row(r)], more)[0].need;
  assert.equal(need({ title: "Demo New" }), "link");
  assert.equal(need({ title: "Demo New", link: "https://example.com" }), "link");
  assert.equal(need({ title: "Demo New", link: "https://suno.com/s/Nope0", linkError: "Suno doesn't know that link." }), "link");
  assert.equal(need({ link: link(9) }), "title");
  assert.equal(need({ kind: "link", link: link(9) }), "title");
  assert.equal(need({ title: "Demo Twins" }), "which");
  assert.equal(need({ title: "Demo Twins", pick: "b" }), null);
  assert.equal(need({ title: "Demo Tin Roof" }), "elsewhere");
  assert.equal(need({ title: "Demo New", link: link(9), problem: "Too short." }), "file");
  assert.equal(need({ title: "Demo New", link: link(9), state: "failed", message: "x" }), "again");
});

test("a file ONUS can't take can still go up as a song without it", () => {
  assert.deepEqual(short(plan([row({ title: "Demo New", link: link(9), problem: "Too long.", noFile: true })])[0]), ["ready", null, null, false]);
  assert.deepEqual(short(plan([row({ title: "Demo New", link: link(9), problem: "Too long." })], { sendFiles: false })[0]), ["ready", null, null, false]);
  assert.equal(plan([row({ title: "Demo Porch Light", link: link(1) })], { sendFiles: false })[0].group, "settled");
});

test("a link typed for a song that is already here goes to that song", () => {
  assert.equal(plan([row({ title: "Demo Untagged", link: link(1), match: { kind: "none" } })])[0].songId, "porch");
  assert.equal(plan([row({ title: "Demo Untagged", link: link(2), match: { kind: "none" } })])[0].group, "settled");
});

test("a file from another Suno account waits for a yes", () => {
  const r = row({ title: "Demo New", link: link(9), artist: "Somebody Demo" });
  assert.equal(plan([r])[0].need, null, "nothing is said while ONUS doesn't know the names");
  assert.equal(plan([r], { names: [] })[0].need, null);
  assert.equal(plan([r], { names: ["demo maker"] })[0].need, "name");
  assert.equal(plan([r], { names: ["@somebody  DEMO "] })[0].need, null);
  assert.equal(plan([r], { names: [], notMine: ["somebody demo"] })[0].need, "name");
  assert.equal(plan([{ ...r, anyway: true }], { names: ["demo maker"] })[0].group, "ready");
});

test("the name is asked about once, the most common one, only when the person has none", () => {
  const rows = [row({ artist: "One" }), row({ artist: "Two" }), row({ artist: " two " }), row({ kind: "link" })];
  assert.equal(nameToAsk(rows, { names: [], notMine: [] }), "Two");
  assert.equal(nameToAsk(rows, { names: [], notMine: ["TWO"] }), "One");
  assert.equal(nameToAsk(rows, { names: ["x"], notMine: [] }), null);
  assert.equal(nameToAsk(rows, { names: null, notMine: [] }), null);
  assert.equal(sameName(" @Demo  Maker"), "demo maker");
});

test("rows that need the person float up, and stay put once they are sorted", () => {
  const rows = [row({ title: "Demo One", link: link(11) }), row({ title: "Demo Salt Lamp", link: link(2) }), row({ title: "Demo Two" }), row({ title: "Demo Three", link: link(13) })];
  const p = planRows(rows, rules());
  const keys = rows.map((r) => r.key);
  assert.deepEqual(orderRows(rows, p, new Set()).map((r) => r.key), [keys[2], keys[0], keys[3], keys[1]]);
  const sorted = planRows(rows.map((r) => (r.key === keys[2] ? { ...r, link: link(12) } : r)), rules());
  assert.deepEqual(orderRows(rows, sorted, new Set([keys[2]])).map((r) => r.key)[0], keys[2]);
  assert.deepEqual(goingNow(sorted), [keys[0], keys[2], keys[3]]);
});

test("a song made before the file failed is used again, not made twice", () => {
  const [p] = plan([row({ title: "Demo New", link: link(9), state: "failed", madeSongId: "made", message: "The upload stopped." })]);
  assert.deepEqual(short(p), ["needs", "again", "made", true]);
  assert.deepEqual(short(plan([row({ title: "Demo New", link: link(9), state: "limit", madeSongId: "made" })])[0]), ["waits", null, "made", true]);
});

test("three hundred files are planned in a blink", () => {
  const rows = Array.from({ length: 300 }, (_, i) => row({ title: `Demo ${i}`, link: link(1000 + i) }));
  const t = performance.now();
  for (let i = 0; i < 20; i++) planRows(rows, rules());
  assert.ok((performance.now() - t) / 20 < 40);
});
