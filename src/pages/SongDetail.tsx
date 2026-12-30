import { Suspense, lazy, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Clapperboard, Gift, Music2, Pencil, Trash2 } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { SONG_SELECT } from "../lib/selects";
import type { ProfileMini, Song } from "../lib/types";
import { displayName, formatDate } from "../lib/format";
import { signal } from "../lib/track";
import { rememberArrival, rememberSong, takeArrival } from "../lib/trendSignals";
import { friendlyError } from "../lib/errors";
import { useTitle } from "../hooks/useDocumentTitle";
import { useSongStats } from "../hooks/useSocial";
import { useSongFile as useSongAudio } from "../lib/songFiles";
import { Avatar } from "../components/Avatar";
import { SongMarks } from "../components/TrendTags";
import { GuideLink } from "../components/GuideLink";
import { SongCoverPlate } from "../components/CoverPlate";
import { SongCoverTool } from "../components/SongCoverTool";
import { useFileSound } from "../components/EmbedPlayer";
import { PrintCover } from "../components/Signal";
import { MarkTape, SignalBars, useSongMark } from "../components/OnAir";
import { ConfirmDialog, Modal } from "../components/Dialog";
import { AddToPlaylistButton } from "../components/Playlists";
import { ReportButton } from "../components/ReportButton";
import { ShareButton } from "../components/ShareButton";
import { formatCount } from "../components/Social";
import { SongConversation } from "../components/conversation/SongConversation";
import { SongVoteBar } from "../components/conversation/SongVoteBar";
import { SongEditForm } from "../components/SongForm";
import { RepostButton } from "../components/repost/RepostButton";
import { SendSongButton } from "../components/send/SendSongButton";
import { SongMiniLink } from "../components/Songs";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { WeatherTakesPlayer } from "../components/WeatherTakes";
import { useToast } from "../components/Toast";
import { Button, ButtonLink, cx } from "../components/ui";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { FamilySection } from "../components/FamilyTree";
import { SongLyrics } from "../components/SongLyrics";
import { SongCredits } from "../components/CollabFinding";
import { SongStyle } from "../components/SongStyle";
import { SongRecipes } from "../components/Recipes";
import { HappyAccidents } from "../components/ideasC/HappyAccidents";
import { SongMadeWith } from "../components/ChipIn";
import { ExplicitBadge, SongFileNote, SongFilePanel, useSongFile } from "../components/SongFile";
import { AiLabelQuickPick, SongRadioLine, SongToolBadges } from "../components/SongToolFields";
import { updateSongTool } from "../lib/features/songTools";
import { toolInfo } from "../lib/tools";
import { FeaturedSongPanel } from "../components/radio-player/Featured";
import { CuratorSendPanel, SongPicks } from "../components/growth/CuratorSend";
import { SwapSongPanel } from "../components/growth/SwapSong";
import { SongEmbedButton } from "../components/embed/EmbedCode";
import { SongVideos } from "../components/Videos";
import { GuessHookPanel, SongFoolRate } from "../components/growth/GuessHook";
import { IfUsed } from "../components/MyOnus";

const ClipMaker = lazy(() => import("../components/ClipMaker"));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function MoreFrom({ song }: { song: Song }) {
  const q = useQuery({
    queryKey: ["more-from", song.owner_id, song.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("songs").select(SONG_SELECT).eq("owner_id", song.owner_id).neq("id", song.id).order("created_at", { ascending: false }).limit(5);
      if (error) throw error;
      return (data ?? []) as Song[];
    },
  });
  const handle = song.owner?.handle;
  return (
    <section className="card p-4">
      <h2 className="normal-case px-2 pb-2 pt-1 text-sm font-[750]">More from {handle ? `@${handle}` : "this musician"}</h2>
      {q.isLoading ? (
        <div className="space-y-2 p-2" aria-busy="true">
          <div className="skeleton h-9 w-full" />
          <div className="skeleton h-9 w-full" />
        </div>
      ) : q.isError ? (
        <p className="px-2 pb-2 text-sm text-fg-muted">Could not load more songs right now.</p>
      ) : (q.data ?? []).length === 0 ? (
        <p className="px-2 pb-2 text-sm text-fg-muted">No other songs yet.</p>
      ) : (
        <div className="flex flex-col">
          {q.data!.map((s) => (
            <SongMiniLink key={s.id} song={s} />
          ))}
        </div>
      )}
      {handle && (
        <Link to={`/u/${handle}?tab=songs`} className="mt-1 block rounded-md px-2 py-2 text-sm font-medium text-accent-text hover:underline">
          See all songs
        </Link>
      )}
    </section>
  );
}

