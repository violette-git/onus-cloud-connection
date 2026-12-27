// Checks the song conversation helpers (src/lib/conversation.ts): the comment tree, Best/Top/New
// sorting, the Wilson score, collapse helpers, optimistic vote math and the heat cooldown words.
// All data is demo data.
//
//   npm run test:conversation
import assert from "node:assert/strict";
import {
  REACTION_EMOJIS,
  applyReactionOverride,
  applyVoteOverride,
  ancestorIds,
  autoCollapsedIds,
  buildTree,
  conversationErrorText,
  countAll,
  findNode,
  flattenVisible,
  formatWhen,
  heatCooldownSentence,
  heatMoveAt,
  isMissingFeature,
  nextVote,
  parseHeatCooldown,
  pinToFront,
  shortCount,
  splitChildren,
  toggleCollapsed,
  wilsonLowerBound,
} from "../src/lib/conversation.ts";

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

const T0 = Date.parse("2026-12-19T12:00:00Z");
const at = (mins) => new Date(T0 + mins * 60000).toISOString();
const c = (id, parent_id, mins, body = `Demo ${id}`) => ({ id, parent_id, created_at: at(mins), body });

// a
// ├─ b
// │  └─ d
// │     └─ e
// └─ c
// f (top level)
// g (parent missing, so top level)
const flat = [c("a", null, 0), c("b", "a", 1), c("c", "a", 2), c("d", "b", 3), c("e", "d", 4), c("f", null, 5), c("g", "zz", 6)];

test("buildTree nests by parent_id and sets depth", () => {
  const roots = buildTree(flat, { sort: "new" });
  assert.deepEqual(roots.map((r) => r.comment.id), ["g", "f", "a"]);
  const a = findNode(roots, "a");
  assert.equal(a.depth, 1);
  assert.deepEqual(a.children.map((x) => x.comment.id), ["c", "b"]);
  assert.equal(findNode(roots, "e").depth, 4);
  assert.equal(a.descendants, 4);
  assert.equal(countAll(roots), 7);
});

test("missing parent becomes top level, nothing lost", () => {
  const roots = buildTree(flat);
  assert.ok(roots.some((r) => r.comment.id === "g"));
  assert.equal(countAll(roots), flat.length);
});

test("duplicate rows are counted once", () => {
  assert.equal(countAll(buildTree([...flat, c("a", null, 0)])), flat.length);
});

test("a parent loop does not hang and keeps every comment", () => {
  const loop = [c("x", "y", 0), c("y", "x", 1), c("z", "x", 2)];
  const roots = buildTree(loop);
  assert.equal(countAll(roots), 3);
});

test("self parent is treated as top level", () => {
  const roots = buildTree([c("s", "s", 0)]);
  assert.equal(roots.length, 1);
  assert.equal(roots[0].depth, 1);
});

test("maxDepth caps depth and keeps everything", () => {
  const chain = Array.from({ length: 12 }, (_, i) => c(`n${i}`, i ? `n${i - 1}` : null, i));
  const roots = buildTree(chain, { maxDepth: 8 });
  assert.equal(countAll(roots), 12);
  const deepest = Math.max(...flattenVisible(roots).map((n) => n.depth));
  assert.equal(deepest, 8);
  assert.equal(findNode(roots, "n11").depth, 8);
  assert.equal(findNode(roots, "n7").children.length, 4);
  assert.equal(findNode(roots, "n7").descendants, 4);
  assert.equal(findNode(roots, "n8").descendants, 0);
});

test("wilson lower bound basics", () => {
  assert.equal(wilsonLowerBound(0, 0), 0);
  assert.ok(wilsonLowerBound(1, 0) > 0 && wilsonLowerBound(1, 0) < 0.25);
  assert.ok(Math.abs(wilsonLowerBound(10, 0) - 0.7225) < 0.001, String(wilsonLowerBound(10, 0)));
  assert.ok(wilsonLowerBound(9, 1) > wilsonLowerBound(1, 0));
  assert.ok(wilsonLowerBound(100, 10) > wilsonLowerBound(10, 1));
  assert.ok(wilsonLowerBound(0, 5) === 0 || wilsonLowerBound(0, 5) < 1e-9);
  assert.ok(wilsonLowerBound(50, 50) < wilsonLowerBound(60, 40));
});

