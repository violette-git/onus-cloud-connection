/**
 * /admin/posts: the launch posts (table social_posts, owners only through RLS) and the Bluesky
 * auto-posting routes on the Pages worker (GET /api/social/status, POST /api/social/post; see
 * src/social/routes.ts). Demo builds (VITE_ADMIN_DEMO=1) keep the posts in memory instead.
 */
import { supabase } from "../supabase";
import { ADMIN_DEMO } from "./admin";
import { zonedToIso, type SocialPost } from "./socialLogic";

export type { SocialPost, SocialSite } from "./socialLogic";

export const socialKeys = { posts: ["admin", "social-posts"] as const, status: ["admin", "social-status"] as const };

const COLS = "id, site, kind, title, body, parts, media, note, scheduled_at, auto, status, posted_at, post_url, last_error, claimed_at, updated_at";

export type SocialPatch = Partial<Pick<SocialPost, "title" | "body" | "parts" | "note" | "scheduled_at" | "auto" | "status" | "posted_at" | "post_url" | "last_error">>;

/* ---------------- demo store ---------------- */

let demoRows: SocialPost[] | null = null;
async function demoStore(): Promise<SocialPost[]> {
  if (demoRows) return demoRows;
  const mod = await import("./socialLaunchPosts.json");
  const raw = (mod.default ?? mod) as Array<Record<string, unknown>>;
  demoRows = raw.map((p) => fromLaunchJson(p));
  return demoRows;
}

/** A row of onus-launch/posts.json as a social_posts row ("when" is America/Chicago local time). */
export function fromLaunchJson(p: Record<string, unknown>): SocialPost {
  const parts = Array.isArray(p.parts) ? (p.parts as string[]) : null;
  return {
    id: String(p.id),
    site: p.site as SocialPost["site"],
    kind: String(p.kind ?? "post"),
    title: String(p.title ?? ""),
    body: typeof p.text === "string" ? p.text : "",
    parts,
    media: typeof p.media === "string" ? p.media : null,
    note: typeof p.note === "string" ? p.note : "",
    scheduled_at: zonedToIso(String(p.when), "America/Chicago"),
    auto: false,
    status: "planned",
    posted_at: null,
    post_url: null,
    last_error: null,
    claimed_at: null,
    updated_at: new Date().toISOString(),
  };
}

/* ---------------- table ---------------- */

export async function fetchSocialPosts(): Promise<SocialPost[]> {
  if (ADMIN_DEMO) return structuredClone(await demoStore());
  const res = await supabase.from("social_posts").select(COLS).order("scheduled_at", { ascending: true });
  if (res.error) throw res.error;
  return (res.data ?? []) as unknown as SocialPost[];
}

export async function updateSocialPost(id: string, patch: SocialPatch): Promise<void> {
  if (ADMIN_DEMO) {
    const rows = await demoStore();
    const row = rows.find((r) => r.id === id);
    if (row) Object.assign(row, patch, { updated_at: new Date().toISOString() });
    return;
  }
  const res = await supabase.from("social_posts").update(patch).eq("id", id);
  if (res.error) throw res.error;
}

/* ---------------- Bluesky routes ---------------- */

export interface BlueskyStatus {
  /** off: BSKY_HANDLE and BSKY_APP_PASSWORD are not set in Pages (or the worker is not there). */
  bluesky: "on" | "off";
  handle: string | null;
  timer: { secret: boolean; linked: boolean; last_tick_at: string | null };
}
const OFF: BlueskyStatus = { bluesky: "off", handle: null, timer: { secret: false, linked: false, last_tick_at: null } };

async function token(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const t = data.session?.access_token;
  if (!t) throw new Error("Sign in as the ONUS owner first.");
  return t;
}

export async function fetchSocialStatus(): Promise<BlueskyStatus> {
  if (ADMIN_DEMO) return OFF;
  const { data } = await supabase.auth.getSession();
  const t = data.session?.access_token;
  // Not signed in (the console sends you to sign in anyway): nothing can post, so show it as off.
  if (!t) return OFF;
  const res = await fetch("/api/social/status", { headers: { authorization: `Bearer ${t}`, accept: "application/json" } }).catch(() => null);
  if (!res || res.status === 404 || !res.headers.get("content-type")?.includes("application/json")) return OFF;
  const body = (await res.json().catch(() => null)) as Partial<BlueskyStatus> & { error?: string } | null;
  if (!res.ok) throw new Error(typeof body?.error === "string" ? body.error : `Bluesky status did not load (${res.status}).`);
  return {
    bluesky: body?.bluesky === "on" ? "on" : "off",
    handle: typeof body?.handle === "string" ? body.handle : null,
    timer: { secret: body?.timer?.secret === true, linked: body?.timer?.linked === true, last_tick_at: body?.timer?.last_tick_at ?? null },
  };
}

export interface PostNowResult {
  ok: boolean;
  url: string | null;
  error: string | null;
}

export async function postNow(id: string): Promise<PostNowResult> {
  if (ADMIN_DEMO) throw new Error("Demo build: nothing is posted.");
  const res = await fetch("/api/social/post", {
    method: "POST",
    headers: { authorization: `Bearer ${await token()}`, accept: "application/json", "content-type": "application/json" },
    body: JSON.stringify({ id }),
  });
  const body = (await res.json().catch(() => null)) as (PostNowResult & { error?: string }) | null;
  if (res.status === 404) throw new Error("Bluesky auto-posting is off until BSKY_HANDLE and BSKY_APP_PASSWORD are set in Cloudflare Pages.");
  if (!res.ok || !body) throw new Error(typeof body?.error === "string" ? body.error : `Bluesky posting did not finish (${res.status}).`);
  return { ok: body.ok === true, url: body.url ?? null, error: body.error ?? null };
}
