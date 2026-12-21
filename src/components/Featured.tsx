import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, CheckCircle2, Music2, Pencil, Plus, Star, Video as VideoIcon, X } from "lucide-react";
import { supabase } from "../lib/supabase";
import type { FeatureKind, FeaturedItem, ProfileMini, Song, VideoRow } from "../lib/types";
import { fetchProfileVideos, fetchVideosByIds, videoKeys } from "../lib/features/videos";
import { friendlyError } from "../lib/errors";
import { useAuth } from "../auth/AuthProvider";
import { useMySongs, useSongStats, useLikedSet } from "../hooks/useSocial";
import { SongCoverPlate } from "./CoverPlate";
import { FormError } from "./Field";
import { SongRow } from "./Songs";
import { SunoMedia } from "./SunoEmbed";
import { SongMedia } from "./SongMedia";
import { YouTubeEmbed } from "./YouTubeEmbed";
import { VideoEmbed } from "./VideoEmbed";
import { Button, ButtonLink } from "./ui";

/** How many items a profile can feature. The database enforces the same number. */
export const FEATURE_LIMIT = 6;

/** The profile's featured items the viewer may see, in the owner's order. */
export function useFeatured(profileId: string | undefined) {
  return useQuery({
    queryKey: ["profile-featured", profileId],
    enabled: Boolean(profileId),
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.from("profile_featured").select("*").eq("profile_id", profileId!).order("position", { ascending: true }).limit(FEATURE_LIMIT);
      if (error) throw error;
      return (data ?? []) as FeaturedItem[];
    },
  });
}

type ToolBits = Pick<Song, "id" | "made_with" | "source_url">;

/**
 * The profile_featured view has no tool columns yet, so featured songs without a Suno link (made with
 * another tool) read theirs from songs. Suno songs need nothing more.
 */
function useFeaturedTools(items: FeaturedItem[]) {
  const ids = items.filter((i) => i.kind === "song" && i.song_id && !i.suno_url).map((i) => i.song_id!);
  return useQuery({
    queryKey: ["featured-tools", ids],
    enabled: ids.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("songs").select("id, made_with, source_url").in("id", ids);
      if (error) throw error;
      return new Map(((data ?? []) as ToolBits[]).map((r) => [r.id, r]));
    },
  });
}

function asSong(item: FeaturedItem, owner: ProfileMini, tool?: ToolBits): Song {
  return {
    id: item.song_id!,
    owner_id: item.profile_id,
    suno_url: item.suno_url ?? null,
    suno_song_id: item.suno_song_id,
    made_with: tool?.made_with ?? (item.suno_url ? "suno" : undefined),
    source_url: tool?.source_url ?? null,
    title: item.title,
    description: item.description,
    genres: item.genres,
    created_at: item.item_created_at,
    owner,
  };
}

/** The full rows behind featured videos, so TikTok and Vimeo videos play with their own players. */
function useFeaturedVideos(items: FeaturedItem[]) {
  const ids = items.filter((i) => i.kind === "video" && i.video_id).map((i) => i.video_id as string).sort();
  return useQuery({
    queryKey: [...videoKeys.all, "featured", ids.join(",")],
    enabled: ids.length > 0,
    retry: false,
    queryFn: () => fetchVideosByIds(ids),
  });
}

function FeaturedVideo({ item, rows }: { item: FeaturedItem; rows: VideoRow[] | undefined }) {
  const row = rows?.find((v) => v.id === item.video_id);
  if (row) return <VideoEmbed video={row} />;
  // The full row has not arrived (or could not load): YouTube videos can still play from the featured row.
  return item.youtube_id ? <YouTubeEmbed id={item.youtube_id} title={item.title} /> : null;
}

