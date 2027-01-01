/** The four tabs beside Listen, and the app's own list pages: search, Liked songs, played lately. */
import { useMemo, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  Bell,
  BookOpen,
  CalendarClock,
  CalendarDays,
  ChartColumn,
  CircleHelp,
  Flag,
  Flame,
  Gift,
  Heart,
  History,
  MessageCircle,
  ListMusic,
  Mic,
  PhoneCall,
  Music2,
  Play,
  Plus,
  Radio,
  Scale,
  Search,
  Settings,
  ShieldCheck,
  Shuffle,
  Smile,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Trophy,
  UserPlus,
  Users,
  Vote,
} from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { Avatar } from "../components/Avatar";
import { CoverPlate } from "../components/CoverPlate";
import { DaysCard } from "../components/DaysCard";
import { MyTokensCard } from "../components/tokens/Token";
import { NewPlaylistButton, togetherLine, useMyPlaylists } from "../components/Playlists";
import { ErrorState } from "../components/States";
import { HowTrendingWorks } from "../components/Trending";
import { useToast } from "../components/Toast";
import { ButtonLink } from "../components/ui";
import { useDebounced } from "../hooks/useDebounced";
import { useChart, useTrendingSongs, useWhoToFollow } from "../hooks/useDiscovery";
import { useMySongs } from "../hooks/useSocial";
import { useWaiting } from "../hooks/useWaiting";
import { GENRE_PRESETS } from "../lib/constants";
import { chatKeys, lastMessages, listChatRooms } from "../lib/features/chat";
import { messageAuthor, snippet } from "../lib/features/chatLogic";
import { countText, kindWords } from "../lib/features/new/waiting";
import { DISCORD_INVITE } from "../lib/features/discordWidget";
import { useFlag } from "../lib/flags";
import { displayName, timeAgo } from "../lib/format";
import { cyrb53 } from "../lib/hash";
import { PLATE_INKS } from "../lib/plate";
import { PLAYLIST_SONG_SELECT, PROFILE_CARD, SONG_SELECT } from "../lib/selects";
import { supabase } from "../lib/supabase";
import { chartWords, type ChartKind } from "../lib/charts";
import { chartFrom, CHART, EXPLORE_TOP, HOME_TOP, NEXT_LINE, NEXT_TITLE, type TrendingSong } from "../lib/trending";
import type { Playlist, PlaylistSong, ProfileMini, Song } from "../lib/types";
import { SecondLookSection, ChartPicker, useChartPick } from "./charts";
import { PlayAll } from "./Listen";
import { Lead, Note, RowsLoading, Section, SongRows, TabHead } from "./parts";
import { fetchSongsByIds, readPlayed, useLikedSongs } from "./songs";
import { useSongs } from "./SongPlayer";
import { AdminLead } from "./AdminLead";
import { WakeLead } from "./WakeSheet";
import "./pages.css";
import { IfUsed } from "../components/MyOnus";
import { PaidSpot } from "../components/PaidSpot";
import { useShows } from "../lib/myOnus";

const inkFor = (word: string) => PLATE_INKS[cyrb53(word) % PLATE_INKS.length]!;

/* ------------------------------------------------------------------ Explore */

function useNewSongs(limit: number) {
  return useQuery({
    queryKey: ["app-new-songs", limit],
    queryFn: async () => {
      const { data, error } = await supabase.from("songs").select(SONG_SELECT).order("created_at", { ascending: false }).limit(limit);
      if (error) throw error;
      return (data ?? []) as Song[];
    },
  });
}