test("sort modes order top level", () => {
  const rows = [c("old", null, 0), c("mid", null, 10), c("new", null, 20)];
  const scores = new Map([
    ["old", { ups: 1, downs: 0 }],
    ["mid", { ups: 30, downs: 10 }],
    ["new", { ups: 9, downs: 0 }],
  ]);
  assert.deepEqual(buildTree(rows, { sort: "new", scores }).map((r) => r.comment.id), ["new", "mid", "old"]);
  assert.deepEqual(buildTree(rows, { sort: "top", scores }).map((r) => r.comment.id), ["mid", "new", "old"]);
  // Best: 9/0 (0.70) beats 30/10 (0.60) beats 1/0 (0.21).
  assert.deepEqual(buildTree(rows, { sort: "best", scores }).map((r) => r.comment.id), ["new", "mid", "old"]);
});

test("sorting applies inside replies too", () => {
  const rows = [c("p", null, 0), c("r1", "p", 1), c("r2", "p", 2)];
  const scores = new Map([["r1", { ups: 5, downs: 0 }]]);
  assert.deepEqual(findNode(buildTree(rows, { sort: "best", scores }), "p").children.map((x) => x.comment.id), ["r1", "r2"]);
  assert.deepEqual(findNode(buildTree(rows, { sort: "new", scores }), "p").children.map((x) => x.comment.id), ["r2", "r1"]);
});

test("by moment follows the song, and comments without one come after", () => {
  const rows = [c("none", null, 9), { ...c("late", null, 0), at_ms: 90000 }, { ...c("start", null, 1), at_ms: 0 }];
  assert.deepEqual(buildTree(rows, { sort: "moment" }).map((r) => r.comment.id), ["start", "late", "none"]);
});

test("ties are stable: newer first, then id", () => {
  const rows = [c("b", null, 0), c("a", null, 0), c("z", null, 5)];
  assert.deepEqual(buildTree(rows, { sort: "top" }).map((r) => r.comment.id), ["z", "a", "b"]);
});

test("scores land on nodes", () => {
  const roots = buildTree(flat, { scores: new Map([["d", { ups: 3, downs: 1 }]]) });
  const d = findNode(roots, "d");
  assert.equal(d.ups, 3);
  assert.equal(d.downs, 1);
});

test("flattenVisible skips collapsed children", () => {
  const roots = buildTree(flat, { sort: "new" });
  assert.equal(flattenVisible(roots).length, 7);
  assert.deepEqual(flattenVisible(roots, new Set(["a"])).map((n) => n.comment.id), ["g", "f", "a"]);
  assert.deepEqual(flattenVisible(roots, new Set(["b"])).map((n) => n.comment.id), ["g", "f", "a", "c", "b"]);
});

test("toggleCollapsed returns a new set", () => {
  const s0 = new Set();
  const s1 = toggleCollapsed(s0, "a");
  assert.notEqual(s0, s1);
  assert.ok(s1.has("a"));
  assert.ok(!toggleCollapsed(s1, "a").has("a"));
  assert.equal(s0.size, 0);
});

test("autoCollapsedIds finds buried comments at any depth", () => {
  const roots = buildTree(flat, { scores: new Map([["d", { ups: 0, downs: 6 }], ["f", { ups: 2, downs: 4 }]]) });
  assert.deepEqual([...autoCollapsedIds(roots)], ["d"]);
  assert.deepEqual([...autoCollapsedIds(roots, -2)].sort(), ["d", "f"]);
});

test("splitChildren counts hidden replies and what is under them", () => {
  const a = findNode(buildTree(flat, { sort: "new" }), "a");
  const { shown, hiddenCount } = splitChildren(a, 1);
  assert.deepEqual(shown.map((x) => x.comment.id), ["c"]);
  assert.equal(hiddenCount, 3); // b, d, e
  assert.equal(splitChildren(a, 5).hiddenCount, 0);
});

test("vote override math", () => {
  assert.deepEqual(applyVoteOverride({ ups: 3, downs: 1 }, 0, 1), { ups: 4, downs: 1, mine: 1 });
  assert.deepEqual(applyVoteOverride({ ups: 3, downs: 1 }, 1, -1), { ups: 2, downs: 2, mine: -1 });
  assert.deepEqual(applyVoteOverride({ ups: 3, downs: 1 }, -1, 0), { ups: 3, downs: 0, mine: 0 });
  assert.deepEqual(applyVoteOverride({ ups: 3, downs: 1 }, 1, undefined), { ups: 3, downs: 1, mine: 1 });
  assert.deepEqual(applyVoteOverride({ ups: 0, downs: 0 }, 1, 0), { ups: 0, downs: 0, mine: 0 });
  assert.equal(nextVote(0, 1), 1);
  assert.equal(nextVote(1, 1), 0);
  assert.equal(nextVote(1, -1), -1);
  assert.equal(nextVote(-1, -1), 0);
});

