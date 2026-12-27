/**
 * send-push: sends one row of public.notifications to that person's phones through Firebase (FCM HTTP v1).
 *
 * Call: POST with the header x-push-secret, and { "id": "<notification id>" } or a Supabase database webhook's
 * insert payload ({ "table": "notifications", "record": { "id": ... } }). Only the id is taken from the call;
 * everything else is read from the database. Deploy with JWT checking off, the header is the check.
 *
 * Secrets: PUSH_SECRET (32 or more characters, the header's value) and FCM_SERVICE_ACCOUNT (the whole service
 * account JSON file). Without them it answers 503 and sends nothing.
 */
import { createClient } from "npm:@supabase/supabase-js@2";

const HOUR = 3600;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

type Row = Record<string, string | null>;

const env = (name: string): string => Deno.env.get(name) ?? "";
const answer = (status: number, body: unknown): Response => Response.json(body, { status });
const bytes = (text: string) => new TextEncoder().encode(text);

function serviceKey(): string {
  const keys = env("SUPABASE_SECRET_KEYS");
  return (keys && (JSON.parse(keys) as Record<string, string>)["default"]) || env("SUPABASE_SERVICE_ROLE_KEY");
}

/** Compares hashes, so the time it takes says nothing about how close a wrong secret was. */
async function sameSecret(given: string, wanted: string): Promise<boolean> {
  const [a, b] = await Promise.all([given, wanted].map(async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", bytes(s)))));
  let diff = 0;
  for (let i = 0; i < a!.length; i++) diff |= a![i]! ^ b![i]!;
  return diff === 0;
}

const base64url = (data: Uint8Array): string =>
  btoa(String.fromCharCode(...data)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

let access: { token: string; until: number } | null = null;

/** A Google access token for the service account, kept until a minute before it ends. */
async function accessToken(account: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (access && access.until > now + 60) return access.token;
  const claims = {
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + HOUR,
  };
  const unsigned = [{ alg: "RS256", typ: "JWT" }, claims].map((part) => base64url(bytes(JSON.stringify(part)))).join(".");
  const der = Uint8Array.from(atob(account.private_key.replace(/-----[^-]+-----|\s/g, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, bytes(unsigned)));
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${base64url(signature)}` }),
  });
  if (!res.ok) throw new Error(`Google sign in answered ${res.status}`);
  const body = (await res.json()) as { access_token: string; expires_in: number };
  access = { token: body.access_token, until: now + body.expires_in };
  return access.token;
}

/**
 * The words and the page for each kind, like describe() in src/pages/Notifications.tsx. No titles: a push shows
 * on a locked screen, and titles there go through each table's own read rules, which this function skips.
 */
function describe(n: Row, handle: string | null): { body: string; path: string } {
  const at = (base: string, id: string | null | undefined, end = "") => (id ? `${base}/${id}${end}` : base);
  const actor = handle ? `/u/${handle}` : "/notifications";
  const item = n.song_id ? `/songs/${n.song_id}` : n.post_id ? `/posts/${n.post_id}` : actor;
  switch (n.kind) {
    case "follow":
      return { body: "Started following you.", path: actor };
    case "song_like":
      return { body: "Liked your song.", path: item };
    case "post_like":
      return { body: "Liked your post.", path: item };
    case "comment":
      return { body: n.song_id ? "Commented on your song." : "Commented on your post.", path: item };
    case "reply":
      return { body: "Replied to your comment.", path: item };
    case "tag":
      return { body: "Tagged you in a comment.", path: n.comment_id ? `${item}#comment-${n.comment_id}` : item };
    case "forum_reply":
      return { body: "Replied to your topic.", path: at("/forum", n.topic_id) };
    case "pitch":
      return { body: "Claimed your request.", path: at("/requests", n.request_id) };
    case "pitch_accepted":
      return { body: "Accepted your claim on a request.", path: at("/requests", n.request_id) };
    case "delivery":
      return { body: "Delivered a song for your request.", path: at("/requests", n.request_id) };
    case "request_completed":
      return { body: "Approved your delivery.", path: at("/requests", n.request_id) };
    case "pledge_added":
      return { body: "Backed your request.", path: at("/requests", n.request_id) };
    case "collab_reply":
      return { body: "Replied to your collab.", path: at("/collabs", n.collab_id) };
    case "collab_match":
      return { body: "Posted a collab that matches your saved search.", path: at("/collabs", n.collab_id) };
    case "link_proposed":
      return { body: "Says a song came from one of yours. Please confirm or decline.", path: n.song_id ? `/songs/${n.song_id}/family` : "/notifications" };
    case "link_confirmed":
      return { body: "Confirmed your family tree link.", path: n.song_id ? `/songs/${n.song_id}/family` : actor };
    case "accident_marked":
      return { body: "Marked a happy accident in your song.", path: item };
    case "recipe_forked":
      return { body: "Forked your recipe.", path: at("/recipes", n.recipe_id) };
    case "lineup_closed":
      return { body: "Picked the keeper in the lineup you voted on.", path: at("/lineups", n.lineup_id) };
    case "case_revealed":
      return { body: "Revealed the answer to the case you guessed on.", path: at("/detective", n.case_id) };
    case "seal_reaction":
      return { body: "Reacted to your sealed song.", path: "/seals" };
    case "relay_turn":
      return { body: "Passed you the turn in a relay.", path: at("/relays", n.relay_id) };
    case "relay_revealed":
      return { body: "Posted the song from your relay.", path: at("/relays", n.relay_id) };
    case "take_added":
      return { body: "Added a take to your room.", path: at("/rooms", n.room_id) };
    case "take_accepted":
      return { body: "Accepted your take.", path: at("/rooms", n.room_id) };
    case "swap_review":
      return { body: "Reviewed your song.", path: "/swap#yours" };
    case "swap_thanks":
      return { body: "Found your review helpful.", path: "/swap" };
    default:
      return { body: "Did something new.", path: "/notifications" };
  }
}

/** Kinds that bring a song or a take to hear go to the phone's "New music" channel, the rest to "Messages and replies". */
const MUSIC = new Set(["delivery", "relay_revealed", "take_added"]);

/** True when Firebase says this phone's id is dead (the app was removed, or push was turned off there). */
async function isUnregistered(res: Response): Promise<boolean> {
  const body = (await res.json().catch(() => null)) as { error?: { details?: Array<{ errorCode?: string }> } } | null;
  return Boolean(body?.error?.details?.some((d) => d.errorCode === "UNREGISTERED"));
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== "POST") return answer(405, { error: "POST only" });
  const secret = env("PUSH_SECRET");
  if (secret.length < 32) return answer(503, { error: "push is not set up" });
  if (!(await sameSecret(req.headers.get("x-push-secret") ?? "", secret))) return answer(401, { error: "not allowed" });

  const call = (await req.json().catch(() => null)) as { id?: unknown; table?: unknown; record?: { id?: unknown } } | null;
  if (call?.table && call.table !== "notifications") return answer(400, { error: "not a notification" });
  const id = call?.record?.id ?? call?.id;
  if (typeof id !== "string" || !UUID.test(id)) return answer(400, { error: "id is missing" });

  try {
    const db = createClient(env("SUPABASE_URL"), serviceKey(), { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: found, error } = await db.from("notifications").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error(`notifications: ${error.code}`);
    const n = found as Row | null;
    if (!n || n.read_at) return answer(200, { sent: 0, reason: "gone or already read" });

    const phones = await db.from("push_devices").select("token").eq("user_id", n.user_id!);
    if (phones.error) throw new Error(`push_devices: ${phones.error.code}`);
    const tokens = (phones.data as Array<{ token: string }>).map((p) => p.token);
    if (!tokens.length) return answer(200, { sent: 0, reason: "no phones" });

    let actor: { handle: string; display_name: string | null } | null = null;
    if (n.actor_id) {
      // ONUS has no switches per kind yet. The one choice people do have is blocking, so a blocked person never sends a push.
      const pair = [n.user_id!, n.actor_id];
      const blocked = await db.from("blocks").select("blocker_id").in("blocker_id", pair).in("blocked_id", pair).limit(1);
      if (blocked.error) throw new Error(`blocks: ${blocked.error.code}`);
      if (blocked.data.length) return answer(200, { sent: 0, reason: "blocked" });
      actor = (await db.from("profiles").select("handle, display_name").eq("id", n.actor_id).maybeSingle()).data;
    }

    const raw = env("FCM_SERVICE_ACCOUNT");
    if (!raw) return answer(503, { error: "push is not set up" });
    const account = JSON.parse(raw) as ServiceAccount;
    const bearer = await accessToken(account);
    const { body, path } = describe(n, actor?.handle ?? null);
    const data = {
      title: actor ? actor.display_name?.trim() || `@${actor.handle}` : "Someone",
      body,
      path,
      channel: MUSIC.has(n.kind ?? "") ? "music" : "messages",
      tag: id,
    };

    const results = await Promise.all(
      tokens.map(async (token): Promise<"sent" | "removed" | "failed"> => {
        const res = await fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(account.project_id)}/messages:send`, {
          method: "POST",
          headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
          // Data only: the app draws the notification, so a tap can open the right page. Not worth showing after a day.
          body: JSON.stringify({ message: { fid: token, data, android: { priority: "HIGH", ttl: "86400s" } } }),
        });
        if (res.ok) return "sent";
        if (await isUnregistered(res)) {
          const gone = await db.from("push_devices").delete().eq("token", token);
          if (!gone.error) return "removed";
        }
        console.error(`send-push: Firebase answered ${res.status}`);
        return "failed";
      }),
    );
    const count = (what: string) => results.filter((r) => r === what).length;
    return answer(200, { sent: count("sent"), removed: count("removed"), failed: count("failed") });
  } catch (e) {
    // Never the secret or a phone's id: a JSON error could quote the key file, so only our own messages are logged.
    console.error("send-push:", e instanceof SyntaxError ? "a secret is not valid JSON" : e instanceof Error ? e.message : "failed");
    return answer(500, { error: "could not send" });
  }
});
