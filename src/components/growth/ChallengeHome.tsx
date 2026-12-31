/**
 * The open challenge, where people land: a paper flyer on Home, and one line on top of the front page and the app's
 * Listen screen. Both hide themselves while no challenge is open, and for anyone who switched challenges off.
 */
import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { canEnterNow, challengeKeys, countdown, dayTabs, fetchChallenges, fetchEntryCounts, fetchHasEntered, isTheirs, lastDayText, timeLeftText } from "../../lib/features/challenges";
import { useShows } from "../../lib/myOnus";
import type { Challenge } from "../../lib/types";
import { buttonClass, cx } from "../ui";
import "./challenge-home.css";

const KEPT = "onus.openChallenge";

/** The one seen last time, so the line stands there from the start and nothing jumps under a thumb when the answer arrives. */
function kept(): Challenge[] | undefined {
  try {
    const c = JSON.parse(localStorage.getItem(KEPT) ?? "null") as Challenge | null;
    return c?.id && c.title && canEnterNow(c) ? [c] : undefined;
  } catch {
    return undefined;
  }
}

/** The challenge to enter now, or null: none is open, or this person switched challenges off. */
export function useOpenChallenge(): Challenge | null {
  const shows = useShows();
  const q = useQuery({ queryKey: challengeKeys.list("current"), queryFn: () => fetchChallenges("current"), placeholderData: kept, staleTime: 300_000, retry: false });
  const open = q.data?.find((c) => canEnterNow(c)) ?? null;
  const known = q.isSuccess && !q.isPlaceholderData;
  useEffect(() => {
    if (!known) return;
    try {
      if (open) localStorage.setItem(KEPT, JSON.stringify(open));
      else localStorage.removeItem(KEPT);
    } catch {
      /* private window */
    }
  }, [known, open]);
  return shows("/challenges") ? open : null;
}

/** Someone who is in already gets the way to the entries instead of a second "Enter". */
function useEntered(id: string): boolean {
  const { user } = useAuth();
  const q = useQuery({ queryKey: challengeKeys.mine(id, user?.id ?? ""), enabled: Boolean(user), queryFn: () => fetchHasEntered(id, user!.id), staleTime: 60_000, retry: false });
  return q.data === true;
}

function entriesLine(n: number, entered: boolean, judge: boolean): string {
  if (judge) return n === 0 ? "You pick the winners. No entries yet." : `You pick the winners. ${n} ${n === 1 ? "entry" : "entries"} so far.`;
  if (entered) return n > 1 ? `You're in, with ${n - 1} ${n === 2 ? "other" : "others"}.` : "You're in, and you're first.";
  return n === 0 ? "No entries yet. Yours would be the first." : `${n} ${n === 1 ? "entry" : "entries"} so far.`;
}

function Flyer({ c, className }: { c: Challenge; className?: string }) {
  const entered = useEntered(c.id);
  const judge = isTheirs(c, useAuth().user?.id);
  const counts = useQuery({ queryKey: challengeKeys.counts(c.id), queryFn: () => fetchEntryCounts([c.id]), staleTime: 60_000, retry: false });
  const left = countdown(c.ends_at);
  const tabs = dayTabs(c);
  return (
    <section aria-labelledby="open-challenge-h" data-testid="open-challenge" data-tour="challenge" className={cx("chal", className)}>
      <div className="chal-sheet">
        <div className="chal-top">
          <div className="min-w-0">
            <p className="chal-kind">Open challenge</p>
            <h2 id="open-challenge-h" className="chal-title" data-long={c.title.length > 26 || undefined}>
              {c.title}
            </h2>
          </div>
          {left && (
            <p className="chal-left">
              <b>{left.n}</b> <span>{left.of}</span>
            </p>
          )}
        </div>
        <p className="chal-brief">{c.brief.split(/\n\s*\n/)[0]}</p>
        <div className="chal-act">
          <Link to={`/challenges/${c.id}`} className={buttonClass("primary", "md", "chal-go")}>
            {judge ? "See the entries" : entered ? "Hear the entries" : "Enter a song"} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
          <p>{counts.data ? entriesLine(counts.data.get(c.id) ?? 0, entered, judge) : `Open until ${lastDayText(c.ends_at)}.`}</p>
        </div>
      </div>
      {/* One tab for each day it runs. The days gone by are torn off, and the last one is the day it closes. */}
      {tabs.length > 3 && (
        <div className="chal-tabs" aria-hidden>
          {tabs.map((t, i) => (
            <span key={i} data-day={t.state}>
              {t.state === "gone" ? "" : t.n}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

export function ChallengeFlyer({ className }: { className?: string }) {
  const c = useOpenChallenge();
  return c && <Flyer c={c} className={className} />;
}

function Strip({ c }: { c: Challenge }) {
  const entered = useEntered(c.id);
  const judge = isTheirs(c, useAuth().user?.id);
  return (
    <aside aria-label="Open challenge" className="chal-strip" data-testid="challenge-strip" data-tour="challenge">
      <Link to={`/challenges/${c.id}`}>
        <span className="chal-words">
          <small>
            Open challenge<span>, {timeLeftText(c.ends_at)?.toLowerCase()}</span>
          </small>
          <b>{c.title}</b>
        </span>
        <span className="chal-pill">
          {judge ? "Judge" : entered ? "You're in" : "Enter"} <ArrowRight aria-hidden />
        </span>
      </Link>
    </aside>
  );
}

export function ChallengeStrip() {
  const c = useOpenChallenge();
  return c && <Strip c={c} />;
}