export default function SongDetail() {
  const { id = "" } = useParams();
  const { user, loading: signingIn } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const valid = UUID.test(id);

  const q = useQuery({
    queryKey: ["song", id],
    enabled: valid,
    queryFn: async () => {
      const { data, error } = await supabase.from("songs").select(SONG_SELECT).eq("id", id).maybeSingle();
      if (error) throw error;
      return data as Song | null;
    },
  });
  const song = q.data;
  useTitle(song?.title);
  const stats = useSongStats(song ? [song.id] : []);
  const songFile = useSongFile(song?.id);
  const audio = useSongAudio(valid ? id : null);
  const { hash, key: visit } = useLocation();
  // /songs/<id>#clip opens the clip maker (the phone app sends people there).
  const [clipFor, setClipFor] = useState<string | null>(null);
  useEffect(() => {
    if (hash === "#clip") setClipFor(id);
  }, [hash, id, visit]);
  // /songs/<id>#edit opens the edit form for its owner (the "Finish these" list sends people there).
  useEffect(() => {
    if (hash === "#edit" && user && song?.owner_id === user.id) setEditing(true);
  }, [hash, song?.owner_id, user, visit]);
  // Right after posting a song from another tool, /songs/<id>#song-file lands on the file box.
  useEffect(() => {
    if (hash !== "#song-file" || !song) return;
    const t = window.setTimeout(() => document.getElementById("song-file")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    return () => window.clearTimeout(t);
  }, [hash, song]);

  // What trending counts from this page: someone a shared link brought in, and a follow that follows.
  const [search, setSearch] = useSearchParams();
  const shared = search.get("via") === "share";
  const ownerId = song?.owner_id;
  useEffect(() => {
    if (!ownerId || !valid) return;
    rememberSong(ownerId, id);
    if (shared) {
      rememberArrival(id);
      setSearch((p) => (p.delete("via"), p), { replace: true, preventScrollReset: true });
    }
    if (user && takeArrival(id)) signal("share", id);
  }, [id, ownerId, setSearch, shared, user, valid]);

  if (!valid) return <Missing />;
  if (q.isLoading) return <PageLoading />;
  if (q.isError)
    return (
      <div className="container-onus py-16">
        <BackLink />
        <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />
      </div>
    );
  if (!song) return <Missing />;

  const isOwner = user?.id === song.owner_id;
  const s = stats.data?.get(song.id);
  const file = songFile.data;
  const explicit = Boolean(file && file.status === "active" && file.explicit);
  const tool = toolInfo(song.made_with);
  const isSuno = tool.id === "suno";

  const remove = async () => {
    setBusy(true);
    setDeleteError(null);
    const { error } = await supabase.from("songs").delete().eq("id", song.id);
    setBusy(false);
    if (error) {
      setDeleteError(friendlyError(error));
      return;
    }
    toast.success("Song removed.");
    await qc.invalidateQueries({ queryKey: ["my-songs"] });
    await qc.invalidateQueries({ queryKey: ["profile-songs"] });
    navigate(song.owner ? `/u/${song.owner.handle}?tab=songs` : "/explore");
  };

  return (
    <div className="container-onus py-10 sm:py-14">
      <BackLink owner={song.owner} current={song.title} />
      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-8">
          <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:gap-7">
            <SongPlate song={song} />
            <div className="min-w-0 flex-1">
              <h1 className="normal-case break-words text-3xl font-extrabold leading-tight sm:text-4xl">
                {song.title}
                {explicit && <ExplicitBadge className="ml-3 -translate-y-1" />}
              </h1>
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                {song.owner && (
                  <Link to={`/u/${song.owner.handle}`} className="flex items-center gap-2 rounded-full border border-ink-600 bg-ink-900 py-1 pl-1 pr-3 text-sm hover:border-ink-500">
                    <Avatar profile={song.owner} size="xs" />
                    <span className="font-medium text-fg-soft">{displayName(song.owner)}</span>
                  </Link>
                )}
                <span className="text-sm text-fg-subtle">Added {formatDate(song.created_at)}</span>
                {s && (
                  <span className="text-sm text-fg-subtle">
                    {formatCount(s.like_count)} {s.like_count === 1 ? "like" : "likes"} · {formatCount(s.comment_count)} {s.comment_count === 1 ? "comment" : "comments"}
                  </span>
                )}
              </div>
              <SongToolBadges song={song} className="mt-4" ownerSongId={isOwner ? song.id : undefined} />
              <SongMarks songId={song.id} className="mt-3" />
              {song.credits ? (
                <p className="mt-2 max-w-prose text-sm text-fg-soft [overflow-wrap:anywhere]">
                  <span className="font-semibold text-fg">Credits: </span>
                  {song.credits}
                </p>
              ) : null}
              {isOwner && !song.ai_level ? <AiLabelQuickPick songId={song.id} className="mt-3" /> : null}
              <SongRadioLine song={song} file={file} className="mt-3" />
              {isOwner && file !== undefined && !(file?.status === "active" && file.on_radio) && <GuideLink to="song-not-on-the-radio" className="ml-3">Get it on the radio</GuideLink>}
              {!isOwner && <SongFileNote file={file} />}
              {(song.genres?.length ?? 0) > 0 && (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {song.genres!.map((g) => (
                    <Link key={g} to={`/explore?tab=genres&genre=${encodeURIComponent(g)}`} className="inline-flex min-h-[28px] items-center rounded-md bg-ink-700 px-2.5 text-xs font-medium text-fg-soft hover:bg-ink-600 hover:text-fg">
                      {g}
                    </Link>
                  ))}
                </div>
              )}
              <SongStyle song={song} isOwner={isOwner} />
              <SongPicks songId={song.id} className="mt-4" />
            </div>
          </header>

          <WeatherTakesPlayer song={song} isOwner={isOwner} />

          <SongVoteBar songId={song.id} ownerId={song.owner_id} />

          <div className="flex flex-wrap items-center gap-2">
            <AddToPlaylistButton songId={song.id} songTitle={song.title} />
            <SendSongButton song={song} />
            <RepostButton song={song} ownerId={song.owner_id} />
            <ShareButton
              path={`/songs/${song.id}`}
              flyer={{ kind: "Song", title: song.title, seed: song.id, plateTitle: song.title, handle: song.owner?.handle, tags: song.genres }}
            />
            <SongEmbedButton song={song} owner={isOwner ? song.owner_id : null} hasFile={file?.status === "active"} />
            {isOwner && (
              <>
                {audio && (
                  <Button variant="secondary" size="sm" className="min-h-11 sm:min-h-0" onClick={() => setClipFor(song.id)} aria-expanded={clipFor === song.id}>
                    <Clapperboard className="h-4 w-4" aria-hidden /> Make a clip
                  </Button>
                )}
                <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                  <Pencil className="h-4 w-4" aria-hidden /> Edit
                </Button>
                <IfUsed to="/seals">
                  <ButtonLink to={`/seals/new?song=${song.id}`} variant="secondary" size="sm">
                    <Gift className="h-4 w-4" aria-hidden /> Seal this song
                  </ButtonLink>
                </IfUsed>
                <Button variant="ghost" size="sm" className="text-danger hover:bg-danger/10 hover:text-danger" onClick={() => setDeleting(true)}>
                  <Trash2 className="h-4 w-4" aria-hidden /> Remove
                </Button>
              </>
            )}
            {!isOwner && <ReportButton targetType="song" targetId={song.id} className="ml-auto" />}
          </div>

          {isOwner && clipFor === song.id && audio && (
            <Suspense fallback={<div className="skeleton h-64 w-full" aria-busy="true" />}>
              <ClipMaker song={song} src={audio} durationMs={file?.duration_ms ?? 0} onClose={() => setClipFor(null)} />
            </Suspense>
          )}
          {!user && !signingIn && hash === "#clip" && (
            <section className="card p-5 sm:p-6">
              <p className="text-sm text-fg-soft">Is this your song? Sign in to make a video clip of it.</p>
              <ButtonLink to={`/auth?next=${encodeURIComponent(`/songs/${song.id}#clip`)}`} className="mt-3">
                Sign in
              </ButtonLink>
            </section>
          )}

          {isOwner && (
            <SongFilePanel
              songId={song.id}
              songTitle={song.title}
              tool={tool.id}
              madePlan={song.made_plan ?? null}
              sourceUrl={song.source_url ?? null}
              radioOk={song.radio_ok !== false}
            />
          )}
          {isOwner && <FeaturedSongPanel songId={song.id} />}
          <IfUsed to="/curators">{isOwner && <CuratorSendPanel songId={song.id} />}</IfUsed>
          <IfUsed to="/swap">{isOwner && <SwapSongPanel songId={song.id} />}</IfUsed>
          <IfUsed to="/guess">{isOwner && <GuessHookPanel songId={song.id} previewKey={file?.status === "active" ? file.car_r2_key : null} />}</IfUsed>

          {song.description && (
            <section className="card p-5 sm:p-6">
              <h2 className="mb-2 label">About this song</h2>
              <p className="whitespace-pre-line break-words text-base leading-relaxed text-fg-soft">{song.description}</p>
            </section>
          )}

          <SongVideos songId={song.id} isOwner={isOwner} />

          <SongLyrics song={song} isOwner={isOwner} />
          {isSuno ? <SongMadeWith sunoSongId={song.suno_song_id} /> : null}
          <FamilySection song={song} />
          <IfUsed to="/vault"><HappyAccidents songId={song.id} ownerId={song.owner_id} /></IfUsed>

          <SongConversation songId={song.id} ownerId={song.owner_id} voteBar={false} />
        </div>

        <aside className="min-w-0 space-y-4 lg:sticky lg:top-24 lg:self-start">
          <IfUsed to="/guess"><SongFoolRate songId={song.id} /></IfUsed>
          <SongCredits songId={song.id} viewerId={user?.id} />
          <MoreFrom song={song} />
          <IfUsed to="/recipes"><SongRecipes song={song} /></IfUsed>
          <IfUsed to="/requests">
            {!isOwner && (
              <section className="card p-5">
                <p className="text-sm text-fg-muted">Want a song like this made for you?</p>
                <ButtonLink to="/requests/new" size="sm" className="mt-3">
                  Request a song
                </ButtonLink>
              </section>
            )}
          </IfUsed>
        </aside>
      </div>

      <Modal open={editing} onClose={() => setEditing(false)} title="Edit song">
        <SongCoverTool song={song} />
        <SongEditForm
          initial={{ title: song.title, description: song.description ?? "", genres: song.genres ?? [] }}
          tool={{
            initial: {
              tool: tool.id,
              sunoUrl: song.suno_url ?? "",
              sourceUrl: song.source_url ?? "",
              madePlan: song.made_plan ?? null,
              modelVersion: song.model_version ?? "",
              aiLevel: song.ai_level ?? null,
              credits: song.credits ?? "",
              elevenEnterpriseLicense: Boolean(song.eleven_enterprise_license),
            },
            hasCheck: Boolean(song.provenance_status),
            hasFile: Boolean(file && file.status !== "removed"),
          }}
          onCancel={() => setEditing(false)}
          onSave={async (v, tf) => {
            const { error } = await supabase
              .from("songs")
              .update({ title: v.title.trim(), description: v.description.trim() || null, genres: v.genres })
              .eq("id", song.id);
            if (error) return friendlyError(error);
            if (tf) {
              try {
                await updateSongTool(song.id, tf);
              } catch (err) {
                await qc.invalidateQueries({ queryKey: ["song", song.id] });
                if ((err as { code?: string })?.code === "23505") return "That Suno link is already on ONUS.";
                return friendlyError(err);
              }
            }
            setEditing(false);
            toast.success("Song updated.");
            await qc.invalidateQueries({ queryKey: ["song", song.id] });
            return null;
          }}
        />
      </Modal>
      <ConfirmDialog
        open={deleting}
        onClose={() => {
          setDeleting(false);
          setDeleteError(null);
        }}
        onConfirm={() => void remove()}
        title="Remove this song from ONUS?"
        description={`This removes the song from ONUS.${tool.id === "other" ? "" : ` The song itself stays on ${tool.label}.`}`}
        confirmLabel="Remove song"
        danger
        loading={busy}
        error={deleteError}
      />
    </div>
  );
}

/** The big cover plate; while the song is marked as listening it carries the tape and the level bars. */
const NO_SOUND = () => null;
function SongPlate({ song }: { song: Song }) {
  const onAir = useSongMark(song.id);
  // Its own file, with measured levels: the cover prints with the music. In another site's player nobody can say.
  const sound = useFileSound(song.id);
  return (
    <PrintCover get={sound ?? NO_SOUND} className="w-40 sm:w-56">
      <SongCoverPlate song={song} title={song.title} cut="lg" className={cx("w-full", onAir === "playing" && !sound && "moving:bold:animate-plate-misregister")}>
        {onAir && (
          <>
            <MarkTape mark={onAir} className="absolute -left-2 -top-3 z-10" />
            {onAir === "playing" && !sound && <SignalBars className="absolute bottom-2.5 right-2.5 h-7 rounded-sm bg-ink-950/85 p-1.5 text-flare-text" />}
          </>
        )}
      </SongCoverPlate>
    </PrintCover>
  );
}

function BackLink({ owner, current }: { owner?: ProfileMini | null; current?: string }) {
  const trail = owner ? [{ to: `/u/${owner.handle}?tab=songs`, label: `${displayName(owner)}'s songs` }] : [{ to: "/explore", label: "Explore" }];
  return <Breadcrumbs trail={trail} current={current} />;
}

function Missing() {
  return (
    <div className="container-onus py-16">
      <BackLink />
      <EmptyState
        className="mt-6"
        icon={<Music2 className="h-5 w-5" aria-hidden />}
        title="Song not found"
        body="It may have been removed, or the link is wrong."
        action={<ButtonLink to="/explore">Explore songs</ButtonLink>}
      />
    </div>
  );
}
