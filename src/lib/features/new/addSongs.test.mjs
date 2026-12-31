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
const { askedRows, canChoose, choiceOf, detailsFor, goingNow, lastTool, nameToAsk, orderRows, planRows, sameName, toolChoices, toolFor } = await import("./addSongs.ts");
const { fileTitles, matchOne } = await import("../../fileMatch.ts");

const sid = (n) => `0f0e0d0c-0b0a-4908-8706-${String(n).padStart(12, "0")}`;
const link = (n) => `https://suno.com/song/${sid(n)}`;
const known = (id, title, more = {}) => ({ id, title, suno_song_id: null, hasFile: false, tool: "suno", source_url: null, ...more });
const SONGS = [known("porch", "Demo Porch Light", { suno_song_id: sid(1) }), known("lamp", "Demo Salt Lamp", { suno_song_id: sid(2), hasFile: true }), known("roof", "Demo Tin Roof", { tool: "treblo" }), known("a", "Demo Twins"), known("b", "Demo twins!")];
const rules = (more = {}) => ({ songs: new Map(SONGS.map((s) => [s.id, s])), sendFiles: true, behind: new Set(), tool: null, names: null, notMine: [], ...more });
let n = 0;
/** A row as the page makes it: the match is made from the file's name and what is inside it. */
const row = (more = {}) => {
  const r = { key: `r${++n}`, kind: "file", state: "idle", title: "", link: "", page: "", tool: null, linkError: null, finding: false, problem: null, pick: null, noFile: false, artist: null, anyway: false, madeSongId: null, message: null, ...more };
  const inside = /song\/(\S+)$/.exec(r.link)?.[1] ?? null;
  const name = `${r.title}.mp3`;
  // A file with no Suno link in it, or a link to another site.
  const bare = r.kind === "file" ? !r.link : Boolean(r.page);
  return { bare, titles: fileTitles(name, r.title), match: r.kind === "link" ? { kind: "none" } : matchOne(name, SONGS.map((s) => ({ ...s, otherTool: s.tool !== "suno" })), { title: r.title, sunoId: inside }), ...r };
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
});

test("each missing thing has its own ask", () => {
  const need = (r, more) => plan([row(r)], more)[0].need;
  assert.equal(need({ title: "Demo New" }), "tool");
  assert.equal(need({ title: "Demo New" }, { tool: "suno" }), "link");
  assert.equal(need({ title: "Demo New", link: "https://example.com" }), "link");
  assert.equal(need({ title: "Demo New", link: "https://suno.com/s/Nope0", linkError: "Suno doesn't know that link." }), "link");
  assert.equal(need({ link: link(9) }), "title");
  assert.equal(need({ kind: "link", link: link(9) }), "title");
  assert.equal(need({ title: "Demo Twins" }), "which");
  assert.equal(need({ title: "Demo Twins", pick: "b" }), null);
  assert.equal(need({ title: "Demo Tin Roof" }), "tool");
  assert.equal(need({ title: "Demo Tin Roof" }, { tool: "suno" }), "link", "said to be from Suno, so it is another song");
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
  for (const n of [" @Demo  Maker", "demo.maker", "Demo_Maker", "demomaker"]) assert.equal(sameName(n), "demomaker");
  assert.equal(sameName("._."), "._.");
});