function LeadItem({ item, tool, videos }: { item: FeaturedItem; tool?: ToolBits; videos: VideoRow[] | undefined }) {
  if (item.kind === "video") return <FeaturedVideo item={item} rows={videos} />;
  if (item.kind !== "song" || !item.song_id) return null;
  // A song from another tool waits for its tool details, then plays through SongMedia (its own file or link).
  if (!item.suno_url && !tool) return null;
  const href = `/songs/${item.song_id}`;
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <Link to={href} className="min-w-0 truncate font-display text-lg font-bold stretch-87 text-fg hover:text-accent-text">
          {item.title}
        </Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)] sm:items-start">
        <Link to={href} tabIndex={-1} aria-hidden className="hidden sm:block">
          <SongCoverPlate song={{ id: item.song_id, suno_song_id: item.suno_song_id ?? null }} title={item.title} cut="lg" className="w-full" />
        </Link>
        <div className="min-w-0">
          {item.suno_url ? (
            <SunoMedia url={item.suno_url} songId={item.suno_song_id} title={item.title} onAir={{ id: item.song_id, title: item.title, href }} />
          ) : (
            <SongMedia
              song={{ id: item.song_id, title: item.title, suno_url: null, suno_song_id: null, made_with: tool?.made_with, source_url: tool?.source_url ?? null }}
              onAir={{ id: item.song_id, title: item.title, href }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * The Featured section at the top of a profile. The first item is shown large, the rest below it
 * in the owner's order (song players stay closed until opened). Renders nothing when there is nothing to show.
 */
export function FeaturedSection({ items, owner, isMe }: { items: FeaturedItem[]; owner: ProfileMini; isMe: boolean }) {
  const [lead, ...rest] = items;
  const songIds = rest.filter((i) => i.kind === "song").map((i) => i.song_id);
  const stats = useSongStats(songIds);
  const liked = useLikedSet("song", songIds);
  const tools = useFeaturedTools(items);
  const videos = useFeaturedVideos(items);
  if (!lead) return null;
  return (
    <section aria-labelledby="featured-h">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id="featured-h" className="flex items-center gap-2 label">
          <Star className="h-4 w-4 text-[hsl(var(--acc-text))]" aria-hidden /> Featured
        </h2>
        {isMe && (
          <Link to="/settings#featured" className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md text-sm font-medium text-fg-soft hover:text-fg">
            <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit featured
          </Link>
        )}
      </div>
      <LeadItem item={lead} tool={lead.song_id ? tools.data?.get(lead.song_id) : undefined} videos={videos.data} />
      {rest.length > 0 && (
        <ol className="mt-5 grid gap-4 lg:grid-cols-2 lg:items-start" aria-label="More featured items">
          {rest.map((item) => (
            <li key={item.feature_id} className="min-w-0">
              {item.kind === "song" && item.song_id ? (
                <SongRow song={asSong(item, owner, tools.data?.get(item.song_id))} showOwner={false} stats={stats.data?.get(item.song_id)} liked={liked.data?.has(item.song_id)} />
              ) : item.kind === "video" ? (
                <FeaturedVideo item={item} rows={videos.data} />
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ editor */

interface FeaturePick {
  kind: FeatureKind;
  id: string;
  title: string;
}

const pickKey = (p: { kind: FeatureKind; id: string }) => `${p.kind}:${p.id}`;

function useMyVideos() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["my-videos", user?.id],
    enabled: Boolean(user),
    queryFn: () => fetchProfileVideos(user!.id, 200),
  });
}

function featureError(error: { message?: string } | null): string {
  const m = error?.message ?? "";
  if (/up to 6/i.test(m)) return "You can feature up to 6 items. Remove one first.";
  if (/own (songs|videos)/i.test(m)) return "Only your own songs and videos can be featured. Remove the item that is not yours and save again.";
  if (/once/i.test(m)) return "Each item can be featured once.";
  return friendlyError(error);
}

/**
 * Settings card for choosing and ordering featured items. Saves on its own button,
 * separate from the profile form, so one never undoes the other.
 */
export function FeaturedEditor({ profileId }: { profileId: string }) {
  const qc = useQueryClient();
  const current = useFeatured(profileId);
  const songs = useMySongs();
  const videos = useMyVideos();
  // null until the person changes something; until then the saved list is shown.
  const [list, setList] = useState<FeaturePick[] | null>(null);
  const [savedOverride, setSavedOverride] = useState<string | null>(null);
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [announce, setAnnounce] = useState("");
  const focusAfter = useRef<string | null>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement | null>());
  const selectId = useId();

  const serverList = useMemo(
    () => (current.data ?? []).map((i) => ({ kind: i.kind, id: (i.kind === "song" ? i.song_id : i.video_id) ?? "", title: i.title })).filter((i) => i.id),
    [current.data],
  );
  const savedKey = savedOverride ?? serverList.map(pickKey).join("|");

  // Keep keyboard focus on the button that was pressed after the row moves.
  useEffect(() => {
    if (!focusAfter.current) return;
    const el = buttons.current.get(focusAfter.current);
    focusAfter.current = null;
    el?.focus();
  });

  const items = list ?? serverList;
  const key = items.map(pickKey).join("|");
  const dirty = key !== savedKey;
  const chosen = new Set(items.map(pickKey));
  const songOptions = (songs.data ?? []).filter((s) => !chosen.has(pickKey({ kind: "song", id: s.id })));
  const videoOptions = (videos.data ?? []).filter((v) => !chosen.has(pickKey({ kind: "video", id: v.id })));
  const full = items.length >= FEATURE_LIMIT;
  const titleOf = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of songs.data ?? []) m.set(pickKey({ kind: "song", id: s.id }), s.title);
    for (const v of videos.data ?? []) m.set(pickKey({ kind: "video", id: v.id }), v.title);
    return m;
  }, [songs.data, videos.data]);

  const change = (next: FeaturePick[]) => {
    setList(next);
    setSaved(false);
    setError(null);
  };
  const move = (index: number, by: -1 | 1, button: "up" | "down") => {
    const to = index + by;
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    const [it] = next.splice(index, 1);
    if (!it) return;
    next.splice(to, 0, it);
    change(next);
    setAnnounce(`${it.title} moved to number ${to + 1} of ${next.length}.`);
    // If the button the person pressed is now disabled (top or bottom), focus the other one.
    const stay = (button === "up" && to === 0) || (button === "down" && to === next.length - 1) ? (button === "up" ? "down" : "up") : button;
    focusAfter.current = `${pickKey(it)}:${stay}`;
  };
  const remove = (index: number) => {
    const it = items[index];
    if (!it) return;
    const next = items.filter((_, i) => i !== index);
    change(next);
    setAnnounce(`${it.title} removed from featured.`);
    const neighbor = next[Math.min(index, next.length - 1)];
    focusAfter.current = neighbor ? `${pickKey(neighbor)}:remove` : "add";
  };
  const add = () => {
    if (!choice || full) return;
    const [kind, id] = choice.split(":") as [FeatureKind, string];
    const title = titleOf.get(choice) ?? "Item";
    change([...items, { kind, id, title }]);
    setChoice("");
    setAnnounce(`${title} added as number ${items.length + 1}.`);
  };
  const save = async () => {
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.rpc("set_profile_features", { p_items: items.map((i) => ({ kind: i.kind, id: i.id })) });
    setBusy(false);
    if (err) {
      setError(featureError(err));
      return;
    }
    setSavedOverride(key);
    setSaved(true);
    await qc.invalidateQueries({ queryKey: ["profile-featured", profileId] });
    await qc.invalidateQueries({ queryKey: ["profile"] });
  };

  const loading = current.isLoading || songs.isLoading || videos.isLoading;
  const loadError = current.error ?? songs.error ?? videos.error;
  const nothingToFeature = !loading && !loadError && (songs.data?.length ?? 0) === 0 && (videos.data?.length ?? 0) === 0;

  return (
    <section id="featured" className="card scroll-mt-24 p-6 sm:p-8" aria-labelledby="featured-edit-h">
      <h2 id="featured-edit-h" className="text-lg font-[750]">
        Featured on your profile
      </h2>
      <p className="mt-1 text-sm text-fg-muted">Pick up to {FEATURE_LIMIT} of your songs and videos to show first. Number 1 is shown largest.</p>

      <div className="mt-6">
        {loading ? (
          <div className="space-y-2" aria-busy="true" aria-label="Loading">
            {[0, 1].map((i) => (
              <div key={i} className="skeleton h-14 w-full" />
            ))}
          </div>
        ) : loadError ? (
          <FormError message={`Your featured items could not be loaded. ${friendlyError(loadError)}`} />
        ) : nothingToFeature ? (
          <p className="text-sm text-fg-soft">
            You have no songs or videos yet. <Link to="/songs/new" className="link">Add a song</Link> first, then come back to feature it.
          </p>
        ) : (
          <>
            {items.length === 0 ? (
              <p className="rounded-card border border-dashed border-line px-4 py-5 text-sm text-fg-soft">Nothing featured yet. Add a song or video below.</p>
            ) : (
              <ol className="space-y-2" aria-label="Featured items, in order">
                {items.map((it, i) => {
                  const k = pickKey(it);
                  return (
                    <li key={k} className="flex items-center gap-3 rounded-card border border-ink-600 bg-ink-900 p-2.5 pl-3">
                      <span className="boxnum shrink-0" aria-hidden>
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      {it.kind === "song" ? <Music2 className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden /> : <VideoIcon className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden />}
                      <span className="min-w-0 flex-1">
                        <span className="sr-only">
                          Number {i + 1}, {it.kind === "song" ? "song" : "video"}:{" "}
                        </span>
                        <span className="block truncate text-sm font-medium text-fg">{it.title}</span>
                        <span className="block text-xs text-fg-subtle" aria-hidden>
                          {it.kind === "song" ? "Song" : "Video"}
                        </span>
                      </span>
                      <span className="flex shrink-0 gap-1">
                        <button
                          type="button"
                          ref={(el) => void buttons.current.set(`${k}:up`, el)}
                          onClick={() => move(i, -1, "up")}
                          disabled={i === 0}
                          aria-label={`Move ${it.title} up`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-ink-850 text-fg-soft hover:border-fg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <ArrowUp className="h-4 w-4" aria-hidden />
                        </button>
                        <button
                          type="button"
                          ref={(el) => void buttons.current.set(`${k}:down`, el)}
                          onClick={() => move(i, 1, "down")}
                          disabled={i === items.length - 1}
                          aria-label={`Move ${it.title} down`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-ink-850 text-fg-soft hover:border-fg-subtle hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <ArrowDown className="h-4 w-4" aria-hidden />
                        </button>
                        <button
                          type="button"
                          ref={(el) => void buttons.current.set(`${k}:remove`, el)}
                          onClick={() => remove(i)}
                          aria-label={`Remove ${it.title} from featured`}
                          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-ink-850 text-fg-soft hover:border-danger hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
                        >
                          <X className="h-4 w-4" aria-hidden />
                        </button>
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}

            <div className="mt-5">
              <label htmlFor={selectId} className="field-label">
                Add to featured
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <select id={selectId} className="input h-10 py-0 sm:flex-1" value={choice} onChange={(e) => setChoice(e.target.value)} disabled={full}>
                  <option value="">{full ? "All 6 places are used" : "Pick a song or video"}</option>
                  {songOptions.length > 0 && (
                    <optgroup label="Your songs">
                      {songOptions.map((s) => (
                        <option key={s.id} value={pickKey({ kind: "song", id: s.id })}>
                          {s.title}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {videoOptions.length > 0 && (
                    <optgroup label="Your videos">
                      {videoOptions.map((v) => (
                        <option key={v.id} value={pickKey({ kind: "video", id: v.id })}>
                          {v.title}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                <Button
                  ref={(el) => void buttons.current.set("add", el)}
                  type="button"
                  variant="secondary"
                  onClick={add}
                  disabled={!choice || full}
                >
                  <Plus className="h-4 w-4" aria-hidden /> Add
                </Button>
              </div>
              <p className="field-hint">
                {full
                  ? `You have ${FEATURE_LIMIT} featured items. Remove one to add another.`
                  : `${items.length} of ${FEATURE_LIMIT} used. Only your own songs and videos can be featured.`}
              </p>
            </div>

            <FormError message={error} />
            <div className="mt-5 flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-end">
              <span role="status" className="text-sm">
                {dirty ? (
                  <span className="text-warn">Not saved yet. Press Save featured to keep this order.</span>
                ) : saved ? (
                  <span className="inline-flex items-center gap-1.5 text-success">
                    <CheckCircle2 className="h-4 w-4" aria-hidden /> Saved. Your profile shows this order.
                  </span>
                ) : null}
              </span>
              <Button type="button" onClick={() => void save()} loading={busy} disabled={!dirty}>
                Save featured
              </Button>
            </div>
          </>
        )}
      </div>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
    </section>
  );
}

/** For the profile owner when nothing is featured: one quiet line that says where to set it up. */
export function FeaturedPrompt() {
  return (
    <div className="flex flex-col gap-3 rounded-card border border-dashed border-line p-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-fg-soft">Feature up to {FEATURE_LIMIT} of your songs and videos at the top of your page.</p>
      <ButtonLink to="/settings#featured" variant="secondary" size="sm">
        <Star className="h-4 w-4" aria-hidden /> Choose featured
      </ButtonLink>
    </div>
  );
}
