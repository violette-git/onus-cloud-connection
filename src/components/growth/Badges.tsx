/**
 * Exposure for getting heard: the badges on a profile (challenge wins, Founding artist, First to find it and Curator) and the
 * "Challenge winners" strip on Home. Both hide themselves when there is nothing to show.
 */
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Headphones, Telescope, Trophy } from "lucide-react";
import { challengeKeys, fetchHomeFeatures, fetchProfileBadges, placeLabel } from "../../lib/features/challenges";
import { badgesToShow, foundingNo } from "../../lib/features/new/badges";
import { displayName } from "../../lib/format";
import type { ProfileBadge } from "../../lib/types";
import { SongCoverPlate } from "../CoverPlate";
import { FlyerButton } from "../ShareButton";
import { cx } from "../ui";
import { MadeTags } from "../MadeTags";
import { FoundingStamp } from "./Founding";

const chip =
  "inline-flex min-h-[28px] items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium leading-5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring";

function BadgeChip({ badge }: { badge: ProfileBadge }) {
  if (badge.kind === "founding_artist") return <FoundingStamp rank={badge.rank} />;
  if (badge.kind === "curator") {
    return (
      <Link to="/curators" className={cx(chip, "border-line bg-ink-800 text-fg-soft hover:border-fg hover:text-fg")} title="Listens to songs people send and picks some for Curator Picks radio">
        <Headphones className="h-3.5 w-3.5" aria-hidden /> Curator
      </Link>
    );
  }
  if (badge.kind === "first_finder") {
    const n = badge.rank ?? 1;
    return (
      <Link to="/help/how-trending-works" className={cx(chip, "border-line bg-ink-800 text-fg-soft hover:border-fg hover:text-fg")} title={`Loved ${n === 1 ? "a song" : `${n} songs`} before ${n === 1 ? "it" : "they"} reached the top 20`}>
        <Telescope className="h-3.5 w-3.5" aria-hidden /> First to find {n === 1 ? "a hit" : `${n} hits`}
      </Link>
    );
  }
  const label = badge.label || (badge.rank ? placeLabel(badge.rank) : "Challenge winner");
  const title = badge.challenge_title ? `${label} in "${badge.challenge_title}"` : label;
  const inner = (
    <>
      <Trophy className="h-3.5 w-3.5" aria-hidden /> {label}
      {badge.challenge_title && <span className="sr-only">: {badge.challenge_title}</span>}
    </>
  );
  const cls = cx(chip, badge.rank === 1 ? "border-accent/60 bg-accent-soft text-accent-text hover:border-accent" : "border-line bg-ink-800 text-fg-soft hover:border-fg hover:text-fg");
  return badge.challenge_id ? (
    <Link to={`/challenges/${badge.challenge_id}`} className={cls} title={title}>
      {inner}
    </Link>
  ) : (
    <span className={cls} title={title}>
      {inner}
    </span>
  );
}

/**
 * Badges under a profile's name. Winners first (best place first), then Founding artist, then Curator.
 * With `owner` (their own profile) the founding badge comes with a flyer to share.
 */
export function ProfileBadges({ profileId, owner, className }: { profileId: string; owner?: { handle: string; name: string } | false; className?: string }) {
  const q = useQuery({ queryKey: challengeKeys.badges(profileId), queryFn: () => fetchProfileBadges(profileId), retry: false, staleTime: 60_000 });
  const list = badgesToShow(q.data ?? []);
  if (!list.length) return null;
  return (
    <ul className={cx("flex flex-wrap items-center gap-2", className)} aria-label="Badges">
      {list.map((b, i) => (
        <li key={`${b.kind}-${b.challenge_id ?? i}-${b.rank ?? 0}`} className="flex max-w-full flex-wrap items-center gap-x-3 gap-y-2">
          <BadgeChip badge={b} />
          {b.kind === "founding_artist" && owner ? (
            <FlyerButton
              path={`/u/${owner.handle}`}
              label="Share my badge"
              className="!min-h-[44px]"
              flyer={{ kind: "Founding artist", title: owner.name, seed: profileId, plateTitle: owner.name, handle: owner.handle, stamp: foundingNo(b.rank) ?? "First 100" }}
            />
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** Home: songs that won a weekly challenge in the last 14 days. */
export function HomeWinners({ className }: { className?: string }) {
  const q = useQuery({ queryKey: challengeKeys.home, queryFn: () => fetchHomeFeatures(6), retry: false, staleTime: 120_000 });
  const list = (q.data ?? []).filter((f) => f.song);
  if (!list.length) return null;
  return (
    <section aria-labelledby="home-winners-h" className={className}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="home-winners-h" className="flex items-center gap-2 label">
          <Trophy className="h-4 w-4 text-accent-text" aria-hidden /> Challenge winners
        </h2>
        <Link to="/challenges" className="text-sm font-medium text-accent-text hover:underline">
          See this week's challenge
        </Link>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((f) => (
          <li key={`${f.challenge_id}-${f.song_id}`} className="card flex min-w-0 items-center gap-3 p-3">
            <Link to={`/songs/${f.song_id}`} tabIndex={-1} aria-hidden className="shrink-0">
              <SongCoverPlate song={f.song!} title={f.song!.title} className="h-14 w-14" />
            </Link>
            <div className="min-w-0 flex-1">
              <p className="font-mono text-xs font-semibold uppercase text-accent-text">{placeLabel(f.rank)}</p>
              <Link to={`/songs/${f.song_id}`} className="block truncate font-display text-sm font-bold stretch-87 text-fg hover:text-accent-text">
                {f.song!.title}
              </Link>
              <MadeTags id={f.song_id} song={f.song} className="mt-0.5" />
              <p className="truncate text-xs text-fg-muted">
                {f.profile ? (
                  <Link to={`/u/${f.profile.handle}`} className="hover:text-fg">
                    {displayName(f.profile)}
                  </Link>
                ) : null}
                {f.profile ? " · " : ""}
                <Link to={`/challenges/${f.challenge_id}`} className="hover:text-fg">
                  {f.challenge_title}
                </Link>
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
