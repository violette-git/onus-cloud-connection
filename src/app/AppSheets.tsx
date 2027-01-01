/** What is inside each slide-up sheet. */
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarHeart, Clapperboard, Code, ArrowDown, ArrowLeftRight, ArrowRight, ArrowUp, AudioLines, Check, Disc3, Gift, HandHeart, Heart, ListEnd, ListMusic, ListPlus, MessageSquareText, Mic, Moon, Plus, Quote, Radio, Repeat2, ScrollText, Send, Share2, User, Users, Waypoints, X } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { SongCoverPlate } from "../components/CoverPlate";
import { CommentTree } from "../components/conversation/CommentTree";
import { SongVoteBar } from "../components/conversation/SongVoteBar";
import { EMBED_LABEL, EmbedDialog, useSongEmbed } from "../components/embed/EmbedCode";
import { MadeTags, MadeTagsView } from "../components/MadeTags";
import { PlaylistForm, addSongToPlaylist, togetherLine, useMyPlaylists } from "../components/Playlists";
import { BlockSchedule } from "../components/radio-player/ChannelPicker";
import { useRadioPlayer } from "../components/radio-player/RadioPlayerProvider";
import { ReportButton } from "../components/ReportButton";
import { RepostLazy } from "../components/repost/RepostButton";
import { SendSongLazy } from "../components/send/SendSongButton";
import { SleepChoices } from "../components/SleepTimer";
import { ErrorState, PageLoading } from "../components/States";
import { useToast } from "../components/Toast";
import { Button, cx } from "../components/ui";
import { useSignInRedirect } from "../hooks/useSocial";
import { friendlyError } from "../lib/errors";
import { getSongLyrics, lyricsKeys } from "../lib/features/lyrics";
import { cardLines, lyricRows } from "../lib/features/new/lyricCard";
import { startsIn } from "../lib/features/radio";
import { useSleep } from "../lib/sleepTimer";
import { supabase } from "../lib/supabase";
import { track } from "../lib/track";
import type { Playlist } from "../lib/types";
import { Lead, Note } from "./parts";
import { Sheet, isPlayer, useSheet, type BesideState } from "./sheets";
import { usePlayables, useSongById } from "./songs";
import { useSongs } from "./SongPlayer";
import { songOn } from "./context";
import { useVote } from "./useVote";
import { WakeLead, WakeSheet } from "./WakeSheet";
import { useShows } from "../lib/myOnus";

export function AppSheets() {
  const { open, close } = useSheet();
  if (!open) return null;
  const key = `${open.name}:${open.id ?? ""}`;
  switch (open.name) {
    case "comments":
      return open.id ? <CommentsSheet key={key} id={open.id} onClose={close} /> : null;
    case "more":
      return <MoreSheet key={key} id={open.id ?? null} onClose={close} />;
    case "addto":
      return open.id ? <AddToSheet key={key} id={open.id} onClose={close} /> : null;
    case "send":
      return open.id ? <PassOnSheet key={key} id={open.id} how="send" onClose={close} /> : null;
    case "repost":
      return open.id ? <PassOnSheet key={key} id={open.id} how="repost" onClose={close} /> : null;
    case "next":
      return <NextSheet key={key} onClose={close} />;
    case "queue":
      return <QueueSheet key={key} onClose={close} />;
    case "make":
      return <MakeSheet key={key} onClose={close} />;
    case "sleep":
      return <SleepSheet key={key} onClose={close} />;
    case "wake":
      return <WakeSheet key={key} onClose={close} />;
    default:
      return null;
  }
}

function SleepSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Sleep timer" onClose={onClose}>
      <div className="px-4 pb-6">
        <SleepChoices onPick={onClose} />
      </div>
    </Sheet>
  );
}

