/**
 * send-push: sends one alert to someone's phones through Firebase (FCM HTTP v1).
 *
 * The database calls it (trigger zz_push_call, migration 20261228010000_onus_phone_alerts.sql) with the header
 * x-push-secret and { "table": "notifications" | "messages" | "group_messages", "id": "<row id>" }. The function
 * passes the secret back to the database function push_job, which checks it and answers what to say and to which
 * phones: blocks, quiet groups and each person's own switches are settled there. Deploy with JWT checking off, the
 * header is the check.
 *
 * Secret: FCM_SERVICE_ACCOUNT (the whole service account JSON file). Without it it answers 503 and sends nothing.
 * { "table": "check", "id": "<any id>" } sends nothing and answers whether that key is in place and works.
 */
import { createClient } from "npm:@supabase/supabase-js@2";

const HOUR = 3600;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

type Row = Record<string, string | boolean | null>;

interface Job {
  about?: Row;
  from?: { handle: string; display_name: string | null } | null;
  phones: string[];
}

const TABLES = new Set(["notifications", "messages", "group_messages", "check"]);

const env = (name: string): string => Deno.env.get(name) ?? "";
const answer = (status: number, body: unknown): Response => Response.json(body, { status });
const bytes = (text: string) => new TextEncoder().encode(text);

function serviceKey(): string {
  const keys = env("SUPABASE_SECRET_KEYS");
  return (keys && (JSON.parse(keys) as Record<string, string>)["default"]) || env("SUPABASE_SERVICE_ROLE_KEY");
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
  const at = (base: string, id: string | boolean | null | undefined, end = "") => (id ? `${base}/${id}${end}` : base);
  const actor = handle ? `/u/${handle}` : "/notifications";
  const item = n.song_id ? `/songs/${n.song_id}` : n.post_id ? `/posts/${n.post_id}` : actor;
  switch (n.kind) {
    case "message":
      return { body: n.has_song ? "Sent you a song." : "Sent you a message.", path: handle ? `/inbox/${handle}` : "/inbox" };
    case "group_message":
      return { body: `${n.has_song ? "Sent a song" : "Wrote"} in ${n.group_name || "your group"}.`, path: `/inbox/g/${n.group_id}` };
    case "group_in":
      return { body: "Added you to a group.", path: n.group_id ? `/inbox/g/${n.group_id}` : "/inbox" };
    case "repost":
      return { body: "Reposted your song.", path: item };
    case "playlist_ask":
      return { body: "Wants you to build a playlist together.", path: at("/playlists", n.playlist_id) };
    case "playlist_in":
      return { body: "Now builds a playlist with you.", path: at("/playlists", n.playlist_id) };
    case "playlist_song":
      return { body: "Added a song to your playlist.", path: at("/playlists", n.playlist_id) };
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
    case "test_invite":
      return { body: "Invited you to try the Android app.", path: "/settings#android-test" };
    case "test_link":
      return { body: "Your link to the Android test is ready.", path: "/settings#android-test" };
    case "test_yes":
      return { body: "Wants in on the Android test.", path: "/admin/android-test" };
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
    case "radio_soon":
      return { body: "What you wait for starts in a few minutes.", path: "/radio" };
    case "shout_on":
      return { body: "Your dedication or voice message plays in a few minutes.", path: "/radio" };
    case "shout_new":
      return { body: "Sent the station a dedication or a voice message.", path: "/admin/radio" };
    case "party_soon":
      return { body: "Starts a listening party in a few minutes.", path: "/parties" };
    case "file_cleared":
      return { body: "Your song file is clear and can play now.", path: item };
    case "file_kept_off":
      return { body: "Your song file was kept off. Open it to see why.", path: "/notifications" };
    case "crew_ask":
      return { body: "Wants you in their crew.", path: "/crews" };
    case "crew_in":
      return { body: "Joined your crew.", path: "/crews" };
    case "mentor_ask":
      return { body: "Wants your help.", path: "/mentors" };
    case "mentor_yes":
      return { body: "Said yes and helps you.", path: handle ? `/inbox/${handle}` : "/mentors" };
    case "invite_in":
      return { body: "Joined ONUS with your link.", path: "/invite" };
    case "battle_on":
      return { body: "Is up against you in a song battle.", path: "/battles" };
    // Not sent to phones today (the database keeps it in ONUS), but it has its words like every other kind.
    case "charted":
      return { body: "Your song is on the Top 100.", path: "/explore?tab=trending" };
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

/** Whether Google takes the key, asked with a message that Firebase only looks at and never sends. Says nothing about the key itself. */
async function keyState(): Promise<string> {
  const raw = env("FCM_SERVICE_ACCOUNT");
  if (!raw) return "missing";
  try {
    const account = JSON.parse(raw) as ServiceAccount;
    if (!account.project_id || !account.client_email || !account.private_key) return "not a service account file";
    const bearer = await accessToken(account).catch(() => "");
    if (!bearer) return "refused by Google";
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(account.project_id)}/messages:send`, {
      method: "POST",
      headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" },
      body: JSON.stringify({ validate_only: true, message: { topic: "check", data: { check: "1" } } }),
    });
    return res.ok ? "works" : `Firebase answered ${res.status}`;
  } catch {
    return "not readable";
  }
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== "POST") return answer(405, { error: "POST only" });
  const secret = req.headers.get("x-push-secret") ?? "";
  if (secret.length < 32) return answer(401, { error: "not allowed" });

  const call = (await req.json().catch(() => null)) as { table?: unknown; id?: unknown } | null;
  const { table, id } = call ?? {};
  if (typeof table !== "string" || !TABLES.has(table) || typeof id !== "string" || !UUID.test(id)) return answer(400, { error: "which row?" });

  try {
    const db = createClient(env("SUPABASE_URL"), serviceKey(), { auth: { persistSession: false, autoRefreshToken: false } });
    const found = await db.rpc("push_job", { p_secret: secret, p_table: table, p_id: id });
    if (found.error?.code === "42501") return answer(401, { error: "not allowed" });
    if (found.error) throw new Error(`push_job: ${found.error.code}`);
    if (table === "check") return answer(200, { key: await keyState() });
    const { about: n, from, phones } = found.data as Job;
    if (!n || !phones.length) return answer(200, { sent: 0 });

    const raw = env("FCM_SERVICE_ACCOUNT");
    if (!raw) return answer(503, { error: "push is not set up" });
    const account = JSON.parse(raw) as ServiceAccount;
    const bearer = await accessToken(account);
    const { body, path } = describe(n, from?.handle ?? null);
    const data = {
      title: from ? from.display_name?.trim() || `@${from.handle}` : n.kind === "radio_soon" || n.kind === "shout_on" ? "ONUS Radio" : "ONUS",
      body,
      path,
      channel: MUSIC.has(String(n.kind)) ? "music" : "messages",
      // A talk has one alert on the phone, the newest. Everything else has its own.
      tag: n.kind === "message" ? `dm:${from?.handle}` : n.kind === "group_message" ? `g:${n.group_id}` : id,
    };

    const results = await Promise.all(
      phones.map(async (token): Promise<"sent" | "removed" | "failed"> => {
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
