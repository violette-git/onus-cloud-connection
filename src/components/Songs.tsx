import { useContext, useId, useState, type ReactNode } from "react";
import { SongMedia } from "./SongMedia";
import { Link } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import type { Song, SongStats } from "../lib/types";
import { displayName, timeAgo } from "../lib/format";
import { useLikedSet, useSongStats } from "../hooks/useSocial";
import { Avatar } from "./Avatar";
import { SongCoverPlate } from "./CoverPlate";
import { MarkTape, SignalBars, useSongMark } from "./OnAir";
import { StateIcon } from "./PlayCard";
import { RepostButton } from "./repost/RepostButton";
import { SendSongButton } from "./send/SendSongButton";
import { CommentCount, LikeButton } from "./Social";
import { Tag, cx } from "./ui";
import { MadeTags, MadeTagsView } from "./MadeTags";
import { TrendTags } from "./TrendTags";
import { SongListContext, pressSongOn, songOn, stateWord, useSongPlayer } from "../app/context";

/**
 * A song as a compact row. The Suno player stays collapsed until opened, so long
 * lists do not load a dozen players at once.
 */
export function SongRow({
  song,
  stats,
  liked,
  rank,
  actions,
  defaultOpen = false,
  showOwner = true,
  meta,
  tight = false,
}: {
  song: Song;
  stats?: SongStats;
  liked?: boolean;
  rank?: number;
  actions?: ReactNode;
  defaultOpen?: boolean;
  showOwner?: boolean;
  meta?: ReactNode;
  /** In a narrow column, like the feed beside its side rail: the genres give their room to the title. */
  tight?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  const onAir = useSongMark(song.id);
  // In the phone app, play means play: the song goes to the app's player, with its list as the queue.
  // Only a song with no player at all opens the box under the row, like the website.
  const app = useSongPlayer();
  const list = useContext(SongListContext);
  const on = app ? songOn(app) : null;
  const here = on?.id === song.id;
  const state = here ? on!.state : "idle";
  const press = async () => {
    if (!app || open) return setOpen((o) => !o);
    if (here) return pressSongOn(app);
    if (!(await app.playSongs(list?.songs ?? [song], song.id, list?.from ?? "One song"))) setOpen(true);
  };
  return (
    <div className="card card-hover">
      {/* On a phone the mark sits on the card's top edge, where it covers no words. */}
      {onAir && <MarkTape mark={onAir} className="absolute -top-2.5 right-3 z-10 sm:hidden" />}
      <div className="flex items-center gap-3 p-3 sm:gap-4 sm:p-4">
        {typeof rank === "number" && (
          <span className="boxnum" aria-label={`Rank ${rank}`}>
            {String(rank).padStart(2, "0")}
          </span>
        )}
        {/* The plate is a second way to the song page for pointer users; the title link is the one for keyboards and screen readers. */}
        <Link to={`/songs/${song.id}`} tabIndex={-1} aria-hidden className="shrink-0">
          <SongCoverPlate
            song={song}
            title={song.title}
            className={cx("h-12 w-12 sm:h-[88px] sm:w-[88px]", onAir === "playing" && "moving:bold:animate-plate-misregister")}
          >
            {onAir && (
              <>
                <MarkTape mark={onAir} className="absolute -left-2 -top-2.5 z-10 hidden sm:inline-flex" />
                {onAir === "playing" && <SignalBars className="absolute bottom-1 right-1 h-5 rounded-sm bg-ink-950/85 p-1 text-flare-text sm:bottom-1.5 sm:right-1.5" />}
              </>
            )}
          </SongCoverPlate>
        </Link>
        <button
          type="button"
          onClick={() => void press()}
          aria-expanded={app ? undefined : open}
          aria-controls={app ? undefined : panelId}
          aria-label={open ? `Hide player for ${song.title}` : `${stateWord[state]} ${song.title}`}
          data-tip={open ? "Hide player" : app ? undefined : "Show player"}
          data-tip-align="start"
          className={cx(
            "flex h-11 w-11 shrink-0 items-center justify-center rounded-cut-sm border-[1.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:ring-offset-2 focus-visible:ring-offset-ink-850",
            open || here ? "border-accent bg-accent text-accent-fg" : "border-line bg-ink-900 text-fg-soft hover:border-fg hover:text-fg",
          )}
        >
          {open ? <ChevronDown className="h-4 w-4" aria-hidden /> : <StateIcon state={state} className="h-4 w-4" />}
        </button>
        <div className="min-w-0 flex-1">
          <Link to={`/songs/${song.id}`} className="block truncate font-display text-[1.0625rem] font-bold stretch-87 text-fg hover:text-accent-text">
            {song.title}
          </Link>
          <div className="mt-0.5 flex min-w-0 items-center gap-2 font-mono text-xs text-fg-muted">
            {showOwner && song.owner && (
              <Link to={`/u/${song.owner.handle}`} className="flex min-w-0 items-center gap-1.5 hover:text-fg-soft">
                <Avatar profile={song.owner} size="xs" />
                <span className="truncate">{displayName(song.owner)}</span>
              </Link>
            )}
            {/* A phone row has room for the artist or the time, not both (Trending does the same). */}
            {meta ?? <span className={cx("shrink-0", showOwner && song.owner && "hidden sm:inline")}>{timeAgo(song.created_at)}</span>}
            <MadeTagsView song={song} className="sm:sr-only" />
          </div>
          <TrendTags host={song.host_pick} className="mt-1.5" />
        </div>
        {/* In a list with its own buttons the room goes to the song's name. */}
        <div className={cx("hidden shrink-0 flex-wrap gap-1.5", !actions && !tight && "md:flex")}>
          {(song.genres ?? []).slice(0, 2).map((g) => (
            <Tag key={g}>{g}</Tag>
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <LikeButton kind="song" id={song.id} liked={Boolean(liked)} count={stats?.like_count} />
          <Link to={`/songs/${song.id}#comments`} className="hidden min-h-[32px] items-center rounded-sm px-1.5 hover:bg-ink-800 hover:text-fg sm:inline-flex" aria-label={`Comments on ${song.title}`}>
            <CommentCount count={stats?.comment_count} />
          </Link>
          <RepostButton song={song} ownerId={song.owner_id} iconOnly className="hidden lg:inline-flex" />
          <SendSongButton song={song} iconOnly className="hidden sm:inline-flex" />
          {actions && <div className="hidden sm:flex">{actions}</div>}
        </div>
      </div>
      {actions && <div className="flex justify-end border-t border-ink-600 px-3 py-2 sm:hidden">{actions}</div>}
      {open && (
        <div id={panelId} className="border-t border-ink-600 p-3 sm:p-4">
          <SongMedia song={song} onAir={{ id: song.id, title: song.title, href: `/songs/${song.id}` }} />
        </div>
      )}
    </div>
  );
}

/** A list of song rows with their stats and the viewer's likes loaded in one go. */
export function SongList({ songs, ranked = false, showOwner = true, from = "This list", long = false }: { songs: Song[]; ranked?: boolean; showOwner?: boolean; from?: string; /** Rows far down are only drawn when they come near the screen. */ long?: boolean }) {
  const app = useSongPlayer();
  return app ? <app.Rows songs={songs} from={from} numbered={ranked} /> : <SongCards songs={songs} ranked={ranked} showOwner={showOwner} long={long} />;
}

function SongCards({ songs, ranked, showOwner, long }: { songs: Song[]; ranked: boolean; showOwner: boolean; long: boolean }) {
  const ids = songs.map((s) => s.id);
  const stats = useSongStats(ids);
  const liked = useLikedSet("song", ids);
  return (
    <ul className={long ? "space-y-0.5" : "space-y-3"}>
      {songs.map((s, i) => (
        <li key={s.id} className={long ? cx("pt-2.5", i >= 12 && "[contain-intrinsic-size:auto_100px] [content-visibility:auto]") : undefined}>
          <SongRow song={s} stats={stats.data?.get(s.id)} liked={liked.data?.has(s.id)} rank={ranked ? i + 1 : undefined} showOwner={showOwner} />
        </li>
      ))}
    </ul>
  );
}

/** Small linked song line for side rails. */
export function SongMiniLink({ song, rank, likes }: { song: Song; rank?: number; likes?: number }) {
  return (
    <Link to={`/songs/${song.id}`} className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-ink-800">
      {typeof rank === "number" ? (
        <span className="boxnum">{String(rank).padStart(2, "0")}</span>
      ) : (
        <SongCoverPlate song={song} title={song.title} className="h-10 w-10" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-display text-sm font-bold stretch-87 text-fg">{song.title}</span>
        <span className="flex min-w-0 items-center gap-1.5 font-mono text-xs text-fg-muted">
          <span className="truncate">{displayName(song.owner)}</span>
          <MadeTags id={song.id} song={song} />
        </span>
      </span>
      {typeof likes === "number" && <span className="shrink-0 font-mono text-xs tabular-nums text-fg-muted">{likes} {likes === 1 ? "like" : "likes"}</span>}
    </Link>
  );
}

/** The line under an embedded player: a small plate and the song's title as a link to its page. */
export function SongCaption({ song, className }: { song: Pick<Song, "id" | "title" | "cover_url" | "cover_checked_at">; className?: string }) {
  return (
    <Link to={`/songs/${song.id}`} className={cx("group mt-2 inline-flex max-w-full items-center gap-2.5 text-sm font-medium text-fg-soft hover:text-accent-text", className)}>
      <SongCoverPlate song={song} title={song.title} className="h-8 w-8" />
      <span className="min-w-0 truncate">{song.title}</span>
      <MadeTags id={song.id} song={song} />
    </Link>
  );
}