/** Opens the sleep timer, and says how long is left while it runs. */
function SleepLead() {
  const sheet = useSheet();
  const sleep = useSleep();
  return <Lead icon={<Moon aria-hidden />} title="Sleep timer" note={sleep.on ? `The sound stops ${sleep.text}` : "Stop the sound after a while"} onClick={() => sheet.show("sleep")} />;
}

const byLine = (title: string, handle: string | null | undefined) => (handle ? `${title} by @${handle}` : title);

function CommentsSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const q = useSongById(id);
  // Fixed while the sheet is open: a box that comes and goes under someone's typing helps nobody.
  const s = useSongs();
  const radio = useRadioPlayer();
  const [moments] = useState<boolean | "radio">(() => (songOn(s).id === id ? true : radio.info.songId === id ? "radio" : false));
  return (
    <Sheet title="Talk about this song" note={q.data ? byLine(q.data.title, q.data.owner?.handle) : undefined} onClose={onClose} tall beside>
      <Talk id={id} moments={moments} />
    </Sheet>
  );
}
/** The comments on a song, in a sheet or beside the player. On the radio their moments are the second the station is at. */
function Talk({ id, moments }: { id: string; moments: boolean | "radio" }) {
  const q = useSongById(id);
  return (
    <div className="px-4 pb-4">
      {q.data ? <CommentTree songId={id} ownerId={q.data.owner_id} compact moments={moments} /> : q.isError ? <ErrorState compact error={q.error} onRetry={() => void q.refetch()} /> : q.isSuccess ? <p className="oa-note">This song is not on ONUS any more.</p> : <PageLoading />}
    </div>
  );
}

/** The other half of an open fold: what is next or the queue, or the comments on the song that is on. */
export function Beside({ beside: b }: { beside: BesideState }) {
  const p = useRadioPlayer();
  const s = useSongs();
  const q = useSongById(b.view === "talk" ? b.talk : null);
  const note = b.view === "talk" ? (q.data ? byLine(q.data.title, q.data.owner?.handle) : "") : b.list === "next" ? `On ${p.channelName}` : queueNote(s);
  return (
    <aside className="oa-beside" aria-label="Beside the player" ref={b.box}>
      <div className="oa-besidehead">
        <span className="oa-seg" role="group" aria-label="What to show here">
          <button type="button" aria-pressed={b.view === "list"} onClick={() => b.show("list")}>
            {b.list === "next" ? "Up next" : "Queue"}
          </button>
          <button type="button" aria-pressed={b.view === "talk"} onClick={() => b.show("talk")}>
            Talk
          </button>
        </span>
        <p className="oa-note truncate">{note}</p>
      </div>
      <div className="oa-scroll" key={b.view}>
        {b.view === "list" ? (
          b.list === "next" ? (
            <UpNext />
          ) : (
            <Queue />
          )
        ) : (
          <>
            {b.behind && (
              <button type="button" className="oa-lead oa-caught" onClick={b.catchUp}>
                <ArrowRight aria-hidden />
                <span className="oa-leadtext">
                  <b>A new song is on. Talk about that one</b>
                  <small>What you typed here stays with this song.</small>
                </span>
              </button>
            )}
            {b.talk ? <Talk key={b.talk} id={b.talk} moments={b.list === "queue" ? true : "radio"} /> : <Note>Comments open here when an ONUS song is on.</Note>}
          </>
        )}
      </div>
    </aside>
  );
}

function MoreSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const q = useSongById(id);
  const song = q.data;
  const s = useSongs();
  const sheet = useSheet();
  const toast = useToast();
  const files = usePlayables(id ? [id] : []);
  const hasFile = Boolean(id && files.data?.has(id));
  const lyrics = useQuery({ queryKey: lyricsKeys.song(id ?? ""), queryFn: () => getSongLyrics(id!), enabled: Boolean(id), staleTime: 60_000, retry: 0 });
  const { user } = useAuth();
  const owner = song && user?.id === song.owner_id ? user.id : null;
  const hasLyrics = Boolean(song && (song.share_lyrics !== false || owner) && lyrics.data && cardLines(lyricRows(lyrics.data.lyrics)).length);
  const elsewhere = useSongEmbed(id, owner ? { hasFile } : null);
  const radio = useRadioPlayer();
  const { pathname } = useLocation();
  const [embed, setEmbed] = useState<"song" | "station" | null>(null);
  const closeEmbed = useCallback(() => setEmbed(null), []);
  const share = async () => {
    if (!song) return;
    // Links always open the public website, whichever address the app itself runs on.
    const url = `https://onus.social/songs/${song.id}`;
    try {
      if (navigator.share) await navigator.share({ title: song.title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success("Link copied.");
      }
      track("share", { props: { via: "link" } });
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(url);
        toast.success("Link copied.");
      } catch {
        toast.error(`Copy did not work here. The link is ${url}`);
      }
    }
  };
  return (
    <Sheet title={song?.title ?? (id ? "This song" : "ONUS Radio")} note={song?.owner ? `@${song.owner.handle}` : undefined} onClose={onClose}>
      {id && (
        <div className="px-4 pb-4 pt-1">
          <SongVoteBar songId={id} ownerId={song?.owner_id} compact />
        </div>
      )}
      {id && (
        <>
          {hasFile && song && <Lead icon={<ListMusic aria-hidden />} title="Play next" end={null} onClick={() => void s.add(song, "next").then(onClose)} />}
          {hasFile && song && <Lead icon={<ListEnd aria-hidden />} title="Add to the end of the queue" end={null} onClick={() => void s.add(song, "last").then(onClose)} />}
          <Lead icon={<Send aria-hidden />} title="Send to a friend" note="It plays right in your messages" onClick={() => sheet.show("send", id)} />
          {song && user?.id !== song.owner_id && <Lead icon={<Repeat2 aria-hidden />} title="Repost" note="It shows up for your followers" onClick={() => sheet.show("repost", id)} />}
          <Lead icon={<ListPlus aria-hidden />} title="Add to a playlist" onClick={() => sheet.show("addto", id)} />
          <Lead icon={<Disc3 aria-hidden />} title="Song page" note="Credits, style, lyrics, family tree" onClick={() => sheet.leave(`/songs/${id}`)} />
          {song?.owner && <Lead icon={<User aria-hidden />} title={`@${song.owner.handle}`} note="Their songs, posts and playlists" onClick={() => sheet.leave(`/u/${song.owner!.handle}`)} />}
          <Lead icon={<Share2 aria-hidden />} title="Share outside ONUS" end={null} onClick={() => void share()} />
          {hasLyrics && <Lead icon={<Quote aria-hidden />} title="Make a lyric card" note="A picture of a few lines" onClick={() => sheet.leave(`/songs/${id}#lyric-card`)} />}
          {song && elsewhere.offered && <Lead icon={<Code aria-hidden />} title={EMBED_LABEL} note="A small player for a site or blog" onClick={() => setEmbed("song")} />}
          {hasFile && song && user?.id === song.owner_id && <Lead icon={<Clapperboard aria-hidden />} title="Make a video clip" note="15 seconds for TikTok, Reels and Shorts" onClick={() => sheet.leave(`/songs/${id}#clip`)} />}
        </>
      )}
      <SleepLead />
      <WakeLead />
      <Lead icon={<Radio aria-hidden />} title="Station, schedule and host voice" note="Also where you send a song to the radio" onClick={() => sheet.leave("/radio/station")} />
      {pathname !== "/player" && isPlayer(pathname) && <Lead icon={<Code aria-hidden />} title="Put this station on a website" note={radio.channelName} onClick={() => setEmbed("station")} />}
      {embed === "song" && song && <EmbedDialog target={{ kind: "song", id: song.id }} title={song.title} artist={elsewhere.artist} plays={elsewhere.plays} owner={owner} onClose={closeEmbed} />}
      {embed === "station" && <EmbedDialog target={{ kind: "radio", channel: radio.channelId }} title={radio.channelName} onClose={closeEmbed} />}
      {id && (
        <div className="border-t border-ink-600 px-4 pt-3">
          <ReportButton targetType="song" targetId={id} label="Report this song" />
        </div>
      )}
    </Sheet>
  );
}

