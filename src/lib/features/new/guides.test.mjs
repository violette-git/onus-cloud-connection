import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// The guides import each other the way the site does, without file endings.
registerHooks({
  resolve(name, ctx, next) {
    if (!name.startsWith(".") || /\.\w+$/.test(name)) return next(name, ctx);
    const url = new URL(`${name}.ts`, ctx.parentURL);
    return next(existsSync(fileURLToPath(url)) ? url.href : name, ctx);
  },
});
const g = await import("../../../guides/index.ts");
const { buildIndex, fixId, nearly, searchGuides, stem } = await import("../../../guides/search.ts");
const root = new URL("../../../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const all = [...g.GUIDES, g.ONE_BOX ? g.ADD_SONG_NOW : g.ADD_SONG_NEW];
const textOf = (x) => JSON.stringify(x);
// Paths in App.tsx, nested admin ones left out, as patterns.
const routes = [...read("src/App.tsx").matchAll(/<Route\s+path="([^"*]+)"|path="([^"*]+)"/g)].map((m) => m[1] ?? m[2]).map((p) => new RegExp(`^/${p.replace(/:\w+/g, "[^/]+")}$`));
const linksOf = (x) => [...textOf(x).matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]);
const known = (to) => {
  const [path, hash] = to.split(/[?#]/);
  const slug = /^\/help\/([^/]+)$/.exec(path)?.[1];
  if (slug) {
    const guide = g.findGuide(slug);
    return Boolean(guide) && (!to.includes("#") || guide.blocks.some((b) => (b.k === "h" && b.id === hash) || (b.k === "fix" && fixId(b.q) === hash)));
  }
  return path === "/" || routes.some((r) => r.test(path));
};

test("every guide has its own address, a topic, and guides to read next that exist", () => {
  assert.equal(new Set(g.GUIDES.map((x) => x.slug)).size, g.GUIDES.length);
  for (const x of all) {
    assert.match(x.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(g.TOPICS.some((t) => t.id === x.topic), x.slug);
    assert.ok(x.related.length > 0 && x.related.length <= 3, x.slug);
    for (const r of x.related) assert.ok(g.findGuide(r) && r !== x.slug, `${x.slug}: ${r}`);
    for (const app of [true, false]) {
      const ids = g.blocksFor(x, app).flatMap((b) => (b.k === "h" ? [b.id] : b.k === "fix" ? [fixId(b.q)] : []));
      assert.equal(new Set(ids).size, ids.length, x.slug);
      assert.ok(g.blocksFor(x, app).length > 1, x.slug);
    }
  }
  for (const s of g.FIRST) assert.ok(g.findGuide(s), s);
});
test("every link leads somewhere", () => {
  for (const x of [...all, ...g.WORDS]) for (const to of [...linksOf(x), ...(x.blocks ?? []).flatMap((b) => (b.k === "go" ? [b.to] : []))]) if (to.startsWith("/")) assert.ok(known(to), `${x.slug ?? x.term}: ${to}`);
  for (const to of Object.values(g.OLD_SECTIONS)) assert.ok(known(to), to);
  const ids = g.WORDS.map((w) => g.wordId(w.term));
  assert.equal(new Set(ids).size, ids.length);
  // Links from the screens to a guide or a word.
  for (const f of ["components/Collaborators.tsx", "components/WeatherTakes.tsx", "components/Trending.tsx", "components/growth/CuratorSend.tsx", "components/send/SendSong.tsx", "components/repost/Repost.tsx", "components/together/PlaylistPeople.tsx", "components/together/NewGroup.tsx", "components/together/GroupSettings.tsx", "pages/Radio.tsx", "pages/Make.tsx", "pages/Battles.tsx", "pages/RadioHours.tsx", "pages/SongDetail.tsx", "pages/Auth.tsx"]) {
    const src = read(`src/${f}`);
    const found = [...src.matchAll(/"(\/help[/#][^"]+)"/g)].map((m) => m[1]).concat([...src.matchAll(/<GuideLink to="([^"]+)"/g)].map((m) => `/help/${m[1]}`));
    assert.ok(found.length, f);
    for (const to of found) assert.ok(to.startsWith("/help#word-") ? ids.includes(to.slice(6)) : known(to), `${f}: ${to}`);
  }
});
test("plain words: no long dashes, nothing about what ONUS used to do, and labels never explained", () => {
  for (const x of [...all, ...g.WORDS, ...g.TOPICS]) {
    const t = textOf(x);
    assert.doesNotMatch(t, /[\u2013\u2014]/, t.slice(0, 80));
    assert.doesNotMatch(t, /used to be|no longer|any ?more\b|coming soon|\bsimply\b/i, t.slice(0, 80));
    assert.doesNotMatch(t, /\b(he|she|his|her|him)\b/i, t.slice(0, 80));
    assert.doesNotMatch(t, /(AI\+Human|Human\+AI)\W+(means|is when|is for)/i, t.slice(0, 80));
  }
});
test("the search finds the answer in everyday words", () => {
  const index = buildIndex(g.GUIDES, g.WORDS, (x) => g.blocksFor(x, false));
  const ask = {
    "why cant i hear my song": "song-wont-play", "upload mp3": "add-a-song", "how do i get my song on the radio": "song-on-the-radio", "cant log in": "sign-in-problems", "forgot pasword": "sign-in-problems",
    "i need a singer": "find-collabs", "delete my acount": "delete-your-account", "take my song down": "edit-or-remove-a-song", "post my song on tiktok": "share-a-song", "someone stole my song": "report-or-block",
    "make the letters bigger": "calmer-display", "how do charts work": "how-trending-works", "change my picture": "your-profile", "feedback on my track": "reviews-and-two-versions", "turn off the host": "listen-to-the-radio",
    "birthday song for my mom": "sealed-songs", "put onus on my iphone": "onus-on-your-phone", "guess the song": "play-the-games", "who can see what i listen to": "what-others-see", "sleep timer": "listen-to-the-radio", "block someone": "report-or-block", "send a song to my friend": "send-a-song", "mention someone": "tag-someone", "stop people tagging me": "tag-someone", "group chat": "talk-in-a-group", "leave a group": "talk-in-a-group", "make a playlist with my friends": "build-a-playlist-together", "repost": "repost-a-song", "my feed is empty": "your-feed", "what are tokens": "onus-tokens", "how do i get points": "onus-tokens",
  };
  const wrong = Object.entries(ask).filter(([q, slug]) => !searchGuides(index, q).guides.slice(0, 2).some((h) => h.guide.slug === slug)).map(([q]) => `${q}: ${searchGuides(index, q).guides.slice(0, 3).map((h) => h.guide.slug)}`);
  assert.deepEqual(wrong, []);
  // Every guide comes first, or close to it, for its own title.
  for (const x of g.GUIDES) assert.ok(searchGuides(index, x.title).guides.slice(0, 2).some((h) => h.guide === x), x.title);
  assert.equal(searchGuides(index, "relay").words[0].word.term, "Relay");
  for (const q of ["", "   ", "?!", "zzzzzz", "a".repeat(5000)]) assert.equal(searchGuides(index, q).guides.length, 0, q.slice(0, 9));
});
test("word forms and typos", () => {
  assert.equal(stem("uploading"), stem("uploads"));
  assert.equal(stem("dropped"), "drop");
  for (const [a, b, yes] of [["password", "pasword", true], ["radio", "raido", true], ["song", "sing", true], ["cat", "car", false], ["crew", "crowd", false]]) assert.equal(nearly(a, b), yes, `${a} ${b}`);
});
test("the sitemap's list of guides is the real one", () => {
  const file = new URL("src/guides/slugs.ts", root);
  const want = `/** The guides' addresses, for the sitemap: the worker must not carry all their words. Written by guides.test.mjs with WRITE=1. */\nexport const GUIDE_SLUGS: string[] = [\n${g.GUIDES.map((x) => `  "${x.slug}",\n`).join("")}];\n`;
  if (process.env.WRITE) writeFileSync(file, want);
  assert.equal(readFileSync(file, "utf8"), want);
});
