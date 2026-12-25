import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { SongMedia } from "./SongMedia";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronDown, Flame, Heart, Info, MessageCircle, TrendingUp } from "lucide-react";
import type { SongStats } from "../lib/types";
import { displayName, timeAgo } from "../lib/format";
import { stateWord, useSongButton } from "../lib/embedPlayer";
import { StateIcon } from "./PlayCard";
import { HOW_TRENDING_WORKS, meterFill, signalsLabel, topScore, type TrendingSong, type TrendingSource } from "../lib/trending";
import { useSongStats } from "../hooks/useSocial";
import { useOverflowFade } from "../hooks/useOverflowFade";
import { Avatar } from "./Avatar";
import { SongCoverPlate } from "./CoverPlate";
import { MarkTape, SignalBars, useSongMark } from "./OnAir";
import { formatCount } from "./Social";
import { cx } from "./ui";
import { MadeTags } from "./MadeTags";

/** Counts for a row: the rpc's own when it gave them, otherwise the song_stats view. */
function withStats(item: TrendingSong, stats: SongStats | undefined): TrendingSong {
  if (item.likes !== null && item.comments !== null) return item;
  return { ...item, likes: item.likes ?? stats?.like_count ?? null, comments: item.comments ?? stats?.comment_count ?? null };
}

/** Fill in likes and comments for rows from the older ranking, which only reports recent likes. */
function useFilledItems(items: TrendingSong[]): TrendingSong[] {
  const needs = items.filter((i) => i.likes === null || i.comments === null).map((i) => i.song.id);
  const stats = useSongStats(needs);
  return items.map((i) => withStats(i, stats.data?.get(i.song.id)));
}

/* ------------------------------------------------------------------ */
/* Small signal badges                                                 */
/* ------------------------------------------------------------------ */

function Signal({ icon, value, tone = "plain", title }: { icon: ReactNode; value: number; tone?: "plain" | "heat"; title: string }) {
  return (
    <span
      title={title}
      className={cx(
        "inline-flex h-7 items-center gap-1 rounded-sm border px-1.5 font-mono text-xs font-semibold tabular-nums",
        tone === "heat" ? "border-flare/60 bg-flare-soft text-flare-text" : "border-ink-600 text-fg-muted",
      )}
    >
      {icon}
      {formatCount(value)}
    </span>
  );
}