/** Send the song to a friend, or pass it on to your followers, in ONUS itself. */
function PassOnSheet({ id, how, onClose }: { id: string; how: "send" | "repost"; onClose: () => void }) {
  const { user } = useAuth();
  const toSignIn = useSignInRedirect();
  const q = useSongById(id);
  const Panel = how === "send" ? SendSongLazy : RepostLazy;
  return (
    <Sheet title={how === "send" ? "Send to a friend" : "Repost this song"} onClose={onClose} tall={how === "send"}>
      <div className="px-4 pb-6 pt-1">
        {!user ? (
          <>
            <p className="oa-note">{how === "send" ? "Sign in to send songs to your friends on ONUS." : "Sign in to repost songs."}</p>
            <Button className="mt-4" onClick={toSignIn}>
              Sign in
            </Button>
          </>
        ) : q.data ? (
          <Panel song={q.data} onDone={onClose} />
        ) : q.isError ? (
          <ErrorState compact error={q.error} onRetry={() => void q.refetch()} />
        ) : q.isSuccess ? (
          <p className="oa-note">This song is not on ONUS any more.</p>
        ) : (
          <PageLoading />
        )}
      </div>
    </Sheet>
  );
}

function AddToSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const { user } = useAuth();
  const toSignIn = useSignInRedirect();
  const toast = useToast();
  const qc = useQueryClient();
  const vote = useVote(id);
  const lists = useMyPlaylists();
  const inside = useQuery({
    queryKey: ["app-in-playlists", user?.id, id, (lists.data ?? []).map((p) => p.id).join()],
    enabled: Boolean(user) && (lists.data?.length ?? 0) > 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("playlist_songs")
        .select("playlist_id")
        .eq("song_id", id)
        .in("playlist_id", (lists.data ?? []).map((p) => p.id));
      if (error) throw error;
      return new Set(((data ?? []) as Array<{ playlist_id: string }>).map((r) => r.playlist_id));
    },
  });
  const [busy, setBusy] = useState<string | null>(null);
  const [making, setMaking] = useState(false);

  const add = async (p: Pick<Playlist, "id" | "title">) => {
    setBusy(p.id);
    const err = await addSongToPlaylist(p.id, id);
    setBusy(null);
    if (err && err.code !== "23505") return toast.error(friendlyError(err));
    toast.show(err ? `Already in ${p.title}.` : `Added to ${p.title}.`);
    await Promise.all([qc.invalidateQueries({ queryKey: ["playlist-songs", p.id] }), qc.invalidateQueries({ queryKey: ["app-in-playlists"] }), qc.invalidateQueries({ queryKey: ["app-playlist-covers"] })]);
  };

  return (
    <Sheet title="Add to a playlist" onClose={onClose}>
      {!user ? (
        <div className="px-4 pb-4">
          <p className="oa-note">Sign in to keep songs. Your likes and playlists follow you to the website and the car.</p>
          <Button className="mt-4" onClick={toSignIn}>
            Sign in
          </Button>
        </div>
      ) : making ? (
        <div className="px-4 pb-4">
          <PlaylistForm
            submitLabel="Make it and add this song"
            onCreated={(pid) => {
              setMaking(false);
              void add({ id: pid, title: "your new playlist" });
            }}
          />
        </div>
      ) : (
        <>
          <Lead icon={<Heart className={cx(vote.liked && "fill-current text-flare")} aria-hidden />} title="Liked songs" note="Same as pressing the heart" pressed={vote.liked} end={vote.liked ? <Check aria-hidden /> : null} onClick={() => void vote.press(1)} />
          {(lists.data ?? []).map((p) => {
            const there = inside.data?.has(p.id) ?? false;
            return <Lead key={p.id} icon={<ListMusic aria-hidden />} title={p.title} note={busy === p.id ? "Adding" : togetherLine(p) ?? undefined} pressed={there} end={there ? <Check aria-label="Already in it" /> : null} onClick={() => !there && !busy && void add(p)} />;
          })}
          {lists.isError && <Note>Your playlists could not load right now.</Note>}
          <Lead icon={<Plus aria-hidden />} title="New playlist" end={null} onClick={() => setMaking(true)} />
        </>
      )}
    </Sheet>
  );
}

