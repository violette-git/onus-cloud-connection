/**
 * What the Discord player shows, worked out from the player's state with the site's own radio logic
 * (itemAt and offsetSeconds for the shared clock, currentBlock for the show, streamShowing for the
 * live stream, heroStatus for the status words), and turned into HTML strings by pure functions.
 * No DOM here: scripts/activity-test.mjs renders the mock data to a string and checks it.
 */
import { FLAGSHIP_CHANNEL, STATION_NAME, STATION_TZ, currentBlock, resolveChannelId, untilText, type RadioLineup } from "../../src/lib/features/radioChannels";
import { clockText, itemAt, offsetSeconds, type RadioItem, type RadioSync } from "../../src/lib/features/radioClock";
import { streamShowing, type StreamNow } from "../../src/lib/features/streamNow";
import { heroStatus } from "../../src/components/radio-player/heroStatus";
import { streamFallbackTitle } from "../../src/components/radio-player/radioNow";
import { safeCoverUrl } from "../../src/lib/cover";
import { MARK_A, MARK_B, MARK_H, MARK_W } from "../../src/lib/mark";
import { SITE } from "./config";

export interface PlayerState {
  lineup: RadioLineup | null;
  /** True once radio_lineup has answered (or failed). */
  lineupSettled: boolean;
  /** The wanted channel (saved choice); checked against the lineup. */
  wanted: string | null;
  sync: RadioSync | null;
  syncFailed: boolean;
  stream: StreamNow | null;
  /** The live channel is playing the Tape Deck stream right now. */
  useStream: boolean;
  /** Program time of what the stream player is playing (ms), or null. */
  streamPdt: number | null;
  tunedIn: boolean;
  /** The browser stopped the sound before it started. */
  blocked: boolean;
  /** The clock item whose song file failed to load. */
  failedId: number | null;
  volume: number;
  muted: boolean;
  inDiscord: boolean;
  mock: boolean;
}

export const initialState = (over: Partial<PlayerState> = {}): PlayerState => ({
  lineup: null,
  lineupSettled: false,
  wanted: null,
  sync: null,
  syncFailed: false,
  stream: null,
  useStream: false,
  streamPdt: null,
  tunedIn: false,
  blocked: false,
  failedId: null,
  volume: 80,
  muted: false,
  inDiscord: false,
  mock: false,
  ...over,
});

export interface StationView {
  id: string;
  name: string;
  tagline: string | null;
  live: boolean;
  selected: boolean;
}

export interface ViewModel {
  stations: StationView[];
  channelId: string;
  stationName: string;
  status: string;
  offAir: boolean;
  /** "Late Night, until 6 AM" */
  show: string | null;
  title: string;
  /** "@handle" or a free-text credit, or null. */
  artist: string | null;
  songId: string | null;
  /** Ready to put in an img src (proxied inside Discord), or null for the plate. */
  cover: string | null;
  /** Seconds into the song, and its length; null when there is no song to measure (host break, live mic). */
  elapsed: number | null;
  duration: number | null;
  /** 0 to 1, display only. */
  progress: number | null;
  upNext: { title: string; artist: string | null } | null;
  openUrl: string;
  tuneLabel: string;
  tag: string | null;
  note: string | null;
}

/** The channel to play: the saved choice when the lineup has it, else the flagship (as on the site). */
export function pickChannel(state: Pick<PlayerState, "lineup" | "wanted">): string {
  const chans = state.lineup?.channels ?? [];
  return chans.length ? resolveChannelId(state.wanted, chans) : FLAGSHIP_CHANNEL;
}

/** Is this channel the one the Tape Deck streams? Without a lineup the one station is the flagship, which is live. */
export function isLiveChannel(state: Pick<PlayerState, "lineup" | "wanted">): boolean {
  const chans = state.lineup?.channels ?? [];
  if (!chans.length) return true;
  const id = pickChannel(state);
  return chans.find((c) => c.id === id)?.live === true;
}

/** The station list, in the lineup's order. A new channel on the server shows up here with no new release. */
export function stationList(state: Pick<PlayerState, "lineup" | "wanted">): StationView[] {
  const chans = state.lineup?.channels ?? [];
  const id = pickChannel(state);
  if (!chans.length) return [{ id: FLAGSHIP_CHANNEL, name: STATION_NAME, tagline: null, live: true, selected: true }];
  return chans.map((c) => ({ id: c.id, name: c.name, tagline: c.tagline, live: c.live, selected: c.id === id }));
}

/** The song a clock item is about: the song on air, or the one a host break introduces (same rule as the site). */
export function clockSong(items: RadioItem[], t: number): { cur: RadioItem | null; song: RadioItem | null; index: number; started: boolean } {
  const at = itemAt(items, t);
  if (!at) return { cur: null, song: null, index: -1, started: false };
  const cur = at.item;
  const song = cur.kind === "song" ? cur : (items.slice(at.index + 1).find((x) => x.kind === "song" && x.track.id === cur.track.id) ?? null);
  return { cur, song, index: at.index, started: at.started };
}

