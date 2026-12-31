/** The words for each notification: who, what and where it goes. The list and the slip say the same thing. */
import { displayName } from "../../lib/format";
import { supabase } from "../../lib/supabase";
import { alertKind, shortNames, type Arrival, type Fold } from "../../lib/features/new/waiting";
import type { AppNotification } from "../../lib/types";
import { describeGift, loadGiftTitles, type GiftTitles } from "../giftNotifications";
import { describeIdeasC, loadIdeasCTitles, type IdeasCTitles } from "../ideasC/notifications";

export type Titles = Record<"song" | "post" | "topic" | "request" | "collab" | "recipe" | "relay" | "room" | "playlist", Map<string, string>> & { ideasC?: IdeasCTitles; gifts?: GiftTitles };

/** Titles for the linked items. Best effort: a sentence still reads well without them. */
export async function loadTitles(list: AppNotification[]): Promise<Titles> {
  const ids = (pick: (n: AppNotification) => string | null) => [...new Set(list.map(pick).filter((x): x is string => Boolean(x)))];
  const fetchMap = async (table: string, col: string, wanted: string[]) => {
    if (!wanted.length) return new Map<string, string>();
    const { data, error } = await supabase.from(table).select(`id, ${col}`).in("id", wanted);
    if (error) return new Map<string, string>();
    return new Map(((data ?? []) as unknown as Array<Record<string, string>>).map((r) => [r.id!, r[col] ?? ""]));
  };
  const [song, post, topic, request, collab, recipe, relay, ideasC, gifts, room, playlist] = await Promise.all([
    fetchMap("songs", "title", ids((n) => n.song_id)),
    fetchMap("posts", "body", ids((n) => n.post_id)),
    fetchMap("forum_topics", "title", ids((n) => n.topic_id)),
    fetchMap("song_requests", "title", ids((n) => n.request_id)),
    fetchMap("collab_posts", "title", ids((n) => n.collab_id)),
    fetchMap("recipes", "title", ids((n) => n.recipe_id ?? null)),
    fetchMap("relays", "title", ids((n) => n.relay_id ?? null)),
    loadIdeasCTitles(list),
    loadGiftTitles(list),
    fetchMap("collab_rooms", "title", ids((n) => n.room_id ?? null)),
    fetchMap("playlists", "title", ids((n) => n.playlist_id ?? null)),
  ]);
  return { song, post, topic, request, collab, recipe, relay, ideasC, gifts, room, playlist };
}

