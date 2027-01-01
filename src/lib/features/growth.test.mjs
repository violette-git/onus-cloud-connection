// Pure parts of "getting heard": TikTok and Vimeo links (videoLinks.ts) and challenge phases (challengePhase.ts).
//
//   npm run test:growth
import assert from "node:assert/strict";
import { isTikTokShortLink, parseTikTokId, parseVimeo, parseVimeoId, tikTokEmbedUrl, vimeoEmbedUrl } from "../videoLinks.ts";
import { canEnterNow, canPickWinners, centralParts, centralRangeText, centralTimeText, centralToIso, challengePhase, countdown, dayTabs, lastDayText, nextCentralWeek, placeLabel, timeLeftText, winnersError, winnersFromSlots } from "./challengePhase.ts";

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

test("the home card's countdown and tear-off days", () => {
  assert.deepEqual(countdown(c("open", 0, 17.4 * day).ends_at, now), { n: "17", of: "days left" });
  assert.deepEqual(countdown(c("open", 0, 1.9 * day).ends_at, now), { n: "1", of: "day left" });
  assert.deepEqual(countdown(c("open", 0, 5 * 3_600_000).ends_at, now), { n: "5", of: "hours left" });
  assert.deepEqual(countdown(c("open", 0, 20 * 60_000).ends_at, now), { n: "20", of: "minutes left" });
  assert.equal(countdown(c("open", -day, 0).ends_at, now), null);
  const run = { starts_at: "2026-12-30T17:13:11Z", ends_at: "2027-01-18T05:59:00Z" };
  const tabs = dayTabs(run, Date.parse("2026-12-31T18:00:00Z"));
  assert.equal(tabs.length, 19);
  assert.deepEqual(tabs.slice(0, 3), [{ n: 30, state: "gone" }, { n: 31, state: "today" }, { n: 1, state: "left" }]);
  assert.deepEqual(tabs.at(-1), { n: 17, state: "last" });
  assert.equal(lastDayText(run.ends_at), "Jan 17");
  // A week that ends at midnight Central has seven tabs, not eight.
  assert.equal(dayTabs({ starts_at: "2026-12-28T06:00:00Z", ends_at: "2027-01-04T06:00:00Z" }, now).length, 7);
  assert.equal(lastDayText("2027-01-04T06:00:00Z"), "Jan 3");
  assert.deepEqual(dayTabs({ starts_at: "2026-12-01T06:00:00Z", ends_at: "2027-01-31T06:00:00Z" }, now), []);
});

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

test("central time", () => {
  // Winter (CST, UTC-6) and summer (CDT, UTC-5).
  assert.equal(centralToIso("2026-12-28", "00:00"), "2026-12-28T06:00:00.000Z");
  assert.equal(centralToIso("2026-07-06", "00:00"), "2026-07-06T05:00:00.000Z");
  assert.equal(centralToIso("2026-02-30", "00:00"), null);
  assert.equal(centralToIso("2026-12-28", "25:00"), null);
  assert.equal(centralToIso("soon", "00:00"), null);
  assert.equal(centralTimeText("2026-12-28T06:00:00.000Z"), "Mon, Dec 28, 12:00 AM Central");
  assert.equal(centralRangeText("2026-12-28T06:00:00.000Z", "2027-01-04T06:00:00.000Z"), "Mon, Dec 28, 12:00 AM to Mon, Jan 4, 12:00 AM Central");
  assert.equal(centralTimeText("nope"), "");
  assert.ok(!/[\u2013\u2014]/.test(centralRangeText("2026-12-28T06:00:00.000Z", "2027-01-04T06:00:00.000Z")));
  // Monday Dec 21 2026, 3 PM Central: next week starts Monday Dec 28.
  const wk = nextCentralWeek(Date.parse("2026-12-21T21:00:00Z"));
  assert.equal(wk.startsAt, "2026-12-28T06:00:00.000Z");
  assert.equal(wk.endsAt, "2027-01-04T06:00:00.000Z");
  // Sunday night Central (Monday UTC): still the next day's Monday.
  assert.equal(nextCentralWeek(Date.parse("2026-12-28T03:00:00Z")).startsAt, "2026-12-28T06:00:00.000Z");
});

test("central parts round trip", () => {
  assert.deepEqual(centralParts("2026-12-28T06:00:00.000Z"), { date: "2026-12-28", time: "00:00" });
  assert.deepEqual(centralParts("2026-07-06T22:30:00.000Z"), { date: "2026-07-06", time: "17:30" });
  const p = centralParts("2027-03-14T15:45:00.000Z");
  assert.equal(centralToIso(p.date, p.time), "2027-03-14T15:45:00.000Z");
  assert.deepEqual(centralParts("bad"), { date: "", time: "" });
});

test("winner slots", () => {
  assert.deepEqual(winnersFromSlots(["a", "", null]), ["a"]);
  assert.deepEqual(winnersFromSlots(["a", "b", "c"]), ["a", "b", "c"]);
  assert.deepEqual(winnersFromSlots([]), []);
});

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`growth: ${passed} tests passed`);
