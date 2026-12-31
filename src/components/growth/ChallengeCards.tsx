/** Weekly challenge cards: the list card, the request board card and the banner on a request page. */
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarClock, Gavel, Trophy } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import {
  CHALLENGE_PRIZE_LINE,
  PHASE_LABEL,
  centralRangeText,
  challengeKeys,
  challengePhase,
  fetchChallengeForRequest,
  fetchChallenges,
  timeLeftText,
  type ChallengePhase,
} from "../../lib/features/challenges";
import type { Challenge } from "../../lib/types";
import { Badge, cx } from "../ui";
import { useShows } from "../../lib/myOnus";

type Tone = "neutral" | "accent" | "success" | "warn";
export const PHASE_TONE: Record<ChallengePhase, Tone> = { draft: "warn", upcoming: "neutral", open: "accent", judging: "warn", closed: "success" };

export function PhaseBadge({ challenge }: { challenge: Challenge }) {
  const phase = challengePhase(challenge);
  return <Badge tone={PHASE_TONE[phase]}>{PHASE_LABEL[phase]}</Badge>;
}

/** One challenge in the /challenges list. */
export function ChallengeCard({ challenge, entries }: { challenge: Challenge; entries?: number }) {
  const phase = challengePhase(challenge);
  const left = phase === "open" ? timeLeftText(challenge.ends_at) : null;
  return (
    <li className="card card-hover relative flex flex-col p-5">
      <div className="flex flex-wrap items-center gap-2">
        <PhaseBadge challenge={challenge} />
        {left && <span className="font-mono text-xs text-fg-muted">{left}</span>}
      </div>
      <h3 className="mt-3 text-lg font-[750] leading-snug">
        <Link to={`/challenges/${challenge.id}`} className="after:absolute after:inset-0 hover:text-accent-text">
          {challenge.title}
        </Link>
      </h3>
      <p className="mt-1.5 line-clamp-3 text-sm text-fg-muted">{challenge.brief}</p>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-fg-subtle">
        <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>{centralRangeText(challenge.starts_at, challenge.ends_at)}</span>
      </p>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4 text-sm">
        <span className="text-fg-muted">{typeof entries === "number" ? `${entries} ${entries === 1 ? "entry" : "entries"}` : ""}</span>
        {challenge.request && (
          <Link to={`/requests/${challenge.request.id}`} className="relative z-10 max-w-full truncate text-accent-text hover:underline">
            From the request: {challenge.request.title}
          </Link>
        )}
      </div>
    </li>
  );
}

/** Top of the request board: this week's challenge, or a quiet link to the challenges page. */
export function ThisWeeksChallenge({ className }: { className?: string }) {
  const shows = useShows();
  const q = useQuery({ queryKey: challengeKeys.list("current"), queryFn: () => fetchChallenges("current", 5), retry: false, staleTime: 60_000 });
  if (q.isLoading || q.isError || !shows("/challenges")) return null;
  const c = (q.data ?? []).find((x) => challengePhase(x) === "open") ?? q.data?.[0];
  if (!c) {
    return (
      <p className={cx("flex flex-wrap items-center gap-2 text-sm text-fg-muted", className)}>
        <Trophy className="h-4 w-4 text-accent-text" aria-hidden />
        Weekly challenges turn the most backed request into a contest.
        <Link to="/challenges" className="link font-medium">
          See past challenges
        </Link>
      </p>
    );
  }
  const phase = challengePhase(c);
  const left = phase === "open" ? timeLeftText(c.ends_at) : null;
  return (
    <section aria-labelledby="week-challenge-h" className={cx("card flex flex-col gap-3 border-accent/50 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6", className)}>
      <div className="min-w-0">
        <p className="label flex items-center gap-2 text-accent-text">
          <Trophy className="h-4 w-4" aria-hidden /> {phase === "open" ? "Open challenge" : "Challenge"}
        </p>
        <h2 id="week-challenge-h" className="mt-1.5 normal-case text-xl font-[750] leading-snug">
          {c.title}
        </h2>
        <p className="mt-1 text-sm text-fg-muted">
          {PHASE_LABEL[phase]}
          {left ? `, ${left.toLowerCase()}` : ""}. Free to enter with one of your songs.
        </p>
      </div>
      <Link to={`/challenges/${c.id}`} className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-accent-text hover:underline">
        {phase === "open" ? "Enter or listen" : "See the entries"} <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
    </section>
  );
}

/** On a request page: this request is (or was) a weekly challenge. The requester judges it. */
export function RequestChallengeBanner({ requestId, requesterId, className }: { requestId: string; requesterId: string; className?: string }) {
  const { user } = useAuth();
  const q = useQuery({ queryKey: challengeKeys.forRequest(requestId), queryFn: () => fetchChallengeForRequest(requestId), retry: false, staleTime: 60_000 });
  const c = q.data;
  if (!c) return null;
  const phase = challengePhase(c);
  const judge = user?.id === requesterId;
  return (
    <div role="note" className={cx("flex items-start gap-3 rounded-card border border-accent/40 bg-accent-soft px-4 py-3 text-sm", className)}>
      {judge ? <Gavel className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" aria-hidden /> : <Trophy className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" aria-hidden />}
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-fg">{phase === "closed" ? "This request was a weekly challenge" : "This request is a weekly challenge"}</p>
        <p className="mt-0.5 text-fg-soft">
          {judge ? "You judge this challenge: listen to the entries and pick up to 3 winners when entries close. " : ""}
          {PHASE_LABEL[phase]}. {phase === "open" ? CHALLENGE_PRIZE_LINE.split(".")[0] + "." : ""}
        </p>
      </div>
      <Link to={`/challenges/${c.id}`} className="shrink-0 font-semibold text-accent-text hover:underline">
        {judge ? "Judge it" : "Open the challenge"}
      </Link>
    </div>
  );
}
