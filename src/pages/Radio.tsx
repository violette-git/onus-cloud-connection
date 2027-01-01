/**
 * ONUS Radio, 24/7. One station with a few channels, the same for everyone: the database keeps a
 * shared schedule per channel and every listener seeks to the same second of it. The flagship channel
 * can also come live from the Tape Deck stream. Channels and their time blocks (Late Night, First
 * Light and so on) come from radio_lineup(); /radio?ch=<id> opens a channel. Between songs the channel's host says a line (shown as
 * a big caption, and spoken by an AI voice when the hosts are on, see hostBreak.ts).
 *
 * Browsers only start sound after a tap, so nothing plays until Tune in. Pausing and tuning in again
 * jumps back to the live moment. The station re-syncs at every song and when the tab comes back.
 *
 * This page is a view: the sound, the station clock and the stream live in the site-wide player
 * (src/components/radio-player/RadioPlayerProvider.tsx), so the radio keeps playing on other pages.
 */
import { HOSTS_CREDIT } from "../components/radio-player/hostBreak";
import { GuideLink } from "../components/GuideLink";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Flag, Mic, Pause, Play, Radio as RadioIcon, Send } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { SongCoverPlate } from "../components/CoverPlate";
import { Modal } from "../components/Dialog";
import { TextArea, Toggle } from "../components/Field";
import { ListeningTape } from "../components/OnAir";
import { MomentPeek, MomentTicks, useMomentMarks } from "../components/MomentMarks";
import { MyRadioTracks, RadioSendForm } from "../components/RadioSend";
import { RadioVoicePanel } from "../components/RadioVoicePanel";
import { ExplicitBadge } from "../components/SongFile";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { Button, ButtonLink, cx } from "../components/ui";
import { useRadioNow, useRadioPlayer } from "../components/radio-player/RadioPlayerProvider";
import { VolumeControl } from "../components/radio-player/VolumeControl";
import { BlockNow, BlockSchedule, ChannelPicker, OpeningNotice } from "../components/radio-player/ChannelPicker";
import { FeaturedPanel } from "../components/radio-player/Featured";
import { ShoutNote } from "../components/radio-player/Shoutout";
import { Specials } from "../components/radio-player/Specials";
import { WhileAway } from "../components/radio-player/WhileAway";
import { NowPlayingRoom } from "../components/conversation/NowPlayingRoom";
import { SongVoteBar } from "../components/conversation/SongVoteBar";
import { friendlyError } from "../lib/errors";
import {
  RADIO_REPORTS_TO_HIDE,
  clockText,
  fetchRadioStatus,
  listMyRadioReports,
  offsetSeconds,
  radioKeys,
  reportRadioTrack,
  startsIn,
  type RadioItem,
} from "../lib/features/radio";
import { FLAGSHIP_CHANNEL, normalizeChannelId } from "../lib/features/radioChannels";
import { CURATOR_CHANNEL_ID } from "../lib/features/curators";
import { FEATURED_CHANNEL_ID } from "../lib/features/featured";
import { isFeatureMissing } from "../lib/features/weatherTakes";
import { InstallBanner } from "../components/InstallApp";
import { MadeTags } from "../components/MadeTags";
import { PrintCover, Signal } from "../components/Signal";
import { SleepButton } from "../components/SleepTimer";
import { StationEmbedButton } from "../components/embed/EmbedCode";
import type { Sound } from "../lib/levels/levels";
import { useRadioPlace } from "../lib/radioPlace";

