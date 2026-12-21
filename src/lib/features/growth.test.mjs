// Pure parts of "getting heard": TikTok and Vimeo links (videoLinks.ts) and challenge phases (challengePhase.ts).
//
//   npm run test:growth
import assert from "node:assert/strict";
import { isTikTokShortLink, parseTikTokId, parseVimeo, parseVimeoId, tikTokEmbedUrl, vimeoEmbedUrl } from "../videoLinks.ts";
import { canEnterNow, canPickWinners, challengePhase, placeLabel, timeLeftText, winnersError } from "./challengePhase.ts";

let passed = 0;
const failures = [];
function test(name, fn) {
  try { fn(); passed++; } catch (e) { failures.push(`${name}: ${e.message}`); }
}

test("tiktok video links", () => {
  assert.equal(parseTikTokId("https://www.tiktok.com/@scout2015/video/6718335390845095173"), "6718335390845095173");
  assert.equal(parseTikTokId("https://www.tiktok.com/@scout2015/video/6718335390845095173?is_from_webapp=1"), "6718335390845095173");
  assert.equal(parseTikTokId("https://m.tiktok.com/v/6718335390845095173.html"), "6718335390845095173");
  assert.equal(parseTikTokId("https://www.tiktok.com/embed/v2/6718335390845095173"), "6718335390845095173");
  assert.equal(parseTikTokId("https://www.tiktok.com/player/v1/6718335390845095173"), "6718335390845095173");
  assert.equal(parseTikTokId("https://vm.tiktok.com/ZMabc123/"), null);
  assert.equal(parseTikTokId("https://evil.com/@a/video/6718335390845095173"), null);
  assert.equal(parseTikTokId("https://tiktok.com.evil.com/@a/video/6718335390845095173"), null);
  assert.equal(parseTikTokId("6718335390845095173"), null);
  assert.equal(parseTikTokId("javascript:alert(1)"), null);
  assert.equal(isTikTokShortLink("https://vm.tiktok.com/ZMabc123/"), true);
  assert.equal(isTikTokShortLink("https://www.tiktok.com/t/ZTabc/"), true);
  assert.equal(isTikTokShortLink("https://www.tiktok.com/@a/video/6718335390845095173"), false);
  assert.equal(tikTokEmbedUrl("6718335390845095173"), "https://www.tiktok.com/player/v1/6718335390845095173?music_info=1&description=1&rel=0");
});

test("vimeo links", () => {
  assert.equal(parseVimeoId("https://vimeo.com/76979871"), "76979871");
  assert.equal(parseVimeoId("https://www.vimeo.com/76979871/"), "76979871");
  assert.equal(parseVimeoId("https://vimeo.com/channels/staffpicks/76979871"), "76979871");
  assert.equal(parseVimeoId("https://vimeo.com/groups/shortfilms/videos/76979871"), "76979871");
  assert.equal(parseVimeoId("https://vimeo.com/showcase/123/video/76979871"), "76979871");
  assert.equal(parseVimeoId("https://player.vimeo.com/video/76979871"), "76979871");
  assert.deepEqual(parseVimeo("https://vimeo.com/76979871/abc123def0"), { id: "76979871", unlisted: true });
  assert.deepEqual(parseVimeo("https://player.vimeo.com/video/76979871?h=abc123"), { id: "76979871", unlisted: true });
  assert.equal(parseVimeoId("https://vimeo.com/channels/staffpicks"), null);
  assert.equal(parseVimeoId("https://notvimeo.com/76979871"), null);
  assert.equal(parseVimeoId("ftp://vimeo.com/76979871"), null);
  assert.equal(vimeoEmbedUrl("76979871"), "https://player.vimeo.com/video/76979871?dnt=1");
});

const day = 86_400_000;
const now = Date.parse("2026-12-23T12:00:00Z");
const c = (status, startOff, endOff) => ({ status, starts_at: new Date(now + startOff).toISOString(), ends_at: new Date(now + endOff).toISOString() });

test("challenge phases", () => {
  assert.equal(challengePhase(c("draft", -day, day), now), "draft");
  assert.equal(challengePhase(c("open", day, 7 * day), now), "upcoming");
  assert.equal(challengePhase(c("open", -day, day), now), "open");
  assert.equal(challengePhase(c("open", -7 * day, -1), now), "judging");
  assert.equal(challengePhase(c("judging", -7 * day, day), now), "judging");
  assert.equal(challengePhase(c("closed", -7 * day, -day), now), "closed");
  assert.equal(canEnterNow(c("open", -day, day), now), true);
  assert.equal(canEnterNow(c("open", -day, 0), now), false);
  assert.equal(canPickWinners(c("open", -day, day), now), false);
  assert.equal(canPickWinners(c("open", -7 * day, 0), now), true);
  assert.equal(canPickWinners(c("judging", -day, day), now), true);
});

test("time left and places", () => {
  assert.equal(timeLeftText(new Date(now + 3 * day + 5).toISOString(), now), "3 days left");
  assert.equal(timeLeftText(new Date(now + day + 3_600_000).toISOString(), now), "1 day left");
  assert.equal(timeLeftText(new Date(now + 5 * 3_600_000).toISOString(), now), "5 hours left");
  assert.equal(timeLeftText(new Date(now + 60_000).toISOString(), now), "Less than an hour left");
  assert.equal(timeLeftText(new Date(now - 1).toISOString(), now), null);
  assert.equal(placeLabel(1), "Winner");
  assert.equal(placeLabel(3), "3rd place");
});

test("winners rule", () => {
  const ids = ["a", "b", "c", "d"];
  assert.equal(winnersError([], ids), "Pick at least one winner.");
  assert.equal(winnersError(["a", "b", "c", "d"], ids), "Pick up to 3 winners.");
  assert.equal(winnersError(["a", "a"], ids), "Each winner must be a different entry.");
  assert.equal(winnersError(["z"], ids), "Winners must be entries in this challenge.");
  assert.equal(winnersError(["b", "a"], ids), null);
});

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`growth: ${passed} tests passed`);
