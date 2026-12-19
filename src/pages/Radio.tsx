/**
 * ONUS Late Night Radio. One station, the same for everyone: the database keeps a shared schedule and
 * every listener seeks to the same second of it. Between songs the host, Vesper, says a line (shown as
 * a big caption, and spoken by the browser's own voice when Host voice is on).
 *
 * Browsers only start sound after a tap, so nothing plays until Tune in. Pausing and tuning in again
 * jumps back to the live moment. The station re-syncs at every song and when the tab comes back.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Flag, Mic, Pause, Play, Radio as RadioIcon, Send, Volume1, Volume2, VolumeX } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { SongCoverPlate } from "../components/CoverPlate";
import { Modal } from "../components/Dialog";
import { TextArea, Toggle } from "../components/Field";
import { ListeningTape, SignalBars } from "../components/OnAir";
import { MyRadioTracks, RadioSendForm } from "../components/RadioSend";
import { ExplicitBadge } from "../components/SongFile";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { LikeButton } from "../components/Social";
import { Button, ButtonLink, cx } from "../components/ui";
import { useLikedSet, useSongStats } from "../hooks/useSocial";
import { friendlyError } from "../lib/errors";
import {
  HOST_NAME,
  RADIO_REPORTS_TO_HIDE,
  audioUrl,
  playKey,
  canSpeak,
  clockText,
  fetchRadioNow,
  fetchRadioStatus,
  hushHost,
  itemAt,
  listMyRadioReports,
  offsetSeconds,
  radioKeys,
  readVoicePref,
  readVolume,
  reportRadioTrack,
  saveVoicePref,
  saveVolume,
  speakHost,
  startsIn,
  unlockSpeech,
  type RadioItem,
} from "../lib/features/radio";
import { isFeatureMissing } from "../lib/features/weatherTakes";
import { STREAM_POLL_MS, fetchStreamNow, streamAllowed, streamKeys, streamShowing } from "../lib/features/radioStream";
import { StreamPlayer } from "../components/StreamPlayer";

/** After the stream fails, stay on the shared clock this long before trying the stream again (ms). */
const STREAM_RETRY_MS = 60_000;

/** Re-seek when the player drifts this far from the live moment (seconds). */
const DRIFT_S = 2.5;

function useStationClock(skewMs: number) {
  const [clientNow, setClientNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setClientNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);
  return clientNow + skewMs;
}

