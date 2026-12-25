/**
 * ONUS Radio inside Discord (a Discord Activity): one page, one <audio>, the same shared clock as
 * onus.social/radio. Everyone in the Activity hears the same second as the site.
 *
 * - The station list comes from radio_lineup() at runtime, so a new channel (like ONUS Rush) shows up
 *   here as soon as it is on the server.
 * - Clock channels play the song on air, sought to the live second (offset = now + skew - start), and
 *   re-sync at every song, when the plan runs short, every minute and when the Activity comes back.
 * - The live channel plays the Tape Deck's HLS stream while its /now says fresh, else its clock.
 * - Radio rules as on the site and the app: no skipping, no scrubbing, no seeking (SeekGuard puts any
 *   outside seek back). Volume and mute only.
 * - Nothing plays until a tap on Tune in (autoplay rules).
 */
import Hls from "hls.js/light";
import { FLAGSHIP_CHANNEL, normalizeChannelId } from "../../src/lib/features/radioChannels";
import { audioUrl, offsetSeconds, playKey, type RadioItem } from "../../src/lib/features/radioClock";
import { HLS_LIVE_CONFIG, STREAM_POLL_MS, streamAllowed } from "../../src/lib/features/streamNow";
import { realBackend, type Backend } from "./backend";
import { DISCORD_CLIENT_ID, SITE, STREAM_BASE } from "./config";
import { DiscordBridge, readLaunchParams } from "./discord";
import { mockBackend } from "./mock";
import { toProxied } from "./proxy";
import { SeekGuard } from "./seekGuard";
import { buildView, clockSong, initialState, isLiveChannel, muteIcon, pickChannel, progressParts, renderApp, renderNow, renderStations, renderUpNext, type PlayerState } from "./view";

/** Re-seek when the player drifts this far from the live moment (seconds), as on the site. */
const DRIFT_S = 2.5;
/** After the stream fails, stay on the shared clock this long before trying it again (ms), as on the site. */
const STREAM_RETRY_MS = 60_000;
const TICK_MS = 500;
const LINEUP_EVERY_MS = 10 * 60_000;

const CHANNEL_KEY = "onus:radio:channel";
const VOLUME_KEY = "onus:radio:volume";
const MUTED_KEY = "onus:radio:muted";
const store = {
  get(k: string): string | null {
    try {
      return window.localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      window.localStorage.setItem(k, v);
    } catch {
      /* private mode: lasts until the Activity closes */
    }
  },
};
const savedVolume = () => {
  const v = Number(store.get(VOLUME_KEY));
  return store.get(VOLUME_KEY) !== null && Number.isFinite(v) && v >= 0 && v <= 100 ? v : 80;
};

const query = new URLSearchParams(window.location.search);
const params = readLaunchParams(window.location.search);
const inDiscord = params !== null;
const mock = query.get("mock") === "1";
const backend: Backend = mock ? mockBackend() : realBackend(inDiscord);
const proxy = (url: string) => toProxied(url, inDiscord);
const bridge = params ? new DiscordBridge(window, DISCORD_CLIENT_ID, params) : null;
document.documentElement.dataset.platform = params?.platform ?? "web";

const state: PlayerState = initialState({
  inDiscord,
  mock,
  wanted: normalizeChannelId(query.get("ch")) ?? normalizeChannelId(store.get(CHANNEL_KEY)),
  volume: savedVolume(),
  muted: store.get(MUTED_KEY) === "1",
});

const skew = () => state.sync?.skewMs ?? 0;
const now = () => Date.now() + skew();

/* ------------------------------------------------------------------ the page */

const root = document.getElementById("app")!;
root.innerHTML = renderApp(buildView(state, now(), proxy), state);
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const els = {
  stations: $<HTMLElement>("stations"),
  now: $<HTMLElement>("now"),
  fill: $<HTMLElement>("bar-fill"),
  bar: $<HTMLElement>("progress"),
  elapsed: $<HTMLElement>("elapsed"),
  duration: $<HTMLElement>("duration"),
  tune: $<HTMLButtonElement>("tune"),
  mute: $<HTMLButtonElement>("mute"),
  volume: $<HTMLInputElement>("volume"),
  note: $<HTMLElement>("note"),
  upnext: $<HTMLElement>("upnext"),
  open: $<HTMLAnchorElement>("open"),
};