test("reaction override math", () => {
  assert.deepEqual(applyReactionOverride(2, false, true), { n: 3, mine: true });
  assert.deepEqual(applyReactionOverride(2, true, false), { n: 1, mine: false });
  assert.deepEqual(applyReactionOverride(2, true, undefined), { n: 2, mine: true });
  assert.deepEqual(applyReactionOverride(0, true, false), { n: 0, mine: false });
});

test("emoji set matches the database", () => {
  assert.deepEqual([...REACTION_EMOJIS], ["❤️", "😂", "😮", "😢", "🤯", "🎧", "👏", "💀"]);
});

test("shortCount", () => {
  assert.equal(shortCount(999), "999");
  assert.equal(shortCount(1200), "1.2K");
  assert.equal(shortCount(1000), "1K");
  assert.equal(shortCount(25_000), "25K");
  assert.equal(shortCount(-3), "-3");
});

test("heat cooldown parse and words", () => {
  const d = parseHeatCooldown("You can move your heat again 2026-12-20T20:45:00Z");
  assert.equal(d.toISOString(), "2026-12-20T20:45:00.000Z");
  assert.equal(parseHeatCooldown("Song not found"), null);
  assert.equal(parseHeatCooldown(null), null);
  const now = new Date("2026-12-19T22:00:00Z");
  // Chicago is UTC-6 in December: 2:45 PM the next day.
  assert.equal(formatWhen(d, now, "America/Chicago"), "tomorrow at 2:45 PM");
  assert.equal(formatWhen(new Date("2026-12-19T23:10:00Z"), now, "America/Chicago"), "today at 5:10 PM");
  assert.equal(formatWhen(new Date("2026-12-22T15:00:00Z"), now, "America/Chicago"), "Dec 22 at 9:00 AM");
  assert.equal(heatCooldownSentence(d, now, "America/Chicago"), "You can move your heat again tomorrow at 2:45 PM.");
});

test("heatMoveAt", () => {
  const now = Date.parse("2026-12-19T12:00:00Z");
  assert.equal(heatMoveAt(null, now), null);
  assert.equal(heatMoveAt("2026-12-18T11:00:00Z", now), null);
  assert.equal(heatMoveAt("2026-12-19T11:00:00Z", now).toISOString(), "2026-12-20T11:00:00.000Z");
});

test("error words", () => {
  assert.equal(conversationErrorText({ message: "Slow down a little. 10 comments a minute." }), "Slow down a little. You can post again in a minute.");
  assert.match(conversationErrorText({ message: "You can move your heat again 2026-12-20T20:45:00Z" }), /^You can move your heat again /);
  assert.equal(conversationErrorText({ message: "Something else" }), null);
  assert.ok(isMissingFeature({ code: "42P01" }));
  assert.ok(isMissingFeature({ code: "PGRST202", message: "Could not find the function public.give_heat" }));
  assert.ok(isMissingFeature({ message: 'relation "public.reactions" does not exist' }));
  assert.ok(!isMissingFeature({ code: "42501", message: "permission denied" }));
  assert.ok(!isMissingFeature(null));
});

test("pinToFront moves new comments first at their level", () => {
  const roots = pinToFront(buildTree(flat, { sort: "new" }), new Set(["a", "b"]));
  assert.deepEqual(roots.map((r) => r.comment.id), ["a", "g", "f"]);
  assert.deepEqual(findNode(roots, "a").children.map((x) => x.comment.id), ["b", "c"]);
  assert.equal(countAll(roots), 7);
});

test("ancestorIds walks up and survives loops", () => {
  assert.deepEqual(ancestorIds(flat, "e"), ["d", "b", "a"]);
  assert.deepEqual(ancestorIds(flat, "a"), []);
  assert.deepEqual(ancestorIds([c("x", "y", 0), c("y", "x", 1)], "x"), ["y"]);
});

if (failures.length) {
  console.error(failures.join("\n\n"));
  console.error(`\n${failures.length} failed, ${passed} passed`);
  process.exit(1);
}
console.log(`conversation: ${passed} passed`);
