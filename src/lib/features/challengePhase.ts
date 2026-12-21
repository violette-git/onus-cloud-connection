/**
 * Where a weekly challenge stands, from its stored status and its dates. Pure: no runtime imports, so
 * challengePhase.test.mjs loads this file directly.
 *
 * Stored status (challenges.status): draft, open, judging, closed. An open challenge before starts_at is
 * "upcoming"; after ends_at it is "judging" in the UI even before the judges move it (entries are closed
 * by the database at ends_at either way).
 */

export type ChallengeStatus = "draft" | "open" | "judging" | "closed";
export type ChallengePhase = "draft" | "upcoming" | "open" | "judging" | "closed";

export interface ChallengeTimes {
  status: ChallengeStatus;
  starts_at: string;
  ends_at: string;
}

export const CHALLENGE_MAX_WINNERS = 3;

export function challengePhase(c: ChallengeTimes, now: number = Date.now()): ChallengePhase {
  if (c.status === "draft" || c.status === "closed" || c.status === "judging") return c.status;
  const start = Date.parse(c.starts_at);
  const end = Date.parse(c.ends_at);
  if (now < start) return "upcoming";
  if (now >= end) return "judging";
  return "open";
}

/** True when the database will take an entry right now. */
export function canEnterNow(c: ChallengeTimes, now: number = Date.now()): boolean {
  return challengePhase(c, now) === "open";
}

/** True when the judges may pick winners (the database's rule in challenge_pick_winners). */
export function canPickWinners(c: ChallengeTimes, now: number = Date.now()): boolean {
  return c.status === "judging" || (c.status === "open" && now >= Date.parse(c.ends_at));
}

export const PHASE_LABEL: Record<ChallengePhase, string> = {
  draft: "Draft",
  upcoming: "Starts soon",
  open: "Open for entries",
  judging: "Judging",
  closed: "Winners picked",
};

/** "3 days left", "5 hours left", "Less than an hour left", or null once it has ended. */
export function timeLeftText(endsAt: string, now: number = Date.now()): string | null {
  const ms = Date.parse(endsAt) - now;
  if (!(ms > 0)) return null;
  const hours = Math.floor(ms / 3_600_000);
  if (hours >= 48) return `${Math.floor(hours / 24)} days left`;
  if (hours >= 24) return "1 day left";
  if (hours >= 2) return `${hours} hours left`;
  if (hours === 1) return "1 hour left";
  return "Less than an hour left";
}

export function placeLabel(rank: number): string {
  return rank === 1 ? "Winner" : rank === 2 ? "2nd place" : rank === 3 ? "3rd place" : `#${rank}`;
}

/**
 * Winners in the order the judge picked them, checked like the database does: 1 to 3, all different,
 * all from this challenge's entries. Returns an error sentence, or null when the list is fine.
 */
export function winnersError(picked: string[], entryIds: string[]): string | null {
  if (picked.length < 1) return "Pick at least one winner.";
  if (picked.length > CHALLENGE_MAX_WINNERS) return "Pick up to 3 winners.";
  if (new Set(picked).size !== picked.length) return "Each winner must be a different entry.";
  const known = new Set(entryIds);
  if (picked.some((id) => !known.has(id))) return "Winners must be entries in this challenge.";
  return null;
}