/* ------------------------------------------------------------------ audio */

const audio = document.createElement("audio");
audio.preload = "auto";
audio.setAttribute("playsinline", "");
audio.hidden = true;
document.body.appendChild(audio);
let loadedFor: number | null = null;
let hls: Hls | null = null;
let streamOn = false;
let streamFailedAt: number | null = null;
let lastFrag: { programDateTime: number | null; start: number } | null = null;
/** The stream's /now did not answer the last time it was asked. */
let streamPollFailed = false;

/** The clock item whose file is loaded, if it is on air: where in it everyone is right now (seconds). */
const loadedItem = (): RadioItem | null => {
  if (loadedFor == null || streamOn) return null;
  return state.sync?.now.items.find((x) => x.id === loadedFor) ?? null;
};
const guard = new SeekGuard(audio, () => {
  const it = loadedItem();
  return it ? offsetSeconds(it, now()) : null;
});

const applyVolume = () => {
  audio.muted = state.muted;
  audio.volume = state.muted ? 0 : state.volume / 100;
};
applyVolume();

const trackUrl = (it: RadioItem) => proxy(`${SITE}${audioUrl(playKey(it.track))}`);

audio.addEventListener("error", () => {
  if (streamOn) return failStream();
  if (loadedFor != null) {
    state.failedId = loadedFor;
    render();
  }
});

function play() {
  audio.play().catch((err: unknown) => {
    if ((err as { name?: string })?.name === "NotAllowedError") {
      state.tunedIn = false;
      state.blocked = true;
      render();
    }
  });
}

/** Loads a song and seeks to the live moment. Safe to call inside the Tune in tap. */
function startSong(it: RadioItem) {
  if (mock) return;
  const live = () => offsetSeconds(it, now());
  if (loadedFor !== it.id) {
    const src = trackUrl(it);
    if (!src) {
      state.failedId = it.id;
      return;
    }
    loadedFor = it.id;
    audio.src = src;
    guard.sync(live());
    audio.addEventListener(
      "loadedmetadata",
      () => {
        if (loadedFor === it.id) guard.sync(Math.min(live(), Math.max(0, audio.duration - 0.25)));
      },
      { once: true },
    );
  } else if (audio.readyState >= 1 && Math.abs(audio.currentTime - live()) > DRIFT_S && live() < it.track.duration_ms / 1000 - 1) {
    guard.sync(live());
  }
  if (audio.paused) play();
}

/* ---------------- the live stream (HLS) ---------------- */

function startStream() {
  if (streamOn || mock) return;
  const src = proxy(`${STREAM_BASE}/hls/master.m3u8`);
  if (!src) return failStream();
  streamOn = true;
  loadedFor = null;
  lastFrag = null;
  if (Hls.isSupported()) {
    hls = new Hls({
      ...HLS_LIVE_CONFIG,
      // Every playlist and segment address goes through Discord's proxy too (also absolute ones).
      xhrSetup: (xhr: XMLHttpRequest, url: string) => {
        const p = toProxied(url, inDiscord);
        if (p && p !== url) xhr.open("GET", p, true);
      },
    });
    hls.on(Hls.Events.ERROR, (_e, data) => {
      if (data?.fatal) failStream();
    });
    hls.on(Hls.Events.FRAG_CHANGED, (_e, data) => {
      if (data?.frag) lastFrag = { programDateTime: data.frag.programDateTime ?? null, start: data.frag.start };
    });
    hls.loadSource(src);
    hls.attachMedia(audio);
  } else if (audio.canPlayType("application/vnd.apple.mpegurl")) {
    audio.src = src;
  } else {
    return failStream();
  }
  play();
}

function stopStream() {
  if (!streamOn) return;
  streamOn = false;
  hls?.destroy();
  hls = null;
  lastFrag = null;
  state.streamPdt = null;
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
}

function failStream() {
  stopStream();
  streamFailedAt = Date.now();
  state.useStream = false;
  render();
}

function streamProgramTime(): number | null {
  if (!streamOn) return null;
  if (lastFrag?.programDateTime != null) return Math.round(lastFrag.programDateTime + (audio.currentTime - lastFrag.start) * 1000);
  const d = hls?.playingDate;
  return d ? d.getTime() : null;
}

/* ------------------------------------------------------------------ what the speaker does */

