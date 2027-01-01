/**
 * The app's song player: one queue, played by the phone's own player (screen off, lock screen, car),
 * or by the page's <audio> when the app's screens are looked at in a browser.
 *
 * The radio is a separate player (RadioPlayerProvider). Only one of the two sounds at a time: they
 * stop each other through the play lock, and `source` says which one the listener used last.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Capacitor } from "@capacitor/core";
import { useRadioPlayer } from "../components/radio-player/RadioPlayerProvider";
import { useToast } from "../components/Toast";
import { playLock } from "../lib/playLock";
import { Blender } from "../lib/blend/blender";
import { heardFrom } from "../lib/history";
import { registerSleepTarget } from "../lib/sleepTimer";
import { clearOnAirIf, setOnAir } from "../lib/onAir";
import { SONG_SELECT } from "../lib/selects";
import { supabase } from "../lib/supabase";
import { noteProgress, track as count } from "../lib/track";
import { markChartPress } from "../lib/trendSignals";
import { isChartFrom } from "../lib/trending";
import type { Song } from "../lib/types";
import { hasNativePlayer, isRadioItem, nativePlayer, type NativePlayerState, type NativeTrack } from "../native/onusPlayer";
import { onusBox } from "../native/onusBox";
import { SongPlayerContext, type Repeat, type SongPlayer } from "./context";
import { embedOf, type EmbedPlay } from "./embed";
import { SongRows } from "./parts";
import { startPhoneSleep } from "./phoneSleep";
import { EMPTY_QUEUE, current, makeQueue, nextIndex, nudge, playLast, playNext, readQueue, shuffleRest, takeOut, unshuffle, type QueueTrack, type SongQueue } from "./queue";
import { fetchPlayables, lockArt, notePlayed, toTrack } from "./songs";

const LOCK_ID = "app-songs";
const EMBED_LOCK_ID = "app-embed";
const SAVED = "onus:app-queue";
const SAVED_AT = "onus:app-queue-at";

export { useSongs, useSongPlayer } from "./context";
export type { Repeat, SongPlayer } from "./context";

const toNative = (t: QueueTrack): NativeTrack => ({ id: t.id, title: t.title, artist: t.handle ? `@${t.handle}` : "ONUS", artUrl: lockArt(t), audioUrl: t.audio, explicit: t.explicit });

function readSaved(): { queue: SongQueue; at: number } {
  try {
    return { queue: readQueue(window.localStorage.getItem(SAVED)), at: Math.max(0, Number(window.localStorage.getItem(SAVED_AT)) || 0) };
  } catch {
    return { queue: EMPTY_QUEUE, at: 0 };
  }
}
const save = (key: string, v: string) => {
  try {
    window.localStorage.setItem(key, v);
  } catch {
    /* full or private storage: the queue lasts as long as the app is open */
  }
};

