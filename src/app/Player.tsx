/**
 * The player: one screen with two faces. Radio is live, so it has a station dial and no skipping or
 * scrubbing. Songs have a queue, a seek bar and skip buttons.
 */
import { shoutLine } from "../lib/features/new/shout";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQueries } from "@tanstack/react-query";
import { Ellipsis, Heart, ListMusic, ListPlus, MessageCircle, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward } from "lucide-react";
import { useLevels, type Sound } from "../lib/levels/levels";
import { Signal } from "../components/Signal";
import { SongCoverPlate } from "../components/CoverPlate";
import { MadeTags } from "../components/MadeTags";
import { MomentPeek, MomentTicks, useMomentMarks } from "../components/MomentMarks";
import { formatCount } from "../components/Social";
import { ExplicitBadge } from "../components/SongFile";
import { useRadioPlayer, type RadioPlayer } from "../components/radio-player/RadioPlayerProvider";
import { clockText, fetchChannelNow, itemAt, offsetSeconds, radioKeys } from "../lib/features/radio";
import type { RadioChannel } from "../lib/features/radioChannels";
import { plateSpec } from "../lib/plate";
import { useRadioPlace } from "../lib/radioPlace";
import type { QueueTrack } from "./queue";
import { Beside } from "./AppSheets";
import { useBeside, useSheet } from "./sheets";
import { useSongs, type Repeat as RepeatMode } from "./SongPlayer";
import { useVote } from "./useVote";

/** The bright ink a song's cover is printed in. The player, the small player and song pages wear it. */
export const inkOf = (id: string | null | undefined): string => (id ? plateSpec(id).ink : "#F3EEE2");
export const inkVar = (id: string | null | undefined): CSSProperties => ({ "--ink": inkOf(id) }) as CSSProperties;

export const dialName = (c: Pick<RadioChannel, "id" | "name">): string => c.name.replace(/^ONUS\s+(?!Radio$)/i, "").replace(/^ONUS Radio$/i, "ONUS");
export const hourText = (ms: number): string => new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: new Date(ms).getMinutes() ? "2-digit" : undefined });

export interface RadioFace {
  songId: string | null;
  title: string;
  handle: string | null;
  credit: string | null;
  explicit: boolean;
  cover: string | null;
  /** What the station is doing, in a word or a short line. */
  state: string;
  live: boolean;
  offAir: boolean;
  loading: boolean;
  /** Seconds, when the shared clock knows them (the live stream does not). */
  at: number | null;
  length: number | null;
}

/** What the radio player shows, from the stream or the shared clock. */
export function radioFace(p: RadioPlayer): RadioFace {
  const loading = !p.useStream && !p.sync && (p.nowQuery.isPending || p.lineupQuery.isPending) && !p.nowQuery.isError;
  const offAir = !p.useStream && !loading && !(p.sync?.now.on_air && p.cur);
  const host = !p.useStream && p.cur?.kind === "host";
  const failed = !p.useStream && p.failedId !== null && p.failedId === p.cur?.id;
  const block = p.block ? `${p.block.name}, until ${hourText(p.block.ends_ms)}` : (p.channel?.tagline ?? "On all day and all night");
  const base = {
    loading,
    offAir,
    live: p.tunedIn && !offAir,
    cover: p.cover,
    state: p.blocked ? "Press play once more to start the sound" : failed ? "This song did not load. The next one will." : host ? (p.cur?.shout?.kind === "call" ? shoutLine(p.cur.shout) : `${p.cur?.host?.name ?? "The host"} is on the mic, then this song`) : !p.useStream && p.song?.shout ? shoutLine(p.song.shout) : block,
  };
  if (p.useStream)
    return {
      ...base,
      songId: p.showing?.song_id ?? null,
      title: p.info.title ?? "The ONUS stream",
      handle: p.showing?.handle ?? null,
      credit: p.showing?.handle ? null : (p.showing?.artist ?? null),
      explicit: false,
      at: null,
      length: null,
    };
  const s = p.song;
  if (!s) return { ...base, songId: null, title: p.channelName, handle: null, credit: null, explicit: false, at: null, length: null };
  const length = s.track.duration_ms / 1000;
  return {
    ...base,
    songId: s.track.song_id ?? null,
    title: s.track.title,
    handle: s.track.handle ?? null,
    credit: null,
    explicit: s.track.explicit === true,
    at: host ? 0 : Math.min(length, offsetSeconds(s, p.t)),
    length,
  };
}

