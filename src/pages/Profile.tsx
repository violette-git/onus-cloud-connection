import { useState, type ReactNode } from "react";
import { SongMedia } from "../components/SongMedia";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BarChart3, ExternalLink, FileText, Link2, ListMusic, Mail, MapPin, MessageSquare, Music2, Pencil, Pin, Plus, Trash2, UserX, Users, Video as VideoIcon } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { JoinStrip } from "../components/JoinStrip";
import { supabase } from "../lib/supabase";
import { COLLAB_SELECT, DELIVERY_WITH_REQUEST_SELECT, POST_SELECT, REQUEST_LIST_SELECT, SONG_SELECT } from "../lib/selects";
import type { CollabPost, Delivery, Playlist, Post, Profile, Song, SongRequest, VideoRow } from "../lib/types";
import { albumLine } from "../lib/features/new/tools";
import { displayName, formatDate } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { sunoProfileUrl } from "../lib/suno";
import { accentStyle } from "../lib/accent";
import { useTitle } from "../hooks/useDocumentTitle";
import { useFollowingSet, useLikedSet, usePostStats, useProfileStats } from "../hooks/useSocial";
import { Avatar } from "../components/Avatar";
import { MyAvatarButton, MyBannerButton } from "../components/PictureEditor";
import { DaysCard } from "../components/DaysCard";
import { CollabCard, RequestCard } from "../components/Cards";
import { ConfirmDialog } from "../components/Dialog";
import { NewPlaylistButton, sortPlaylists, togetherLine, useMyPlaylists } from "../components/Playlists";
import { PostCard } from "../components/Posts";
import { ReportButton } from "../components/ReportButton";
import { AdminInvite } from "../components/testInvite/InviteButton";
import { FlyerButton } from "../components/ShareButton";
import { FollowButton, formatCount } from "../components/Social";
import { SongList } from "../components/Songs";
import { EmptyState, ErrorState, PageLoading, SkeletonCards } from "../components/States";
import { SunoMedia } from "../components/SunoEmbed";
import { CoverPlate, SongCoverPlate } from "../components/CoverPlate";
import { Tabs } from "../components/Tabs";
import { useToast } from "../components/Toast";
import { AddVideoButton } from "../components/Videos";
import { VideoEmbed } from "../components/VideoEmbed";
import { fetchProfileVideos } from "../lib/features/videos";
import { ProfileBadges } from "../components/growth/Badges";
import { ButtonLink, Tag, buttonClass, cx } from "../components/ui";
import { ProfileSealReactions } from "../components/Seals";
import { FeaturedPrompt, FeaturedSection, useFeatured } from "../components/Featured";
import { ProfileCollaborators } from "../components/Collaborators";
import { ProfileTokens } from "../components/tokens/Token";
import { BlockButton, CollabStrip, ProfileCredits } from "../components/CollabFinding";
import type { ProfileCollabExtras } from "../lib/types";
import { AiLabelPrompt } from "../components/AiLabelPrompt";
import { useShows } from "../lib/myOnus";

type TabKey = "songs" | "posts" | "playlists" | "videos" | "delivered" | "requests" | "collabs" | "collaborators" | "credits";
const TAB_LIST: Array<{ key: TabKey; label: string }> = [
  { key: "songs", label: "Songs" },
  { key: "posts", label: "Posts" },
  { key: "playlists", label: "Playlists" },
  { key: "videos", label: "Videos" },
  { key: "delivered", label: "Delivered songs" },
  { key: "requests", label: "Requests" },
  { key: "collabs", label: "Collabs" },
  { key: "collaborators", label: "Collaborators" },
  { key: "credits", label: "Credits" },
];

/** Badge tinted with the profile's accent (reads the --acc variables set on the page). */
function AccentBadge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[hsl(var(--acc)/0.45)] bg-[hsl(var(--acc)/0.14)] px-2.5 py-0.5 text-xs font-medium leading-5 text-[hsl(var(--acc-text))]">
      {children}
    </span>
  );
}

/** A number from profile_stats; a shimmer while it loads, nothing if it failed. */
function Count({ value, loading }: { value: number | undefined; loading: boolean }) {
  if (typeof value === "number") return <span className="font-semibold tabular-nums text-fg">{formatCount(value)}</span>;
  if (loading) return <span className="skeleton inline-block h-3.5 w-5 align-middle" aria-hidden />;
  return null;
}

