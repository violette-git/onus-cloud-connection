import { useCallback } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { NOTIFICATION_SELECT } from "../lib/selects";
import type { AppNotification } from "../lib/types";
import { displayName, timeAgo } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { SongCoverPlate } from "../components/CoverPlate";
import { Avatar } from "../components/Avatar";
import { PageHeader } from "../components/Cards";
import { EmptyState, ErrorState } from "../components/States";
import { useToast } from "../components/Toast";
import { Button, ButtonLink, cx } from "../components/ui";
import { WaitingLinks } from "../components/FamilyTree";
import { describeIdeasC, loadIdeasCTitles, type IdeasCTitles } from "../components/ideasC/notifications";
import { describeGift, loadGiftTitles, type GiftTitles } from "../components/giftNotifications";
import { MadeTags } from "../components/MadeTags";

type Titles = Record<"song" | "post" | "topic" | "request" | "collab" | "recipe" | "relay" | "room" | "playlist", Map<string, string>> & { ideasC?: IdeasCTitles; gifts?: GiftTitles };

/** Titles for the linked items. Best effort: a sentence still reads well without them. */
async function loadTitles(list: AppNotification[]): Promise<Titles> {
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

function clip(text: string | undefined, max = 60): string | null {
  if (!text) return null;
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}...` : t;
}

/** The sentence and the link for one notification. */
function describe(n: AppNotification, titles: Titles | undefined): { text: string; target: string | null; to: string } {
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
    case "swap_thanks":
      return { text: "found your review helpful. You wrote it for", target: song ?? "their song", to: "/swap" };
    default:
      return { text: "did something new", target: null, to: actor };
  }
}

function isToday(iso: string): boolean {
  const d = new Date(iso);
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}

function Row({ n, titles, onOpen }: { n: AppNotification; titles: Titles | undefined; onOpen: (n: AppNotification) => void }) {
  const { text, target, to } = describe(n, titles);
  const unread = !n.read_at;
  // The song's plate, only for a song ONUS could read the title of (the same plate as its page).
  const songTitle = n.song_id ? titles?.song.get(n.song_id) : undefined;
  return (
    <Link
      to={to}
      onClick={() => onOpen(n)}
      className={cx(
        "relative flex items-start gap-3 rounded-card border px-4 py-3.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
        unread ? "border-line bg-ink-800 hover:border-fg-muted" : "border-ink-600 bg-ink-900 hover:border-line hover:bg-ink-850",
      )}
    >
      <Avatar profile={n.actor} size="md" />
      <div className="min-w-0 flex-1">
        <p className="text-sm text-fg-soft">
          <span className="font-semibold text-fg">{n.actor ? displayName(n.actor) : n.kind === "seal_reaction" ? "The person" : n.kind === "radio_soon" || n.kind === "shout_on" ? "ONUS Radio" : n.kind === "file_cleared" || n.kind === "file_kept_off" ? "ONUS" : "Someone"}</span> {text}
          {target && (
            <>
              {" "}
              <span className="font-medium text-fg">{target}</span>
            </>
          )}
        </p>
        <p className="mt-0.5 flex items-center gap-2 font-mono text-xs text-fg-muted">
          {timeAgo(n.created_at)}
          {songTitle && n.song_id ? <MadeTags id={n.song_id} /> : null}
        </p>
      </div>
      {songTitle && n.song_id && <SongCoverPlate song={{ id: n.song_id }} title={songTitle} className="h-10 w-10" />}
      {unread && (
        <>
          <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-flare" aria-hidden />
          <span className="sr-only">Unread.</span>
        </>
      )}
    </Link>
  );
}

export default function NotificationsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const key = ["notifications", user?.id];

  const q = useQuery({
    queryKey: key,
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase.from("notifications").select(NOTIFICATION_SELECT).eq("user_id", user!.id).order("created_at", { ascending: false }).limit(60);
      if (error) throw error;
      const list = (data ?? []) as AppNotification[];
      return { list, titles: await loadTitles(list) };
    },
  });

  type PageData = { list: AppNotification[]; titles: Titles };

  /** Mark rows read on screen and in every unread counter right away; the server call follows. */
  const markLocally = useCallback(
    (ids: string[] | null) => {
      const now = new Date().toISOString();
      let cleared = 0;
      qc.setQueryData<PageData>(key, (old) =>
        old
          ? {
              ...old,
              list: old.list.map((n) => {
                if (n.read_at || (ids && !ids.includes(n.id))) return n;
                cleared += 1;
                return { ...n, read_at: now };
              }),
            }
          : old,
      );
      // The bell, the drawer and the menu dot all read this count.
      qc.setQueriesData<number>({ queryKey: ["notif-count"] }, (c) => (typeof c === "number" ? (ids ? Math.max(0, c - cleared) : 0) : c));
    },
    [qc, user?.id],
  );

  // Tapping a notification marks that one read, then the link opens its page.
  const openOne = useCallback(
    (n: AppNotification) => {
      if (n.read_at) return;
      markLocally([n.id]);
      void supabase.rpc("mark_notifications_read", { p_ids: [n.id] }).then(({ error }) => {
        // On failure the next refetch shows the true state again.
        void qc.invalidateQueries({ queryKey: ["notif-count"] });
        if (error) void qc.invalidateQueries({ queryKey: ["notifications"] });
      });
    },
    [markLocally, qc],
  );

  const markAll = async () => {
    const before = qc.getQueryData<PageData>(key);
    markLocally(null);
    const { error } = await supabase.rpc("mark_notifications_read", { p_ids: null });
    if (error) {
      if (before) qc.setQueryData(key, before);
      toast.error(friendlyError(error));
    }
    await qc.invalidateQueries({ queryKey: ["notif-count"] });
  };

  const list = q.data?.list ?? [];
  const today = list.filter((n) => isToday(n.created_at));
  const earlier = list.filter((n) => !isToday(n.created_at));
  const anyUnread = list.some((n) => !n.read_at);

  return (
    <div className="container-onus py-12 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <PageHeader
          eyebrow="Notifications"
          title="What is new"
          description="Follows, likes, reposts, comments, tags, invites and updates on your requests and collabs."
          actions={
            list.length > 0 ? (
              <Button variant="secondary" size="sm" onClick={() => void markAll()} disabled={!anyUnread}>
                <CheckCheck className="h-4 w-4" aria-hidden /> Mark all read
              </Button>
            ) : undefined
          }
        />
        <WaitingLinks className="mt-10" />
        <div className="mt-10">
          {q.isLoading ? (
            <div className="space-y-2" aria-busy="true" aria-label="Loading notifications">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="skeleton h-16 w-full" />
              ))}
            </div>
          ) : q.isError ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : list.length === 0 ? (
            <EmptyState
              icon={<Bell className="h-5 w-5" aria-hidden />}
              title="Nothing yet"
              body="When someone follows you, likes your songs or replies to you, it shows up here. A good start is to find musicians you like and follow them."
              action={
                <ButtonLink to="/explore?tab=musicians" variant="secondary">
                  Find musicians
                </ButtonLink>
              }
            />
          ) : (
            <div className="space-y-8">
              {[
                { label: "Today", items: today },
                { label: "Earlier", items: earlier },
              ]
                .filter((g) => g.items.length)
                .map((g) => (
                  <section key={g.label} aria-label={g.label}>
                    <h2 className="mb-3 label">{g.label}</h2>
                    <ul className="space-y-2">
                      {g.items.map((n) => (
                        <li key={n.id}>
                          <Row n={n} titles={q.data?.titles} onOpen={openOne} />
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