test("rows that need the person float up, and stay put once they are sorted", () => {
  const rows = [row({ title: "Demo One", link: link(11) }), row({ title: "Demo Salt Lamp", link: link(2) }), row({ title: "Demo Two", tool: "suno" }), row({ title: "Demo Three", link: link(13) })];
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

/* ---------- songs from other tools ---------- */
const other = (page) => ({ kind: "link", page });
const TUBE = "https://www.youtube.com/watch?v=abcdefghijk";

test("one answer covers every file that isn't from Suno, and Suno's own files keep theirs", () => {
  const rows = [row({ title: "Demo New" }), row({ title: "Demo Tagged", link: link(9) }), row({ title: "demo porch light" }), row({ title: "Demo Own", tool: "eleven_music" })];
  const made = (tool) => rows.map((r) => choiceOf(r, rules({ tool })));
  assert.deepEqual(made(null), [null, "suno", "suno", "eleven_music"]);
  assert.deepEqual(made("treblo"), ["treblo", "suno", "suno", "eleven_music"]);
  assert.deepEqual(made("suno"), ["suno", "suno", "suno", "eleven_music"]);
  assert.deepEqual(plan(rows, { tool: "treblo" }).map(short), [["ready", null, null, true], ["ready", null, null, true], ["ready", null, "porch", true], ["ready", null, null, true]]);
  assert.deepEqual(askedRows(rows).map((r) => r.title), ["Demo New", "Demo Own"]);
  // a Suno link typed into a file's own box settles it, whatever the rest are
  assert.equal(choiceOf({ ...rows[0], link: link(9) }, rules({ tool: "treblo" })), "suno");
  // an id in a file's name counts as Suno's, until the person says otherwise
  const named = { ...rows[0], link: link(9) };
  assert.deepEqual([askedRows([named]).length, canChoose(named), choiceOf({ ...named, tool: "treblo" }, rules())], [0, true, "treblo"]);
  // taking the link out of a Suno download doesn't make it another tool's
  assert.equal(choiceOf({ ...rows[1], link: "" }, rules({ tool: "treblo" })), "suno");
});

test("a file with no answer yet waits for it and doesn't go", () => {
  const rows = [row({ title: "Demo New" }), row({ title: "Demo Tagged", link: link(9) })];
  const p = planRows(rows, rules());
  assert.deepEqual(goingNow(p), [rows[1].key]);
  assert.equal(p.get(rows[0].key).need, "tool");
});

test("a file joins the one song of that tool with its title, never another tool's", () => {
  assert.deepEqual(short(plan([row({ title: "demo tin roof" })], { tool: "treblo" })[0]), ["ready", null, "roof", true]);
  assert.deepEqual(short(plan([row({ title: "demo tin roof" })], { tool: "flow_music" })[0]), ["ready", null, null, true]);
  assert.deepEqual(short(plan([row({ title: "demo tin roof", pick: "new" })], { tool: "treblo" })[0]), ["ready", null, null, true]);
  // picked by hand: the song says the tool
  assert.deepEqual(short(plan([row({ title: "Demo Whatever", pick: "roof" })])[0]), ["ready", null, "roof", true]);
  const songs = new Map([known("t1", "Demo Two Takes", { tool: "treblo" }), known("t2", "Demo two takes!", { tool: "treblo" }), known("t3", "Demo Done", { tool: "treblo", hasFile: true })].map((s) => [s.id, s]));
  const [which, done] = plan([row({ title: "Demo Two Takes" }), row({ title: "Demo Done" })], { tool: "treblo", songs });
  assert.deepEqual([which.need, which.among], ["which", ["t1", "t2"]]);
  assert.deepEqual([done.group, done.text], ["settled", "Already on ONUS, with its file."]);
  const [first, second] = plan([row({ title: "Demo Tin Roof" }), row({ title: "Demo Tin Roof" })], { tool: "treblo" });
  assert.deepEqual([first.group, second.group], ["ready", "settled"]);
});

test("a plan whose songs can't be shared leaves only that tool's files behind", () => {
  const rows = [row({ title: "Demo New", tool: "eleven_music" }), row({ title: "Demo Tagged", link: link(9) }), row({ title: "Demo Own", tool: "treblo" })];
  assert.deepEqual(plan(rows, { behind: new Set(["eleven_music"]) }).map((p) => [p.group, p.withFile]), [["ready", false], ["ready", true], ["ready", true]]);
  assert.deepEqual(plan(rows, { behind: new Set(["suno"]) }).map((p) => p.withFile), [true, false, true]);
  assert.deepEqual(plan(rows, { sendFiles: false }).map((p) => p.withFile), [false, false, false]);
});

test("a link to another site is a song without a file", () => {
  assert.deepEqual(short(plan([row({ ...other(TUBE), title: "Demo New" })])[0]), ["ready", null, null, false]);
  assert.equal(plan([row(other(TUBE))])[0].need, "title");
  const made = (page, tool, more) => choiceOf(row({ ...other(page), ...more }), rules({ tool }));
  assert.equal(made(TUBE, null), "other");
  assert.equal(made(TUBE, "human"), "human");
  assert.equal(made(TUBE, "treblo"), "other", "Treblo can't hold a YouTube link");
  assert.equal(made(TUBE, "suno"), "other");
  assert.equal(made("https://treblo.com/song/demo", "human"), "treblo", "its own site says the tool");
  assert.equal(made("https://treblo.com/song/demo", null, { tool: "human" }), "human");
  assert.deepEqual(askedRows([row(other(TUBE)), row(other("https://www.udio.com/songs/demo"))]).length, 1);
  const songs = new Map([["here", known("here", "Demo Here", { tool: "other", source_url: TUBE })]]);
  assert.deepEqual(short(plan([row({ ...other(TUBE), title: "x" })], { songs })[0]), ["settled", null, "here", false]);
  const [a, b] = plan([row({ ...other(TUBE), title: "Demo A" }), row({ title: "Demo B", page: TUBE, tool: "other" })]);
  assert.deepEqual([a.group, b.group], ["settled", "ready"], "a file beats a pasted link to the same song");
  assert.equal(plan([row({ ...other(TUBE), title: "x", page: "", bare: true })])[0].need, "page");
});

test("a file's own link has to fit its tool", () => {
  const need = (page, tool) => plan([row({ title: "Demo New", page })], { tool })[0].need;
  assert.equal(need(TUBE, "other"), null);
  assert.equal(need(TUBE, "human"), null);
  assert.equal(need(TUBE, "treblo"), "page");
  assert.equal(need("https://treblo.com/song/demo", "treblo"), null);
  assert.equal(need("youtube.com/x", "other"), "page");
});

test("the question offers what fits, remembers the last tool, and never picks Made by people", () => {
  const file = { kind: "file", page: "" };
  const ids = (rows) => toolChoices(rows).map((c) => c.value);
  assert.deepEqual(ids([file]), ["suno", "treblo", "flow_music", "eleven_music", "other", "human"]);
  assert.deepEqual(ids([file, other(TUBE)]), ids([file]));
  assert.deepEqual(ids([other(TUBE)]), ["other", "human"]);
  assert.deepEqual(ids([other("https://www.udio.com/songs/demo")]), ["udio", "other", "human"]);
  assert.equal(toolFor([file], null, null), null);
  assert.equal(toolFor([file], null, "treblo"), "treblo");
  assert.equal(toolFor([file], "suno", "treblo"), "suno");
  assert.equal(toolFor([other(TUBE)], null, "treblo"), "other");
  assert.equal(toolFor([other(TUBE)], "human", null), "human");
  assert.equal(toolFor([], null, null), null);
  const past = (made_with, ai_level = "ai_core") => ({ made_with, ai_level, genres: null });
  assert.equal(lastTool([past("suno"), past(null), past("treblo"), past("other")]), "treblo");
  assert.equal(lastTool([past("udio"), past("flow_music")]), "flow_music");
  assert.equal(lastTool([past("other", "no_ai"), past("treblo")]), null);
  assert.equal(lastTool([past("suno"), past(null)]), "suno");
  assert.equal(lastTool([]), null);
});

test("details come from the newest song made the same way, and never over what was typed", () => {
  const songs = [
    { made_with: "other", ai_level: "no_ai", genres: ["Folk"], style: "demo strings", credits: null },
    { made_with: "treblo", ai_level: "ai_core", genres: ["Soul"], style: null, credits: "Demo words by me" },
    { made_with: "treblo", ai_level: "ai_core", genres: ["Rock"], style: "old", credits: "old" },
    { made_with: "suno", ai_level: "ai_core", genres: ["Pop"], style: "x", credits: "x" },
  ];
  assert.deepEqual(detailsFor(songs, "treblo", {}), { details: { genres: ["Soul"], style: "", credits: "Demo words by me" }, filled: true });
  assert.deepEqual(detailsFor(songs, "treblo", { genres: ["Jazz"], credits: "" }), { details: { genres: ["Jazz"], style: "", credits: "" }, filled: false });
  assert.deepEqual(detailsFor(songs, "human", { genres: ["Jazz"] }).details, { genres: ["Jazz"], style: "demo strings", credits: "" });
  assert.deepEqual(detailsFor(songs, "other", {}), { details: { genres: [], style: "", credits: "" }, filled: false });
  assert.equal(detailsFor(songs, "suno", {}).filled, false);
});

test("once its song is made a row keeps its tool", () => {
  const r = row({ title: "Demo New", tool: "treblo", state: "limit", madeSongId: "made" });
  assert.equal(canChoose(r), false);
  assert.equal(choiceOf(r, rules({ tool: "suno" })), "treblo");
  assert.deepEqual(short(plan([r], { tool: "suno" })[0]), ["waits", null, "made", true]);
});

test("three hundred files are planned in a blink", () => {
  const rows = Array.from({ length: 300 }, (_, i) => row({ title: `Demo ${i}`, link: link(1000 + i) }));
  const t = performance.now();
  for (let i = 0; i < 20; i++) planRows(rows, rules());
  assert.ok((performance.now() - t) / 20 < 40);
});