function linkLabel(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function TabSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {[0, 1, 2].map((i) => (
        <div key={i} className="skeleton h-[68px] w-full" />
      ))}
    </div>
  );
}

function OwnerBar({ children }: { children: ReactNode }) {
  return <div className="mb-5 flex flex-wrap justify-end gap-2">{children}</div>;
}

/** An artist's albums, newest release first, above their songs. Nothing for visitors when there are none. */
function AlbumShelf({ profileId, isMe }: { profileId: string; isMe: boolean }) {
  const q = useQuery({
    queryKey: ["profile-albums", profileId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("playlists")
        .select("id, title, released_on, created_at, cover_song_id, songs:playlist_songs(position, song:songs!playlist_songs_song_id_fkey(id, title, cover_url, made_with, suno_url, suno_song_id))")
        .eq("owner_id", profileId)
        .eq("kind", "album")
        .limit(60);
      if (error) throw error;
      type Row = Pick<Playlist, "id" | "title" | "released_on" | "created_at" | "cover_song_id"> & { songs: Array<{ position: number; song: Song | null }> };
      const day = (a: Row) => a.released_on ?? a.created_at ?? "";
      return ((data ?? []) as unknown as Row[]).sort((a, b) => day(b).localeCompare(day(a)));
    },
    staleTime: 60_000,
    retry: false,
  });
  const albums = q.data ?? [];
  if (!albums.length && !isMe) return null;
  return (
    <section aria-labelledby="albums-h" className="mb-10">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id="albums-h" className="text-lg font-[750]">
          Albums
        </h2>
        {isMe && <NewPlaylistButton album />}
      </div>
      {albums.length > 0 && (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {albums.map((a) => {
            const songs = a.songs.filter((x): x is { position: number; song: Song } => Boolean(x.song)).sort((x, y) => x.position - y.position);
            const cover = (songs.find((x) => x.song.id === a.cover_song_id) ?? songs[0])?.song;
            return (
              <li key={a.id} className="min-w-0">
                <Link to={`/playlists/${a.id}`} className="group block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
                  {cover ? <SongCoverPlate song={cover} title={a.title} tags={false} className="w-full" /> : <CoverPlate seed={a.id} title={a.title} className="w-full" />}
                  <span className="mt-2 block truncate font-semibold group-hover:underline">{a.title}</span>
                  <span className="block text-sm text-fg-muted">
                    {[a.released_on?.slice(0, 4), albumLine(songs.length, 0)].filter(Boolean).join(", ")}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function ProfileSongs({ profileId, isMe }: { profileId: string; isMe: boolean }) {
  const q = useQuery({
    queryKey: ["profile-songs", profileId],
    queryFn: async () => {
      const { data, error } = await supabase.from("songs").select(SONG_SELECT).eq("owner_id", profileId).order("created_at", { ascending: false }).limit(60);
      if (error) throw error;
      return (data ?? []) as Song[];
    },
  });
  return (
    <div>
      {isMe && (
        <OwnerBar>
          <ButtonLink to="/songs/new" variant="secondary" size="sm">
            <Plus className="h-4 w-4" aria-hidden /> Add songs
          </ButtonLink>
          <ButtonLink to="/stats" variant="secondary" size="sm">
            <BarChart3 className="h-4 w-4" aria-hidden /> Your numbers
          </ButtonLink>
        </OwnerBar>
      )}
      {isMe && <AiLabelPrompt uid={profileId} />}
      <AlbumShelf profileId={profileId} isMe={isMe} />
      {q.isLoading ? (
        <TabSkeleton />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data?.length ? (
        <EmptyState
          icon={<Music2 className="h-5 w-5" aria-hidden />}
          title="No songs yet"
          body={isMe ? "Add songs you made with Suno or another AI music tool so people can listen, like and comment." : undefined}
          variant="flyer"
          kicker="Dead air"
          tabs={isMe ? [{ label: "Add your first songs", to: "/songs/new" }] : undefined}
        />
      ) : (
        <SongList songs={q.data} showOwner={false} />
      )}
    </div>
  );
}

function ProfilePosts({ profileId, isMe }: { profileId: string; isMe: boolean }) {
  const q = useQuery({
    queryKey: ["profile-posts", profileId],
    queryFn: async () => {
      const { data, error } = await supabase.from("posts").select(POST_SELECT).eq("author_id", profileId).order("created_at", { ascending: false }).limit(30);
      if (error) throw error;
      return (data ?? []) as Post[];
    },
  });
  const ids = (q.data ?? []).map((p) => p.id);
  const stats = usePostStats(ids);
  const liked = useLikedSet("post", ids);
  if (q.isLoading) return <TabSkeleton />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data?.length)
    return (
      <EmptyState
        icon={<MessageSquare className="h-5 w-5" aria-hidden />}
        title="No posts yet"
        body={isMe ? "Write your first post from your home feed." : undefined}
        action={isMe ? <ButtonLink to="/">Go to your feed</ButtonLink> : undefined}
      />
    );
  return (
    <ul className="mx-auto max-w-2xl space-y-4">
      {q.data.map((p) => (
        <li key={p.id}>
          <PostCard post={p} stats={stats.data?.get(p.id)} liked={liked.data?.has(p.id)} />
        </li>
      ))}
    </ul>
  );
}

function ProfilePlaylists({ profileId, isMe }: { profileId: string; isMe: boolean }) {
  const q = useQuery({
    queryKey: ["profile-playlists", profileId],
    queryFn: async () => {
      const { data, error } = await supabase.from("playlists").select("*").eq("owner_id", profileId).neq("kind", "album").limit(60);
      if (error) throw error;
      return sortPlaylists((data ?? []) as Playlist[]);
    },
  });
  // On your own page also the ones you build with a friend, and open invites first.
  const together = useMyPlaylists(isMe);
  const theirs = isMe ? [...together.asked, ...(together.data ?? []).filter((p) => p.state === "in")] : [];
  const mine = new Map((together.data ?? []).map((p) => [p.id, togetherLine(p)]));
  const rows = [
    ...theirs.map((p) => ({ p, note: p.state === "asked" ? `${displayName({ handle: p.owner_handle, display_name: p.owner_name })} wants to build it with you` : togetherLine(p) })),
    ...(q.data ?? []).map((p) => ({ p, note: mine.get(p.id) ?? null })),
  ];
  return (
    <div>
      {isMe && (
        <OwnerBar>
          <NewPlaylistButton />
        </OwnerBar>
      )}
      {q.isLoading ? (
        <SkeletonCards count={3} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !rows.length ? (
        <EmptyState
          icon={<ListMusic className="h-5 w-5" aria-hidden />}
          title="No playlists yet"
          body={isMe ? "Make a playlist and add any song on ONUS to it." : undefined}
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map(({ p, note }) => (
            <li key={p.id}>
              <Link to={`/playlists/${p.id}`} className="card card-hover flex h-full items-start gap-4 p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
                <CoverPlate seed={p.id} title={p.title} className="h-12 w-12" />
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-fg">{p.title}</span>
                  {p.description && <span className="mt-1 line-clamp-2 block text-sm text-fg-muted">{p.description}</span>}
                  {note && <span className="mt-1 block text-xs font-medium text-accent-text">{note}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ProfileVideos({ profileId, isMe }: { profileId: string; isMe: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [removing, setRemoving] = useState<VideoRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["profile-videos", profileId],
    queryFn: () => fetchProfileVideos(profileId),
  });
  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.from("videos").delete().eq("id", removing.id);
    setBusy(false);
    if (err) {
      setError(friendlyError(err));
      return;
    }
    setRemoving(null);
    toast.success("Video removed.");
    await qc.invalidateQueries({ queryKey: ["profile-videos", profileId] });
  };
  return (
    <div>
      {isMe && (
        <OwnerBar>
          <AddVideoButton />
        </OwnerBar>
      )}
      {q.isLoading ? (
        <SkeletonCards count={2} className="lg:grid-cols-2" />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data?.length ? (
        <EmptyState icon={<VideoIcon className="h-5 w-5" aria-hidden />} title="No videos yet" body={isMe ? "Add music videos or visualizers from YouTube, TikTok or Vimeo." : undefined} />
      ) : (
        <ul className="grid gap-6 lg:grid-cols-2">
          {q.data.map((v) => (
            <li key={v.id} className="min-w-0">
              <VideoEmbed video={v} />
              {isMe && (
                <button
                  type="button"
                  onClick={() => setRemoving(v)}
                  className="btn-quiet btn-quiet-danger mt-2"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove video
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={Boolean(removing)}
        onClose={() => {
          setRemoving(null);
          setError(null);
        }}
        onConfirm={() => void remove()}
        title="Remove this video?"
        description="It comes off your profile and its song page. The video stays where you posted it."
        confirmLabel="Remove video"
        danger
        loading={busy}
        error={error}
      />
    </div>
  );
}

function PinnedSong({ songId }: { songId: string }) {
  const q = useQuery({
    queryKey: ["song", songId],
    queryFn: async () => {
      const { data, error } = await supabase.from("songs").select(SONG_SELECT).eq("id", songId).maybeSingle();
      if (error) throw error;
      return data as Song | null;
    },
  });
  if (q.isLoading) return <div className="skeleton h-[290px] w-full" />;
  if (!q.data) return null;
  return (
    <section aria-label="Pinned song">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 label">
          <Pin className="h-4 w-4 text-[hsl(var(--acc-text))]" aria-hidden /> Pinned
        </h2>
        <Link to={`/songs/${q.data.id}`} className="min-w-0 truncate text-sm font-medium text-fg-soft hover:text-accent-text">
          {q.data.title}
        </Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)] sm:items-start">
        <Link to={`/songs/${q.data.id}`} tabIndex={-1} aria-hidden className="hidden sm:block">
          <SongCoverPlate song={q.data} title={q.data.title} cut="lg" className="w-full" />
        </Link>
        <div className="min-w-0">
          <SongMedia song={q.data} onAir={{ id: q.data.id, title: q.data.title, href: `/songs/${q.data.id}` }} />
        </div>
      </div>
    </section>
  );
}

function DeliveredSongs({ profileId }: { profileId: string }) {
  const q = useQuery({
    queryKey: ["profile-deliveries", profileId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("deliveries")
        .select(DELIVERY_WITH_REQUEST_SELECT)
        .eq("creator_id", profileId)
        .order("created_at", { ascending: false })
        .limit(40);
      if (error) throw error;
      // Show the newest delivery per request only.
      const seen = new Set<string>();
      return ((data ?? []) as Delivery[]).filter((d) => (seen.has(d.request_id) ? false : (seen.add(d.request_id), true)));
    },
  });
  if (q.isLoading) return <div className="skeleton h-64 w-full" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data?.length) return <EmptyState icon={<Music2 className="h-5 w-5" aria-hidden />} title="No delivered songs yet" body="Songs made for requests on ONUS will appear here." />;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {q.data.map((d) => (
        <div key={d.id} className="min-w-0">
          <SunoMedia url={d.suno_url} songId={d.suno_song_id} title={d.request?.title} />
          <div className="mt-2.5 flex items-center justify-between gap-3 text-sm">
            {d.request ? (
              <Link to={`/requests/${d.request.id}`} className="min-w-0 truncate font-medium text-fg-soft hover:text-accent-text">
                {d.request.title}
              </Link>
            ) : (
              <span />
            )}
            <span className="shrink-0 text-xs text-fg-subtle">{formatDate(d.created_at)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function PostedRequests({ profileId, isMe }: { profileId: string; isMe: boolean }) {
  const q = useQuery({
    queryKey: ["profile-requests", profileId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("song_requests")
        .select(REQUEST_LIST_SELECT)
        .eq("requester_id", profileId)
        .neq("status", "cancelled")
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return (data ?? []) as SongRequest[];
    },
  });
  if (q.isLoading) return <SkeletonCards count={3} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data?.length)
    return (
      <EmptyState
        icon={<FileText className="h-5 w-5" aria-hidden />}
        title="No requests posted"
        body={isMe ? "A request asks artists to make a song you want to hear. Post one and artists can claim it." : "When they ask for a custom song, the request shows up here."}
        action={
          isMe ? (
            <ButtonLink to="/requests/new" variant="secondary">
              Post a request
            </ButtonLink>
          ) : undefined
        }
      />
    );
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {q.data.map((r) => (
        <RequestCard key={r.id} request={r} showStatus />
      ))}
    </div>
  );
}

function PostedCollabs({ profileId, isMe }: { profileId: string; isMe: boolean }) {
  const q = useQuery({
    queryKey: ["profile-collabs", profileId],
    queryFn: async () => {
      const { data, error } = await supabase.from("collab_posts").select(COLLAB_SELECT).eq("author_id", profileId).order("created_at", { ascending: false }).limit(30);
      if (error) throw error;
      return (data ?? []) as CollabPost[];
    },
  });
  if (q.isLoading) return <SkeletonCards count={3} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data?.length)
    return (
      <EmptyState
        icon={<Users className="h-5 w-5" aria-hidden />}
        title="No collabs posted"
        body={isMe ? "A collab post says you want to work on a song with other creators." : "When they look for people to make music with, the post shows up here."}
        action={
          isMe ? (
            <ButtonLink to="/collabs/new" variant="secondary">
              Start a collab
            </ButtonLink>
          ) : undefined
        }
      />
    );
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {q.data.map((c) => (
        <CollabCard key={c.id} post={c} />
      ))}
    </div>
  );
}

/**
 * The Featured section. Falls back to the older single pinned song when nothing is featured
 * (or the featured list cannot be read), so pinned songs keep working.
 */
function ProfileTop({ profile, isMe }: { profile: Profile; isMe: boolean }) {
  const featured = useFeatured(profile.id);
  const items = featured.data ?? [];
  if (featured.isLoading)
    return profile.pinned_song_id ? <div className="skeleton mt-8 h-[290px] w-full" aria-hidden /> : null;
  if (items.length > 0)
    return (
      <div className="mt-8">
        <FeaturedSection items={items} owner={{ id: profile.id, handle: profile.handle, display_name: profile.display_name, avatar_url: profile.avatar_url }} isMe={isMe} />
      </div>
    );
  if (profile.pinned_song_id)
    return (
      <div className="mt-8">
        <PinnedSong songId={profile.pinned_song_id} />
      </div>
    );
  if (isMe && !featured.isError)
    return (
      <div className="mt-8">
        <FeaturedPrompt />
      </div>
    );
  return null;
}

function ProfileReactionsBlock({ profileId }: { profileId: string }) {
  return (
    <div className="mt-8 empty:hidden">
      <ProfileSealReactions profileId={profileId} />
    </div>
  );
}

export default function ProfilePage() {
  const { handle = "" } = useParams();
  const { user, loading: authLoading } = useAuth();
  const [params, setParams] = useSearchParams();
  const shows = useShows();
  const rawTab = params.get("tab");
  const tab: TabKey = TAB_LIST.some((t) => t.key === rawTab) ? (rawTab as TabKey) : "songs";
  const [bannerFailed, setBannerFailed] = useState<string | null>(null);
  const validHandle = /^[A-Za-z0-9_]{1,40}$/.test(handle);

  const q = useQuery({
    queryKey: ["profile", handle.toLowerCase()],
    enabled: validHandle,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("handle", handle).maybeSingle();
      if (error) throw error;
      return data as Profile | null;
    },
  });
  const profile = q.data;
  useTitle(profile ? `${displayName(profile)} (@${profile.handle})` : null);
  const stats = useProfileStats(profile?.id);
  const following = useFollowingSet(profile ? [profile.id] : []);

  if (q.isLoading) return <PageLoading />;
  if (q.isError)
    return (
      <div className="container-onus py-16">
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      </div>
    );
  if (!validHandle || !profile)
    return (
      <div className="container-onus py-16">
        <EmptyState
          icon={<UserX className="h-5 w-5" aria-hidden />}
          title="No one goes by that handle"
          body={validHandle ? `We could not find @${handle}.` : "That is not a valid handle."}
          action={<ButtonLink to="/explore?tab=musicians">Find musicians</ButtonLink>}
        />
      </div>
    );

  const isMe = user?.id === profile.id;
  const banner = profile.banner_url && profile.banner_url.startsWith("https://") && bannerFailed !== profile.banner_url ? profile.banner_url : null;
  const links = (profile.links ?? []).filter((l) => /^https:\/\//.test(l)).slice(0, 5);
  const s = stats.data;

  return (
    <div className="container-onus py-8 sm:py-12" style={accentStyle(profile.accent, profile.accent_custom)}>
      {!user && !authLoading && <JoinStrip name={displayName(profile)} />}
      <section className="card relative overflow-hidden">
        <div className={cx("relative h-32 sm:h-44", banner && "lg:h-60")}>
          {banner ? (
            <img src={banner} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" onError={() => setBannerFailed(banner)} />
          ) : (
            <div
              className="h-full w-full bg-[radial-gradient(90%_140%_at_15%_0%,hsl(var(--acc)/0.60),transparent_60%),radial-gradient(70%_120%_at_95%_100%,hsl(var(--acc)/0.30),transparent_65%),linear-gradient(180deg,hsl(var(--acc)/0.10),transparent)]"
              aria-hidden
            />
          )}
          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-ink-850 to-transparent" aria-hidden />
          {isMe && <MyBannerButton profile={profile} className="absolute right-3 top-3" />}
        </div>
        <div className="relative px-5 pb-6 sm:px-8 sm:pb-8">
          <div className="-mt-12 flex flex-col gap-4 sm:-mt-14 sm:flex-row sm:items-end sm:justify-between">
            {isMe ? <MyAvatarButton profile={profile} /> : <Avatar profile={profile} size="xl" className="ring-4 ring-ink-850" />}
            <div className="flex flex-wrap gap-2">
              {isMe ? (
                <>
                <ButtonLink to="/settings" variant="secondary" size="sm">
                  <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit profile
                </ButtonLink>
                <ButtonLink to={`/u/${profile.handle}/press`} variant="secondary" size="sm">
                  <FileText className="h-3.5 w-3.5" aria-hidden /> Press kit
                </ButtonLink>
                </>
              ) : (
                <>
                  <FollowButton profileId={profile.id} following={following.data?.has(profile.id)} />
                  <ButtonLink to={user ? `/inbox/${profile.handle}` : `/auth?next=${encodeURIComponent(`/inbox/${profile.handle}`)}`} variant="secondary" size="sm">
                    <Mail className="h-3.5 w-3.5" aria-hidden /> Message
                  </ButtonLink>
                </>
              )}
              <FlyerButton path={`/u/${profile.handle}`} flyer={{ kind: "Musician", title: displayName(profile), seed: profile.id, plateTitle: displayName(profile), handle: profile.handle, tags: profile.genres }} />
              {profile.suno_handle && (
                <a href={sunoProfileUrl(profile.suno_handle)} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "sm")}>
                  @{profile.suno_handle} on Suno <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </a>
              )}
            </div>
          </div>

          {!isMe && user && <AdminInvite me={user.id} userId={profile.id} />}

          <div className="mt-4">
            <h1 className="normal-case break-words text-2xl font-extrabold sm:text-3xl">{displayName(profile)}</h1>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-fg-subtle">
              <span>@{profile.handle}</span>
              {profile.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" aria-hidden /> {profile.location}
                </span>
              )}
            </p>
          </div>

          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <Link to={`/u/${profile.handle}/followers`} className="inline-flex min-h-[28px] items-center gap-1 rounded-md text-fg-muted hover:text-fg">
              <Count value={s?.follower_count} loading={stats.isLoading} /> {s?.follower_count === 1 ? "follower" : "followers"}
            </Link>
            <Link to={`/u/${profile.handle}/following`} className="inline-flex min-h-[28px] items-center gap-1 rounded-md text-fg-muted hover:text-fg">
              <Count value={s?.following_count} loading={stats.isLoading} /> following
            </Link>
            <button type="button" onClick={() => setParams({}, { replace: true })} className="inline-flex min-h-[28px] items-center gap-1 rounded-md text-fg-muted hover:text-fg">
              <Count value={s?.song_count} loading={stats.isLoading} /> {s?.song_count === 1 ? "song" : "songs"}
            </button>
          </div>

          <ProfileTokens userId={profile.id} isMe={isMe} className="mt-3" />

          <ProfileBadges profileId={profile.id} owner={isMe && { handle: profile.handle, name: displayName(profile) }} className="mt-4" />

          {(profile.open_to_requests || profile.open_to_collabs) && (
            <div className="mt-4 flex flex-wrap gap-2">
              {profile.open_to_requests && <AccentBadge>Taking requests</AccentBadge>}
              {profile.open_to_collabs && <AccentBadge>Open to collabs</AccentBadge>}
            </div>
          )}

          {profile.bio ? (
            <p className="mt-4 max-w-2xl whitespace-pre-line break-words text-fg-soft">{profile.bio}</p>
          ) : (
            isMe && (
              <p className="mt-4 text-sm text-fg-subtle">
                Your bio is empty. <Link to="/settings" className="link">Add one</Link> so people know what you make.
              </p>
            )
          )}

          <CollabStrip profile={profile as Profile & ProfileCollabExtras} />

          {links.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2">
              {links.map((l) => (
                <li key={l}>
                  <a
                    href={l}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center gap-1.5 rounded-full border border-ink-600 bg-ink-900 px-3 py-1 text-sm text-fg-soft hover:border-ink-500 hover:text-fg"
                  >
                    <Link2 className="h-3.5 w-3.5 text-[hsl(var(--acc-text))]" aria-hidden /> {linkLabel(l)}
                  </a>
                </li>
              ))}
            </ul>
          )}

          {((profile.genres?.length ?? 0) > 0 || (profile.skills?.length ?? 0) > 0) && (
            <dl className="mt-5 grid gap-4 sm:grid-cols-2">
              {(profile.genres?.length ?? 0) > 0 && (
                <div>
                  <dt className="mb-2 label">Genres</dt>
                  <dd className="flex flex-wrap gap-1.5">
                    {profile.genres!.map((g) => (
                      <Tag key={g}>{g}</Tag>
                    ))}
                  </dd>
                </div>
              )}
              {(profile.skills?.length ?? 0) > 0 && (
                <div>
                  <dt className="mb-2 label">Skills</dt>
                  <dd className="flex flex-wrap gap-1.5">
                    {profile.skills!.map((sk) => (
                      <Tag key={sk}>{sk}</Tag>
                    ))}
                  </dd>
                </div>
              )}
            </dl>
          )}
          <div className="mt-5 flex items-center justify-between gap-3 text-xs text-fg-subtle">
            <span>Joined {formatDate(profile.created_at)}</span>
            {!isMe && (
              <span className="flex items-center gap-3">
                {user && <BlockButton userId={user.id} otherId={profile.id} name={displayName(profile)} />}
                <ReportButton targetType="profile" targetId={profile.id} quick={["Their picture", "Their banner", "Their name or bio"]} />
              </span>
            )}
          </div>
        </div>
      </section>

      <ProfileTop profile={profile} isMe={isMe} />

      <ProfileReactionsBlock profileId={profile.id} />

      {isMe && <DaysCard className="mt-8" />}

      <div className="mt-10">
        <Tabs<TabKey> label="Profile sections" panelId="profile-panel" value={tab} onChange={(k) => setParams(k === "songs" ? {} : { tab: k }, { replace: true })} tabs={TAB_LIST.filter((x) => isMe || x.key === tab || !(x.key === "requests" || x.key === "collabs") || shows(`/${x.key}`))} />
        <div className="mt-6" role="tabpanel" id="profile-panel" aria-labelledby={`profile-panel-tab-${tab}`}>
          {tab === "songs" && <ProfileSongs profileId={profile.id} isMe={isMe} />}
          {tab === "posts" && <ProfilePosts profileId={profile.id} isMe={isMe} />}
          {tab === "playlists" && <ProfilePlaylists profileId={profile.id} isMe={isMe} />}
          {tab === "videos" && <ProfileVideos profileId={profile.id} isMe={isMe} />}
          {tab === "delivered" && <DeliveredSongs profileId={profile.id} />}
          {tab === "requests" && <PostedRequests profileId={profile.id} isMe={isMe} />}
          {tab === "collabs" && <PostedCollabs profileId={profile.id} isMe={isMe} />}
          {tab === "collaborators" && <ProfileCollaborators profileId={profile.id} handle={profile.handle} isMe={isMe} />}
          {tab === "credits" && <ProfileCredits personId={profile.id} isMe={isMe} />}
        </div>
      </div>
    </div>
  );
}
