// The launch posts (src/lib/features/socialLaunchPosts.json, the real plan) as social_posts rows, for local
// checks only (ssr-check, screenshots --mock). Node only: it reads the JSON from disk.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const launch = JSON.parse(readFileSync(join(root, "src/lib/features/socialLaunchPosts.json"), "utf8"));

/** Wall-clock time in America/Chicago to ISO (same as zonedToIso in socialLogic.ts). */
function chicago(local) {
  const m = local.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  const want = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  const offsetAt = (t) => {
    const p = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(t));
    const g = (k) => Number(p.find((x) => x.type === k)?.value ?? 0);
    return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute")) - t;
  };
  let t = want - offsetAt(want);
  t = want - offsetAt(t);
  return new Date(t).toISOString();
}

export const SOCIAL_POSTS = launch.map((p) => ({
  id: p.id,
  site: p.site,
  kind: p.kind ?? "post",
  title: p.title ?? "",
  body: p.text ?? "",
  parts: p.parts ?? null,
  media: p.media ?? null,
  note: p.note ?? "",
  scheduled_at: chicago(p.when),
  auto: false,
  status: "planned",
  posted_at: null,
  post_url: null,
  last_error: null,
  claimed_at: null,
  updated_at: new Date().toISOString(),
}));

export const SOCIAL_TABLES = { social_posts: SOCIAL_POSTS };

export const SOCIAL_MOCK_ROUTES = [
  ["admin-posts", "/admin/posts", "Launch thread (5 posts)"],
  ["admin-posts-bluesky", "/admin/posts?site=bluesky", "Bluesky auto-posting is off"],
  ["admin-posts-reddit", "/admin/posts?site=reddit", "I built a 24/7 radio station for AI musicians"],
];