/** Heat, likes and comments as small badges. Seen by eyes only; the row carries the spoken version. */
export function TrendingSignals({ item, compact = false, className }: { item: TrendingSong; compact?: boolean; className?: string }) {
  const heat = item.heat ?? 0;
  return (
    <span aria-hidden className={cx("flex shrink-0 items-center gap-1.5", className)}>
      {heat > 0 && <Signal icon={<Flame className="h-3.5 w-3.5 fill-current" />} value={heat} tone="heat" title={`${heat} heat`} />}
      {item.likes !== null && <Signal icon={<Heart className="h-3.5 w-3.5" />} value={item.likes} title={`${item.likes} likes`} />}
      {!compact && item.comments !== null && <Signal icon={<MessageCircle className="h-3.5 w-3.5" />} value={item.comments} title={`${item.comments} comments`} />}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* How trending works                                                  */
/* ------------------------------------------------------------------ */

export function HowTrendingWorks({ source, className }: { source?: TrendingSource; className?: string }) {
  return (
    <details className={cx("group card px-4 py-3 open:pb-4", className)}>
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-sm text-sm font-semibold text-fg-soft hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:ring-offset-2 focus-visible:ring-offset-ink-850 [&::-webkit-details-marker]:hidden">
        <Info className="h-4 w-4 text-accent-text" aria-hidden />
        How trending works
        <ChevronDown className="ml-auto h-4 w-4 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <ul className="mt-3 space-y-2 text-sm text-fg-muted">
        {HOW_TRENDING_WORKS.map((line) => (
          <li key={line} className="flex gap-2">
            <span aria-hidden className="mt-[0.45rem] h-1.5 w-1.5 shrink-0 bg-accent" />
            <span>{line}</span>
          </li>
        ))}
      </ul>
      {source === "likes" && <p className="mt-3 text-xs text-fg-subtle">For now this list only counts recent likes. The full ranking switches on by itself.</p>}
    </details>
  );
}

/* ------------------------------------------------------------------ */
/* The full list (Explore)                                             */
/* ------------------------------------------------------------------ */

function RankMark({ rank, top }: { rank: number; top: boolean }) {
  if (!top) {
    return (
      <span className="boxnum" aria-hidden>
        {String(rank).padStart(2, "0")}
      </span>
    );
  }
  return (
    <span aria-hidden className="relative flex w-9 shrink-0 flex-col items-center sm:w-11">
      <span className="misreg font-display text-[2rem] font-extrabold leading-none stretch-62 text-fg sm:text-[2.5rem]">{rank}</span>
      <TrendingUp className="mt-0.5 h-3.5 w-3.5 text-flare-text" />
    </span>
  );
}

function TrendingRow({ item, rank, top }: { item: TrendingSong; rank: number; top: number | null }) {
  const { song } = item;
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const onAir = useSongMark(song.id);
  // Play plays: the song starts in the bar at the bottom. One that can't play there opens the box under its row.
  const bar = useSongButton(song);
  const inBar = Boolean(bar) && !open;
  const isTop = rank <= 3;
  const fill = meterFill(item.score, top);
  const spoken = signalsLabel(item);
  const delay: CSSProperties = { animationDelay: `${Math.min(rank - 1, 8) * 40}ms` };
  return (
    <div className={cx("card card-hover moving:animate-pop-in", isTop && "border-ink-500")} style={delay}>
      {onAir && <MarkTape mark={onAir} className="absolute -top-2.5 right-3 z-10 sm:hidden" />}
      <div className="flex items-center gap-3 p-3 sm:gap-4 sm:p-4">
        <span className="sr-only">Rank {rank}.</span>
        <RankMark rank={rank} top={isTop} />
        <Link to={`/songs/${song.id}`} tabIndex={-1} aria-hidden className="shrink-0">
          <SongCoverPlate
            song={song}
            title={song.title}
            className={cx(isTop ? "h-14 w-14 sm:h-[88px] sm:w-[88px]" : "h-12 w-12 sm:h-16 sm:w-16", onAir === "playing" && "moving:bold:animate-plate-misregister")}
          >
            {onAir === "playing" && <SignalBars className="absolute bottom-1 right-1 h-5 rounded-sm bg-ink-950/85 p-1 text-flare-text" />}
          </SongCoverPlate>
        </Link>
        <button
          type="button"
          onClick={inBar ? bar!.press : () => setOpen((o) => !o)}
          data-own={bar ? bar.own : undefined}
          aria-expanded={inBar ? undefined : open}
          aria-controls={inBar ? undefined : panelId}
          aria-label={open ? `Hide player for ${song.title}` : `${stateWord[bar?.state ?? "idle"]} ${song.title}`}
          data-tip={open ? "Hide player" : inBar ? (bar!.state === "open" ? "Show the player" : stateWord[bar!.state]) : "Show player"}
          data-tip-align="start"
          className={cx(
            "hidden h-11 w-11 shrink-0 items-center justify-center rounded-cut-sm border-[1.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:ring-offset-2 focus-visible:ring-offset-ink-850 sm:flex",
            open || (bar && bar.state !== "idle") ? "border-accent bg-accent text-accent-fg" : "border-line bg-ink-900 text-fg-soft hover:border-fg hover:text-fg",
          )}
        >
          {open ? <ChevronDown className="h-4 w-4" aria-hidden /> : <StateIcon state={bar?.state ?? "idle"} className="h-4 w-4" />}
        </button>
        <div className="min-w-0 flex-1">
          {isTop && (
            <span className="tape mb-1.5 hidden !text-[0.625rem] sm:inline-flex" aria-hidden>
              <Flame className="h-3 w-3" /> {rank === 1 ? "Hottest right now" : "Heating up"}
            </span>
          )}
          <Link to={`/songs/${song.id}`} className={cx("block truncate font-display font-bold stretch-87 text-fg hover:text-accent-text", isTop ? "text-lg sm:text-xl" : "text-[1.0625rem]")}>
            {song.title}
          </Link>
          <div className="mt-0.5 flex min-w-0 items-center gap-2 font-mono text-xs text-fg-muted">
            {song.owner && (
              <Link to={`/u/${song.owner.handle}`} className="flex min-w-0 items-center gap-1.5 hover:text-fg-soft">
                <Avatar profile={song.owner} size="xs" />
                <span className="truncate">{displayName(song.owner)}</span>
              </Link>
            )}
            {onAir && <MarkTape mark={onAir} className="hidden shrink-0 sm:inline-flex" />}
            <span className="hidden shrink-0 sm:inline">{timeAgo(song.created_at)}</span>
            <MadeTags id={song.id} song={song} />
          </div>
          <TrendingSignals item={item} className="mt-2 sm:hidden" />
        </div>
        <TrendingSignals item={item} className="hidden sm:flex" />
        {spoken && <span className="sr-only">{spoken}.</span>}
      </div>
      {fill > 0 && (
        <div aria-hidden className="h-[3px] w-full bg-ink-800">
          <div className={cx("h-full", isTop ? "bg-flare" : "bg-accent/60")} style={{ width: `${Math.round(fill * 100)}%` }} />
        </div>
      )}
      {open && (
        <div id={panelId} className="border-t border-ink-600 p-3 sm:p-4">
          <SongMedia song={song} onAir={{ id: song.id, title: song.title, href: `/songs/${song.id}` }} />
        </div>
      )}
    </div>
  );
}

/** Ranked trending songs with rank, cover, title, artist, signal badges and a heat meter. */
export function TrendingList({ items, label = "Trending songs" }: { items: TrendingSong[]; label?: string }) {
  const filled = useFilledItems(items);
  const top = topScore(filled);
  return (
    <ol className="space-y-3" aria-label={label}>
      {filled.map((item, i) => (
        <li key={item.song.id}>
          <TrendingRow item={item} rank={i + 1} top={top} />
        </li>
      ))}
    </ol>
  );
}

/* ------------------------------------------------------------------ */
/* Compact pieces (Home)                                               */
/* ------------------------------------------------------------------ */

/** One line for side rails: rank, title, artist and the heat or likes badge. */
export function TrendingMiniRow({ item, rank }: { item: TrendingSong; rank?: number }) {
  const { song } = item;
  const spoken = signalsLabel(item);
  return (
    <Link to={`/songs/${song.id}`} className="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-ink-800">
      {typeof rank === "number" ? (
        <span className={cx("boxnum", rank <= 3 && "!bg-flare")} aria-hidden>
          {String(rank).padStart(2, "0")}
        </span>
      ) : (
        <SongCoverPlate song={song} title={song.title} className="h-10 w-10" />
      )}
      <span className="min-w-0 flex-1">
        {typeof rank === "number" && <span className="sr-only">Rank {rank}. </span>}
        <span className="block truncate font-display text-sm font-bold stretch-87 text-fg">{song.title}</span>
        <span className="flex min-w-0 items-center gap-1.5 font-mono text-xs text-fg-muted">
          <span className="truncate">{displayName(song.owner)}</span>
          <MadeTags id={song.id} song={song} />
        </span>
        {spoken && <span className="sr-only">{spoken}</span>}
      </span>
      <TrendingSignals item={item} compact />
    </Link>
  );
}

/** Side rail list, with counts filled in for the older ranking. */
export function TrendingMiniList({ items, ranked }: { items: TrendingSong[]; ranked: boolean }) {
  const filled = useFilledItems(items);
  return (
    <ol className="flex flex-col">
      {filled.map((item, i) => (
        <li key={item.song.id}>
          <TrendingMiniRow item={item} rank={ranked ? i + 1 : undefined} />
        </li>
      ))}
    </ol>
  );
}

/** Sideways row of small cards for the top songs, for phones where the side rail sits far below the feed. */
export function TrendingStrip({ items, ranked, className }: { items: TrendingSong[]; ranked: boolean; className?: string }) {
  const filled = useFilledItems(items);
  const headingId = useId();
  const { ref, fadeClass } = useOverflowFade<HTMLOListElement>();
  if (!filled.length) return null;
  return (
    <section aria-labelledby={headingId} className={className}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id={headingId} className="flex items-center gap-2 text-sm font-[750]">
          <Flame className="h-4 w-4 text-flare-text" aria-hidden />
          {ranked ? "Trending now" : "New songs"}
        </h2>
        <Link to="/explore" className="flex items-center gap-1 rounded-md px-1 py-1 text-sm font-medium text-accent-text hover:underline">
          See all <span className="sr-only">trending songs</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>
      <ol ref={ref} className={cx("no-scrollbar -mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-1", fadeClass)}>
        {filled.map((item, i) => {
          const rank = i + 1;
          const spoken = signalsLabel(item);
          return (
            <li key={item.song.id} className="w-[9.5rem] shrink-0 snap-start">
              <Link to={`/songs/${item.song.id}`} className="card card-hover block h-full p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
                <span className="relative block">
                  <SongCoverPlate song={item.song} title={item.song.title} className="aspect-square h-auto w-full" />
                  {ranked && (
                    <span className={cx("boxnum absolute left-1.5 top-1.5", rank <= 3 && "!bg-flare")} aria-hidden>
                      {String(rank).padStart(2, "0")}
                    </span>
                  )}
                </span>
                {ranked && <span className="sr-only">Rank {rank}. </span>}
                <span className="mt-2 block truncate font-display text-sm font-bold stretch-87 text-fg">{item.song.title}</span>
                <span className="block truncate font-mono text-xs text-fg-muted">{displayName(item.song.owner)}</span>
                <MadeTags id={item.song.id} song={item.song} className="sr-only" />
                <TrendingSignals item={item} compact className="mt-2" />
                {spoken && <span className="sr-only">{spoken}</span>}
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
