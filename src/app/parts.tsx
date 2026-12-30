/** Rows, headings and lists the app's own screens are made of. */
import { TrendTags } from "../components/TrendTags";
import type { CSSProperties, ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowUpRight, Bell, ChevronRight, Ellipsis, Plus, Search } from "lucide-react";
import { SongCoverPlate } from "../components/CoverPlate";
import { MadeTagsView } from "../components/MadeTags";
import { StateIcon } from "../components/PlayCard";
import { MoveMark } from "../components/Trending";
import { Count } from "../components/alerts/Count";
import { useWaiting } from "../hooks/useWaiting";
import { waitingTo, waitingWords } from "../lib/features/new/waiting";
import { moveOf, tagWords, whyWords, type TrendingSong } from "../lib/trending";
import type { Song } from "../lib/types";
import { useSheet } from "./sheets";
import { usePlayables } from "./songs";
import { pressSongOn, songOn, stateWord } from "./context";
import { embedOf } from "./embed";
import { useSongs } from "./SongPlayer";
import { useShows } from "../lib/myOnus";

export function Section({ title, to, link = "See all", tour, children }: { title: string; to?: string; link?: string; /** What the tour calls it (src/tour/stops.ts). */ tour?: string; children?: ReactNode }) {
  return (
    <section data-tour={tour}>
      <div className="oa-sec">
        <h2>{title}</h2>
        {to && (
          <Link to={to}>
            {link}
            <span className="sr-only">: {title}</span>
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/** One line that opens something: an icon, a name and a few words. */
export function Lead({ icon, title, note, to, onClick, end, pressed, tour }: { /** What the tour calls this row (src/tour/stops.ts). */ tour?: string; icon?: ReactNode; title: ReactNode; note?: ReactNode; to?: string; onClick?: () => void; end?: ReactNode; pressed?: boolean }) {
  const shows = useShows();
  if (to && !shows(to)) return null; // switched off in Settings
  const inside = (
    <>
      {icon}
      <span className="oa-leadtext">
        <b>{title}</b>
        {note ? <small>{note}</small> : null}
      </span>
      {end === undefined ? <ChevronRight className="oa-leadend" aria-hidden /> : end}
    </>
  );
  return to ? (
    <Link to={to} className="oa-lead" data-tour={tour}>
      {inside}
    </Link>
  ) : (
    <button type="button" className="oa-lead" onClick={onClick} aria-pressed={pressed}>
      {inside}
    </button>
  );
}

/** The bell, with how many messages and notifications are new. It opens the side that has something. */
export function BellKey() {
  const w = useWaiting();
  return (
    <Link to={waitingTo(w)} className="oa-tap" aria-label={`Messages and notifications, ${waitingWords(w)}`}>
      <Bell className="h-6 w-6" aria-hidden />
      <Count on n={w.messages + w.notes} />
    </Link>
  );
}

/** The top of a tab: its name, search, the bell and the + that makes things. */
export function TabHead({ title }: { title: string }) {
  const sheet = useSheet();
  return (
    <header className="oa-bar">
      <h1>{title}</h1>
      <Link to="/search" className="oa-tap" aria-label="Search songs, people and genres">
        <Search className="h-6 w-6" aria-hidden />
      </Link>
      <BellKey />
      <button type="button" className="oa-tap" onClick={() => sheet.show("make")} aria-label="Add or make something">
        <Plus className="h-7 w-7" aria-hidden />
      </button>
    </header>
  );
}

/**
 * Songs you tap to hear. The tapped one starts and the rest of the list becomes the queue. A song with
 * no file on ONUS plays in its own site's player at the bottom of the app. One that has no player at all
 * opens its page instead, and says so with an arrow.
 */
export function SongRows({ songs, from, numbered = false, chart }: { songs: Song[]; from: string; numbered?: boolean; /** The same songs as chart rows, for their arrows and reasons. */ chart?: TrendingSong[] }) {
  const player = useSongs();
  const navigate = useNavigate();
  const sheet = useSheet();
  const files = usePlayables(songs.map((s) => s.id));
  const { id: on, state } = songOn(player);
  const tap = async (s: Song) => {
    if (on === s.id) return pressSongOn(player);
    // Known to have no file: straight to its site's player, without asking again first.
    const e = files.data && !files.data.has(s.id) ? embedOf(s) : null;
    if (e) return player.playEmbed(e);
    if (!(await player.playSongs(songs, s.id, from))) navigate(`/songs/${s.id}`);
  };
  return (
    // --half: with room for two columns, a ranked list runs down the first one and then the second (pages.css).
    // A top 100 runs across instead, or 51 would stand beside 1.
    <ul className="oa-rows" data-ranked={(numbered && songs.length <= 20) || undefined} style={numbered ? ({ "--half": Math.ceil(songs.length / 2) } as CSSProperties) : undefined}>
      {songs.map((s, i) => {
        const pageOnly = files.data ? !files.data.has(s.id) && !embedOf(s) : false;
        const cur = on === s.id;
        const item = chart?.[i]?.song.id === s.id ? chart[i] : undefined;
        const why = item ? whyWords(item) : "";
        const said = item ? [`Number ${i + 1}`, moveOf(i + 1, item.was)?.label, why, ...tagWords(item.tags, item.host).map((t) => t.label)].filter(Boolean).join(". ") : "";
        return (
          // A long list draws the rows far down only when they come near the screen.
          <li key={s.id} className={i >= 16 ? "oa-row [contain-intrinsic-size:auto_68px] [content-visibility:auto]" : "oa-row"} data-on={cur || undefined} data-embed={(files.data && !files.data.has(s.id) && !pageOnly) || undefined}>
            <button type="button" className="oa-main" onClick={() => void tap(s)} aria-label={pageOnly ? `Open ${s.title}` : `${stateWord[cur ? state : "idle"]} ${s.title}${s.owner ? ` by ${s.owner.handle}` : ""}${said ? `. ${said}` : ""}`}>
              {numbered && (
                <span className="oa-num" data-long={i >= 99 || undefined} aria-hidden>
                  {i + 1}
                  {item && <MoveMark rank={i + 1} was={item.was} className="oa-move" />}
                </span>
              )}
              <SongCoverPlate song={s} title={s.title} tags={false} className="oa-th" />
              <span className="oa-txt">
                <b>{s.title}</b>
                <small>
                  <MadeTagsView song={s} />
                  {s.owner && <span className="truncate">@{[s.owner.handle, ...(item?.crew ?? [])].join(", @")}</span>}
                </small>
                {why && <span className="oa-why">{why}</span>}
                <TrendTags tags={item?.tags} host={item?.host ?? s.host_pick} className="mt-1" />
              </span>
              {cur && <StateIcon state={state} className="h-5 w-5 shrink-0 text-accent-text" />}
              {pageOnly && <ArrowUpRight className="h-5 w-5 shrink-0 text-fg-muted" aria-hidden />}
            </button>
            <button type="button" className="oa-tap" onClick={() => sheet.show("more", s.id)} aria-label={`More for ${s.title}`}>
              <Ellipsis className="h-6 w-6" aria-hidden />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function RowsLoading({ rows = 4 }: { rows?: number }) {
  return (
    <div className="oa-rows" aria-busy="true" aria-label="Loading songs">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="oa-row px-4">
          <div className="skeleton h-[52px] w-[52px]" />
          <div className="ml-3 flex-1">
            <div className="skeleton h-4 w-1/2" />
            <div className="skeleton mt-2 h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="oa-note px-4 py-2">{children}</p>;
}
