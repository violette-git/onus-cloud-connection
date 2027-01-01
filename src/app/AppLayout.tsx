/**
 * The phone app's frame: the screen, the small player and five tabs. Every page of the website also
 * opens inside it, without the site's header, menu and footer.
 */
import { Suspense, useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { Link, Outlet, useLocation, useNavigate, useNavigationType } from "react-router-dom";
import { ChevronLeft, CircleUser, Compass, Headphones, Heart, Library, Pause, Play, SkipForward, Users } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { SongCoverPlate } from "../components/CoverPlate";
import { MadeTags } from "../components/MadeTags";
import { RadioPlayerProvider, useRadioPlayer } from "../components/radio-player/RadioPlayerProvider";
import { PageLoading } from "../components/States";
import { AlertSlips } from "../components/alerts/AlertSlips";
import { TestInvite } from "../components/testInvite/TestInvite";
import { TourGate } from "../tour/TourGate";
import { Count } from "../components/alerts/Count";
import { useWaiting } from "../hooks/useWaiting";
import { touchLastActive } from "../lib/features/collabFinding";
import { waitingWords } from "../lib/features/new/waiting";
import { watchLinks } from "../native/onusLinks";
import { watchShareIn } from "../native/shareIn";
import { AppSheets } from "./AppSheets";
import { EmbedDock } from "./EmbedDock";
import { listenFace } from "./Listen";
import { dialName, inkVar, radioFace } from "./Player";
import { startShape, useSamePlace } from "./shape";
import { isPlayer } from "./sheets";
import { SongPlayerProvider, useSongs } from "./SongPlayer";
import { useVote } from "./useVote";
import "./app.css";
import "./shapes.css";
import "./pages.css";
import { HiddenNote } from "../components/MyOnus";

const TABS = [
  { to: "/", label: "Listen", icon: Headphones },
  { to: "/explore", label: "Explore", icon: Compass },
  { to: "/library", label: "Library", icon: Library },
  { to: "/community", label: "Community", icon: Users },
  { to: "/you", label: "You", icon: CircleUser },
] as const;
type TabPath = (typeof TABS)[number]["to"];

/** Which tab a page belongs to when nobody came through a tab (a link, the car, a notification). */
const HOME_OF: Array<[RegExp, TabPath]> = [
  [/^\/(radio|player|radio-hours|battles|shoutouts|mood)?(\/|$)/, "/"],
  [/^\/(explore|search|guess|play|lineups|detective|vault|challenges|curators|songs|radio)(\/|$)/, "/explore"],
  [/^\/(library|liked|played|my-songs|playlists|seals|sealed)(\/|$)/, "/library"],
  [/^\/(community|feed|forum|chat|find|collabs|rooms|requests|recipes|relays|swap|versions|releases|parties|crews|scenes|mentors|invite|join|posts|make|u)(\/|$)/, "/community"],
  [/^\/(you|stats|year|settings|notifications|inbox|me|help|terms|privacy|copyright|auth|reset|admin)(\/|$)/, "/you"],
];
export const tabOf = (path: string): TabPath => HOME_OF.find(([re]) => re.test(path))?.[1] ?? "/";
/** Screens that are a tab or the player itself: they have their own top and need no way back. */
const isRoot = (path: string, search: string) => TABS.some((t) => t.to === path) && !(path === "/explore" && search.length > 1);

function TabBar({ tab }: { tab: TabPath }) {
  const location = useLocation();
  const waiting = useWaiting();
  const n = waiting.messages + waiting.notes;
  return (
    <nav className="oa-tabs" aria-label="Main">
      {TABS.map((t) => {
        const here = location.pathname === t.to && !(t.to === "/explore" && location.search);
        return (
          <Link
            key={t.to}
            to={t.to}
            // Pressing the tab you are on goes to its top instead of adding a step to walk back through.
            replace={here}
            onClick={() => here && window.scrollTo({ top: 0 })}
            aria-current={tab === t.to ? "page" : undefined}
          >
            <t.icon aria-hidden />
            <span>
              {t.label}
              {t.to === "/you" && n > 0 && <span className="sr-only">, {waitingWords(waiting)}</span>}
            </span>
            {t.to === "/you" && <Count on n={n} />}
          </Link>
        );
      })}
    </nav>
  );
}

/** The small player on every screen but the player itself. A tap opens the full one. */
function MiniBar() {
  const { pathname } = useLocation();
  const radio = useRadioPlayer();
  const songs = useSongs();
  const isSong = songs.source === "song" && Boolean(songs.song);
  const face = radioFace(radio);
  const id = isSong ? songs.song!.id : face.songId;
  const vote = useVote(isSong || radio.engaged ? id : null);

  // One small player at a time: another site's player stands here while it plays (EmbedDock).
  if (songs.embed || pathname === "/player") return null;
  if (!isSong && !radio.engaged) return null;
  // On Listen the player on screen is already this one.
  if ((pathname === "/" || pathname === "/radio") && listenFace() === (isSong ? "song" : "radio")) return null;

  const title = isSong ? songs.song!.title : face.title;
  const handle = isSong ? songs.song!.handle : face.handle;
  const on = isSong ? songs.playing : radio.tunedIn;
  const at = isSong ? (songs.duration ? songs.position / songs.duration : 0) : face.at !== null && face.length ? face.at / face.length : 0;
  return (
    <section className="oa-mini" style={inkVar(id)} aria-label="Player">
      <Link to="/player" className="oa-open" aria-label={`Open the player: ${title}`}>
        {id ? <SongCoverPlate song={{ id, cover_url: isSong ? songs.song!.cover_url : face.cover }} title={title} tags={false} className="oa-miniart" /> : <span className="oa-miniart" />}
        <span className="min-w-0 flex-1">
          <b>{title}</b>
          <small>
            {!isSong && <span className="oa-live">{on ? "Live" : "Paused"}</span>}
            <MadeTags id={id} />
            <span className="truncate">{isSong ? (handle ? `@${handle}` : "") : dialName({ id: radio.channelId, name: radio.channelName })}</span>
          </small>
        </span>
      </Link>
      {id && (
        <button type="button" className="oa-tap" aria-pressed={vote.liked} aria-label={vote.liked ? "Liked" : "Like"} onClick={() => void vote.press(1)}>
          <Heart className={vote.liked ? "h-6 w-6 fill-current" : "h-6 w-6"} aria-hidden />
        </button>
      )}
      <button type="button" className="oa-tap" aria-label={on ? "Pause" : "Play"} onClick={isSong ? songs.toggle : on ? radio.pause : radio.resume}>
        {on ? <Pause className="h-7 w-7 fill-current" aria-hidden /> : <Play className="h-7 w-7 fill-current" aria-hidden />}
      </button>
      {isSong && (
        <button type="button" className="oa-tap" aria-label="Next song" onClick={songs.next}>
          <SkipForward className="h-6 w-6 fill-current" aria-hidden />
        </button>
      )}
      <span className="oa-prog" style={{ width: `${Math.min(1, at) * 100}%` }} aria-hidden />
    </section>
  );
}

function SubBar({ tab }: { tab: TabPath }) {
  const navigate = useNavigate();
  const name = TABS.find((t) => t.to === tab)!.label;
  const back = () => ((window.history.state as { idx?: number } | null)?.idx ? navigate(-1) : navigate(tab, { replace: true }));
  return (
    <header className="oa-sub">
      <button type="button" onClick={back}>
        <ChevronLeft className="h-7 w-7" aria-hidden />
        Back
      </button>
      <span className="oa-note pr-4">{name}</span>
    </header>
  );
}

/** Going forward opens a page at its top. Going back finds it where it was left. */
function useScrollMemory() {
  const location = useLocation();
  const how = useNavigationType();
  const kept = useRef(new Map<string, number>());
  const place = location.pathname + location.search;
  useEffect(() => {
    if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
    const note = () => kept.current.set(window.location.pathname + window.location.search, window.scrollY);
    window.addEventListener("scroll", note, { passive: true });
    return () => window.removeEventListener("scroll", note);
  }, []);
  const lastPlace = useRef<string | null>(null);
  useLayoutEffect(() => {
    // Opening or closing a sheet is not a move, and neither is a search growing letter by letter.
    const samePage = lastPlace.current?.split("?")[0] === location.pathname && how === "REPLACE";
    if (lastPlace.current === place || samePage) {
      lastPlace.current = place;
      return;
    }
    lastPlace.current = place;
    if (location.hash) {
      const id = decodeURIComponent(location.hash.slice(1));
      let tries = 0;
      let frame = 0;
      const find = () => {
        const el = document.getElementById(id);
        if (el) el.scrollIntoView({ block: "start" });
        else if (++tries < 180) frame = requestAnimationFrame(find);
      };
      find();
      return () => cancelAnimationFrame(frame);
    }
    const want = how === "POP" ? (kept.current.get(place) ?? 0) : 0;
    window.scrollTo(0, want);
    if (!want) return;
    // The page may still be loading: try again for a moment until it is tall enough.
    let tries = 0;
    let frame = 0;
    const again = () => {
      if (Math.abs(window.scrollY - want) > 2 && ++tries < 90) {
        window.scrollTo(0, want);
        frame = requestAnimationFrame(again);
      }
    };
    frame = requestAnimationFrame(again);
    return () => cancelAnimationFrame(frame);
  }, [place, location.pathname, location.hash, how]);
}

function Frame({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { user } = useAuth();
  const { embed, stopEmbed } = useSongs();
  const path = location.pathname.replace(/\/+$/, "") || "/";
  useScrollMemory();
  useSamePlace();
  useEffect(() => {
    if (user) void touchLastActive();
  }, [user, path]);
  useLayoutEffect(() => startShape(), []);
  const navigate = useNavigate();
  const go = useRef(navigate);
  go.current = navigate;
  useEffect(() => watchShareIn((path) => go.current(path)), []);
  useEffect(() => watchLinks((path, how) => go.current(path, how)), []);
  useEffect(() => {
    document.documentElement.setAttribute("data-onus-app", "");
    return () => document.documentElement.removeAttribute("data-onus-app");
  }, []);

  // A song page opened from Library stays in Library: the tab you came through wins over the page's own.
  const through = useRef<TabPath | null>(null);
  const root = isRoot(path, location.search);
  if (root) through.current = path as TabPath;
  else if (path === "/radio") through.current = "/";
  const tab = path === "/player" ? (through.current ?? "/") : (through.current ?? tabOf(path));

  const player = isPlayer(path);
  // The admin console brings its own top bar. It stands in this frame so the music plays on.
  const admin = /^\/admin(\/|$)/.test(path);
  return (
    <div className="oa-app" data-player={player || undefined} data-full={path === "/player" || undefined} style={embed ? ({ "--oa-dock": `${embed.height}px` } as CSSProperties) : undefined}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-accent focus:px-3 focus:py-2 focus:font-semibold focus:text-accent-fg">
        Skip to content
      </a>
      {!root && !player && !admin && <SubBar tab={tab} />}
      <main id="main" className={root || player || admin || OWN.has(path) ? "oa-own" : "oa-page"}>
        <HiddenNote />
        {children}
      </main>
      <div className="oa-foot">
        {embed && <EmbedDock embed={embed} onClose={stopEmbed} />}
        <MiniBar />
        {path !== "/player" && <TabBar tab={tab} />}
      </div>
      <AppSheets />
      <TestInvite />
      <TourGate />
      <AlertSlips />
    </div>
  );
}
/** The app's own list pages, which set their own margins. */
const OWN = new Set(["/search", "/liked", "/played", "/my-songs"]);

export default function AppLayout() {
  return (
    <RadioPlayerProvider>
      <SongPlayerProvider>
        <Frame>
          <Suspense fallback={<PageLoading />}>
            <Outlet />
          </Suspense>
        </Frame>
      </SongPlayerProvider>
    </RadioPlayerProvider>
  );
}