export default function RadioPage() {
  const { user, profile } = useAuth();
  const qc = useQueryClient();
  const location = useLocation();
  const status = useQuery({ queryKey: radioKeys.status, queryFn: fetchRadioStatus, staleTime: 60_000 });
  const now = useQuery({ queryKey: radioKeys.now, queryFn: fetchRadioNow, staleTime: 10_000, refetchOnWindowFocus: false, retry: 1 });
  const reports = useQuery({ queryKey: radioKeys.myReports(user?.id ?? ""), queryFn: () => listMyRadioReports(user!.id), enabled: Boolean(user) });

  const sync = now.data;
  const skew = sync?.skewMs ?? 0;
  const skewRef = useRef(skew);
  skewRef.current = skew;
  const t = useStationClock(skew);
  const items = useMemo(() => sync?.now.items ?? [], [sync]);
  const at = itemAt(items, t);
  const cur = at?.item ?? null;
  const transmitterOn = status.data?.on === true;

  /* ---------------- server stream or shared clock ---------------- */
  // Ask the stream what is on every 10 s while this page is open. Only a fresh answer switches over.
  const streamNow = useQuery({
    queryKey: streamKeys.now,
    queryFn: ({ signal }) => fetchStreamNow(signal),
    refetchInterval: STREAM_POLL_MS,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    retry: 0,
    staleTime: 0,
  });
  const [streamFailedAt, setStreamFailedAt] = useState<number | null>(null);
  const streamCoolingDown = streamFailedAt !== null && Date.now() - streamFailedAt < STREAM_RETRY_MS;
  const useStream = streamAllowed(streamNow.data, streamNow.isError) && !streamCoolingDown;
  // Program time of what the stream player is playing, so the title follows the audio, not /now.
  const [streamPdt, setStreamPdt] = useState<number | null>(null);
  const showing = streamNow.data ? streamShowing(streamNow.data, streamPdt) : null;

  /* ---------------- player state ---------------- */
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const loadedFor = useRef<number | null>(null);
  const spokenFor = useRef<number | null>(null);
  const [tunedIn, setTunedIn] = useState(false);
  // Lock screen and car display show the same title as the page while the stream plays.
  const msTitle = useStream && tunedIn && showing ? (showing.title ?? (showing.kind === "voice" ? "On the mic" : showing.kind === "live" ? "Live on air" : "The ONUS stream")) : null;
  const msArtist = showing ? (showing.handle ? `@${showing.handle}` : (showing.artist ?? "ONUS Radio")) : "ONUS Radio";
  useEffect(() => {
    if (!msTitle || typeof navigator === "undefined" || !("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: msTitle, artist: msArtist, album: "ONUS Radio" });
  }, [msTitle, msArtist]);
  const [blocked, setBlocked] = useState(false);
  const [failedId, setFailedId] = useState<number | null>(null);
  const [volume, setVolume] = useState(80);
  const [voice, setVoice] = useState(true);
  useEffect(() => {
    setVolume(readVolume());
    setVoice(readVoicePref());
  }, []);
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume / 100;
  }, [volume]);

  const resync = useCallback(() => void qc.invalidateQueries({ queryKey: radioKeys.now }), [qc]);

  /** Loads a song and seeks to the live moment. Safe to call inside the Tune in tap. */
  const startSong = useCallback((it: RadioItem) => {
    const audio = audioRef.current;
    if (!audio) return;
    const live = () => offsetSeconds(it, Date.now() + skewRef.current);
    if (loadedFor.current !== it.id) {
      loadedFor.current = it.id;
      audio.src = audioUrl(playKey(it.track));
      try {
        audio.currentTime = live();
      } catch {
        /* some browsers only allow seeking once the length is known */
      }
      audio.addEventListener(
        "loadedmetadata",
        () => {
          if (loadedFor.current === it.id) audio.currentTime = Math.min(live(), Math.max(0, audio.duration - 0.25));
        },
        { once: true },
      );
    } else if (Math.abs(audio.currentTime - live()) > DRIFT_S) {
      audio.currentTime = live();
    }
    if (audio.paused) {
      audio.play().catch((err: unknown) => {
        if ((err as { name?: string })?.name === "NotAllowedError") {
          setTunedIn(false);
          setBlocked(true);
        }
      });
    }
  }, []);

  // What the speaker does: play the song on air, or stay quiet through a host break.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (useStream || !tunedIn || !cur || !at?.started || cur.kind !== "song" || failedId === cur.id) {
      if (!audio.paused) audio.pause();
      if (useStream) loadedFor.current = null;
      return;
    }
    startSong(cur);
  }, [useStream, tunedIn, cur, at?.started, failedId, startSong]);
  // The clock's host voice never talks over the stream.
  useEffect(() => {
    if (useStream) hushHost();
  }, [useStream]);

  // Drift check while a song plays.
  useEffect(() => {
    const audio = audioRef.current;
    if (!tunedIn || !audio || !cur || cur.kind !== "song" || audio.paused || loadedFor.current !== cur.id) return;
    const expect = offsetSeconds(cur, t);
    if (audio.readyState >= 1 && Math.abs(audio.currentTime - expect) > DRIFT_S && expect < cur.track.duration_ms / 1000 - 1) audio.currentTime = expect;
  }, [t, tunedIn, cur]);

  // The host speaks each break once, if the listener wants the voice and there is time left to say it.
  useEffect(() => {
    if (useStream || !tunedIn || !voice || !cur || cur.kind !== "host" || !at?.started || !cur.line) return;
    if (spokenFor.current === cur.id) return;
    spokenFor.current = cur.id;
    if (cur.ends_ms - t > 2500) speakHost(cur.line, volume);
  }, [useStream, tunedIn, voice, cur, at?.started, t, volume]);

  // Re-sync at every new item that is a song, when the plan runs short, and when the tab comes back.
  const curId = cur?.id ?? null;
  const curKind = cur?.kind ?? null;
  useEffect(() => {
    if (curKind === "song") resync();
  }, [curId, curKind, resync]);
  const remaining = at ? items.length - at.index : 0;
  useEffect(() => {
    if (sync?.now.on_air && remaining < 3 && !now.isFetching) resync();
  }, [remaining, sync, now.isFetching, resync]);
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible") resync();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [resync]);
  // While tuned in, a light check every minute catches songs taken off the air.
  useEffect(() => {
    if (!tunedIn) return;
    const id = window.setInterval(resync, 60_000);
    return () => window.clearInterval(id);
  }, [tunedIn, resync]);

  // Stop the sound and the voice when leaving the page.
  useEffect(
    () => () => {
      audioRef.current?.pause();
      hushHost();
    },
    [],
  );

  const tuneIn = () => {
    setBlocked(false);
    setFailedId(null);
    unlockSpeech();
    const audio = audioRef.current;
    if (audio && cur && at?.started && cur.kind === "song") {
      loadedFor.current = null;
      startSong(cur);
    } else if (audio) {
      // A host break is on: start (and stop) the player inside this tap so the song after it may play.
      const next = items.find((x) => x.kind === "song");
      if (next) {
        loadedFor.current = null;
        audio.src = audioUrl(playKey(next.track));
        audio.muted = true;
        audio
          .play()
          .then(() => {
            audio.pause();
            audio.muted = false;
          })
          .catch(() => {
            audio.muted = false;
          });
      }
    }
    spokenFor.current = null;
    setTunedIn(true);
    resync();
  };
  const tuneInStream = () => {
    setBlocked(false);
    setTunedIn(true);
  };
  const pause = () => {
    setTunedIn(false);
    audioRef.current?.pause();
    loadedFor.current = null;
    hushHost();
  };
  const changeVoice = (on: boolean) => {
    setVoice(on);
    saveVoicePref(on);
    if (!on) hushHost();
  };
  const changeVolume = (v: number) => {
    setVolume(v);
    saveVolume(v);
  };

  /* ---------------- what to show ---------------- */
  const featureMissing = now.isError && isFeatureMissing(now.error);
  const loading = status.isLoading || (now.isLoading && !now.isError);
  const song = cur ? (cur.kind === "song" ? cur : (items.slice(at!.index + 1).find((x) => x.kind === "song" && x.track.id === cur.track.id) ?? null)) : null;
  const playing = tunedIn && cur?.kind === "song" && Boolean(at?.started) && failedId !== cur?.id;
  const upNext = items
    .slice((at?.index ?? 0) + 1)
    .filter((x) => x.kind === "song" && x.id !== song?.id)
    .slice(0, 4);
  const caption = cur?.line ?? null;
  const announce = tunedIn && cur?.kind === "song" ? `Now playing: ${cur.track.title}${cur.track.handle ? ` by @${cur.track.handle}` : ""}` : "";
  const showError = !loading && transmitterOn && now.isError && !featureMissing;
  const offAir = !loading && !showError && (!transmitterOn || featureMissing || !sync || !sync.now.on_air);

  const scrollToSend = () => {
    const el = document.getElementById("send-h");
    el?.scrollIntoView({ block: "start" });
    el?.focus();
  };

  return (
    <div className="container-onus py-12 sm:py-16">
      <audio
        ref={audioRef}
        preload="none"
        onError={() => {
          if (tunedIn && cur?.kind === "song") setFailedId(cur.id);
        }}
        className="hidden"
      />
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      <header className="flex flex-col gap-4">
        <p className="eyebrow flex items-center gap-2">
          <span className={cx("inline-block h-2 w-2 rounded-full", offAir ? "bg-ink-500" : "bg-flare")} aria-hidden />
          Late Night Radio
          <span className="text-fg-muted">/ {useStream ? "On air" : offAir ? "Off air" : "On air"}</span>
          <span
            data-testid="radio-mode"
            className={cx(
              "ml-1 rounded-sm border px-1.5 py-0.5 font-mono text-[0.7rem] tracking-wide",
              useStream ? "border-flare text-flare-text" : "border-ink-500 text-fg-muted",
            )}
          >
            {useStream ? "LIVE STREAM" : "SHARED CLOCK"}
          </span>
        </p>
        <h1 className="text-[2.5rem] font-extrabold leading-[0.95] sm:text-5xl">ONUS Late Night Radio</h1>
        <span className="tape-rule" aria-hidden />
        <p className="max-w-2xl text-fg-soft">
          One station for everyone. Songs are sent in by the people who made them, and {HOST_NAME}, the station's host, talks between them. Wherever you are, you hear the
          same second as everyone else.
        </p>
      </header>

      <StreamPlayer
        playing={useStream && tunedIn}
        volume={volume}
        onFail={() => setStreamFailedAt(Date.now())}
        onProgramTime={setStreamPdt}
        onBlocked={() => {
          setTunedIn(false);
          setBlocked(true);
        }}
      />
      {useStream && showing ? (
        <section aria-labelledby="now-h" className="mt-10">
          <p className="label flex items-center gap-2 text-flare-text">
            <RadioIcon className="h-4 w-4" aria-hidden /> {showing.kind === "live" ? "Live on the mic" : "Now playing on the live stream"}
          </p>
          <h2 id="now-h" className="mt-2 text-3xl font-extrabold leading-[0.95] normal-case [overflow-wrap:anywhere] sm:text-5xl">
            {showing.song_id ? (
              <Link to={`/songs/${showing.song_id}`} className="hover:text-accent-text hover:underline">
                {showing.title ?? "Untitled"}
              </Link>
            ) : (
              (showing.title ?? (showing.kind === "voice" ? "On the mic" : showing.kind === "live" ? "Live on air" : "The ONUS stream"))
            )}
          </h2>
          {!showing.handle && showing.artist && <p className="mt-2 font-mono text-sm text-fg-muted">{showing.artist}</p>}
          {showing.handle && (
            <p className="mt-2 font-mono text-sm text-fg-muted">
              by{" "}
              <Link to={`/u/${showing.handle}`} className="link text-fg-soft">
                @{showing.handle}
              </Link>
            </p>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {tunedIn ? (
              <Button size="lg" variant="secondary" onClick={pause}>
                <Pause className="h-5 w-5" aria-hidden /> Pause
              </Button>
            ) : (
              <Button size="lg" onClick={tuneInStream}>
                <Play className="h-5 w-5" aria-hidden /> Tune in
              </Button>
            )}
            <VolumeControl value={volume} onChange={changeVolume} />
            {showing.song_id && <RadioLike songId={showing.song_id} />}
          </div>
          {blocked && (
            <p role="status" className="mt-3 text-sm text-warn">
              Your browser stopped the sound before it started. Press Tune in again.
            </p>
          )}
          {!tunedIn && !blocked && <p className="mt-3 text-sm text-fg-muted">The station is coming live from the ONUS tape deck. Tune in to hear it.</p>}
        </section>
      ) : loading ? (
        <div className="mt-10">
          <PageLoading />
        </div>
      ) : showError ? (
        <ErrorState className="mt-10" error={now.error} onRetry={() => void now.refetch()} />
      ) : offAir ? (
        <EmptyState
          variant="flyer"
          className="mt-8"
          kicker="Dead air"
          title="The station's off the air"
          body={
            !transmitterOn || featureMissing
              ? "The transmitter is switched off for now. Check back soon."
              : "No songs on the station yet. Send one of yours and it goes on the air for everyone."
          }
          tabs={
            !transmitterOn || featureMissing
              ? [{ label: "How the radio works", to: "/help#words" }]
              : user
                ? [{ label: "Send the first song", icon: <Send className="h-3.5 w-3.5" aria-hidden />, onClick: scrollToSend }]
                : [{ label: "Send the first song", icon: <Send className="h-3.5 w-3.5" aria-hidden />, to: `/auth?next=${encodeURIComponent(location.pathname)}` }]
          }
        />
      ) : cur && song ? (
        <>
          <section aria-labelledby="now-h" className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:items-start">
            <SongCoverPlate song={{ id: song.track.song_id, cover_url: song.track.cover_url ?? null }} title={song.track.title} cut="lg" className="w-56 sm:w-72 lg:w-full">
              {playing && (
                <>
                  <ListeningTape className="absolute -left-2 -top-3 z-10" />
                  <SignalBars className="absolute bottom-3 right-3 h-8 rounded-sm bg-ink-950/85 p-1.5 text-flare-text" />
                </>
              )}
            </SongCoverPlate>
            <div className="min-w-0">
              <p className="label flex items-center gap-2 text-flare-text">
                {cur.kind === "song" ? (
                  <>
                    <RadioIcon className="h-4 w-4" aria-hidden /> Now playing
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4" aria-hidden /> Coming up
                  </>
                )}
              </p>
              <h2 id="now-h" className="mt-2 text-3xl font-extrabold leading-[0.95] normal-case [overflow-wrap:anywhere] sm:text-5xl">
                <Link to={`/songs/${song.track.song_id}`} className="hover:text-accent-text hover:underline">
                  {song.track.title}
                </Link>
                {song.track.explicit && <ExplicitBadge className="ml-3 -translate-y-1 sm:-translate-y-2" />}
              </h2>
              {song.track.handle && (
                <p className="mt-2 font-mono text-sm text-fg-muted">
                  by{" "}
                  <Link to={`/u/${song.track.handle}`} className="link text-fg-soft">
                    @{song.track.handle}
                  </Link>
                </p>
              )}

              <TimeLine item={cur} song={song} t={t} />

              <div className="mt-6 flex flex-wrap items-center gap-3">
                {tunedIn ? (
                  <Button size="lg" variant="secondary" onClick={pause}>
                    <Pause className="h-5 w-5" aria-hidden /> Pause
                  </Button>
                ) : (
                  <Button size="lg" onClick={tuneIn}>
                    <Play className="h-5 w-5" aria-hidden /> Tune in
                  </Button>
                )}
                <VolumeControl value={volume} onChange={changeVolume} />
                {song.track.song_id && <RadioLike songId={song.track.song_id} />}
              </div>
              {blocked && (
                <p role="status" className="mt-3 text-sm text-warn">
                  Your browser stopped the sound before it started. Press Tune in again.
                </p>
              )}
              {failedId !== null && failedId === cur.id && (
                <p role="status" className="mt-3 text-sm text-warn">
                  This song did not load. The station moves on at the next song.
                </p>
              )}
              {!tunedIn && !blocked && <p className="mt-3 text-sm text-fg-muted">Tune in to hear the station live. Pausing and tuning in again jumps back to the live moment.</p>}
              <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
                {canSpeakSafe() && (
                  <div className="w-full max-w-xs">
                    <Toggle checked={voice} onChange={changeVoice} label="Host voice" description={`${HOST_NAME} reads the lines out loud, in your device's own voice.`} />
                  </div>
                )}
                <RadioReport item={song} reported={reports.data?.includes(song.track.id) ?? false} isMine={Boolean(profile && song.track.handle === profile.handle)} />
              </div>
            </div>
          </section>

          {caption && (
            <section aria-label={`${HOST_NAME} on the mic`} className="mt-10">
              <div className="radio-caption">
                <p className="font-mono text-label font-semibold uppercase text-accent-fg">On the mic: {HOST_NAME}</p>
                <p className="radio-caption-line mt-2">{caption}</p>
              </div>
            </section>
          )}

          {upNext.length > 0 && (
            <section aria-labelledby="next-h" className="mt-12">
              <p className="label">Up next</p>
              <h2 id="next-h" className="mt-1 text-2xl font-[750]">
                Coming up on the station
              </h2>
              <span className="tape-rule" aria-hidden />
              <ol className="mt-4 divide-y divide-ink-600 border-y border-ink-600">
                {upNext.map((x) => (
                  <li key={x.id} className="flex items-center gap-4 py-3">
                    <SongCoverPlate song={{ id: x.track.song_id, cover_url: x.track.cover_url ?? null }} title={x.track.title} className="w-14" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start gap-2">
                        <Link to={`/songs/${x.track.song_id}`} className="link line-clamp-2 font-semibold">
                          {x.track.title}
                        </Link>
                        {x.track.explicit && <ExplicitBadge className="mt-0.5" />}
                      </div>
                      {x.track.handle && (
                        <p className="font-mono text-xs text-fg-muted">
                          <Link to={`/u/${x.track.handle}`} className="hover:text-fg hover:underline">
                            @{x.track.handle}
                          </Link>
                        </p>
                      )}
                    </div>
                    <p className="shrink-0 font-mono text-xs text-fg-muted">{startsIn(x.starts_ms - t)}</p>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </>
      ) : (
        <PageLoading />
      )}

      <section aria-labelledby="send-h" className="mt-14 border-t border-ink-600 pt-10">
        <p className="label">For creators</p>
        <h2 id="send-h" tabIndex={-1} className="mt-1 text-2xl font-[750] focus:outline-none">
          Send a song to the radio
        </h2>
        <span className="tape-rule" aria-hidden />
        <p className="mt-4 max-w-2xl text-fg-soft">
          Add one of your ONUS songs to the station with the audio file you downloaded from your own Suno account. It joins the shuffle for everyone, and {HOST_NAME} will
          introduce it. The file also goes on the song's page, so it can play in the ONUS app. You can take it off the radio at any time.
        </p>
        <div className="mt-6 max-w-xl">
          {!user ? (
            <ButtonLink to={`/auth?next=${encodeURIComponent(location.pathname)}`}>Sign in to send a song</ButtonLink>
          ) : status.data?.uploads ? (
            <RadioSendForm uid={user.id} />
          ) : (
            <p className="text-sm text-fg-muted">{status.isLoading ? "Checking the transmitter..." : "Sending songs opens when the station is switched on."}</p>
          )}
        </div>
        {user && <MyRadioTracks uid={user.id} />}
      </section>
    </div>
  );
}

function canSpeakSafe(): boolean {
  return typeof window === "undefined" ? true : canSpeak();
}

function TimeLine({ item, song, t }: { item: RadioItem; song: RadioItem; t: number }) {
  if (item.kind === "host") {
    const left = Math.max(0, (item.ends_ms - t) / 1000);
    return <p className="mt-5 font-mono text-sm text-fg-muted">{`${HOST_NAME} is on the mic. The song starts in ${clockText(left)}.`}</p>;
  }
  const total = song.track.duration_ms / 1000;
  const done = Math.min(total, offsetSeconds(item, t));
  const pct = total > 0 ? (done / total) * 100 : 0;
  return (
    <div className="mt-5 max-w-xl">
      <div className="h-1.5 w-full bg-ink-700" aria-hidden>
        <div className="h-full bg-flare" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-2 flex justify-between font-mono text-sm tabular-nums text-fg-muted">
        <span>
          <span className="sr-only">Played </span>
          {clockText(done)} <span className="text-fg-subtle">of {clockText(total)}</span>
        </span>
        <span>{clockText(total - done)} left</span>
      </p>
    </div>
  );
}

function VolumeControl({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const Icon = value === 0 ? VolumeX : value < 50 ? Volume1 : Volume2;
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm text-fg-soft">
      <Icon className="h-5 w-5 shrink-0" aria-hidden />
      <span className="sr-only">Volume</span>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={`${value} percent`}
        className="radio-volume w-32"
      />
    </label>
  );
}

function RadioReport({ item, reported, isMine }: { item: RadioItem; reported: boolean; isMine: boolean }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<null | { hidden: boolean }>(null);
  if (isMine) return null;
  if (!user) {
    return (
      <Link to={`/auth?next=${encodeURIComponent(location.pathname)}`} className="btn-quiet">
        <Flag className="h-3.5 w-3.5" aria-hidden /> Report this song
      </Link>
    );
  }
  if (reported && !open) {
    return (
      <p className="inline-flex items-center gap-1.5 text-sm text-fg-muted">
        <Flag className="h-3.5 w-3.5" aria-hidden /> You reported this song
      </p>
    );
  }
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      setDone(await reportRadioTrack(item.track.id, reason));
      await Promise.all([qc.invalidateQueries({ queryKey: radioKeys.myReports(user.id) }), qc.invalidateQueries({ queryKey: radioKeys.now })]);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };
  const close = () => {
    setOpen(false);
    setError(null);
    setReason("");
    setDone(null);
  };
  return (
    <>
      <button type="button" className="btn-quiet" onClick={() => setOpen(true)}>
        <Flag className="h-3.5 w-3.5" aria-hidden /> Report this song
      </button>
      <Modal
        open={open}
        onClose={close}
        title={done ? "Thanks for the report" : `Report ${item.track.title}?`}
        description={
          done
            ? done.hidden
              ? "That was the third report, so the song is off the air until someone reviews it."
              : `Reports are private. When ${RADIO_REPORTS_TO_HIDE} people report a song, it goes off the air until someone reviews it.`
            : "Report a song that is not the sender's own work, or breaks the ONUS rules. Each person can report a song once."
        }
        footer={
          done ? (
            <Button onClick={close}>Done</Button>
          ) : (
            <>
              <Button variant="ghost" onClick={close}>
                Cancel
              </Button>
              <Button onClick={send} loading={busy}>
                Send report
              </Button>
            </>
          )
        }
      >
        {!done && <TextArea label="What is wrong?" optional value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} />}
        {error && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {error}
          </p>
        )}
      </Modal>
    </>
  );
}

/** The big heart on the radio card: likes the song on air, same as on its song page. */
function RadioLike({ songId }: { songId: string }) {
  const stats = useSongStats([songId]);
  const liked = useLikedSet("song", [songId]);
  return <LikeButton key={songId} kind="song" id={songId} liked={Boolean(liked.data?.has(songId))} count={stats.data?.get(songId)?.like_count} size="lg" showLabel />;
}