function drive() {
  const items = state.sync?.now.items ?? [];
  const { cur, started } = clockSong(items, now());
  if (state.useStream) {
    if (state.tunedIn) startStream();
    else stopStream();
    return;
  }
  stopStream();
  // On the live channel, wait for the stream's first answer so the clock does not blip in first.
  const streamDeciding = isLiveChannel(state) && state.stream === null && !streamPollFailed;
  if (streamDeciding || !state.tunedIn || !cur || !started || cur.kind !== "song" || state.failedId === cur.id) {
    if (!audio.paused) audio.pause();
    return;
  }
  startSong(cur);
}

/* ------------------------------------------------------------------ data */

let syncToken = 0;
let syncTimer = 0;
let resyncing = false;
async function resync() {
  const channel = pickChannel(state);
  const token = ++syncToken;
  resyncing = true;
  try {
    const s = await backend.channelNow(channel);
    if (token !== syncToken) return;
    state.sync = s;
    state.syncFailed = false;
    // The server answers with the main station when a channel left the dial: read the lineup again.
    const answered = s.now.channel?.id ?? null;
    if (state.lineup?.channels.length && answered && answered !== channel) void loadLineup();
  } catch {
    if (token !== syncToken) return;
    state.syncFailed = true;
    window.clearTimeout(syncTimer);
    syncTimer = window.setTimeout(() => void resync(), 15_000);
  } finally {
    if (token === syncToken) resyncing = false;
  }
  render();
}

async function loadLineup() {
  const l = await backend.lineup();
  const before = pickChannel(state);
  state.lineup = l;
  state.lineupSettled = true;
  if (pickChannel(state) !== before || !state.sync) await resync();
  else render();
}

let streamTimer = 0;
async function pollStream() {
  window.clearTimeout(streamTimer);
  if (!isLiveChannel(state)) {
    state.stream = null;
    state.useStream = false;
    return;
  }
  try {
    state.stream = await backend.streamNow();
    streamPollFailed = false;
  } catch {
    state.stream = null;
    streamPollFailed = true;
  }
  const cooling = streamFailedAt !== null && Date.now() - streamFailedAt < STREAM_RETRY_MS;
  state.useStream = isLiveChannel(state) && streamAllowed(state.stream ?? undefined, streamPollFailed) && !cooling;
  render();
  streamTimer = window.setTimeout(() => void pollStream(), STREAM_POLL_MS);
}

/* ------------------------------------------------------------------ controls */

function tuneIn() {
  state.blocked = false;
  state.failedId = null;
  const { cur, started } = clockSong(state.sync?.now.items ?? [], now());
  if (state.useStream) {
    state.tunedIn = true;
    startStream();
  } else if (cur && started && cur.kind === "song") {
    state.tunedIn = true;
    loadedFor = null;
    startSong(cur);
  } else if (!mock) {
    // A host break is on: start (and stop) the player inside this tap, so the song after it may play.
    const next = (state.sync?.now.items ?? []).find((x) => x.kind === "song");
    const src = next ? trackUrl(next) : null;
    if (src) {
      loadedFor = null;
      audio.src = src;
      audio.muted = true;
      audio
        .play()
        .then(() => audio.pause())
        .catch(() => {})
        .finally(applyVolume);
    }
  }
  state.tunedIn = true;
  void resync();
  render();
}

function pause() {
  state.tunedIn = false;
  audio.pause();
  loadedFor = null;
  stopStream();
  render();
}

function selectChannel(id: string) {
  const next = normalizeChannelId(id) ?? FLAGSHIP_CHANNEL;
  store.set(CHANNEL_KEY, next);
  const before = pickChannel(state);
  state.wanted = next;
  if (pickChannel(state) === before) return render();
  state.blocked = false;
  state.failedId = null;
  state.sync = null;
  state.stream = null;
  state.useStream = false;
  if (!audio.paused) audio.pause();
  loadedFor = null;
  stopStream();
  render();
  void resync();
  void pollStream();
}

