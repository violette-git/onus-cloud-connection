/**
 * What the player inside the frame does (page.ts draws it, scripts/build-worker.mjs bundles this into it).
 *
 * - A song: asks once whether it may play here and where its file is, then plays, pauses and seeks.
 * - A station: the shared clock of ONUS Radio. Everyone hears the same second, so there is no seeking. A song whose
 *   artist has not said yes to other websites keeps its place and its name, and the sound comes back by itself.
 *
 * Sound starts only on a press. Nothing is stored here: no cookies, no localStorage. One count goes to ONUS when a
 * song has really played for five seconds, with an id made for this page load, and none with Do Not Track on.
 */
import { audioUrl, clockText, offsetSeconds, playKey, readSync, startsIn, type RadioSync } from "../lib/features/radioClock";
import { parseStreamNow } from "../lib/features/streamNow";
import { EMBED_ORIGIN, MAIN_STATION, pagePath, parseEmbedSong, stationMoment, type EmbedRadioItem, type EmbedSong, type StationMoment } from "../lib/features/new/embed";
import { readLevels, type Levels } from "../lib/levels/decode";
import { plateSvg } from "../lib/plate";
import { makeAnonId } from "../lib/trackCore";

declare const __SUPABASE_URL__: string;
declare const __SUPABASE_KEY__: string;

const root = document.documentElement;
const need = <T extends Element>(id: string) => document.getElementById(id) as unknown as T;
const id = root.dataset.id ?? "";
const paper = root.dataset.theme === "paper";

const audio = new Audio();
audio.preload = "none";

const say = (words: string) => {
  need("say").textContent = words;
};
const outside = (a: HTMLAnchorElement, href: string, words: string) => {
  a.href = href;
  a.textContent = words;
  a.target = "_blank";
  a.rel = "noopener";
  return a;
};
function note(...parts: Array<string | Node>) {
  const box = need("note");
  const next = document.createElement("p");
  next.append(...parts);
  // Only when the words changed: it is read out loud.
  if (next.innerHTML !== box.innerHTML) box.replaceChildren(...next.childNodes);
}

