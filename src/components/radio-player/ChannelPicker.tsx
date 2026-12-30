/**
 * ONUS Radio channels on the Radio page: the channel row (one card per channel, with what is on it
 * now), the block on air for the chosen channel, and today's schedule of its time blocks.
 *
 * Times show in the listener's own zone and clock (12 or 24 hour, from their language). When their
 * clock reads differently from the station's (Central Time), a short note says so.
 */
import { useEffect, useMemo, useRef, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Clock3, Radio as RadioIcon } from "lucide-react";
import { fetchChannelNow, itemAt, radioKeys } from "../../lib/features/radio";
import {
  blocksForDay,
  currentBlock,
  genreListText,
  listenerTimeZone,
  openingText,
  rangeText,
  songCountText,
  timeText,
  untilText,
  zoneDiffers,
  zoneName,
  type OpeningChannel,
  type RadioChannel,
} from "../../lib/features/radioChannels";
import { FEATURED_CHANNEL_ID } from "../../lib/features/featured";
import { cx } from "../ui";
import { useRadioPlayer } from "./RadioPlayerProvider";

/** What a channel plays, in words. Artists pick the songs on ONUS Featured, so genres say nothing there. */
const plays = (c: Pick<RadioChannel, "id" | "genres">, max?: number) => (c.id === FEATURED_CHANNEL_ID ? "Songs their artists picked" : genreListText(c.genres, max));
/** Whole rows where the count allows it: 3 across for 5, 6 or 9 channels, 4 across for 4, 7, 8 and more. */
const deskColumns = (n: number) => (n < 4 ? "lg:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]" : n === 5 || n === 6 || n === 9 ? "lg:grid-cols-3" : "lg:grid-cols-4");

/**
 * The channels. Arrow keys move between them; Enter or Space (or a tap) switches. On a phone they sit in a
 * sideways strip (two rows once there are more than 4); on a wide screen they all show at once.
 */