export function clip(text: string | undefined, max = 60): string | null {
  if (!text) return null;
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}...` : t;
}

/** The sentence and the link for one notification. */
export function describe(n: AppNotification, titles: Titles | undefined): { text: string; target: string | null; to: string } {
  const actor = n.actor ? `/u/${n.actor.handle}` : "/notifications";
  const song = n.song_id ? clip(titles?.song.get(n.song_id)) : null;
  const post = n.post_id ? clip(titles?.post.get(n.post_id), 48) : null;
  const topic = n.topic_id ? clip(titles?.topic.get(n.topic_id)) : null;
  const request = n.request_id ? clip(titles?.request.get(n.request_id)) : null;
  const collab = n.collab_id ? clip(titles?.collab.get(n.collab_id)) : null;
  const onItem = n.song_id ? `/songs/${n.song_id}#comments` : n.post_id ? `/posts/${n.post_id}#comments` : actor;
  const itemName = n.song_id ? song ?? "your song" : post ? `your post "${post}"` : "your post";
  const ideasC = describeIdeasC(n, titles?.ideasC, song);
  if (ideasC) return ideasC;
  const gift = describeGift(n, titles?.gifts, request);
  if (gift) return gift;
  switch (n.kind) {
    case "follow":
      return { text: "started following you", target: null, to: actor };
    case "song_like":
      return { text: "liked your song", target: song, to: n.song_id ? `/songs/${n.song_id}` : actor };
    case "post_like":
      return { text: "liked your post", target: post, to: n.post_id ? `/posts/${n.post_id}` : actor };
    case "comment":
      return { text: n.song_id ? "commented on your song" : "commented on your post", target: n.song_id ? song : post, to: onItem };
    case "reply":
      return { text: "replied to your comment on", target: itemName, to: onItem };
    case "tag": {
      const at = n.comment_id ? `#comment-${n.comment_id}` : "#comments";
      return { text: "tagged you in a comment on", target: n.song_id ? song ?? "a song" : post ? `the post "${post}"` : "a post", to: n.song_id ? `/songs/${n.song_id}${at}` : n.post_id ? `/posts/${n.post_id}${at}` : actor };
    }
    case "forum_reply":
      return { text: "replied to your topic", target: topic, to: n.topic_id ? `/forum/${n.topic_id}` : "/forum" };
    case "pitch":
      return { text: "claimed your request", target: request, to: n.request_id ? `/requests/${n.request_id}` : "/requests" };
    case "pitch_accepted":
      return { text: "accepted your claim on", target: request ?? "a request", to: n.request_id ? `/requests/${n.request_id}` : "/requests" };
    case "delivery":
      return { text: "delivered a song for", target: request ?? "your request", to: n.request_id ? `/requests/${n.request_id}` : "/requests" };
    case "request_completed":
      return { text: "approved your delivery for", target: request ?? "a request", to: n.request_id ? `/requests/${n.request_id}` : "/requests" };
    case "collab_reply":
      return { text: "replied to your collab", target: collab, to: n.collab_id ? `/collabs/${n.collab_id}` : "/collabs" };
    case "link_proposed":
      return { text: "says this song came from one of yours. Please confirm or decline:", target: song, to: n.song_id ? `/songs/${n.song_id}/family` : "/notifications" };
    case "link_confirmed":
      return { text: "confirmed your family tree link for", target: song ?? "your song", to: n.song_id ? `/songs/${n.song_id}/family` : actor };
    case "recipe_forked": {
      const recipe = n.recipe_id ? clip(titles?.recipe.get(n.recipe_id)) : null;
      return { text: "forked your recipe and named the copy", target: recipe, to: n.recipe_id ? `/recipes/${n.recipe_id}` : "/recipes" };
    }
    case "relay_turn": {
      const relay = n.relay_id ? clip(titles?.relay.get(n.relay_id)) : null;
      return { text: "passed you the turn in the relay", target: relay, to: n.relay_id ? `/relays/${n.relay_id}` : "/relays" };
    }
    case "relay_revealed": {
      const relay = n.relay_id ? clip(titles?.relay.get(n.relay_id)) : null;
      return { text: "posted the song. See the whole chain for", target: relay, to: n.relay_id ? `/relays/${n.relay_id}` : "/relays" };
    }
    case "collab_match":
      return { text: "posted a collab that matches your saved search:", target: collab, to: n.collab_id ? `/collabs/${n.collab_id}` : "/collabs" };
    case "take_added": {
      const room = n.room_id ? clip(titles?.room.get(n.room_id)) : null;
      return { text: "added a take to your room", target: room, to: n.room_id ? `/rooms/${n.room_id}` : "/rooms" };
    }
    case "take_accepted": {
      const room = n.room_id ? clip(titles?.room.get(n.room_id)) : null;
      return { text: "accepted your take in", target: room ?? "their room", to: n.room_id ? `/rooms/${n.room_id}` : "/rooms" };
    }
    case "repost":
      return { text: "reposted your song", target: song, to: n.post_id ? `/posts/${n.post_id}` : n.song_id ? `/songs/${n.song_id}` : actor };
    case "playlist_ask":
    case "playlist_in":
    case "playlist_song": {
      const playlist = n.playlist_id ? clip(titles?.playlist.get(n.playlist_id)) : null;
      const to = n.playlist_id ? `/playlists/${n.playlist_id}` : actor;
      if (n.kind === "playlist_ask") return { text: "wants you to build a playlist together:", target: playlist ?? "see the invite", to };
      if (n.kind === "playlist_in") return { text: "now builds a playlist with you:", target: playlist, to };
      return { text: song ? `added ${song} to` : "added songs to", target: playlist ?? "your playlist", to };
    }
    case "group_in":
      return { text: "added you to a group.", target: "Open it", to: n.group_id ? `/inbox/g/${n.group_id}` : "/inbox" };
    case "kids_ask":
      return { text: "made a kids' version of one of your songs and needs your yes:", target: song ?? "see the song", to: "/kids-songs" };
    case "kids_yes":
      return { text: "said yes to your kids' version. ONUS checks it next:", target: song ?? "your song", to: "/kids-songs" };
    case "kids_on":
      return { text: "said OK. This song plays in ONUS Kids now:", target: song ?? "your song", to: "/kids-songs" };
    case "kids_no":
      return { text: "checked your song and passed on it for ONUS Kids:", target: song ?? "your song", to: "/kids-songs" };
    case "swap_review":
      return { text: "reviewed your song", target: song, to: "/swap#yours" };
    case "radio_soon":
      return { text: n.actor ? "is on ONUS Radio in a few minutes. First up:" : "starts what you are waiting for in a few minutes. First up:", target: song ?? "the radio", to: "/radio" };
    case "shout_new":
      return { text: "sent the station a dedication or a voice message with", target: song ?? "a song", to: "/admin/radio#radio-shouts" };
    case "shout_on":
      return { text: "plays your dedication or voice message in a few minutes, with", target: song ?? "your song", to: "/radio" };
    case "file_cleared":
      return { text: "checked your song file. It's clear and can play now:", target: song ?? "your song", to: n.song_id ? `/songs/${n.song_id}` : "/notifications" };
    case "file_kept_off":
      return { text: "checked your song file and kept it off, because it looks like someone else's. If it is yours, write to hello@onus.social. The song:", target: song ?? "your song", to: n.song_id ? `/songs/${n.song_id}` : "/notifications" };
    case "party_soon":
      return { text: "starts a listening party in a few minutes:", target: "go to the party", to: "/parties" };
    case "crew_ask":
      return { text: "wants you in", target: "their crew", to: "/crews" };
    case "crew_in":
      return { text: "joined", target: "your crew", to: "/crews" };
    case "mentor_ask":
      return { text: "wants your help.", target: "Read the question", to: "/mentors" };
    case "mentor_yes":
      return { text: "said yes and helps you.", target: "Write to them", to: n.actor ? `/inbox/${n.actor.handle}` : "/mentors" };
    case "invite_in":
      return { text: "joined ONUS with your link.", target: "See your chain", to: "/invite" };
    case "battle_on":
      return { text: "is up against you in a song battle with", target: song ?? "your song", to: "/battles" };
    case "charted":
      return { text: "put your song on the Top 100:", target: song ?? "your song", to: "/explore?tab=trending" };
    case "swap_thanks":
      return { text: "found your review helpful. You wrote it for", target: song ?? "their song", to: "/swap" };
    default:
      return { text: "did something new", target: null, to: actor };
  }
}