function post(name: string, args: object, last = false): Promise<Response> {
  return fetch(`${__SUPABASE_URL__}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: __SUPABASE_KEY__, "content-type": "application/json" },
    body: JSON.stringify(args),
    cache: "no-store",
    credentials: "omit",
    keepalive: last,
  });
}
async function ask(name: string, args: object): Promise<unknown> {
  const res = await post(name, args);
  if (!res.ok) throw new Error(`${name} answered ${res.status}`);
  return res.json();
}

const key = need<HTMLButtonElement>("key");
function showKey(on: boolean, label: string) {
  key.toggleAttribute("data-on", on);
  key.setAttribute("aria-label", label);
}
/** Link to ONUS in place of the player, or the player again. */
const linkOnly = (on: boolean) => root.toggleAttribute("data-out", on);

/* ------------------------------------------------------------------ the dots over the time bar */

const canvas = need<HTMLCanvasElement>("dots");
const INK = paper ? { played: "#ff5aa8", ahead: "#7d7563", rest: "#b3ab99" } : { played: "#ff5aa8", ahead: "#9a927f", rest: "#4e4a3e" };
const PITCH = 6;
let levels: Levels | null = null;
let levelsOf = "";
const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

/** The song's measured sound. Asked for only once it plays, so a player nobody presses costs nothing. */
async function loadLevels(song: string) {
  // The one-row player has no strip.
  if (levelsOf === song || !canvas.clientHeight) return;
  levelsOf = song;
  levels = null;
  try {
    const res = await fetch(`/radio/levels/${song}`);
    const got = res.status === 200 ? readLevels(new Uint8Array(await res.arrayBuffer())) : null;
    if (levelsOf === song) levels = got;
  } catch {
    /* The bar tells the time without them. */
  }
  draw();
}

/** Dots by loudness: the song's own shape at rest, travelling out from the place in the song while it sounds. */
function draw() {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const x = canvas.getContext("2d");
  if (!w || !h || !x) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.clearRect(0, 0, w, h);
  const rows = Math.floor(h / PITCH);
  const cols = Math.floor(w / PITCH);
  const sounding = !audio.paused;
  const moving = sounding && !calm.matches;
  const place = levels ? Math.min(1, audio.currentTime / levels.seconds) * w : 0;
  for (let i = 0; i < cols; i++) {
    const cx = (i + 0.5) * PITCH;
    const away = Math.abs(cx - place);
    x.fillStyle = !levels || (!sounding && !place) ? INK.rest : cx <= place ? INK.played : INK.ahead;
    for (let r = 0; r < rows; r++) {
      let size = r === 0 ? 1.2 : 0;
      if (levels) {
        const band = rows > 1 ? (r / (rows - 1)) * 10.4 : 1;
        const loud = moving ? levels.at(band, audio.currentTime - away / 240) * Math.exp(-away / Math.max(150, w * 0.5)) : levels.at(band, (cx / w) * levels.seconds);
        size = Math.max(size, Math.min(PITCH * 0.53, Math.pow(loud, 1.7) * (1.1 - (r / rows) * 0.36) * PITCH * 0.69));
      }
      if (size < 0.5) continue;
      x.beginPath();
      x.arc(cx, h - (r + 0.5) * PITCH, size, 0, 7);
      x.fill();
    }
  }
}

let frame = 0;
let drawn = 0;
function animate(ts: number) {
  frame = 0;
  if (ts - drawn > 32) {
    drawn = ts;
    draw();
  }
  if (!audio.paused && levels && !calm.matches) frame = requestAnimationFrame(animate);
}
const wake = () => {
  if (!frame) frame = requestAnimationFrame(animate);
};
new ResizeObserver(draw).observe(canvas);

const bar = need<HTMLElement>("bar");
function showTime(at: number, all: number) {
  bar.style.setProperty("--at", `${all > 0 ? Math.min(100, (at / all) * 100) : 0}%`);
  need("time").textContent = all > 0 ? `${clockText(at)} / ${clockText(all)}` : "";
  if (audio.paused || calm.matches) draw();
  else wake();
}

function lockScreen(title: string, artist: string) {
  if ("mediaSession" in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title, artist, album: "ONUS" });
}

/* ------------------------------------------------------------------ one song */

/** How often a player that sounds asks whether it still may: a switch turned off stops it within a minute. */
const RECHECK_MS = 60_000;
const COUNT_AFTER_S = 5;

function startSongPlayer() {
  const range = bar as HTMLInputElement;
  const title = need("title").textContent ?? "";
  const artist = need("by").textContent ?? "";
  let song: EmbedSong | null = null;
  let askedAt = 0;
  /** Pressed before the first answer came. */
  let wanted = false;
  let dragging = false;
  let counted = navigator.doNotTrack === "1";
  let heard = 0;
  let heardAt = 0;

  const length = () => (Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : (song?.duration_ms ?? 0) / 1000);
  const paint = () => {
    showKey(!audio.paused, `${audio.paused ? "Play" : "Pause"} ${title}`);
    const all = length();
    if (all) range.max = String(Math.max(1, Math.floor(all)));
    if (!dragging) range.value = String(Math.floor(audio.currentTime));
    const at = dragging ? Number(range.value) : audio.currentTime;
    range.setAttribute("aria-valuetext", `${clockText(at)} of ${clockText(all)}`);
    showTime(at, all);
  };
  const check = async () => {
    askedAt = Date.now();
    try {
      const got = parseEmbedSong(await ask("embed_song", { p_song: id }));
      song = got;
      linkOnly(!got?.plays);
      if (!got?.plays) audio.pause();
      note();
      paint();
    } catch {
      if (!song) note("ONUS did not answer. Press play to try again.");
    }
  };
  const play = () => {
    if (!song?.key) return;
    const src = audioUrl(song.key);
    if (!audio.src.endsWith(src)) audio.src = src;
    note();
    lockScreen(title, artist);
    audio.play().catch((err: unknown) => {
      if ((err as { name?: string })?.name !== "AbortError") note("Press play once more to start the sound.");
    });
    void loadLevels(song.id);
  };

  key.addEventListener("click", () => {
    if (!audio.paused) return audio.pause();
    if (song) {
      play();
      return;
    }
    wanted = true;
    void check().then(() => {
      if (wanted) play();
      wanted = false;
    });
  });
  range.addEventListener("input", () => {
    dragging = true;
    paint();
  });
  range.addEventListener("change", () => {
    dragging = false;
    if (song?.key && !audio.src) audio.src = audioUrl(song.key);
    audio.currentTime = Number(range.value);
    paint();
  });
  audio.addEventListener("timeupdate", () => {
    const step = audio.currentTime - heardAt;
    heardAt = audio.currentTime;
    // A seek is a jump, not listening.
    if (!audio.paused && step > 0 && step < 2) heard += step;
    if (!counted && heard >= COUNT_AFTER_S) {
      counted = true;
      const event = { kind: "song_play", anon_id: makeAnonId((n) => crypto.getRandomValues(new Uint8Array(n))), path: "/embed/song/:id", song_id: id, props: { player: "embed" } };
      post("track_events", { p_events: [event] }, true).catch(() => undefined);
    }
    if (!audio.paused && Date.now() - askedAt > RECHECK_MS) void check();
    paint();
  });
  for (const e of ["play", "pause", "seeked", "loadedmetadata"]) audio.addEventListener(e, paint);
  audio.addEventListener("ended", () => {
    audio.currentTime = 0;
    paint();
  });
  audio.addEventListener("error", () => {
    if (!audio.src) return;
    note("This song did not load. Press play to try again.");
    audio.removeAttribute("src");
    paint();
  });
  draw();
  void check();
}

/* ------------------------------------------------------------------ a station */

/** A station nobody listens to asks less often. */
const IDLE_MS = 5 * 60_000;
/** Seconds off the live moment before the sound is moved back to it, as on the site. */
const DRIFT_S = 2.5;
const STREAM_MS = 60_000;

function startStation() {
  const station = need("kick").textContent ?? "ONUS Radio";
  const home = EMBED_ORIGIN + pagePath({ kind: "radio", channel: id });
  let sync: RadioSync | null = null;
  /** When to ask for the plan again (this device's clock). */
  let askAt = 0;
  let failed = false;
  let tuned = false;
  /** The Tape Deck is on air: the main station is a live stream then, which plays on ONUS. */
  let live = false;
  let shown: number | null | undefined;
  let loaded: number | null = null;
  let broken: number | null = null;
  /** The browser wants another press before it lets sound out. */
  let blocked = false;
  let moved = 0;
  let timer = 0;
  /** This pause is the player's own, not a headset, a phone call or the lock screen. */
  let mine = false;

  const now = () => Date.now() + (sync?.skewMs ?? 0);
  const moment = (): StationMoment => stationMoment((sync?.now.items ?? []) as EmbedRadioItem[], now());

  async function resync() {
    const sent = Date.now();
    askAt = sent + 20_000;
    try {
      sync = readSync(await ask("embed_radio", { p_channel: id }), sent, Date.now());
      failed = false;
      const ends = sync.now.items.at(-1)?.ends_ms;
      // Before the plan runs out, and every so often anyway.
      askAt = Date.now() + Math.min(tuned ? RECHECK_MS : IDLE_MS, Math.max(15_000, (ends ?? 0) - now() - 30_000));
    } catch {
      failed = true;
      // Many pages may hold this player: spread out the next tries.
      askAt = Date.now() + 15_000 + Math.random() * 15_000;
    }
    tick();
  }

  async function askStream() {
    if (id !== MAIN_STATION) return;
    try {
      const res = await fetch("https://radio.onus.social/now", { cache: "no-store" });
      live = res.ok && parseStreamNow(await res.json()).fresh;
    } catch {
      live = false;
    }
    if (live) tuned = false;
    tick();
  }

  function showItem(item: EmbedRadioItem | null) {
    if (shown === (item?.id ?? null)) return;
    shown = item?.id ?? null;
    const name = item?.track.title ?? "Live radio";
    const handle = item?.track.handle ?? null;
    const a = need<HTMLAnchorElement>("title");
    a.textContent = name;
    a.href = item?.track.song_id ? `${EMBED_ORIGIN}/songs/${item.track.song_id}` : home;
    need("by").replaceChildren(...(handle ? [outside(document.createElement("a"), `${EMBED_ORIGIN}/u/${encodeURIComponent(handle)}`, `@${handle}`)] : []));
    need<HTMLElement>("e").hidden = !item?.track.explicit;
    // plateSvg escapes the one letter it may take from the title.
    need("plate").innerHTML = plateSvg({ seed: item?.track.song_id ?? id, title: name });
  }

  const onOnus = (rest = "") => note(outside(document.createElement("a"), home, "On now at onus.social/radio"), rest);

  function hush() {
    if (audio.paused) return;
    mine = true;
    audio.pause();
  }

  function sound(m: StationMoment) {
    const it = m.item;
    if (!tuned || live || m.state !== "play" || !it || broken === it.id) return hush();
    const at = () => offsetSeconds(it, now());
    if (loaded !== it.id) {
      loaded = it.id;
      audio.muted = false;
      audio.src = audioUrl(playKey(it.track));
      lockScreen(it.track.title, it.track.handle ? `@${it.track.handle}, ${station}` : station);
      say(`Now playing on ${station}: ${it.track.title}${it.track.handle ? ` by @${it.track.handle}` : ""}`);
      void loadLevels(it.track.song_id);
    } else if (audio.readyState >= 1 && Math.abs(audio.currentTime - at()) > DRIFT_S && at() < audio.duration - 1 && Date.now() - moved > 5000) {
      moved = Date.now();
      audio.currentTime = at();
    }
    if (audio.paused && !audio.ended)
      audio.play().catch((err: unknown) => {
        if ((err as { name?: string })?.name !== "NotAllowedError") return;
        tuned = false;
        blocked = true;
        tick();
      });
  }

  function tick() {
    window.clearTimeout(timer);
    const before = shown;
    const m = moment();
    linkOnly(live);
    showItem(live ? null : m.item);
    showKey(tuned, tuned ? `Pause ${station}` : `Tune in to ${station}`);
    if (live) note("Live from the ONUS tape deck.");
    else if (blocked) note("Press play once more to start the sound.");
    else if (!sync) note(failed ? "ONUS did not answer. Trying again." : "");
    else if (m.state === "quiet") note("Quiet right now. ", outside(document.createElement("a"), home, "More at onus.social/radio"));
    else if (m.state === "play") note(tuned && broken === m.item?.id ? "This song did not load. The station moves on at the next one." : "");
    else onOnus(tuned && m.next ? `. Sound is back ${startsIn(m.next.starts_ms - now()).replace("next", "in a moment")}` : "");
    const all = m.item ? (m.item.ends_ms - m.item.starts_ms) / 1000 : 0;
    showTime(m.item ? Math.min(all, m.offset) : 0, all);
    sound(m);

    if (document.visibilityState === "hidden" && !tuned) return;
    // Another song is on: ask again, so a yes that was taken back counts from there.
    if (before && before !== shown) askAt = Math.min(askAt, Date.now() + Math.random() * 1500);
    if (!live && Date.now() >= askAt) void resync();
    timer = window.setTimeout(tick, 1000 - (now() % 1000));
  }

  key.addEventListener("click", () => {
    tuned = !tuned;
    blocked = false;
    broken = null;
    loaded = null;
    const m = moment();
    if (tuned && m.state !== "play" && m.next) {
      // Nothing to hear yet: start the player inside this press, so the browser lets the next song sound. tick() stops it.
      audio.muted = true;
      audio.src = audioUrl(playKey(m.next.track));
      audio.play().catch(() => undefined);
    }
    if (tuned) {
      askAt = 0;
      void askStream();
    }
    tick();
  });
  audio.addEventListener("pause", () => {
    if (!mine && tuned && !audio.ended) {
      tuned = false;
      tick();
    }
    mine = false;
  });
  // Started again from a headset or the lock screen: back to the live second.
  audio.addEventListener("play", () => {
    if (tuned || loaded === null) return;
    tuned = true;
    tick();
  });
  audio.addEventListener("loadedmetadata", () => {
    const m = moment();
    if (loaded !== null && m.item?.id === loaded) audio.currentTime = Math.min(offsetSeconds(m.item, now()), Math.max(0, audio.duration - 0.25));
  });
  audio.addEventListener("error", () => {
    if (loaded === null) return;
    broken = loaded;
    tick();
  });
  audio.addEventListener("ended", tick);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") tick();
  });
  tick();
  void askStream();
  window.setInterval(() => (tuned || live) && void askStream(), STREAM_MS);
}

if (root.dataset.kind === "song") startSongPlayer();
else if (root.dataset.kind === "radio") startStation();