export function SongPlayerProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const radio = useRadioPlayer();
  const native = useMemo(() => hasNativePlayer(), []);
  const saved = useRef<{ queue: SongQueue; at: number } | null>(null);
  saved.current ??= readSaved();

  const [queue, setQueueState] = useState<SongQueue>(saved.current.queue);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(saved.current.at);
  const [duration, setDuration] = useState(0);
  const [repeat, setRepeatState] = useState<Repeat>("off");
  const [shuffled, setShuffledState] = useState(false);
  const [source, setSource] = useState<"radio" | "song">("radio");
  const [borrowed, setBorrowed] = useState(false);
  const [embed, setEmbed] = useState<EmbedPlay | null>(null);
  const embedRef = useRef<EmbedPlay | null>(null);
  const [embedSounds, setEmbedSounds] = useState<boolean | null>(null);
  /** For a moment after an embed starts, the phone still reports the song it was told to pause. */
  const embedSettles = useRef(0);

  const queueRef = useRef(queue);
  const repeatRef = useRef<Repeat>("off");
  const positionRef = useRef(position);
  positionRef.current = position;
  /** The order before a shuffle, to go back to. */
  const order = useRef<string[]>([]);
  /** The phone (or the <audio>) has this queue loaded. False after the radio took over or a restart. */
  const loaded = useRef(false);
  /** Where to continue once the song has opened, after a restart (seconds). */
  const resumeAt = useRef(0);
  const lastSong = useRef<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const borrowedRef = useRef(false);
  /** The song just asked for. For a moment the phone still reports the old one, which must not undo the tap. */
  const asked = useRef<{ id: string; until: number } | null>(null);

  // In a browser: lets one song of the queue run into the next.
  const blender = useRef<Blender | null>(null);
  const upNext = () => (repeatRef.current === "one" ? null : nextIndex(queueRef.current, repeatRef.current === "all"));
  blender.current ??= new Blender({
    audio: () => audioRef.current,
    now: () => {
      const t = current(queueRef.current);
      return t ? { id: t.id, src: t.audio } : null;
    },
    next: () => {
      const n = upNext();
      const t = n === null ? null : queueRef.current.list[n];
      return t ? { id: t.id, src: t.audio } : null;
    },
    moved: () => {
      const n = upNext();
      if (n === null) return;
      resumeAt.current = 0;
      lastSong.current = null;
      setQueue({ ...queueRef.current, index: n });
      setPosition(0);
    },
  });

  const setQueue = useCallback((q: SongQueue) => {
    queueRef.current = q;
    setQueueState(q);
    if (!borrowedRef.current) save(SAVED, JSON.stringify(q));
  }, []);

  /** Counts a play and remembers it, once per time a song starts. */
  const noteStart = useCallback((id: string) => {
    if (lastSong.current === id) return;
    lastSong.current = id;
    notePlayed(id);
    // Playing down the chart is the chart's doing, for every song of it.
    if (isChartFrom(queueRef.current.from)) markChartPress(id);
    count("song_play", { song_id: id, props: { player: "file" } });
  }, []);

  /* ---------------- the phone's player ---------------- */
  useEffect(() => {
    if (!native) return;
    let gone = false;
    let off: (() => void) | undefined;
    const apply = (st: NativePlayerState | null) => {
      if (gone || !st) return;
      if (st.playing && embedRef.current && Date.now() < embedSettles.current) return;
      if (!st.currentId || isRadioItem(st)) {
        // Between two queues the phone is empty for a moment.
        if (asked.current && Date.now() < asked.current.until) return;
        loaded.current = false;
        lastSong.current = null;
        setPlaying(false);
        if (st.currentId) setSource("radio");
        return;
      }
      const id = st.songId || st.currentId;
      if (asked.current && asked.current.id !== id && Date.now() < asked.current.until) return;
      asked.current = null;
      const q = queueRef.current;
      const mine = q.list[st.index]?.id === id ? st.index : q.list.findIndex((t) => t.id === id);
      const fromCar = st.currentId.startsWith("song:");
      // A song of an older queue that is on its way out.
      if (!fromCar && mine < 0) return;
      if (!fromCar) {
        if (borrowedRef.current) {
          borrowedRef.current = false;
          setBorrowed(false);
        }
        if (mine !== q.index) setQueue({ ...q, index: mine });
      } else if (!borrowedRef.current || current(q)?.id !== id) {
        // Songs the car or a voice ask started: show the one playing.
        borrowedRef.current = true;
        setBorrowed(true);
        queueRef.current = {
          list: [{ id, title: st.title ?? "Untitled", handle: st.artist?.startsWith("@") ? st.artist.slice(1) : null, cover_url: null, audio: "", explicit: false, duration_ms: st.duration, made_with: null, model_version: null, ai_level: null }],
          index: 0,
          from: "Your car",
        };
        setQueueState(queueRef.current);
      }
      loaded.current = true;
      setSource("song");
      setPlaying(st.playing);
      if (st.repeat) {
        repeatRef.current = st.repeat;
        setRepeatState(st.repeat);
      }
      const secs = st.duration > 0 ? st.duration / 1000 : 0;
      setDuration(secs);
      if (resumeAt.current > 0 && secs > 0) {
        const to = resumeAt.current;
        resumeAt.current = 0;
        if (to < secs - 5) {
          setPosition(to);
          void nativePlayer.seek(to * 1000).catch(() => undefined);
        } else setPosition(st.position / 1000);
      } else if (resumeAt.current === 0) setPosition(st.position / 1000);
      if (st.playing) {
        noteStart(id);
        noteProgress(id, st.position / 1000, secs);
        if (playLock.owner() !== LOCK_ID) playLock.claim(LOCK_ID);
      } else playLock.release(LOCK_ID);
    };
    void nativePlayer.getState().then(apply);
    void nativePlayer.onState(apply).then((fn) => (gone ? fn() : (off = fn)));
    return () => {
      gone = true;
      off?.();
    };
  }, [native, noteStart, setQueue]);

  // Another player starts: be quiet. When it is the radio, the phone's player swaps by itself, and a
  // pause sent here could land on the radio, so nothing is sent.
  // In a browser the <audio> joins the lock by itself (installMediaLock), so this is the phone's only.
  useEffect(() => {
    if (!native) return;
    return playLock.register(LOCK_ID, () => {
      setPlaying(false);
      if (playLock.owner() !== "radio" && loaded.current) void nativePlayer.pause();
    });
  }, [native]);

  // For the listening history: the song in the <audio> below. The phone's own player keeps its own log.
  useEffect(() => {
    if (native) return;
    return heardFrom("songs", () => {
      const a = audioRef.current;
      const t = current(queueRef.current);
      return t && a && !a.paused && a.readyState > 2 && !a.muted && a.volume > 0 ? { song: t.id, channel: "" } : null;
    });
  }, [native]);

  // The sleep timer: on a phone its own player keeps the time. In a browser it needs the <audio> below, which has a
  // new id in the play lock every time it starts.
  useEffect(() => {
    if (native) return startPhoneSleep();
    const on = () => Boolean(audioRef.current && !audioRef.current.paused);
    return registerSleepTarget(
      LOCK_ID,
      {
        playing: on,
        song: () => {
          const t = current(queueRef.current);
          const a = audioRef.current;
          return t && a ? { key: t.id, leftMs: a.duration > 0 ? (a.duration - a.currentTime) * 1000 : null } : null;
        },
        level: (v) => {
          if (audioRef.current) audioRef.current.volume = v;
        },
        pause: () => audioRef.current?.pause(),
      },
      on,
    );
  }, [native]);

  /* ---------------- songs with no file: their own site's player ---------------- */
  const stopEmbed = useCallback(() => {
    const e = embedRef.current;
    if (!e) return;
    embedRef.current = null;
    setEmbed(null);
    setEmbedSounds(null);
    if (e.songId) clearOnAirIf(e.songId);
    playLock.release(EMBED_LOCK_ID);
    if (e.site === "Suno") onusBox.close();
  }, []);
  // The phone keeps Suno's player going off the screen, and its notification can stop it. A page that was loaded again has
  // no player, whatever the phone still thinks.
  useEffect(() => {
    onusBox.close();
    return onusBox.onStop(stopEmbed);
  }, [stopEmbed]);
  // That player can't be paused from here, so when another one starts it goes away, which silences it.
  useEffect(() => playLock.register(EMBED_LOCK_ID, stopEmbed), [stopEmbed]);
  const playEmbed = useCallback(
    (e: EmbedPlay) => {
      if (embedRef.current?.key === e.key) return;
      stopEmbed();
      embedRef.current = e;
      embedSettles.current = Date.now() + 2500;
      setEmbed(e);
      playLock.claim(EMBED_LOCK_ID);
      // Only Suno's: YouTube forbids playing on in the background, and the others were never looked at.
      if (e.site === "Suno") onusBox.open({ title: e.title, songId: e.songId, art: e.art ?? null });
      if (!e.songId) return;
      notePlayed(e.songId);
      setOnAir({ id: e.songId, title: e.title, href: `/songs/${e.songId}` });
      count("song_play", { song_id: e.songId, props: { player: e.site === "Suno" ? "suno" : "link" } });
    },
    [stopEmbed],
  );

  const toggleEmbed = useCallback(() => undefined, []);
  const showEmbed = useCallback(() => {
    const dock = document.querySelector<HTMLElement>(".oa-dock");
    if (!dock) return;
    dock.focus({ preventScroll: true });
    dock.dataset.shown = "";
    window.setTimeout(() => delete dock.dataset.shown, 1600);
  }, []);

  // The radio was tuned in (here, in the car, on the lock screen): it is the one in use now.
  useEffect(() => {
    if (radio.tunedIn) setSource("radio");
  }, [radio.tunedIn]);

  // Keep the place in the song for the next visit.
  useEffect(() => {
    if (source === "song" && !borrowed) save(SAVED_AT, String(Math.floor(position)));
  }, [Math.floor(position / 5), source, borrowed]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------------- playing ---------------- */
  const start = useCallback(
    (q: SongQueue, at = 0) => {
      const t = current(q);
      if (!t) return;
      borrowedRef.current = false;
      setBorrowed(false);
      setQueue(q);
      setSource("song");
      setPosition(at);
      setDuration(t.duration_ms / 1000);
      setPlaying(true);
      resumeAt.current = at;
      lastSong.current = null;
      loaded.current = true;
      if (native) {
        asked.current = { id: t.id, until: Date.now() + 2500 };
        playLock.claim(LOCK_ID);
        nativePlayer
          .play(q.list.map(toNative), q.index)
          .then(() => (repeatRef.current === "off" ? undefined : nativePlayer.setRepeat(repeatRef.current)))
          .catch(() => {
            loaded.current = false;
            setPlaying(false);
            toast.error("That song did not start. Try it again.");
          });
        return;
      }
      const audio = audioRef.current;
      if (!audio) return;
      blender.current?.stop();
      audio.src = t.audio;
      audio.play().catch(() => setPlaying(false));
    },
    [native, setQueue, toast],
  );

  /** Tells the phone about a changed queue without touching the song playing. */
  const sync = useCallback(
    (q: SongQueue) => {
      setQueue(q);
      if (!native || !loaded.current) return;
      nativePlayer.replaceQueue(q.list.map(toNative), q.index).catch(() => {
        // Only Android has older test builds that can't do this.
        toast.error(Capacitor.getPlatform() === "ios" ? "The phone kept its old queue. Play a song again to change it." : "The phone kept its old queue. Install the newest ONUS test build to change it.");
      });
    },
    [native, setQueue, toast],
  );

  const playSongs = useCallback(
    async (songs: Song[], startId: string | null, from: string, at = 0) => {
      let files;
      try {
        files = await fetchPlayables(songs.map((s) => s.id));
      } catch {
        toast.error("Can't reach ONUS right now, so that song did not start.");
        return true;
      }
      const tracks = songs.flatMap((s) => {
        const f = files.get(s.id);
        return f ? [toTrack(s, f)] : [];
      });
      const first = startId ?? tracks[shuffled ? Math.floor(Math.random() * tracks.length) : 0]?.id;
      if (!first || !files.has(first)) {
        const other = startId ? songs.find((s) => s.id === startId) : songs.find((s) => embedOf(s));
        const e = other ? embedOf(other) : null;
        if (e) playEmbed(e);
        return Boolean(e);
      }
      let q = makeQueue(tracks, first, from);
      order.current = q.list.map((t) => t.id);
      if (shuffled) q = shuffleRest(q);
      start(q, at);
      return true;
    },
    [playEmbed, shuffled, start, toast],
  );

  const pause = useCallback(() => {
    setPlaying(false);
    playLock.release(LOCK_ID);
    if (native) void nativePlayer.pause();
    else audioRef.current?.pause();
  }, [native]);

  const toggle = useCallback(() => {
    if (playing) return pause();
    if (!current(queueRef.current)) return;
    if (!loaded.current) return start(queueRef.current, positionRef.current);
    setPlaying(true);
    setSource("song");
    if (native) {
      playLock.claim(LOCK_ID);
      void nativePlayer.resume();
    } else void audioRef.current?.play().catch(() => setPlaying(false));
  }, [native, pause, playing, start]);

  const goTo = useCallback(
    (index: number) => {
      const q = { ...queueRef.current, index };
      if (!native || !loaded.current) return start(q);
      setQueue(q);
      setPosition(0);
      resumeAt.current = 0;
      setPlaying(true);
      asked.current = { id: current(q)?.id ?? "", until: Date.now() + 2500 };
      nativePlayer.jump(index).catch(() => start(q));
    },
    [native, setQueue, start],
  );

  const seek = useCallback(
    (seconds: number) => {
      setPosition(seconds);
      if (!loaded.current) return;
      if (native) void nativePlayer.seek(seconds * 1000).catch(() => undefined);
      else if (audioRef.current) audioRef.current.currentTime = seconds;
    },
    [native],
  );

  const playFrom = useCallback(
    async (songId: string, seconds: number) => {
      const q = queueRef.current;
      const on = current(q)?.id === songId;
      if (on && loaded.current) {
        seek(seconds);
        if (!playing) toggle();
        return;
      }
      const i = borrowedRef.current ? -1 : q.list.findIndex((t) => t.id === songId);
      if (i >= 0) return start({ ...q, index: i }, seconds);
      const { data } = await supabase.from("songs").select(SONG_SELECT).eq("id", songId).maybeSingle();
      if (data) await playSongs([data as Song], songId, "One song", seconds);
      else toast.error("Can't reach ONUS right now, so that song did not start.");
    },
    [playSongs, playing, seek, start, toast, toggle],
  );

  const next = useCallback(() => {
    if (borrowedRef.current) return void nativePlayer.next();
    const n = nextIndex(queueRef.current, true);
    if (n !== null) goTo(n);
  }, [goTo]);

  const previous = useCallback(() => {
    if (borrowedRef.current) return void nativePlayer.previous();
    const q = queueRef.current;
    // A few seconds in, Previous means "from the start", like every music player.
    if (positionRef.current > 4 || q.index === 0) return seek(0);
    goTo(q.index - 1);
  }, [goTo, seek]);

  const setRepeat = useCallback(
    (r: Repeat) => {
      repeatRef.current = r;
      setRepeatState(r);
      if (native && loaded.current) void nativePlayer.setRepeat(r).catch(() => undefined);
    },
    [native],
  );

  const setShuffled = useCallback(
    (on: boolean) => {
      setShuffledState(on);
      const q = queueRef.current;
      if (borrowedRef.current || !current(q)) return;
      if (on) {
        order.current = q.list.map((t) => t.id);
        sync(shuffleRest(q));
      } else sync(unshuffle(q, order.current));
    },
    [sync],
  );

  const add = useCallback(
    async (song: Song, where: "next" | "last") => {
      let file;
      try {
        file = (await fetchPlayables([song.id])).get(song.id);
      } catch {
        toast.error("Can't reach ONUS right now, so the queue did not change.");
        return;
      }
      if (!file) {
        toast.show("This song has no file on ONUS yet, so it can't join the queue.");
        return;
      }
      if (borrowedRef.current) {
        toast.show("Your car's queue is playing. Play a song here first, then add to it.");
        return;
      }
      const q = queueRef.current;
      const t = toTrack(song, file);
      sync(where === "next" ? playNext(q, t) : playLast(q, t));
      toast.show(where === "next" ? "Plays next in your queue." : "Added to the end of your queue.");
    },
    [sync, toast],
  );

  const remove = useCallback((id: string) => sync(takeOut(queueRef.current, id)), [sync]);
  const move = useCallback((id: string, by: -1 | 1) => sync(nudge(queueRef.current, id, by)), [sync]);
  const jump = useCallback(
    (id: string) => {
      const i = queueRef.current.list.findIndex((t) => t.id === id);
      if (i >= 0) goTo(i);
    },
    [goTo],
  );

  const value: SongPlayer = {
    queue,
    song: current(queue),
    playing,
    position,
    duration: duration || (current(queue)?.duration_ms ?? 0) / 1000,
    repeat,
    shuffled,
    source,
    borrowed,
    embed,
    playEmbed,
    stopEmbed,
    embedSounds,
    toggleEmbed,
    showEmbed,
    playSongs,
    playFrom,
    toggle,
    pause,
    next,
    previous,
    jump,
    seek,
    setRepeat,
    setShuffled,
    add,
    remove,
    move,
    Rows: SongRows,
  };

  return (
    <SongPlayerContext.Provider value={value}>
      {!native && (
        // In a browser this element plays. It joins the play lock like every other <audio> (playLock.ts).
        <audio
          ref={audioRef}
          preload="none"
          className="hidden"
          onPlay={() => {
            const t = current(queueRef.current);
            if (t) noteStart(t.id);
            setPlaying(true);
          }}
          onPause={(e) => {
            // A song that is being moved on is no pause.
            if (blender.current?.busy && !e.currentTarget.readyState) return;
            blender.current?.stop();
            setPlaying(false);
          }}
          onTimeUpdate={(e) => {
            if (resumeAt.current === 0) setPosition(e.currentTarget.currentTime);
            const t = current(queueRef.current);
            if (t) noteProgress(t.id, e.currentTarget.currentTime, e.currentTarget.duration);
            blender.current?.tick();
          }}
          onLoadedMetadata={(e) => {
            setDuration(e.currentTarget.duration || 0);
            if (resumeAt.current > 0) e.currentTarget.currentTime = resumeAt.current;
            resumeAt.current = 0;
          }}
          onEnded={() => {
            blender.current?.stop();
            const n = repeatRef.current === "one" ? queueRef.current.index : nextIndex(queueRef.current, repeatRef.current === "all");
            if (n !== null) goTo(n);
          }}
          onError={() => {
            setPlaying(false);
            if (loaded.current) toast.error("That song did not load. Try the next one.");
          }}
        />
      )}
      {children}
    </SongPlayerContext.Provider>
  );
}