function People() {
  const { user } = useAuth();
  const follow = useWhoToFollow(8);
  const anyone = useQuery({
    queryKey: ["app-people"],
    enabled: !user,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select(PROFILE_CARD).order("created_at", { ascending: false }).limit(8);
      if (error) throw error;
      return (data ?? []) as unknown as Array<ProfileMini & { id: string }>;
    },
  });
  const people = (user ? follow.data : anyone.data) ?? [];
  if (!people.length) return null;
  return (
    <Section title="People to hear" to="/explore?tab=musicians">
      <ul className="oa-faces">
        {people.map((p) => (
          <li key={p.id}>
            <Link to={`/u/${p.handle}`}>
              <Avatar profile={p} size="lg" />
              <span className="mt-1.5 block truncate">{displayName(p)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

const EARS = ["/mood", "/challenges", "/curators", "/shoutouts", "/battles", "/lineups", "/detective", "/vault"];

export function AppExplore() {
  const shows = useShows();
  const hot = useTrendingSongs(HOME_TOP);
  const fresh = useNewSongs(4);
  const hotSongs = (hot.data?.items ?? []).map((x) => x.song);
  const next = hot.data?.next ?? [];
  return (
    <div className="pb-6">
      <TabHead title="Explore" />
      <Link to="/search" className="oa-find" data-tour="search">
        <Search className="h-5 w-5" aria-hidden /> Songs, people, genres
      </Link>
      {(hotSongs.length > 0 || !hot.data) && (
        <Section title="Trending" to="/explore?tab=trending" link="Top 100">
          {hot.isLoading ? <RowsLoading rows={3} /> : hot.isError ? <ErrorState compact className="mx-4" error={hot.error} onRetry={() => void hot.refetch()} /> : <div className="oa-peek"><SongRows songs={hotSongs.slice(0, 6)} from={CHART} numbered chart={hot.data?.items} /></div>}
        </Section>
      )}
      {next.length > 0 && hotSongs.length < 6 && (
        <Section title={NEXT_TITLE} to="/explore?tab=trending">
          <div className="oa-peek"><SongRows songs={next.slice(0, 6)} from={NEXT_TITLE} /></div>
        </Section>
      )}
      <SecondLookSection />
      <IfUsed to="/guess">
        <Link to="/guess" className="oa-guess">
          <span>
            <span className="oa-big">Guess who made it</span>
            <small>Five clips a day. Call the label. Every day you play adds up.</small>
          </span>
          <span className="oa-blob" aria-hidden>
            <Play className="fill-current" />
          </span>
        </Link>
      </IfUsed>
      <Section title="Flip the crate" to="/explore?tab=genres" link="All genres">
        <ul className="oa-crate">
          {GENRE_PRESETS.map((g) => (
            <li key={g}>
              <Link to={`/explore?tab=genres&genre=${encodeURIComponent(g)}`} className="oa-spine" style={{ background: inkFor(g) }}>
                {g}
              </Link>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="New songs" to="/explore?tab=new">
        {fresh.isLoading ? <RowsLoading /> : fresh.isError ? <ErrorState compact className="mx-4" error={fresh.error} onRetry={() => void fresh.refetch()} /> : <SongRows songs={fresh.data ?? []} from="New songs" />}
      </Section>
      <People />
      {EARS.some(shows) && (
        <Section title="More to do with your ears">
          <Lead icon={<Smile aria-hidden />} title="Mood radio" note="Pick a feeling, hear songs that sound like it" to="/mood" />
          <Lead icon={<Trophy aria-hidden />} title="Challenges" note="Enter a song, and everyone hears the entries" to="/challenges" />
          <Lead icon={<Mic aria-hidden />} title="Curators" note="Listeners who pick songs for everyone" to="/curators" />
          <Lead icon={<PhoneCall aria-hidden />} title="Call the station" note="Dedicate a song to someone, or say it yourself" to="/shoutouts" />
          <Lead icon={<Swords aria-hidden />} title="Song battles" note="Two songs meet on the radio, you pick the winner" to="/battles" />
          <Lead icon={<Vote aria-hidden />} title="Take Lineups" note="Hear the takes blind, vote for the keeper" to="/lineups" />
          <Lead icon={<Search aria-hidden />} title="Prompt Detective" note="Guess the style tags behind a song" to="/detective" />
          <Lead icon={<Sparkles aria-hidden />} title="Happy Accident Vault" note="Moments nobody asked the AI for" to="/vault" />
        </Section>
      )}
    </div>
  );
}

/** The charts: the Top 100 first, and the others from the row of chips on top. */
export function TrendingPage() {
  const pick = useChartPick();
  const head = <ChartPicker pick={pick} />;
  return pick.kind === "top" ? <TopPage head={head} /> : <ChartPage key={`${pick.kind} ${pick.of}`} kind={pick.kind} of={pick.of} label={pick.label} head={head} />;
}

function ChartPage({ kind, of, label, head }: { kind: ChartKind; of: string; label: string; head: ReactNode }) {
  const { user } = useAuth();
  const locked = kind === "following" && !user;
  const q = useChart(kind, of, { enabled: !locked });
  const w = chartWords(kind, label);
  const ranked = (q.data?.items ?? []).map((x) => x.song);
  const next = q.data?.next ?? [];
  return (
    <ListPage
      title={w.title}
      from={chartFrom(w.title)}
      head={
        <>
          {head}
          <Note>{w.line}</Note>
        </>
      }
      songs={ranked}
      numbered
      chart={q.data?.items}
      loading={!locked && q.isLoading}
      error={q.isError ? q.error : undefined}
      retry={() => void q.refetch()}
      empty={locked ? <SignInCard>Sign in to see what the people you follow like, talk about and keep.</SignInCard> : next.length ? null : <Note>{w.empty}</Note>}
      foot={
        next.length > 0 && (
          <Section title={w.more}>
            <SongRows songs={next} from={w.more} />
          </Section>
        )
      }
    />
  );
}

/** The top 100 as songs to tap, and what fills it while fewer songs rank. */
function TopPage({ head }: { head: ReactNode }) {
  const q = useTrendingSongs(EXPLORE_TOP);
  const ranked = (q.data?.items ?? []).map((x) => x.song);
  const next = q.data?.next ?? [];
  const chart = ranked.length > 0 || !q.data;
  return (
    <ListPage
      title={chart ? CHART : NEXT_TITLE}
      head={head}
      songs={chart ? ranked : next}
      numbered={chart}
      chart={q.data?.items}
      loading={q.isLoading}
      error={q.isError ? q.error : undefined}
      retry={() => void q.refetch()}
      empty={<Note>No songs yet.</Note>}
      foot={
        <>
          {ranked.length > 0 && next.length > 0 && (
            <Section title={NEXT_TITLE}>
              <Note>{NEXT_LINE}</Note>
              <SongRows songs={next} from={NEXT_TITLE} />
            </Section>
          )}
          <div className="oa-embed px-4 pt-5">
            <HowTrendingWorks source={q.data?.source} />
          </div>
        </>
      }
    />
  );
}

/* ------------------------------------------------------------------ Search */

/** Letters a filter pattern would read as commands are taken out, so a search can only ever be a search. */
export const searchWords = (raw: string): string => raw.replace(/[%_\\,()"'*:]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState(params.get("q") ?? "");
  const words = searchWords(useDebounced(text, 250));
  const q = useQuery({
    queryKey: ["app-search", words],
    enabled: words.length > 1,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const like = `%${words}%`;
      const [songs, people] = await Promise.all([
        supabase.from("songs").select(SONG_SELECT).ilike("title", like).order("created_at", { ascending: false }).limit(25),
        supabase.from("profiles").select(PROFILE_CARD).or(`handle.ilike.${like},display_name.ilike.${like}`).limit(8),
      ]);
      if (songs.error) throw songs.error;
      if (people.error) throw people.error;
      return { songs: (songs.data ?? []) as Song[], people: (people.data ?? []) as unknown as Array<ProfileMini & { id: string }> };
    },
  });
  const genres = words ? GENRE_PRESETS.filter((g) => g.toLowerCase().includes(words.toLowerCase())) : GENRE_PRESETS;
  const none = words.length > 1 && q.data && !q.data.songs.length && !q.data.people.length && !genres.length;
  return (
    <div className="pb-6">
      <h1 className="sr-only">Search</h1>
      <form
        className="oa-find"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur();
        }}
      >
        <Search className="h-5 w-5" aria-hidden />
        <input
          type="search"
          autoFocus
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            // Kept in the address, so coming back from a song shows the same search.
            setParams(e.target.value ? { q: e.target.value } : {}, { replace: true });
          }}
          placeholder="Songs, people, genres"
          aria-label="Search songs, people and genres"
          enterKeyHint="search"
        />
      </form>
      {genres.length > 0 && (
        <ul className="oa-chips">
          {genres.map((g) => (
            <li key={g}>
              <Link to={`/explore?tab=genres&genre=${encodeURIComponent(g)}`} className="oa-chip">
                {g}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {q.isError && <ErrorState compact className="mx-4 mt-4" error={q.error} onRetry={() => void q.refetch()} />}
      {words.length > 1 && q.data && q.data.people.length > 0 && (
        <Section title="People">
          {q.data.people.map((p) => (
            <Lead key={p.id} icon={<Avatar profile={p} size="md" />} title={displayName(p)} note={`@${p.handle}`} to={`/u/${p.handle}`} />
          ))}
        </Section>
      )}
      {words.length > 1 && q.data && q.data.songs.length > 0 && (
        <Section title="Songs">
          <SongRows songs={q.data.songs} from={`Search: ${words}`} />
        </Section>
      )}
      {none && <Note>Nothing called "{words}" on ONUS yet.</Note>}
    </div>
  );
}

/* ------------------------------------------------------------------ Library */

function SignInCard({ children }: { children: ReactNode }) {
  return (
    <div className="px-4 py-4">
      <p className="text-fg-soft">{children}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <ButtonLink to="/auth?mode=signup">Create an account</ButtonLink>
        <ButtonLink to="/auth" variant="secondary">
          Sign in
        </ButtonLink>
      </div>
    </div>
  );
}

/** The first covers of each playlist, for its little four-square picture. */
function usePlaylistCovers(lists: Pick<Playlist, "id">[]) {
  const ids = lists.map((p) => p.id);
  return useQuery({
    queryKey: ["app-playlist-covers", ids.join()],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("playlist_songs").select(PLAYLIST_SONG_SELECT).in("playlist_id", ids).order("position", { ascending: true }).limit(1000);
      if (error) throw error;
      const out = new Map<string, Song[]>();
      for (const r of (data ?? []) as unknown as PlaylistSong[]) if (r.song) out.set(r.playlist_id, [...(out.get(r.playlist_id) ?? []), r.song as Song]);
      return out;
    },
  });
}

export function LibraryPage() {
  const { user } = useAuth();
  const liked = useLikedSongs();
  const lists = useMyPlaylists();
  const covers = usePlaylistCovers(lists.data ?? []);
  const play = usePlayList();
  const n = liked.data?.length ?? 0;
  return (
    <div className="pb-6">
      <TabHead title="Library" />
      {/* Liked songs is always here and always first. It cannot be deleted. */}
      <Link to="/liked" className="oa-liked" data-tour="likes">
        <Heart className="fill-current" aria-hidden />
        <span>
          <span className="oa-big">Liked songs</span>
          <small>{user ? (liked.isLoading ? "Every like lands here" : n === 1 ? "1 song. Every like lands here." : `${n} songs. Every like lands here.`) : "Sign in and every like lands here"}</small>
        </span>
      </Link>
      {!user ? (
        <SignInCard>Your likes and playlists live on your account, so they are the same here, on the website and in the car.</SignInCard>
      ) : (
        <>
          {lists.isError && <ErrorState compact className="mx-4 mt-4" error={lists.error} onRetry={() => void lists.refetch()} />}
          {lists.asked.map((p) => (
            <Lead key={p.id} icon={<UserPlus aria-hidden />} title={p.title} note={`${p.owner_name || `@${p.owner_handle}`} wants to build it with you`} to={`/playlists/${p.id}`} />
          ))}
          <ul className="oa-rows">
            {(lists.data ?? []).map((p) => {
              const songs = covers.data?.get(p.id) ?? [];
              return (
                <li key={p.id} className="oa-row">
                  <Link to={`/playlists/${p.id}`} className="oa-main">
                    <span className="oa-quad" aria-hidden>
                      {songs.length ? songs.slice(0, 4).map((s) => <CoverPlate key={s.id} seed={s.id} title={s.title} coverUrl={null} />) : <ListMusic className="h-6 w-6" />}
                    </span>
                    <span className="oa-txt">
                      <b>{p.title}</b>
                      <small>{[covers.isLoading ? "Playlist" : songs.length === 1 ? "1 song" : `${songs.length} songs`, togetherLine(p)].filter(Boolean).join(". ")}</small>
                    </span>
                  </Link>
                  {songs.length > 0 && (
                    <button type="button" className="oa-tap" aria-label={`Play ${p.title}`} onClick={() => void play(songs, p.title)}>
                      <Play className="h-6 w-6" aria-hidden />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="px-4 py-3">
            <NewPlaylistButton />
          </div>
        </>
      )}
      <Section title="Also yours">
        <Lead icon={<Music2 aria-hidden />} title="Your songs" note="What you made, with files and radio" to="/my-songs" />
        <Lead icon={<History aria-hidden />} title="Played lately" note="So you can find that one again" to="/played" />
        <Lead icon={<Gift aria-hidden />} title="Sealed songs" note="Songs given as gifts" to="/seals" />
      </Section>
    </div>
  );
}

function usePlayList() {
  const player = useSongs();
  const toast = useToast();
  return async (songs: Song[], from: string) => {
    if (!(await player.playSongs(songs, null, from))) toast.show("None of these songs can play here. Tap one to open its page.");
  };
}

function ListPage({ title, from = title, head, songs, numbered, chart, loading, error, retry, empty, foot }: { title: string; /** What the queue says it came from. */ from?: string; /** Under the title. */ head?: ReactNode; songs: Song[]; numbered?: boolean; chart?: TrendingSong[]; loading: boolean; error?: unknown; retry?: () => void; empty: ReactNode; foot?: ReactNode }) {
  const player = useSongs();
  const play = usePlayList();
  return (
    <div className="oa-list pb-6">
      <h1 className="oa-title">{title}</h1>
      {head}
      {songs.length > 0 && (
        <div className="oa-listkeys flex flex-wrap gap-3 px-4 pb-3">
          <PlayAll onClick={() => void play(songs, from)} />
          <button type="button" className="oa-btn" data-line aria-pressed={player.shuffled} onClick={() => player.setShuffled(!player.shuffled)}>
            <Shuffle className="h-5 w-5" aria-hidden /> Shuffle {player.shuffled ? "on" : "off"}
          </button>
        </div>
      )}
      {error ? <ErrorState compact className="mx-4" error={error} onRetry={retry} /> : loading ? <RowsLoading rows={6} /> : songs.length ? <SongRows songs={songs} from={from} numbered={numbered} chart={chart} /> : empty}
      {foot}
    </div>
  );
}

export function LikedPage() {
  const { user } = useAuth();
  const q = useLikedSongs();
  return (
    <ListPage
      title="Liked songs"
      songs={q.data ?? []}
      loading={Boolean(user) && q.isLoading}
      error={q.isError ? q.error : undefined}
      retry={() => void q.refetch()}
      empty={user ? <Note>No likes yet. Press the heart on anything you hear, the radio included, and it lands here.</Note> : <SignInCard>Sign in and every heart you press lands here, from the radio too.</SignInCard>}
      foot={user ? <Note>Liked songs is always first in your library, and it can't be deleted.</Note> : null}
    />
  );
}

export function PlayedPage() {
  const ids = useMemo(() => readPlayed(), []);
  const q = useQuery({ queryKey: ["app-played", ids.join()], enabled: ids.length > 0, queryFn: () => fetchSongsByIds(ids) });
  return (
    <ListPage
      title="Played lately"
      songs={q.data ?? []}
      loading={ids.length > 0 && q.isLoading}
      error={q.isError ? q.error : undefined}
      retry={() => void q.refetch()}
      empty={<Note>Nothing yet. Play a song and it shows up here. This list stays on this phone.</Note>}
    />
  );
}

export function MySongsPage() {
  const q = useMySongs();
  return (
    <ListPage
      title="Your songs"
      songs={q.data ?? []}
      loading={q.isLoading}
      error={q.isError ? q.error : undefined}
      retry={() => void q.refetch()}
      empty={<Note>Nothing here yet. Add songs with their files or their links, from any AI music tool.</Note>}
      foot={
        <div className="mt-4">
          <Lead icon={<Plus aria-hidden />} title="Add songs" note="A file is what lets a song play in the app and the car" to="/songs/new" />
        </div>
      }
    />
  );
}

/* ------------------------------------------------------------------ Community */

function Rooms() {
  const roomsQ = useQuery({ queryKey: chatKeys.rooms(), queryFn: listChatRooms });
  const rooms = (roomsQ.data ?? []).filter((r) => r.enabled);
  const lastQ = useQuery({ queryKey: chatKeys.last(rooms.map((r) => r.id).join(",")), enabled: rooms.length > 0, refetchInterval: 20_000, queryFn: () => lastMessages(rooms) });
  if (roomsQ.isError) return <ErrorState compact className="mx-4" error={roomsQ.error} onRetry={() => void roomsQ.refetch()} />;
  return (
    <ul>
      {rooms.map((r) => {
        const last = lastQ.data?.[r.id] ?? null;
        const who = last ? messageAuthor(last) : null;
        return (
          <li key={r.id}>
            <Link to={`/chat/${r.slug}`} className="oa-talk">
              <b>{r.name}</b>
              <small>{last ? timeAgo(last.created_at) : ""}</small>
              <p>{last && who ? `${who.name}: ${snippet(last.body, 120)}` : (r.about ?? "No messages yet. Say hi.")}</p>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

const WALL: Array<[string, string, string]> = [
  ["Feed", "Songs, posts, reposts and playlists from people you follow", "/feed"],
  ["Forum", "Longer talks, by topic", "/forum"],
  ["Listening parties", "The same song at the same second", "/parties"],
  ["Crews", "Small groups with their own chart", "/crews"],
  ["City scenes", "A city's top 10", "/scenes"],
  ["Mentors", "Help from artists who did it before", "/mentors"],
  ["Find people", "Who is open to work together", "/find"],
  ["Collabs", "Songs that need a hand", "/collabs"],
  ["Review swap", "Three honest reviews of your song", "/swap"],
  ["Rooms", "Songs being made out loud", "/rooms"],
  ["Requests", "Songs people want made", "/requests"],
  ["Recipes", "Prompts to copy or fork", "/recipes"],
  ["Relays", "One prompt, passed around", "/relays"],
  ["Invite", "Bring people in and see what they make", "/invite"],
];

export function CommunityPage() {
  const shows = useShows();
  const discordOn = useFlag("discord_link");
  return (
    <div className="oa-two pb-6">
      <TabHead title="Community" />
      <IfUsed to="/chat">
        <Section title="Chat rooms" tour="rooms">
          <Rooms />
          <PaidSpot className="mx-4 mt-4" />
        </Section>
      </IfUsed>
      <section className="oa-flyer" aria-label="Also on the wall" data-tour="wall">
        <h2>Also on the wall</h2>
        <ul>
          {WALL.filter(([, , to]) => shows(to)).map(([name, note, to]) => (
            <li key={to}>
              <Link to={to}>
                <span className="oa-big">{name}</span>
                <small>{note}</small>
              </Link>
            </li>
          ))}
          {discordOn && (
            <li>
              <a href={DISCORD_INVITE} target="_blank" rel="noopener noreferrer">
                <span className="oa-big">Discord</span>
                <small>The ONUS server, opens Discord</small>
              </a>
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ You */

/** Messages and notifications, lit up while something waits in them. */
function Doors() {
  const w = useWaiting();
  const door = (key: "messages" | "notes", to: string, title: string, Icon: typeof Bell, words: string, none: string) => {
    const n = w[key];
    return (
      <Link to={to} className="al-door" data-new={n > 0 ? key : undefined}>
        <span className="al-top">
          {n > 0 ? <span className="al-count">{countText(n)}</span> : title}
          <Icon aria-hidden />
        </span>
        <span>
          {n > 0 && title}
          <small>{n > 0 ? words : none}</small>
        </span>
      </Link>
    );
  };
  return (
    <div className="al-doors">
      {door("messages", "/inbox", "Messages", MessageCircle, w.from.join(" and "), "Nothing unread")}
      {door("notes", "/notifications", "Notifications", Bell, kindWords(w.kinds), "All caught up")}
    </div>
  );
}

export function YouPage() {
  const { user, profile } = useAuth();
  return (
    <div className="oa-pairs pb-6">
      <TabHead title="You" />
      {!user ? (
        <SignInCard>Listening needs no account. Sign in to like, comment, keep playlists and put your own songs on the air.</SignInCard>
      ) : (
        <>
          {profile && (
            <Link to={`/u/${profile.handle}`} className="oa-who" style={{ background: inkFor(profile.handle) }}>
              <Avatar profile={profile} size="lg" />
              <span className="min-w-0">
                <span className="oa-big block truncate">{displayName(profile)}</span>
                <small>See your page the way others do</small>
              </span>
            </Link>
          )}
          <Doors />
          <AdminLead />
          <DaysCard className="mx-4 my-3" />
          <MyTokensCard className="mx-4 my-3" />
          <Lead icon={<Music2 aria-hidden />} title="Your songs" to="/my-songs" />
          <Lead icon={<Plus aria-hidden />} title="Add songs" note="Files, a ZIP or Suno links, one or many at once" to="/songs/new" tour="add" />
          <Lead icon={<Radio aria-hidden />} title="Send a song to the radio" note="It joins the shuffle for everyone" to="/radio/station#send-h" />
          <Lead icon={<CalendarClock aria-hidden />} title="Book the radio" note="A first play for a new song, or an hour of your picks" to="/radio-hours" />
          <Lead icon={<CalendarDays aria-hidden />} title="Release planner" note="The steps up to the day your song comes out" to="/releases" />
          <Lead icon={<ChartColumn aria-hidden />} title="Your numbers" note="How your songs are doing" to="/stats" />
          <Lead icon={<Sparkles aria-hidden />} title="Your year in ONUS" note="What you heard and made, as a card to share" to="/year" />
          <Lead icon={<History aria-hidden />} title="Your listening history" note="Only you can see it, and only if you turn it on" to="/settings#listening-history" />
        </>
      )}
      <WakeLead />
      <Lead icon={<Settings aria-hidden />} title="Settings" note={user ? "Profile, availability, text size, motion, car" : "Text size, motion, simpler look"} to={user ? "/settings" : "/help#display"} />
      {user && <Lead icon={<SlidersHorizontal aria-hidden />} title="What I use ONUS for" note="Hide what you don't use" to="/settings/my-onus" tour="mine" />}
      <Lead icon={<Flame aria-hidden />} title="Every way to make something" to="/make" />
      <Lead icon={<Users aria-hidden />} title="Every game and listening room" to="/play" />
      <Lead icon={<CircleHelp aria-hidden />} title="Help and glossary" to="/help" />
      <Lead icon={<Scale aria-hidden />} title="Terms" to="/terms" />
      <Lead icon={<BookOpen aria-hidden />} title="Privacy" to="/privacy" />
      <Lead icon={<Flag aria-hidden />} title="Copyright" to="/copyright" />
      <Lead icon={<ShieldCheck aria-hidden />} title="Child safety" to="/child-safety" />
    </div>
  );
}