export default function RadioPage() {
  const { user, profile } = useAuth();
  const location = useLocation();
  const status = useQuery({ queryKey: radioKeys.status, queryFn: fetchRadioStatus, staleTime: 60_000 });
  const reports = useQuery({ queryKey: radioKeys.myReports(user?.id ?? ""), queryFn: () => listMyRadioReports(user!.id), enabled: Boolean(user) });
  // Playback lives in the site-wide player (mounted in Layout), so leaving this page keeps the station on.
  const {
    native,
    nativeState,
    nowQuery: now,
    sync,
    t,
    items,
    at,
    cur,
    song,
    songPlaying: playing,
    useStream,
    showing,
    tunedIn,
    blocked,
    failedId,
    volume,
    hosts,
    hostsAvailable,
    changeHosts,
    tuneIn,
    tuneInStream,
    pause,
    changeVolume,
    channels,
    channelId,
    channelName,
    lineupQuery,
    sound,
    measured,
  } = useRadioPlayer();
  const opening = lineupQuery.data?.opening ?? [];
  const multi = channels.length > 1;
  // Keep the address in step with the channel, so it can be shared: /radio?ch=heavy (none for the flagship).
  const [params] = useSearchParams();
  const navigate = useNavigate();
  // The channel the address asked for. One that is not open yet plays the main station, and a note says so.
  const [asked, setAsked] = useState(() => normalizeChannelId(params.get("ch")));
  const inAddress = normalizeChannelId(params.get("ch"));
  useEffect(() => {
    if (inAddress) setAsked(inAddress);
  }, [inAddress]);
  useEffect(() => {
    if (!channels.length) return;
    const want = channelId === FLAGSHIP_CHANNEL ? null : channelId;
    if ((params.get("ch") ?? null) === want) return;
    const next = new URLSearchParams(params);
    if (want) next.set("ch", want);
    else next.delete("ch");
    // Keeps the #section, so a link like /radio?ch=featured#featured-h still lands on it.
    navigate({ search: next.toString(), hash: location.hash }, { replace: true, preventScrollReset: true });
  }, [channels.length, channelId, params, navigate, location.hash]);
  const { songId: nowSongId } = useRadioNow();
  const transmitterOn = status.data?.on === true;

  /* ---------------- what to show ---------------- */
  const featureMissing = now.isError && isFeatureMissing(now.error);
  // Pending also covers the moment before the channel list answers, when the schedule has not been asked for yet.
  const loading = status.isLoading || (now.isPending && now.fetchStatus !== "paused");
  const upNext = items
    .slice((at?.index ?? 0) + 1)
    .filter((x) => x.kind === "song" && x.id !== song?.id)
    .slice(0, 4);
  const caption = cur?.line ?? null;
  const hostName = cur?.host?.name ?? sync?.now.host?.name ?? "Your host";
  const announce = tunedIn && cur?.kind === "song" ? `Now playing on ${channelName}: ${cur.track.title}${cur.track.handle ? ` by @${cur.track.handle}` : ""}` : "";
  const showError = !loading && transmitterOn && now.isError && !featureMissing;
  const offAir = !loading && !showError && (!transmitterOn || featureMissing || !sync || !sync.now.on_air);
  // The shared clock's now playing block is showing (same order as the branches below).
  const clockView = !(useStream && showing) && !loading && !showError && !offAir && Boolean(cur && song);

  // ONUS Featured takes one song a month from each artist: its box shows on that station, and when it was asked for before it opens.
  const featuredOpen = channelId === FEATURED_CHANNEL_ID;
  const showFeatured = featuredOpen || (asked === FEATURED_CHANNEL_ID && opening.some((c) => c.id === FEATURED_CHANNEL_ID));

  const scrollToSend = () => {
    const el = document.getElementById("send-h");
    el?.scrollIntoView({ block: "start" });
    el?.focus();
  };

  return (
    <div className="container-onus py-12 sm:py-16">
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      <header className="flex flex-col gap-4">
        <p className="eyebrow flex items-center gap-2">
          <span className={cx("inline-block h-2 w-2 rounded-full", offAir ? "bg-ink-500" : "bg-flare")} aria-hidden />
          ONUS Radio
          <span className="text-fg-muted">/ {useStream ? "On air" : offAir ? "Off air" : "On air"} / 24/7</span>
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
        <h1 className="text-[2.5rem] font-extrabold leading-[0.95] sm:text-5xl">ONUS Radio</h1>
        <span className="tape-rule" aria-hidden />
        <p className="max-w-2xl text-fg-soft">
          {multi
            ? `One station for everyone, on all day and all night, with ${channels.length} channels to choose from. `
            : "One station for everyone, on all day and all night. "}
          Songs are sent in by the people who made them, and an AI host talks between them. Wherever you are, you hear the same second as everyone else
          {multi ? " on your channel." : "."}
        </p>
      </header>

      <InstallBanner />
      <ChannelPicker />
      <OpeningNotice asked={asked} onSend={scrollToSend} />
      {showFeatured && <FeaturedPanel open={featuredOpen} onSend={scrollToSend} />}
      <BlockNow />
      {(useStream || clockView) && (
        <div className="mt-4">
          <StationEmbedButton channel={channelId} name={channelName} />
        </div>
      )}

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
          {measured && <Signal get={sound} line={6} className="mt-5 h-[54px] max-w-xl" />}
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
            <SleepButton wordy />
          </div>
          {showing.song_id && <SongVoteBar key={showing.song_id} songId={showing.song_id} compact className="mt-4" />}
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
      ) : offAir && transmitterOn && !featureMissing && channelId === CURATOR_CHANNEL_ID ? (
        <EmptyState
          variant="flyer"
          className="mt-8"
          kicker="Coming soon"
          title="First picks coming soon"
          body="Curators listen to songs artists send them. Their picks, and weekly challenge winners, play here for everyone."
          tabs={[
            { label: "See the curators", to: "/curators" },
            { label: "This week's challenge", to: "/challenges" },
          ]}
        />
      ) : offAir ? (
        <EmptyState
          variant="flyer"
          className="mt-8"
          kicker="Dead air"
          title={multi && transmitterOn && !featureMissing ? `${channelName} is quiet` : "The station's off the air"}
          body={
            !transmitterOn || featureMissing
              ? "The transmitter is switched off for now. Check back soon."
              : multi
                ? `No songs on ${channelName} yet. Try another channel, or send one of yours and it goes on the air for everyone.`
                : "No songs on the station yet. Send one of yours and it goes on the air for everyone."
          }
          tabs={
            !transmitterOn || featureMissing
              ? [{ label: "How the radio works", to: "/help/listen-to-the-radio" }]
              : user
                ? [{ label: "Send the first song", icon: <Send className="h-3.5 w-3.5" aria-hidden />, onClick: scrollToSend }]
                : [{ label: "Send the first song", icon: <Send className="h-3.5 w-3.5" aria-hidden />, to: `/auth?next=${encodeURIComponent(location.pathname)}` }]
          }
        />
      ) : cur && song ? (
        <>
          <section aria-labelledby="now-h" className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:items-start">
            <div className="relative w-56 sm:w-72 lg:w-full">
              <PrintCover get={sound} className="w-full">
                <SongCoverPlate song={{ id: song.track.song_id, cover_url: song.track.cover_url ?? null }} title={song.track.title} cut="lg" className="w-full">
                  {playing && <ListeningTape className="absolute -left-2 -top-3 z-10" />}
                </SongCoverPlate>
              </PrintCover>
              <OnAirPeek song={song} />
            </div>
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
              <MadeTags id={song.track.song_id} className="sr-only" />
              {song.track.handle && (
                <p className="mt-2 font-mono text-sm text-fg-muted">
                  by{" "}
                  <Link to={`/u/${song.track.handle}`} className="link text-fg-soft">
                    @{song.track.handle}
                  </Link>
                </p>
              )}

              <ShoutNote shout={song.shout} className="mt-4 max-w-xl" />

              <TimeLine item={cur} song={song} t={t} sound={measured === false ? null : sound} />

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
                <SleepButton wordy />
              </div>
              {song.track.song_id && <SongVoteBar key={song.track.song_id} songId={song.track.song_id} compact className="mt-4" />}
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
              {native && tunedIn && nativeState?.radio && nativeState.title && (
                <p className="mt-3 text-sm text-fg-muted">
                  {nativeState.playing ? "Playing on your phone: " : "Up next on your phone: "}
                  {nativeState.title}
                  {nativeState.artist ? ` by ${nativeState.artist}` : ""}
                </p>
              )}
              {!tunedIn && !blocked && <p className="mt-3 text-sm text-fg-muted">Tune in to hear the station live. Pausing and tuning in again jumps back to the live moment.</p>}
              <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
                {hostsAvailable && !native && (
                  <div className="w-full max-w-xs">
                    <Toggle checked={hosts} onChange={changeHosts} label="Hosts" description={`They talk between songs. ${HOSTS_CREDIT}`} />
                  </div>
                )}
                <RadioReport item={song} reported={reports.data?.includes(song.track.id) ?? false} isMine={Boolean(profile && song.track.handle === profile.handle)} />
              </div>
            </div>
          </section>
        </>
      ) : (
        <PageLoading />
      )}
      {native && (
        <div className="mt-10">
          <RadioVoicePanel />
        </div>
      )}
      <div className="mt-10">
        <NowPlayingRoom songId={nowSongId} voteBar={false} />
      </div>
      {clockView && (
        <>
          {caption && (
            <section aria-label={`${hostName} on the mic`} className="mt-10">
              <div className="radio-caption">
                <p className="font-mono text-label font-semibold uppercase text-accent-fg">On the mic: {hostName} (AI)</p>
                <p className="radio-caption-line mt-2">{caption}</p>
              </div>
            </section>
          )}

          {upNext.length > 0 && (
            <section aria-labelledby="next-h" className="mt-12">
              <p className="label">Up next</p>
              <h2 id="next-h" className="mt-1 text-2xl font-[750]">
                Coming up on {multi ? channelName : "the station"}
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
                        <MadeTags id={x.track.song_id} className="mt-0.5" />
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
      )}

      {channelId === FLAGSHIP_CHANNEL && <Specials className="mt-12" />}

      <WhileAway className="mt-12" />

      <BlockSchedule />

      <section aria-labelledby="send-h" className="mt-14 border-t border-ink-600 pt-10">
        <p className="label">For creators</p>
        <h2 id="send-h" tabIndex={-1} className="mt-1 text-2xl font-[750] focus:outline-none">
          Send a song to the radio
        </h2>
        <span className="tape-rule" aria-hidden />
        <p className="mt-4 max-w-2xl text-fg-soft">
          Add one of your ONUS songs to the station with the audio file you downloaded from the tool you made it with. It joins the shuffle for everyone, and the host will
          introduce it. The file also goes on the song's page, so it can play in the ONUS app. You can take it off the radio at any time. A song that has never been on can have its{" "}
          <Link to="/radio-hours" className="link">
            first play at an hour you pick
          </Link>
          .
        </p>
        <GuideLink to="song-on-the-radio" className="mt-3">How a song gets on the radio</GuideLink>
        <div className="mt-6 max-w-xl">
          {!user ? (
            <ButtonLink to={`/auth?next=${encodeURIComponent(`${location.pathname}#send-h`)}`}>Sign in to send a song</ButtonLink>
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

/** The comments that point at a second of the song on air: the same read as the ones under the player. */
const useAirMarks = (song: RadioItem) => useMomentMarks(song.track.song_id, true, String(song.id));

/** The words of the comment the song is passing, on its cover, for whoever hears it. */
function OnAirPeek({ song }: { song: RadioItem }) {
  const here = useRadioPlace()(song.track.song_id);
  return <MomentPeek marks={useAirMarks(song)} at={here?.at ?? 0} playing={here?.heard === true} className="absolute inset-x-2 bottom-2 z-10" />;
}

/** sound: what the strip over the bar follows, or null for a song with no levels, which keeps the plain bar. */
function TimeLine({ item, song, t, sound }: { item: RadioItem; song: RadioItem; t: number; sound: (() => Sound | null) | null }) {
  const marks = useAirMarks(song);
  if (item.kind === "host") {
    const left = Math.max(0, (item.ends_ms - t) / 1000);
    return (
      <div className="mt-5 max-w-xl">
        {sound && <Signal get={sound} line={6} className="h-[54px]" />}
        <p className="mt-2 font-mono text-sm text-fg-muted">{`${item.host?.name ?? "The host"} is on the mic. The song starts in ${clockText(left)}.`}</p>
      </div>
    );
  }
  const total = song.track.duration_ms / 1000;
  const done = Math.min(total, offsetSeconds(item, t));
  const pct = total > 0 ? (done / total) * 100 : 0;
  return (
    <div className="mt-5 max-w-xl">
      {sound && <Signal get={sound} className="h-12" />}
      <div className="relative h-1.5 w-full bg-ink-700" aria-hidden>
        <div className="h-full bg-flare" style={{ width: `${pct}%` }} />
        <MomentTicks marks={marks} length={total} className="inset-x-0 top-0 h-3" />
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