function NextSheet({ onClose }: { onClose: () => void }) {
  const p = useRadioPlayer();
  return (
    <Sheet title={`Up next on ${p.channelName}`} onClose={onClose} tall beside>
      <UpNext />
    </Sheet>
  );
}
/** What the station plays next, in a sheet or beside the player. */
function UpNext() {
  const p = useRadioPlayer();
  const sheet = useSheet();
  const next = p.items
    .slice((p.at?.index ?? 0) + 1)
    .filter((x) => x.kind === "song" && x.id !== p.song?.id)
    .slice(0, 6);
  return (
    <>
      {p.useStream ? (
        <Note>The station is coming live from the ONUS tape deck, so what plays next is up to the deck.</Note>
      ) : next.length ? (
        <ul>
          {next.map((x) => (
            <li key={x.id} className="oa-row">
              <button type="button" className="oa-main" onClick={() => sheet.leave(`/songs/${x.track.song_id}`)}>
                <SongCoverPlate song={{ id: x.track.song_id, cover_url: x.track.cover_url ?? null }} title={x.track.title} tags={false} className="oa-th" />
                <span className="oa-txt">
                  <b>{x.track.title}</b>
                  <small>
                    <MadeTags id={x.track.song_id} />
                    {x.track.handle && <span className="truncate">@{x.track.handle}</span>}
                  </small>
                </span>
              </button>
              <span className="oa-end">{startsIn(x.starts_ms - p.t).replace("in about ", "")}</span>
            </li>
          ))}
        </ul>
      ) : (
        <Note>Nothing is lined up yet.</Note>
      )}
      <Note>Everyone hears the same second, so there is no skipping here.</Note>
      {p.channelId === "featured" ? (
        <Lead icon={<CalendarHeart aria-hidden />} title="Add your song of the month" note="One a month from each artist" onClick={() => sheet.leave("/radio/station?ch=featured#featured-h")} />
      ) : (
        <Lead icon={<Mic aria-hidden />} title="Send a song to the radio" onClick={() => sheet.leave("/radio/station#send-h")} />
      )}
      <div className="oa-embed px-4">
        <BlockSchedule />
      </div>
    </>
  );
}

const queueNote = ({ queue: { list, from } }: ReturnType<typeof useSongs>) => (list.length ? `${from || "Your queue"}, ${list.length} ${list.length === 1 ? "song" : "songs"}` : undefined);

function QueueSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Your queue" note={queueNote(useSongs())} onClose={onClose} tall beside>
      <Queue />
    </Sheet>
  );
}
/** The queue, in a sheet or beside the player. */
function Queue() {
  const s = useSongs();
  const { list, index } = s.queue;
  // Opens at the song that is on, not at the top of a long list. Beside the player it stays open while songs
  // change, and then it only follows when the listener has not scrolled away from the song that is on.
  const here = useRef<HTMLLIElement>(null);
  const opened = useRef(false);
  useEffect(() => {
    const row = here.current?.getBoundingClientRect();
    const box = here.current?.closest(".oa-scroll");
    if (!row || !box) return;
    const b = box.getBoundingClientRect();
    if (!opened.current || (row.bottom > b.top - 100 && row.top < b.bottom + 100)) box.scrollTop += row.top - b.top - (b.height - row.height) / 2;
    opened.current = true;
  }, [index]);
  return (
    <>
      {s.borrowed ? (
        <Note>Your car started these songs, so the queue lives there. Play any song here to make your own.</Note>
      ) : !list.length ? (
        <Note>Nothing here yet. Play any song, or press the three dots beside one and choose Play next.</Note>
      ) : (
        <ul>
          {list.map((t, i) => {
            const cur = i === index;
            return (
              <li key={t.id} ref={cur ? here : undefined} className="oa-row" data-on={cur || undefined} data-past={i < index || undefined}>
                <button type="button" className="oa-main" onClick={() => (cur ? s.toggle() : s.jump(t.id))} aria-current={cur || undefined} aria-label={`${cur && s.playing ? "Pause" : "Play"} ${t.title}`}>
                  <SongCoverPlate song={{ id: t.id, cover_url: t.cover_url }} title={t.title} tags={false} className="oa-th" />
                  <span className="oa-txt">
                    <b>{t.title}</b>
                    <small>
                      <MadeTagsView song={t} />
                      {t.handle && <span className="truncate">@{t.handle}</span>}
                    </small>
                  </span>
                </button>
                {cur ? (
                  <span className="oa-end">
                    <AudioLines className="h-5 w-5 text-accent-text" aria-label="Playing now" />
                  </span>
                ) : (
                  <>
                    <button type="button" className="oa-tap oa-thin" onClick={() => s.move(t.id, -1)} disabled={i === 0} aria-label={`Move ${t.title} up`}>
                      <ArrowUp className="h-5 w-5" aria-hidden />
                    </button>
                    <button type="button" className="oa-tap oa-thin" onClick={() => s.move(t.id, 1)} disabled={i === list.length - 1} aria-label={`Move ${t.title} down`}>
                      <ArrowDown className="h-5 w-5" aria-hidden />
                    </button>
                    <button type="button" className="oa-tap oa-thin" onClick={() => s.remove(t.id)} aria-label={`Take ${t.title} out of the queue`}>
                      <X className="h-5 w-5" aria-hidden />
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/** Everything a person can add or make, one tap from the + on every tab. */
export const MAKE: Array<{ to: string; title: string; note?: string; icon: typeof Plus }> = [
  { to: "/songs/new", title: "Add songs", note: "Files, a ZIP or Suno links, one or many at once", icon: Plus },
  { to: "/radio/station#send-h", title: "Send a song to the radio", icon: Radio },
  { to: "/radio/station?ch=featured#featured-h", title: "Add your song of the month", note: "One song a month on ONUS Featured", icon: CalendarHeart },
  { to: "/swap#yours", title: "Get three reviews", note: "Review swap: three for you, then three back", icon: ArrowLeftRight },
  { to: "/feed", title: "Write a post", icon: MessageSquareText },
  { to: "/forum/new", title: "Start a forum topic", icon: ScrollText },
  { to: "/collabs/new", title: "Ask for a collab", icon: Users },
  { to: "/rooms/new", title: "Open a room", icon: HandHeart },
  { to: "/requests/new", title: "Request a song", icon: Mic },
  { to: "/recipes/new", title: "Share a prompt recipe", icon: ScrollText },
  { to: "/relays/new", title: "Start a prompt relay", icon: Waypoints },
  { to: "/seals/new", title: "Seal a song as a gift", icon: Gift },
];

function MakeSheet({ onClose }: { onClose: () => void }) {
  const shows = useShows();
  const sheet = useSheet();
  return (
    <Sheet title="Add or make" onClose={onClose}>
      {MAKE.filter((m) => shows(m.to)).map((m) => (
        <Lead key={m.to} icon={<m.icon aria-hidden />} title={m.title} note={m.note} onClick={() => sheet.leave(m.to)} />
      ))}
      <p className="px-4 pt-3 text-sm text-fg-muted">
        Not sure? <Link to="/make" replace className="link">See what each one does</Link>
      </p>
    </Sheet>
  );
}
