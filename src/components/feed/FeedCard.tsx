import { Link } from "react-router-dom";
import { ArrowRight, Disc3, Heart, ListMusic, Music2, type LucideIcon } from "lucide-react";
import type { FeedItem } from "../../lib/features/feed";
import { displayName, formatDateTime, timeAgo } from "../../lib/format";
import { Avatar } from "../Avatar";
import { CoverPlate, SongCoverPlate } from "../CoverPlate";
import { PostCard } from "../Posts";
import { SongRow } from "../Songs";

type Of<K extends FeedItem["kind"]> = Extract<FeedItem, { kind: K }>;

const songs = (n: number) => `${n} ${n === 1 ? "song" : "songs"}`;

/** Who did what, and when: the line above songs, likes and playlists. */
function Head({ item, icon: Icon, did }: { item: FeedItem; icon: LucideIcon; did: string }) {
  return (
    <header className="flex items-center gap-3">
      <Link to={`/u/${item.actor.handle}`} className="relative shrink-0 rounded-full" aria-label={displayName(item.actor)}>
        <Avatar profile={item.actor} size="md" />
        <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border border-ink-600 bg-ink-900 text-accent-text" aria-hidden>
          <Icon className="h-3 w-3" />
        </span>
      </Link>
      <p className="min-w-0 flex-1 break-words text-sm text-fg-soft">
        <Link to={`/u/${item.actor.handle}`} className="font-medium text-fg hover:text-accent-text">
          {displayName(item.actor)}
        </Link>{" "}
        {did}
        <time dateTime={item.at} title={formatDateTime(item.at)} className="block text-xs text-fg-subtle">
          {timeAgo(item.at)}
        </time>
      </p>
    </header>
  );
}

function More({ to, children }: { to: string; children: string }) {
  return (
    <Link to={to} className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-md px-1 text-sm font-medium text-accent-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
      {children} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
    </Link>
  );
}

function Songs({ item }: { item: Of<"songs" | "likes"> }) {
  const mine = item.kind === "songs";
  const left = item.n - item.songs.length;
  return (
    <article className="card p-4 sm:p-5" data-feed={item.kind}>
      <Head item={item} icon={mine ? Music2 : Heart} did={mine ? (item.n === 1 ? "added a new song" : `added ${songs(item.n)}`) : item.n === 1 ? "liked a song" : `liked ${songs(item.n)}`} />
      <ul className="mt-4 space-y-3">
        {item.songs.map((s) => (
          <li key={s.song.id}>
            <SongRow song={s.song} tight stats={s.stats ?? undefined} liked={s.liked} showOwner={!mine} />
          </li>
        ))}
      </ul>
      {left > 0 && mine && <More to={`/u/${item.actor.handle}?tab=songs`}>{`${left} more on their page`}</More>}
      {left > 0 && !mine && <p className="mt-3 px-1 text-sm text-fg-muted">{`and ${left} more`}</p>}
    </article>
  );
}

function Playlist({ item }: { item: Of<"playlist"> }) {
  const { playlist: p } = item;
  const album = p.kind === "album";
  const cover = album ? (item.songs.find((s) => s.song.id === p.cover_song_id) ?? item.songs[0])?.song : undefined;
  return (
    <article className="card p-4 sm:p-5" data-feed="playlist">
      <Head item={item} icon={album ? Disc3 : ListMusic} did={album ? "put out an album" : "made a playlist"} />
      <Link to={`/playlists/${p.id}`} className="card card-hover mt-4 flex items-start gap-4 bg-ink-900 p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
        {cover ? <SongCoverPlate song={cover} title={p.title} tags={false} className="w-20 shrink-0" /> : <CoverPlate seed={p.id} title={p.title} className="w-20 shrink-0" />}
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 break-words font-display text-[1.0625rem] font-bold stretch-87 text-fg">{p.title}</span>
          <span className="block font-mono text-xs text-fg-muted">{songs(item.n)}</span>
          <span className="mt-2 block space-y-0.5 text-sm text-fg-soft">
            {item.songs.map((s) => (
              <span key={s.song.id} className="block truncate">
                {s.song.title}
              </span>
            ))}
          </span>
        </span>
      </Link>
    </article>
  );
}

/** One entry of the home feed. Everything it draws came with the feed, so a page of it asks for nothing more. */
export function FeedCard({ item }: { item: FeedItem }) {
  if (item.kind === "songs" || item.kind === "likes") return <Songs item={item} />;
  if (item.kind === "playlist") return <Playlist item={item} />;
  return <PostCard post={item.post} stats={item.stats ?? undefined} liked={item.liked} song={item.song} />;
}
