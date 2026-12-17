import { useId, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Music2, Play } from "lucide-react";
import type { Song, SongStats } from "../lib/types";
import { displayName, timeAgo } from "../lib/format";
import { useLikedSet, useSongStats } from "../hooks/useSocial";
import { Avatar } from "./Avatar";
import { CommentCount, LikeButton } from "./Social";
import { SunoMedia } from "./SunoEmbed";
import { Tag, cx } from "./ui";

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
}: {
  song: Song;
  stats?: SongStats;
  liked?: boolean;
  rank?: number;
  actions?: ReactNode;
  defaultOpen?: boolean;
  showOwner?: boolean;
  meta?: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  return (
    <div className="card overflow-hidden">
      <div className="flex items-center gap-3 p-3 sm:gap-4 sm:p-4">
        {typeof rank === "number" && (
          <span className="w-6 shrink-0 text-center font-display text-sm font-semibold tabular-nums text-fg-subtle" aria-label={`Rank ${rank}`}>
            {rank}
          </span>
        )}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={open ? `Hide player for ${song.title}` : `Play ${song.title}`}
          data-tip={open ? "Hide player" : "Show player"}
          data-tip-align="start"
          className={cx(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
            open ? "border-accent bg-accent text-accent-fg" : "border-ink-500 bg-ink-800 text-fg-soft hover:bg-ink-700 hover:text-fg",
          )}
        >
          {open ? <ChevronDown className="h-4 w-4" aria-hidden /> : <Play className="ml-0.5 h-4 w-4" aria-hidden />}
        </button>
        <div className="min-w-0 flex-1">
          <Link to={`/songs/${song.id}`} className="block truncate font-medium text-fg hover:text-accent-text">
            {song.title}
          </Link>
          <div className="mt-0.5 flex min-w-0 items-center gap-2 text-xs text-fg-subtle">
            {showOwner && song.owner && (
              <Link to={`/u/${song.owner.handle}`} className="flex min-w-0 items-center gap-1.5 hover:text-fg-soft">
                <Avatar profile={song.owner} size="xs" />
                <span className="truncate">{displayName(song.owner)}</span>
              </Link>
            )}
            {meta ?? <span className="shrink-0">{timeAgo(song.created_at)}</span>}
          </div>
        </div>
        <div className="hidden shrink-0 flex-wrap gap-1.5 md:flex">
          {(song.genres ?? []).slice(0, 2).map((g) => (
            <Tag key={g}>{g}</Tag>
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <LikeButton kind="song" id={song.id} liked={Boolean(liked)} count={stats?.like_count} />
          <Link to={`/songs/${song.id}#comments`} className="hidden min-h-[32px] items-center rounded-md px-1.5 hover:bg-ink-800 hover:text-fg sm:inline-flex" aria-label={`Comments on ${song.title}`}>
            <CommentCount count={stats?.comment_count} />
          </Link>
          {actions && <div className="hidden sm:flex">{actions}</div>}
        </div>
      </div>
      {actions && <div className="flex justify-end border-t border-ink-600 px-3 py-2 sm:hidden">{actions}</div>}
      {open && (
        <div id={panelId} className="border-t border-ink-600 p-3 sm:p-4">
          <SunoMedia url={song.suno_url} songId={song.suno_song_id} title={song.title} />
        </div>
      )}
    </div>
  );
}

/** A list of song rows with their stats and the viewer's likes loaded in one go. */
export function SongList({ songs, ranked = false, showOwner = true }: { songs: Song[]; ranked?: boolean; showOwner?: boolean }) {
  const ids = songs.map((s) => s.id);
  const stats = useSongStats(ids);
  const liked = useLikedSet("song", ids);
  return (
    <ul className="space-y-3">
      {songs.map((s, i) => (
        <li key={s.id}>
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
        <span className="w-5 shrink-0 text-center font-display text-sm font-semibold tabular-nums text-fg-subtle">{rank}</span>
      ) : (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-accent-soft text-accent-text">
          <Music2 className="h-4 w-4" aria-hidden />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-fg">{song.title}</span>
        <span className="block truncate text-xs text-fg-subtle">{displayName(song.owner)}</span>
      </span>
      {typeof likes === "number" && <span className="shrink-0 text-xs tabular-nums text-fg-subtle">{likes} {likes === 1 ? "like" : "likes"}</span>}
    </Link>
  );
}