/* ------------------------------------------------------------------ small parts */

export function Key({ icon, label, onClick, pressed, tone, disabled, name }: { icon: ReactNode; label: ReactNode; onClick: () => void; pressed?: boolean; tone?: "acid"; disabled?: boolean; name?: string }) {
  return (
    <button type="button" className="oa-key" data-tone={tone} aria-pressed={pressed} aria-label={name} onClick={onClick} disabled={disabled}>
      {icon}
      {label ? <span>{label}</span> : null}
    </button>
  );
}

const size = (title: string) => (title.length > 34 ? "long" : title.length > 15 ? "mid" : undefined);

function Name({ id, title, handle, credit, explicit, known }: { id: string | null; title: string; handle: string | null; credit?: string | null; explicit?: boolean; known?: object }) {
  return (
    <>
      <p className="oa-name" data-size={size(title)}>
        {id ? <Link to={`/songs/${id}`}>{title}</Link> : title}
      </p>
      <div className="oa-by">
        {handle ? <Link to={`/u/${handle}`}>@{handle}</Link> : credit ? <span>{credit}</span> : null}
        {explicit ? <ExplicitBadge /> : null}
        {id ? <MadeTags id={id} song={known} /> : null}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ the station dial */

/** Stations next to the chosen one, so their covers are there before the swipe ends. */
function useNeighbors(channels: RadioChannel[], index: number, t: number): Map<string, { id: string; title: string; cover: string | null }> {
  const near = channels.filter((_, i) => Math.abs(i - index) === 1);
  const qs = useQueries({
    queries: near.map((c) => ({ queryKey: radioKeys.channelNow(c.id), queryFn: () => fetchChannelNow(c.id), staleTime: 60_000, refetchInterval: 90_000, retry: 0 })),
  });
  const out = new Map<string, { id: string; title: string; cover: string | null }>();
  near.forEach((c, i) => {
    const hit = itemAt(qs[i]?.data?.now.items ?? [], t);
    const id = hit?.item.track.song_id;
    if (hit && id) out.set(c.id, { id, title: hit.item.track.title, cover: hit.item.track.cover_url ?? null });
  });
  return out;
}

const STEP = 116;

const Art = memo(function Art({ id, title, cover }: { id: string; title: string; cover: string | null }) {
  return <SongCoverPlate song={{ id, cover_url: cover }} title={title} tags={false} cut="lg" />;
});

/** The dial and the wall of covers under it. Swipe the cover, or tap a name, to change station. */
function Dial({ channels, channelId, onPick, art, note, peek }: { note?: ReactNode; peek?: ReactNode; channels: RadioChannel[]; channelId: string; onPick: (id: string) => void; art: Map<string, { id: string; title: string; cover: string | null }> }) {
  const index = Math.max(0, channels.findIndex((c) => c.id === channelId));
  const reel = useRef<HTMLDivElement>(null);
  const scale = useRef<HTMLDivElement>(null);
  const indexRef = useRef(index);
  indexRef.current = index;
  const timer = useRef(0);
  const touching = useRef(false);

  const turn = useCallback(() => {
    const r = reel.current;
    if (r && scale.current && r.clientWidth) scale.current.style.transform = `translateX(${(-r.scrollLeft / r.clientWidth) * STEP}px)`;
  }, []);
  const settle = useCallback(() => {
    const r = reel.current;
    if (!r || !r.clientWidth || touching.current) return;
    const n = Math.max(0, Math.min(channels.length - 1, Math.round(r.scrollLeft / r.clientWidth)));
    if (n !== indexRef.current) onPick(channels[n]!.id);
  }, [channels, onPick]);

  // Follow a station picked anywhere else (the car, the lock screen, a link).
  useEffect(() => {
    const r = reel.current;
    if (!r) return;
    const put = () => {
      if (Math.round(r.scrollLeft / Math.max(1, r.clientWidth)) !== index) r.scrollLeft = index * r.clientWidth;
      turn();
    };
    put();
    const f = requestAnimationFrame(put);
    return () => cancelAnimationFrame(f);
  }, [index, channels.length, turn]);
  // Folding, turning or a crease changes how wide a cover is: stay on the same station. This watches the
  // covers themselves, because the space can change while the window does not.
  useEffect(() => {
    const r = reel.current;
    if (!r) return;
    let width = r.clientWidth;
    const watch = new ResizeObserver(() => {
      if (r.clientWidth === width) return;
      width = r.clientWidth;
      window.clearTimeout(timer.current);
      r.scrollLeft = indexRef.current * width;
      turn();
    });
    watch.observe(r);
    return () => {
      watch.disconnect();
      window.clearTimeout(timer.current);
    };
  }, [turn]);

  const go = (n: number) => {
    const r = reel.current;
    if (!r) return;
    const still = document.documentElement.dataset.motion === "reduce" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still || Math.abs(n - index) > 1) {
      r.scrollLeft = n * r.clientWidth;
      onPick(channels[n]!.id);
    } else r.scrollTo({ left: n * r.clientWidth, behavior: "smooth" });
  };

  return (
    <>
      <div className="oa-field oa-dial" role="group" aria-label="Stations" data-tour="channels">
        <div className="oa-scale" ref={scale} style={{ transform: `translateX(${-index * STEP}px)` }}>
          {channels.map((c, i) => (
            <button key={c.id} type="button" aria-pressed={i === index} style={{ left: i * STEP }} onClick={() => go(i)}>
              {dialName(c)}
            </button>
          ))}
        </div>
      </div>
      <div className="oa-wall">
        <div
          className="oa-reel"
          ref={reel}
          onTouchStart={() => (touching.current = true)}
          onTouchEnd={() => {
            touching.current = false;
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(settle, 180);
          }}
          onTouchCancel={() => (touching.current = false)}
          onScroll={() => {
            turn();
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(settle, 130);
          }}
        >
          {channels.map((c) => {
            const a = art.get(c.id);
            return (
              <div key={c.id} className="oa-panel" style={inkVar(a?.id ?? null)}>
                {a ? <Art id={a.id} title={a.title} cover={a.cover} /> : <p className="oa-big">{dialName(c)}</p>}
              </div>
            );
          })}
        </div>
        {note}
        {peek}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ the two faces */

/** note: a label printed on the cover, over its lower edge. */
export function RadioFaceView({ head, note }: { head: ReactNode; note?: ReactNode }) {
  const p = useRadioPlayer();
  const sheet = useSheet();
  const f = radioFace(p);
  const vote = useVote(f.songId);
  const beside = useBeside("next", f.songId);
  // Comments that point at a second of the song: marks on the bar, and their words on the cover as it passes them.
  const marks = useMomentMarks(f.songId ?? "", f.songId !== null && f.length !== null && vote.comments > 0, `${p.song?.id}:${vote.comments}`);
  const here = useRadioPlace()(f.songId);
  // Load and tick the station while this face is on screen.
  const { watch } = p;
  useEffect(() => watch(), [watch]);

  const channels = useMemo<RadioChannel[]>(
    () =>
      p.channels.length
        ? p.channels
        : [{ id: p.channelId, name: p.channelName, tagline: null, genres: [], live: true, sort: 0, track_count: 0, blocks: [], block_now: null, block_next: null }],
    [p.channels, p.channelId, p.channelName],
  );
  const index = Math.max(0, channels.findIndex((c) => c.id === p.channelId));
  const art = useNeighbors(channels, index, p.t);
  if (f.songId) art.set(p.channelId, { id: f.songId, title: f.title, cover: f.cover });
  const pickRef = useRef(p.selectChannel);
  pickRef.current = p.selectChannel;
  const pick = useCallback((id: string) => pickRef.current(id), []);

  return (
    <div className="oa-now" style={inkVar(f.songId)} data-live={f.live || undefined}>
      <div className="oa-field oa-head">{head}</div>
      <Dial channels={channels} channelId={p.channelId} onPick={pick} art={art} note={note} peek={<MomentPeek marks={marks} at={here?.at ?? 0} playing={here?.heard === true} className="oa-moment" />} />
      <div className="oa-info">
        <p className="oa-status">
          {f.offAir ? <span className="oa-live" data-off>Off air</span> : <span className="oa-live">Live</span>}
          <span className="truncate">{f.loading ? "Tuning in" : f.offAir ? "Turn the dial for a station that is on" : f.state}</span>
        </p>
        <Name id={f.songId} title={f.loading ? dialName({ id: p.channelId, name: p.channelName }) : f.title} handle={f.handle} credit={f.credit} explicit={f.explicit} />
        <div className="oa-run" aria-hidden={f.length === null}>
          {f.length !== null && f.at !== null ? (
            <>
              <span>{clockText(f.at)}</span>
              <span className="oa-mid">
                {p.measured !== false && <Signal get={p.sound} ink={{ played: inkOf(f.songId) }} />}
                <span className="oa-rail">
                  <span style={{ width: `${f.length ? (f.at / f.length) * 100 : 0}%` }} />
                  <MomentTicks marks={marks} length={f.length} className="oa-airticks" />
                </span>
              </span>
              <span>{clockText(f.length)}</span>
            </>
          ) : p.useStream && p.measured ? (
            <span className="oa-mid oa-whole">
              <Signal get={p.sound} line={5} ink={{ played: inkOf(f.songId) }} />
            </span>
          ) : null}
        </div>
      </div>
      <div className="oa-controls oa-keys">
        <Key icon={<Heart aria-hidden />} label={vote.likes ? formatCount(vote.likes) : "Like"} name={`${vote.liked ? "Liked" : "Like"}, ${vote.likes} ${vote.likes === 1 ? "like" : "likes"}`} pressed={vote.liked} onClick={() => void vote.press(1)} disabled={!f.songId} />
        <Key icon={<MessageCircle aria-hidden />} label={vote.comments ? formatCount(vote.comments) : "Talk"} name={`Comments on this song, ${vote.comments}`} onClick={() => beside.show("talk")} disabled={!f.songId} {...beside.key("talk")} />
        <button type="button" className="oa-go" data-tour="play" onClick={p.tunedIn ? p.pause : p.resume} aria-label={p.tunedIn ? "Pause the radio" : "Tune in"} disabled={f.offAir && !p.tunedIn}>
          {p.tunedIn ? <Pause aria-hidden /> : <Play aria-hidden />}
        </button>
        <Key icon={<ListMusic aria-hidden />} label="Up next" onClick={() => beside.show("list")} {...beside.key("list")} />
        <Key icon={<Ellipsis aria-hidden />} label="More" onClick={() => sheet.show("more", f.songId ?? undefined)} />
      </div>
      <p className="sr-only" aria-live="polite">
        {p.tunedIn && f.songId ? `Now playing on ${p.channelName}: ${f.title}${f.handle ? ` by @${f.handle}` : ""}` : ""}
      </p>
      {beside.on && <Beside beside={beside} />}
    </div>
  );
}

const nextRepeat: Record<RepeatMode, RepeatMode> = { off: "all", all: "one", one: "off" };
const repeatWords: Record<RepeatMode, string> = { off: "Repeat is off", all: "Repeating the queue", one: "Repeating this song" };

export function SongFaceView({ head, song }: { head: ReactNode; song: QueueTrack }) {
  const s = useSongs();
  const sheet = useSheet();
  const vote = useVote(song.id);
  const beside = useBeside("queue", song.id);
  // While the listener drags the bar it follows the finger, and the song jumps when they let go.
  const [drag, setDrag] = useState<number | null>(null);
  const at = drag ?? Math.min(s.position, s.duration || s.position);
  const max = Math.max(1, Math.floor(s.duration));
  // The player says where it is one to four times a second. A player that goes quiet for longer is loading.
  const levels = useLevels(song.id);
  const marks = useMomentMarks(song.id, vote.comments > 0);
  const place = useRef({ position: s.position, at: 0 });
  if (place.current.position !== s.position || !s.playing) place.current = { position: s.position, at: performance.now() };
  const sound = (): Sound | null => {
    if (!levels) return null;
    const since = s.playing ? (performance.now() - place.current.at) / 1000 : 0;
    const t = drag ?? place.current.position + Math.min(since, 1.6);
    return { levels, t, p: t / (s.duration || levels.seconds), on: s.playing && since < 1.6 };
  };
  const RepeatIcon = s.repeat === "one" ? Repeat1 : Repeat;
  return (
    <div className="oa-now" style={inkVar(song.id)} data-live={s.playing || undefined}>
      <div className="oa-field oa-head">{head}</div>
      <p className="oa-field oa-from">
        <span className="truncate">From {s.queue.from || "your queue"}</span>
        {!s.borrowed && (
          <span className="shrink-0">
            {s.queue.index + 1} of {s.queue.list.length}
          </span>
        )}
      </p>
      <div className="oa-wall">
        <div className="oa-panel">
          <Art id={song.id} title={song.title} cover={song.cover_url} />
        </div>
        <MomentPeek marks={marks} at={at} playing={s.playing && drag === null} className="oa-moment" />
      </div>
      <div className="oa-info">
        <Name id={song.id} title={song.title} handle={song.handle} explicit={song.explicit} known={song.made_with || song.ai_level ? song : undefined} />
        <div className="oa-run">
          <span>{clockText(at)}</span>
          <span className="oa-mid">
            {levels !== null && <Signal get={sound} ink={{ played: inkOf(song.id) }} />}
            <input
              type="range"
              min={0}
              max={max}
              step={1}
              value={Math.floor(Math.min(at, max))}
              aria-label="Move through the song"
              aria-valuetext={`${clockText(at)} of ${clockText(max)}`}
              style={{ "--p": `${(Math.min(at, max) / max) * 100}%` } as CSSProperties}
              onChange={(e) => setDrag(Number(e.target.value))}
              onPointerUp={() => {
                if (drag !== null) s.seek(drag);
                setDrag(null);
              }}
              onKeyUp={() => {
                if (drag !== null) s.seek(drag);
                setDrag(null);
              }}
              onBlur={() => setDrag(null)}
            />
            <MomentTicks marks={marks} length={s.duration} className="oa-ticks" />
          </span>
          <span>{clockText(s.duration)}</span>
        </div>
      </div>
      <div className="oa-controls">
        <div className="oa-keys oa-slim">
          <Key tone="acid" icon={<Shuffle aria-hidden />} label="" name="Shuffle" pressed={s.shuffled} onClick={() => s.setShuffled(!s.shuffled)} disabled={s.borrowed} />
          <Key icon={<SkipBack aria-hidden />} label="" name="Previous song" onClick={s.previous} />
          <button type="button" className="oa-go" onClick={s.toggle} aria-label={s.playing ? "Pause" : "Play"}>
            {s.playing ? <Pause aria-hidden /> : <Play aria-hidden />}
          </button>
          <Key icon={<SkipForward aria-hidden />} label="" name="Next song" onClick={s.next} />
          <Key tone="acid" icon={<RepeatIcon aria-hidden />} label="" name={repeatWords[s.repeat]} pressed={s.repeat !== "off"} onClick={() => s.setRepeat(nextRepeat[s.repeat])} />
        </div>
        <div className="oa-acts">
          <Key icon={<Heart aria-hidden />} label={vote.likes ? formatCount(vote.likes) : "Like"} name={`${vote.liked ? "Liked" : "Like"}, ${vote.likes} ${vote.likes === 1 ? "like" : "likes"}`} pressed={vote.liked} onClick={() => void vote.press(1)} />
          <Key icon={<MessageCircle aria-hidden />} label={vote.comments ? formatCount(vote.comments) : "Talk"} name={`Comments on this song, ${vote.comments}`} onClick={() => beside.show("talk")} {...beside.key("talk")} />
          <Key icon={<ListMusic aria-hidden />} label="Queue" onClick={() => beside.show("list")} {...beside.key("list")} />
          <Key icon={<ListPlus aria-hidden />} label="Playlist" name="Add to a playlist" onClick={() => sheet.show("addto", song.id)} />
          <Key icon={<Ellipsis aria-hidden />} label="More" onClick={() => sheet.show("more", song.id)} />
        </div>
      </div>
      {beside.on && <Beside beside={beside} />}
    </div>
  );
}
