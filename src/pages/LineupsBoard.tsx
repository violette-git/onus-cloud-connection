import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { ListMusic, Plus } from "lucide-react";
import { lineupKeys, listLineups } from "../lib/features/lineups";
import type { Lineup, LineupStatus } from "../lib/types";
import { displayName } from "../lib/format";
import { PageHeader } from "../components/Cards";
import { Segmented } from "../components/Filters";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { CoverPlate } from "../components/CoverPlate";
import { Badge, ButtonLink } from "../components/ui";
import { timeLeft, useNow, whenText } from "../components/ideasC/common";

/**
 * While voting is open the card's plate comes from the lineup's own id; once a keeper is picked it
 * is the keeper take's plate, the same one the results page shows. Never from the creator.
 */
function lineupSeed(lineup: Lineup): string {
  return lineup.status === "closed" && lineup.winner_take_id ? lineup.winner_take_id : lineup.id;
}

function LineupCard({ lineup, now }: { lineup: Lineup; now: number }) {
  const left = lineup.closes_at ? timeLeft(lineup.closes_at, now) : null;
  const votingEnded = lineup.status === "open" && lineup.closes_at && !left;
  return (
    <Link
      to={`/lineups/${lineup.id}`}
      className="card flex h-full flex-col p-5 transition-colors hover:border-ink-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
    >
      <div className="flex items-start gap-3">
        <CoverPlate seed={lineupSeed(lineup)} className="h-14 w-14" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <h3 className="min-w-0 break-words text-base font-semibold">{lineup.title}</h3>
            {lineup.status === "closed" ? <Badge tone="success">Keeper picked</Badge> : votingEnded ? <Badge tone="warn">Voting ended</Badge> : <Badge tone="accent">Voting open</Badge>}
          </div>
          <p className="mt-1 text-sm text-fg-muted">by {displayName(lineup.creator)}</p>
        </div>
      </div>
      <p className="mt-4 line-clamp-2 text-sm text-fg-soft">{lineup.prompt}</p>
      <p className="mt-auto pt-4 text-xs text-fg-subtle">
        {lineup.vote_count} {lineup.vote_count === 1 ? "vote" : "votes"}
        {lineup.status === "open" && left ? ` · Closes in ${left}` : null}
        {lineup.status === "closed" && lineup.closed_at ? ` · Closed ${whenText(lineup.closed_at)}` : null}
      </p>
    </Link>
  );
}

export default function LineupsBoard() {
  const [params, setParams] = useSearchParams();
  const status: LineupStatus = params.get("status") === "closed" ? "closed" : "open";
  const now = useNow();
  const q = useQuery({ queryKey: lineupKeys.list({ status }), queryFn: () => listLineups({ status }) });
  const items = q.data ?? [];

  return (
    <div className="container-onus py-12 sm:py-16">
      <Breadcrumbs trail={[{ to: "/play", label: "Play" }]} current="Take Lineups" />
      <div className="mt-6">
        <PageHeader
          eyebrow="Take Lineup"
          title="Help pick the keeper"
          description="A creator made 2 to 4 takes from the same prompt. Listen to each take, then vote for the one they should keep. Names are hidden and the order is shuffled for you, so you judge by ear."
          actions={
            <ButtonLink to="/lineups/new">
              <Plus className="h-4 w-4" aria-hidden /> Start a lineup
            </ButtonLink>
          }
        />
      </div>
      <div className="mt-10">
        <Segmented
          label="Status"
          options={[
            { key: "open", label: "Voting open" },
            { key: "closed", label: "Keeper picked" },
          ]}
          value={status}
          onChange={(v) => setParams(v === "open" ? new URLSearchParams() : new URLSearchParams({ status: v }), { replace: true })}
        />
      </div>
      <div className="mt-8">
        {q.isLoading ? (
          <SkeletonCards count={3} />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<ListMusic className="h-5 w-5" aria-hidden />}
            title={status === "open" ? "No lineups are open right now" : "No keepers picked yet"}
            body={
              status === "open"
                ? "Made a few takes of the same prompt and can't choose? Start a lineup and let listeners vote."
                : "When a creator closes a lineup, the keeper and the votes show up here."
            }
            variant="flyer"
            kicker="Nothing on the wall"
            tabs={status === "open" ? [{ label: "Start a lineup", to: "/lineups/new" }] : undefined}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((l) => (
              <LineupCard key={l.id} lineup={l} now={now} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