const handleText = (h: string | null | undefined) => (h ? `@${h}` : null);

export function buildView(state: PlayerState, t: number, proxy: (url: string) => string | null): ViewModel {
  const stations = stationList(state);
  const channelId = pickChannel(state);
  const channel = state.lineup?.channels.find((c) => c.id === channelId) ?? null;
  const tz = state.lineup?.tz ?? STATION_TZ;
  const stationName = channel?.name ?? state.sync?.now.channel?.name ?? STATION_NAME;
  const items = state.sync?.now.items ?? [];
  const { cur, song, index, started } = clockSong(items, t);

  let title: string;
  let artist: string | null = null;
  let songId: string | null = null;
  let cover: string | null = null;
  let elapsed: number | null = null;
  let duration: number | null = null;
  let upNext: ViewModel["upNext"] = null;

  if (state.useStream && state.stream) {
    const showing = streamShowing(state.stream, state.streamPdt);
    title = showing.title ?? streamFallbackTitle(showing.kind);
    artist = handleText(showing.handle) ?? showing.artist;
    songId = showing.song_id;
    const s = state.stream;
    // The deck's own start and end are for the newest item; use them only when that is what is heard.
    if (showing.kind === "song" && s.starts_ms && s.ends_ms && s.ends_ms > s.starts_ms && showing.title === s.title) {
      const heard = state.streamPdt ?? t;
      elapsed = Math.max(0, (heard - s.starts_ms) / 1000);
      duration = (s.ends_ms - s.starts_ms) / 1000;
    }
  } else if (song) {
    title = song.track.title;
    artist = handleText(song.track.handle);
    songId = song.track.song_id ?? null;
    const c = safeCoverUrl(song.track.cover_url ?? null);
    cover = c ? proxy(c) : null;
    duration = song.track.duration_ms > 0 ? song.track.duration_ms / 1000 : (song.ends_ms - song.starts_ms) / 1000;
    elapsed = cur?.kind === "song" && started ? Math.min(duration, offsetSeconds(song, t)) : 0;
    const after = items.slice(Math.max(0, index) + 1).find((x) => x.kind === "song" && x.id !== song.id);
    if (after) upNext = { title: after.track.title, artist: handleText(after.track.handle) };
  } else {
    title = stationName;
  }

  const status = !state.lineupSettled || (!state.sync && !state.useStream && !state.syncFailed)
    ? "Tuning"
    : heroStatus({
        useStream: state.useStream,
        clockAnswered: Boolean(state.sync),
        clockOnAir: Boolean(state.sync?.now.on_air && cur),
        hostBreak: !state.useStream && cur?.kind === "host",
      });
  const offAir = status === "Off air";
  if (offAir) title = `${stationName} is quiet right now`;

  const deckBlock = state.useStream ? (state.stream?.block ?? null) : null;
  const block = deckBlock ? { name: deckBlock.name, ends_ms: deckBlock.ends_ms ?? 0 } : currentBlock(channel, t, tz, state.sync?.now.block ?? null);
  const show = block && block.name !== stationName ? (block.ends_ms > t ? untilText(block) : block.name) : null;

  const progress = elapsed != null && duration ? Math.max(0, Math.min(1, elapsed / duration)) : null;
  const openUrl = songId ? `${SITE}/songs/${encodeURIComponent(songId)}` : `${SITE}/radio?ch=${encodeURIComponent(channelId)}`;
  const tag = state.mock ? "Sample data" : state.inDiscord ? null : "Preview outside Discord";
  let note: string | null = null;
  if (state.blocked) note = "The sound was stopped before it started. Tap Tune in again.";
  else if (state.syncFailed && !state.useStream) note = "ONUS did not answer just now. Trying again.";
  else if (state.tunedIn && cur?.kind === "host" && !state.useStream) note = "The host is on. The next song starts in a moment.";
  else if (state.tunedIn && state.failedId != null && cur?.id === state.failedId) note = "This song would not load. The next one plays on time.";

  return {
    stations,
    channelId,
    stationName,
    status,
    offAir,
    show,
    title,
    artist,
    songId,
    cover,
    elapsed,
    duration,
    progress,
    upNext,
    openUrl,
    tuneLabel: state.tunedIn ? "Pause" : "Tune in",
    tag,
    note,
  };
}

/* ------------------------------------------------------------------ HTML */

