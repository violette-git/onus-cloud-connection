import assert from "node:assert/strict";
import test from "node:test";
import { embedCode, embedPath, escapeHtml, oembedBox, pagePath, parseEmbedPath, parseEmbedSong, parseEmbedUrl, sizeBox, stationMoment } from "./embed.ts";

const ID = "3f1c2a7e-1b2c-4d5e-8f90-123456789abc";
const song = { kind: "song", id: ID };

test("only real player addresses are read", () => {
  assert.deepEqual(parseEmbedPath(`/embed/song/${ID}`), song);
  assert.deepEqual(parseEmbedPath(`/embed/song/${ID.toUpperCase()}/`), song);
  assert.deepEqual(parseEmbedPath("/embed/radio"), { kind: "radio", channel: "onus" });
  assert.deepEqual(parseEmbedPath("/embed/radio/heavy"), { kind: "radio", channel: "heavy" });
  for (const p of ["/embed", "/embed/", "/embed/song", "/embed/song/x", `/embed/song/${ID}/more`, "/embed/radio/a%22b", "/embed/radio/<b>", "/embed/profile/a", `/songs/${ID}`]) assert.equal(parseEmbedPath(p), null, p);
});

test("pasted addresses: songs, stations and players on onus.social only", () => {
  assert.deepEqual(parseEmbedUrl(`https://onus.social/songs/${ID}?x=1#c`), song);
  assert.deepEqual(parseEmbedUrl(`https://www.onus.social/embed/song/${ID}`), song);
  assert.deepEqual(parseEmbedUrl("https://onus.social/radio?ch=Heavy"), { kind: "radio", channel: "heavy" });
  assert.deepEqual(parseEmbedUrl("https://onus.social/radio"), { kind: "radio", channel: "onus" });
  for (const u of [null, "", "onus.social/radio", `https://onus.social.evil.example/songs/${ID}`, `https://evil.example/songs/${ID}`, `javascript://onus.social/songs/${ID}`, `https://onus.social/songs/${ID}/family`, "https://onus.social/u/demo", 'https://onus.social/radio?ch="><b>'])
    assert.equal(parseEmbedUrl(u), null, String(u));
});

test("addresses go both ways", () => {
  for (const t of [song, { kind: "radio", channel: "onus" }, { kind: "radio", channel: "heavy" }]) {
    assert.deepEqual(parseEmbedPath(embedPath(t)), t);
    assert.deepEqual(parseEmbedUrl(`https://onus.social${pagePath(t)}`), t);
  }
  assert.equal(embedPath(song, "paper"), `/embed/song/${ID}?theme=paper`);
});

test("the code escapes what people typed", () => {
  assert.equal(
    embedCode(song, { title: "Night Bus", artist: "Demo Creator" }, sizeBox("small")),
    `<iframe src="https://onus.social/embed/song/${ID}" width="100%" height="152" style="border:0;max-width:640px" loading="lazy" allow="autoplay; encrypted-media" title="Night Bus by Demo Creator on ONUS"></iframe>`,
  );
  const code = embedCode(song, { title: `"><img src=x onerror=alert(1)>\n&amp;`, artist: "O'Demo" }, sizeBox("card"), "paper");
  assert.equal(code.match(/</g).length, 2, "only the iframe's own two tags");
  assert.ok(code.includes('height="352"') && code.includes("?theme=paper"));
  assert.ok(code.includes(`title="&quot;&gt;&lt;img src=x onerror=alert(1)&gt; &amp;amp; by O&#39;Demo on ONUS"`), code);
  assert.equal(escapeHtml("a\u0000\u2028b"), "a b");
});

test("oEmbed boxes stay inside what the player can fill", () => {
  assert.deepEqual(oembedBox(null, null), { width: 640, height: 152 });
  assert.deepEqual(oembedBox("400", "90"), { width: 400, height: 90 });
  assert.deepEqual(oembedBox("9999", "9999"), { width: 640, height: 152 });
  assert.deepEqual(oembedBox("1", "1"), { width: 260, height: 80 });
  assert.deepEqual(oembedBox("-5", "abc"), { width: 640, height: 152 });
});

test("a song without a yes never keeps a file", () => {
  const row = { id: ID, title: " Demo ", handle: "demo", artist: "Demo", explicit: false, plays: true, key: "radio/a1.mp3", duration_ms: 1000 };
  assert.deepEqual([parseEmbedSong(row).plays, parseEmbedSong(row).title], [true, "Demo"]);
  assert.equal(parseEmbedSong({ ...row, plays: false }).key, null);
  for (const key of [null, "collab/a.mp3", "radio/../x", 'radio/a"b']) assert.equal(parseEmbedSong({ ...row, key }).plays, false, String(key));
  for (const bad of [null, [], {}, { ...row, id: "x" }, { ...row, title: " " }]) assert.equal(parseEmbedSong(bad), null);
});

test("the station's clock: songs sound at the live second, the rest waits for the next one that may", () => {
  const item = (id, kind, starts_ms, ends_ms, plays) => ({ id, kind, starts_ms, ends_ms, line: null, plays, track: plays ? { audio_key: "radio/a.mp3" } : {} });
  const items = [item(1, "host", 0, 5000, true), item(2, "song", 5000, 65000, true), item(3, "host", 65000, 70000, false), item(4, "song", 70000, 90000, false), item(5, "host", 95000, 99000, true), item(6, "song", 99000, 120000, true)];
  const at = (t) => {
    const m = stationMoment(items, t);
    return [m.state, m.item?.id ?? null, m.offset, m.next?.id ?? null, m.until];
  };
  assert.deepEqual(at(1000), ["host", 1, 1, 2, 5000]);
  assert.deepEqual(at(5000), ["play", 2, 0, null, 65000]);
  assert.deepEqual(at(35500), ["play", 2, 30.5, null, 65000]);
  assert.deepEqual(at(65000), ["host", 3, 0, 6, 70000]);
  assert.deepEqual(at(80000), ["away", 4, 10, 6, 90000]);
  assert.deepEqual(at(92000), ["host", 5, 0, 6, 95000]);
  assert.deepEqual(at(200000), ["quiet", null, 0, null, null]);
  assert.equal(stationMoment([item(1, "song", 0, 10, false)], 5).next, null);
  // A yes with no file in the answer is no sound.
  assert.equal(stationMoment([{ ...item(1, "song", 0, 10, true), track: {} }], 5).state, "away");
});