els.tune.addEventListener("click", () => (state.tunedIn ? pause() : tuneIn()));
els.mute.addEventListener("click", () => {
  state.muted = !state.muted;
  store.set(MUTED_KEY, state.muted ? "1" : "0");
  applyVolume();
  els.mute.setAttribute("aria-pressed", String(state.muted));
  els.mute.setAttribute("aria-label", state.muted ? "Unmute" : "Mute");
  els.mute.innerHTML = muteIcon(state.muted);
});
els.volume.addEventListener("input", () => {
  state.volume = Number(els.volume.value);
  if (state.muted && state.volume > 0) {
    state.muted = false;
    store.set(MUTED_KEY, "0");
    els.mute.setAttribute("aria-pressed", "false");
    els.mute.innerHTML = muteIcon(false);
  }
  store.set(VOLUME_KEY, String(Math.round(state.volume)));
  applyVolume();
});
els.stations.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>("[data-station]");
  if (b?.dataset.station) selectChannel(b.dataset.station);
});
els.open.addEventListener("click", (e) => {
  if (!bridge) return;
  // Inside Discord a plain link cannot leave the Activity: ask Discord to open it.
  e.preventDefault();
  const url = els.open.href;
  bridge.openExternalLink(url).catch(() => window.open(url, "_blank", "noopener"));
});

// Live radio on the lock screen too: play and pause only, no seeking or skipping.
if ("mediaSession" in navigator) {
  const ms = navigator.mediaSession;
  const set = (a: MediaSessionAction, h: MediaSessionActionHandler | null) => {
    try {
      ms.setActionHandler(a, h);
    } catch {
      /* not known here */
    }
  };
  set("play", () => tuneIn());
  set("pause", () => pause());
  set("stop", () => pause());
  for (const a of ["seekto", "seekbackward", "seekforward", "previoustrack", "nexttrack"] as MediaSessionAction[]) set(a, null);
}

/* ------------------------------------------------------------------ drawing */

const last = { stations: "", now: "", upnext: "", note: "", open: "", tune: "", meta: "" };
function render() {
  const t = now();
  state.streamPdt = streamProgramTime();
  const vm = buildView(state, t, proxy);
  const stations = renderStations(vm);
  if (stations !== last.stations) els.stations.innerHTML = last.stations = stations;
  const nowHtml = renderNow(vm);
  if (nowHtml !== last.now) els.now.innerHTML = last.now = nowHtml;
  const up = renderUpNext(vm);
  if (up !== last.upnext) {
    els.upnext.innerHTML = last.upnext = up;
    els.upnext.hidden = !up;
  }
  const p = progressParts(vm);
  els.fill.style.width = p.width;
  els.bar.classList.toggle("live", vm.progress == null);
  els.elapsed.textContent = p.elapsed;
  els.duration.textContent = p.duration;
  if (vm.note !== last.note) els.note.textContent = last.note = vm.note ?? "";
  if (vm.openUrl !== last.open) els.open.href = last.open = vm.openUrl;
  if (vm.tuneLabel !== last.tune) {
    els.tune.textContent = last.tune = vm.tuneLabel;
    els.tune.classList.toggle("on", state.tunedIn);
  }
  const meta = `${vm.title}|${vm.artist}|${vm.stationName}`;
  if (meta !== last.meta && "mediaSession" in navigator && typeof MediaMetadata !== "undefined") {
    last.meta = meta;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: vm.title, artist: vm.artist ? `${vm.artist} on ${vm.stationName}` : vm.stationName, album: vm.stationName });
    } catch {
      /* not supported */
    }
  }
  drive();
}

/* ------------------------------------------------------------------ the clock */

let lastSongId: number | null = null;
let lastMinuteSync = Date.now();
let lastShortSync = 0;
window.setInterval(() => {
  const items = state.sync?.now.items ?? [];
  const { cur, index } = clockSong(items, now());
  // Re-sync at every new song, when the plan runs short, and once a minute while tuned in.
  if (cur?.kind === "song" && cur.id !== lastSongId) {
    lastSongId = cur.id;
    void resync();
  } else if (state.sync?.now.on_air && items.length - Math.max(0, index) < 3 && !resyncing && Date.now() - lastShortSync > 10_000) {
    lastShortSync = Date.now();
    void resync();
  } else if (state.tunedIn && Date.now() - lastMinuteSync > 60_000) {
    lastMinuteSync = Date.now();
    void resync();
  }
  render();
}, TICK_MS);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void resync();
});
window.setInterval(() => void loadLineup(), LINEUP_EVERY_MS);

void loadLineup().then(() => pollStream());