export function esc(s: unknown): string {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function markSvg(cls = "mark"): string {
  return `<svg class="${esc(cls)}" viewBox="0 0 ${MARK_W} ${MARK_H}" aria-hidden="true" focusable="false"><path d="${MARK_A}"/><path d="${MARK_B}"/></svg>`;
}

const PLATE_INKS = ["#D7FF3F", "#FF5AA8", "#7CC8FF", "#FF8A3D", "#C9A7FF"];
/** A steady ink for a station, so each one's plate looks its own. */
export function plateInk(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return PLATE_INKS[h % PLATE_INKS.length]!;
}

export function renderStations(vm: ViewModel): string {
  return vm.stations
    .map(
      (s) =>
        `<button type="button" class="station${s.selected ? " on" : ""}" data-station="${esc(s.id)}" aria-pressed="${s.selected}"${s.tagline ? ` title="${esc(s.tagline)}"` : ""}>${s.live ? '<span class="live-dot" aria-hidden="true"></span>' : ""}${esc(s.name)}</button>`,
    )
    .join("");
}

export function renderNow(vm: ViewModel): string {
  const art = vm.cover
    ? `<img class="cover-img" src="${esc(vm.cover)}" alt="" referrerpolicy="no-referrer" decoding="async">`
    : `<div class="plate" style="--ink:${plateInk(vm.channelId)}">${markSvg("plate-mark")}</div>`;
  const status = `<p class="status"><span class="dot${vm.offAir ? " off" : ""}" aria-hidden="true"></span><span class="status-word">${esc(vm.status)}</span><span class="status-where">/ ${esc(vm.stationName)}</span></p>`;
  const artist = vm.artist ? `<p class="artist">by <span>${esc(vm.artist)}</span></p>` : `<p class="artist muted">Songs sent in by the people who made them.</p>`;
  const show = vm.show ? `<p class="show">${esc(vm.show)}</p>` : "";
  return `<div class="cover">${art}</div><div class="meta">${status}<h1 class="title">${esc(vm.title)}</h1>${artist}${show}</div>`;
}

export function renderUpNext(vm: ViewModel): string {
  if (!vm.upNext) return "";
  return `<span class="label">Up next</span><span class="next-title">${esc(vm.upNext.title)}</span>${vm.upNext.artist ? `<span class="next-by">${esc(vm.upNext.artist)}</span>` : ""}`;
}

/** The display-only progress bar: width and the two time labels. */
export function progressParts(vm: ViewModel): { width: string; elapsed: string; duration: string } {
  if (vm.progress == null || vm.elapsed == null || vm.duration == null) return { width: "100%", elapsed: vm.offAir ? "" : "Live", duration: "" };
  return { width: `${(vm.progress * 100).toFixed(2)}%`, elapsed: clockText(vm.elapsed), duration: clockText(vm.duration) };
}

export function renderProgress(vm: ViewModel): string {
  const p = progressParts(vm);
  return `<div class="bar${vm.progress == null ? " live" : ""}"><i id="bar-fill" style="width:${p.width}"></i></div><div class="times"><span id="elapsed">${esc(p.elapsed)}</span><span id="duration">${esc(p.duration)}</span></div>`;
}

const speakerSvg = (muted: boolean) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>${muted ? '<path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>' : '<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>'}</svg>`;
export const muteIcon = speakerSvg;

/** The whole page body for a view: the first paint, and what the test renders. */
export function renderApp(vm: ViewModel, state: Pick<PlayerState, "volume" | "muted">): string {
  return [
    `<div class="app">`,
    `<header class="top">${markSvg("logo")}<span class="word">ONUS <b>RADIO</b></span>${vm.tag ? `<span id="tag" class="tag">${esc(vm.tag)}</span>` : `<span id="tag" class="tag" hidden></span>`}</header>`,
    `<nav id="stations" class="stations" aria-label="Stations">${renderStations(vm)}</nav>`,
    `<main class="stage">`,
    `<section id="now" class="now" aria-live="polite">${renderNow(vm)}</section>`,
    `<div class="side">`,
    `<div id="progress" class="progress" aria-hidden="true">${renderProgress(vm)}</div>`,
    `<div class="controls">`,
    `<button id="tune" type="button" class="tune">${esc(vm.tuneLabel)}</button>`,
    `<button id="mute" type="button" class="mute" aria-pressed="${state.muted}" aria-label="${state.muted ? "Unmute" : "Mute"}">${speakerSvg(state.muted)}</button>`,
    `<input id="volume" class="volume" type="range" min="0" max="100" step="1" value="${Math.round(state.volume)}" aria-label="Volume">`,
    `</div>`,
    `<p id="note" class="note" role="status">${esc(vm.note ?? "")}</p>`,
    `<p id="upnext" class="upnext">${renderUpNext(vm)}</p>`,
    `<a id="open" class="open" href="${esc(vm.openUrl)}" target="_blank" rel="noopener noreferrer">Open on ONUS</a>`,
    `<p class="rules">Live radio: everyone hears the same second. No skipping.</p>`,
    `</div>`,
    `</main>`,
    `</div>`,
  ].join("");
}