/** Who a notification is from, also when nobody is named in it. */
export function actorName(n: Pick<AppNotification, "actor" | "kind">): string {
  if (n.actor) return displayName(n.actor);
  if (n.kind === "seal_reaction") return "The person";
  if (n.kind === "radio_soon" || n.kind === "shout_on") return "ONUS Radio";
  return ["charted", "file_cleared", "file_kept_off", "test_invite", "test_link"].includes(n.kind) ? "ONUS" : "Someone";
}

/** The slip for one thing that arrived, or for several that fold into one. */
export function slipWords(f: Fold<Arrival>, me: string | undefined, showWords: boolean): { title: string; text: string; to: string } {
  const { n } = f;
  if (alertKind(n.kind) === "messages") {
    const many = f.all.length > 1 ? `, ${f.all.length} messages` : "";
    const song = n.has_song ? (n.song_title ? `Sent the song ${n.song_title}` : "Sent a song") : "";
    const text = showWords ? [n.body, song].filter(Boolean).join(". ") : song ? "Sent you a song" : "Sent you a message";
    if (n.kind === "group_message") return { title: `${displayName(n.actor)} in ${n.group_name ?? "a group"}${many}`, text, to: `/inbox/g/${n.group_id}` };
    return { title: `${displayName(n.actor)}${many}`, text, to: n.actor ? `/inbox/${n.actor.handle}` : "/inbox" };
  }
  const none = new Map<string, string>();
  const titles: Titles = { song: n.song_id && n.song_title ? new Map([[n.song_id, n.song_title]]) : none, post: none, topic: none, request: none, collab: none, recipe: none, relay: none, room: none, playlist: none };
  const said = describe(n as unknown as AppNotification, titles);
  const text = `${said.text}${said.target ? ` ${said.target}` : ""}`.replace(/:$/, "");
  const to = n.kind === "follow" && f.people.length > 1 && me ? `/u/${me}/followers` : said.to;
  return { title: f.people.length ? shortNames(f.people.map((p) => displayName(p))) : actorName(n as unknown as AppNotification), text: text.charAt(0).toUpperCase() + text.slice(1), to };
}