export function ChannelPicker() {
  const p = useRadioPlayer();
  const row = useRef<HTMLDivElement>(null);
  const opening = p.lineupQuery.data?.opening ?? [];
  const count = p.channels.length + opening.length;
  // Stations about to open sit where they will be once they do.
  const cards = [...p.channels.map((c) => ({ sort: c.sort, open: c, soon: null })), ...opening.map((c) => ({ sort: c.sort, open: null, soon: c }))].sort((a, b) => a.sort - b.sort);
  // Bring the chosen channel into the strip's view (from a link, or the last choice). Sideways only, never the page.
  useEffect(() => {
    const strip = row.current;
    const card = strip?.querySelector<HTMLElement>('button[data-channel][aria-pressed="true"]');
    if (!strip || !card) return;
    const s = strip.getBoundingClientRect();
    const c = card.getBoundingClientRect();
    if (c.left >= s.left && c.right <= s.right) return;
    strip.scrollLeft += c.left - s.left - (parseFloat(getComputedStyle(strip).paddingLeft) || 0);
  }, [p.channelId, count]);
  if (p.channels.length < 2) return null;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"];
    if (!keys.includes(e.key)) return;
    const buttons = Array.from(row.current?.querySelectorAll<HTMLButtonElement>("button[data-channel]") ?? []);
    const at = buttons.findIndex((b) => b === document.activeElement);
    if (at < 0) return;
    e.preventDefault();
    const next = e.key === "Home" ? 0 : e.key === "End" ? buttons.length - 1 : (at + (e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next]?.focus();
    buttons[next]?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  return (
    <section aria-labelledby="channels-h" className="mt-8" data-tour="channels">
      <h2 id="channels-h" className="label">
        Channels
      </h2>
      <div
        ref={row}
        role="group"
        aria-labelledby="channels-h"
        onKeyDown={onKeyDown}
        className={cx(
          "radio-channels -mx-6 mt-3 grid snap-x snap-mandatory auto-cols-[15.5rem] grid-flow-col scroll-px-6 gap-3 overflow-x-auto px-6 pb-2 pt-1",
          "lg:mx-0 lg:auto-cols-auto lg:grid-flow-row lg:grid-rows-none lg:overflow-visible lg:px-0",
          count > 4 && "grid-rows-2",
          deskColumns(count),
        )}
      >
        {cards.map(({ open, soon }) =>
          open ? <ChannelCard key={open.id} channel={open} selected={open.id === p.channelId} /> : <OpeningCard key={soon!.id} channel={soon!} />,
        )}
      </div>
    </section>
  );
}

function ChannelCard({ channel, selected }: { channel: RadioChannel; selected: boolean }) {
  const p = useRadioPlayer();
  // What is on this channel now. The chosen channel comes from the player (stream or clock); the other
  // clock channels from their own shared clock. The live channel's clock is only the stream's backup,
  // so while it is not chosen it shows its block instead.
  const onNow = selected && p.info.title ? `${p.info.title}${p.info.artist ? `, ${p.info.artist}` : ""}` : null;
  const block = selected ? p.block : currentBlock(channel, p.t, p.tz);
  const fallback = block ? untilText(block) : plays(channel, 3);

  return (
    <button
      type="button"
      data-channel={channel.id}
      aria-pressed={selected}
      onClick={() => p.selectChannel(channel.id)}
      className={cx(
        "radio-channel group relative flex snap-start flex-col gap-1.5 rounded-cut-sm border-[1.5px] p-4 text-left transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950",
        selected ? "border-accent bg-ink-850" : "border-ink-600 bg-ink-900 hover:border-line hover:bg-ink-850",
      )}
    >
      <span className="flex items-center gap-2">
        <span className={cx("font-display text-lg font-[800] leading-tight", selected ? "text-accent-text" : "text-fg")}>{channel.name}</span>
        {channel.live && (
          <span className="ml-auto inline-flex items-center gap-1 rounded-sm border border-flare px-1.5 py-px font-mono text-[0.65rem] font-semibold uppercase tracking-wide text-flare-text">
            <RadioIcon className="h-3 w-3" aria-hidden /> Live
          </span>
        )}
      </span>
      {channel.tagline && <span className="line-clamp-2 text-sm leading-snug text-fg-soft">{channel.tagline}</span>}
      <span className="mt-auto pt-2 font-mono text-xs text-fg-muted">
        <span className="block truncate">
          <span className={cx("mr-1.5 inline-block h-1.5 w-1.5 -translate-y-px rounded-full", selected && p.tunedIn ? "bg-flare moving:animate-pulse" : "bg-ink-500")} aria-hidden />
          {onNow ? <OnNow text={onNow} /> : !selected && !channel.live ? <OtherChannelNow channel={channel} fallback={fallback} /> : fallback}
        </span>
        <span className="mt-0.5 block text-fg-subtle">{channel.id === "picks" && channel.track_count === 0 ? "First picks coming soon" : songCountText(channel.track_count)}</span>
      </span>
    </button>
  );
}

/** A station that is not on yet: what it will play, and one bar for each song it needs, lit for the ones it has. */
function OpeningCard({ channel }: { channel: OpeningChannel }) {
  return (
    <div data-channel={channel.id} data-opening className="radio-channel relative flex snap-start flex-col gap-1.5 rounded-cut-sm border-[1.5px] border-dashed border-ink-500 bg-ink-950 p-4">
      <span className="flex items-center gap-2">
        <span className="font-display text-lg font-[800] leading-tight text-fg">{channel.name}</span>
        <span className="ml-auto rounded-sm border border-ink-500 px-1.5 py-px font-mono text-[0.65rem] font-semibold uppercase tracking-wide text-fg-soft">Soon</span>
      </span>
      {channel.tagline && <span className="line-clamp-2 text-sm leading-snug text-fg-soft">{channel.tagline}</span>}
      <span className="mt-auto pt-2">
        {channel.id === FEATURED_CHANNEL_ID ? (
          <Link to={`?ch=${FEATURED_CHANNEL_ID}#featured-h`} preventScrollReset className="link inline-flex min-h-[36px] items-center font-semibold">
            Add the first song
          </Link>
        ) : (
          <>
            <OpeningBars channel={channel} />
            <span className="mt-1.5 block font-mono text-xs text-fg-muted">{openingText(channel)}</span>
          </>
        )}
      </span>
    </div>
  );
}

function OpeningBars({ channel }: { channel: OpeningChannel }) {
  // More than 12 would be hairlines: one bar then stands for a share of them.
  const bars = Math.min(channel.need, 12);
  const lit = Math.floor((channel.have / channel.need) * bars);
  return (
    <span className="radio-opening-bars" role="img" aria-label={`${channel.have} of ${channel.need} songs in`}>
      {Array.from({ length: bars }, (_, i) => (
        <span key={i} data-lit={i < lit || undefined} />
      ))}
    </span>
  );
}

/** Under the picker when someone asked for a station that is not on yet (/radio?ch=rush): what it is and what is playing instead. */
export function OpeningNotice({ asked, onSend }: { asked: string | null; onSend: () => void }) {
  const p = useRadioPlayer();
  const c = p.lineupQuery.data?.opening.find((x) => x.id === asked);
  // ONUS Featured has its own box, with the way to add a song in it.
  if (!c || c.id === FEATURED_CHANNEL_ID) return null;
  return (
    <section aria-labelledby="opening-h" data-channel={c.id} data-testid="radio-opening" className="radio-opening mt-5 rounded-cut-sm border-[1.5px] border-ink-500 bg-ink-900 p-5 sm:flex sm:items-center sm:gap-6">
      <div className="min-w-0 flex-1">
        <h2 id="opening-h" className="text-xl font-[800] leading-tight">
          {c.name} isn't on yet
        </h2>
        <p className="mt-1 text-fg-soft">
          It opens by itself once {c.need} songs with audio are in{c.have > 0 ? `, and it has ${c.have}` : ""}. It plays {genreListText(c.genres).toLowerCase()}. You're hearing {p.channelName} for now.
        </p>
      </div>
      <button type="button" onClick={onSend} className="link mt-3 min-h-[44px] font-semibold sm:mt-0">
        Send a song
      </button>
    </section>
  );
}

function OnNow({ text }: { text: string }) {
  return (
    <>
      <span className="sr-only">On now: </span>
      {text}
    </>
  );
}

/** The song on air on a clock channel that is not the chosen one, from its own schedule (refreshed every 2 minutes). */
function OtherChannelNow({ channel, fallback }: { channel: RadioChannel; fallback: string }) {
  const { onRadioRoute, t } = useRadioPlayer();
  const q = useQuery({
    queryKey: radioKeys.channelNow(channel.id),
    queryFn: () => fetchChannelNow(channel.id),
    staleTime: 120_000,
    refetchInterval: 120_000,
    refetchOnWindowFocus: false,
    retry: 0,
    enabled: onRadioRoute,
  });
  const sync = q.data;
  // t is the chosen channel's station time; every channel shares the server clock, so it holds here too.
  // An answer for another channel (this one just left the dial) is not what is on here.
  const hit = sync && (sync.now.channel?.id ?? channel.id) === channel.id ? itemAt(sync.now.items, t) : null;
  if (!hit) return <>{fallback}</>;
  return <OnNow text={`${hit.item.track.title}${hit.item.track.handle ? `, @${hit.item.track.handle}` : ""}`} />;
}

/** "On now: Late Night, until 6 AM" for the chosen channel, the next block, and the zone note. */
export function BlockNow() {
  const p = useRadioPlayer();
  const listenerTz = useMemo(() => listenerTimeZone(), []);
  if (!p.channels.length) return null;
  const c = p.channel;
  const differs = zoneDiffers(listenerTz, p.tz, p.t);
  return (
    <div className="mt-5 flex flex-col gap-1.5 border-l-2 border-accent pl-4" data-testid="radio-block">
      {p.block ? (
        <p className="text-fg">
          <span className="label mr-2 text-accent-text">On now</span>
          <span className="font-semibold">{untilText(p.block)}</span>
          {p.block.tagline && <span className="text-fg-muted">. {p.block.tagline}</span>}
        </p>
      ) : (
        <p className="text-fg">
          <span className="label mr-2 text-accent-text">All day</span>
          <span className="font-semibold">{c ? plays(c) : "Every genre"}</span>
        </p>
      )}
      {p.nextBlock && p.nextBlock.id !== p.block?.id && (
        <p className="font-mono text-xs text-fg-muted">
          Next: {p.nextBlock.name} at {timeText(p.nextBlock.starts_ms)}
        </p>
      )}
      {differs && (p.block || p.nextBlock) && (
        <p className="flex items-start gap-1.5 font-mono text-xs text-fg-subtle">
          <Clock3 className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>
            Times are in your time zone. The station keeps {zoneName(p.tz)}, where it is {timeText(p.t, { timeZone: p.tz })}.
          </span>
        </p>
      )}
    </div>
  );
}

/** Today's time blocks on the chosen channel, with the one on air marked. Nothing for a channel without blocks. */
export function BlockSchedule() {
  const p = useRadioPlayer();
  const c = p.channel;
  if (!c || !c.blocks.length) return null;
  const day = blocksForDay(c.blocks, p.t, p.tz);
  if (!day.length) return null;
  return (
    <section aria-labelledby="schedule-h" className="mt-12">
      <p className="label">Schedule</p>
      <h2 id="schedule-h" className="mt-1 text-2xl font-[750]">
        Today on {c.name}
      </h2>
      <span className="tape-rule" aria-hidden />
      <ol className="mt-4 divide-y divide-ink-600 border-y border-ink-600">
        {day.map((b) => {
          const on = p.block?.id === b.id && b.starts_ms <= p.t && p.t < b.ends_ms;
          const past = b.ends_ms <= p.t;
          return (
            <li
              key={b.id}
              aria-current={on ? "time" : undefined}
              className={cx("radio-block-row grid grid-cols-[7.5rem_minmax(0,1fr)] items-baseline gap-x-4 gap-y-0.5 py-3 sm:grid-cols-[10rem_minmax(0,1fr)_auto]", on && "is-on", past && "text-fg-subtle")}
            >
              <span className={cx("font-mono text-sm tabular-nums", on ? "text-accent-text" : past ? "text-fg-subtle" : "text-fg-muted")}>{rangeText(b)}</span>
              <span className="min-w-0">
                <span className={cx("font-semibold", on ? "text-fg" : past ? "text-fg-subtle" : "text-fg-soft")}>{b.name}</span>
                {b.tagline && <span className={cx("block text-sm", past ? "text-fg-subtle" : "text-fg-muted")}>{b.tagline}</span>}
              </span>
              {on && <span className="tape col-start-2 justify-self-start sm:col-start-3 sm:self-center">On now</span>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
