/** Shared parts of parties, crews, scenes, mentors and invites. */
import { useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { friendlyError } from "../lib/errors";
import type { ChartSong, Person } from "../lib/features/together";
import { displayName } from "../lib/format";
import { Avatar } from "./Avatar";
import { SongCoverPlate } from "./CoverPlate";
import { MadeTags } from "./MadeTags";
import { PlayKey } from "./radio-player/PlayKey";
import { ButtonLink, cx } from "./ui";
import { useShows } from "../lib/myOnus";

const PAGES = [
  ["/parties", "Parties"],
  ["/crews", "Crews"],
  ["/scenes", "City scenes"],
  ["/mentors", "Mentors"],
  ["/invite", "Invite"],
] as const;
export function TogetherNav() {
  const shows = useShows();
  return (
    <nav aria-label="Together" className="mt-8 flex gap-2 overflow-x-auto pb-1">
      {PAGES.filter(([to]) => shows(to)).map(([to, label]) => (
        <NavLink key={to} to={to} end className={({ isActive }) => cx("inline-flex h-10 shrink-0 items-center rounded-full border-[1.5px] px-4 text-sm font-semibold", isActive ? "border-fg bg-fg text-ink-950" : "border-line text-fg-soft hover:text-fg")}>
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

/** Songs in their order, with a number, tags and a play button. */
export function SongRows({ songs, numbers = true }: { songs: ChartSong[]; numbers?: boolean }) {
  return (
    <ol className="divide-y divide-ink-600 border-y border-ink-600" data-testid="song-rows">
      {songs.map((s, i) => (
        <li key={s.id} className="flex items-center gap-3 py-3">
          {numbers && <span className="w-6 shrink-0 text-center font-mono text-sm font-semibold tabular-nums text-fg-muted">{i + 1}</span>}
          <SongCoverPlate song={s} title={s.title} tags={false} className="w-12 shrink-0" />
          <div className="min-w-0 flex-1">
            <Link to={`/songs/${s.id}`} className="block truncate font-semibold hover:underline">
              {s.title}
            </Link>
            <Link to={`/u/${s.handle}`} className="block truncate font-mono text-xs text-fg-muted hover:underline">
              @{s.handle}
            </Link>
            <MadeTags id={s.id} song={s} />
          </div>
          <PlayKey song={s} />
        </li>
      ))}
    </ol>
  );
}

export function PersonRow({ person, note, children }: { person: Person; note?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <Avatar profile={person} size="md" />
      <div className="min-w-0 flex-1">
        <Link to={`/u/${person.handle}`} className="block truncate font-semibold hover:underline">
          {displayName(person)}
        </Link>
        <span className="block truncate font-mono text-xs text-fg-muted">
          @{person.handle}
          {note && <> · {note}</>}
        </span>
      </div>
      {children}
    </div>
  );
}

export function SignInCard({ text, cta }: { text: string; cta: string }) {
  const here = useLocation().pathname;
  return (
    <div className="card mt-4 p-5">
      <p className="text-sm text-fg-soft">{text}</p>
      <ButtonLink to={`/auth?next=${encodeURIComponent(here)}`} className="mt-4">
        {cta}
      </ButtonLink>
    </div>
  );
}

/** Runs one thing at a time and keeps what went wrong. */
export function useRun(after?: () => Promise<unknown> | void) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<unknown>): Promise<boolean> => {
    setBusy(key);
    setError(null);
    let ok = true;
    try {
      await fn();
    } catch (err) {
      ok = false;
      setError(friendlyError(err));
    }
    await after?.();
    setBusy(null);
    return ok;
  };
  return { busy, error, setError, run };
}
