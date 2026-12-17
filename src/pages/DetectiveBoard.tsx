import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { Plus, Search } from "lucide-react";
import { detectiveKeys, isRevealDue, listCases } from "../lib/features/detective";
import type { CaseStatus, DetectiveCase } from "../lib/types";
import { displayName } from "../lib/format";
import { PageHeader } from "../components/Cards";
import { Segmented } from "../components/Filters";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { CoverPlate } from "../components/CoverPlate";
import { caseSeed } from "../lib/caseFlyer";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { Badge, ButtonLink } from "../components/ui";
import { timeLeft, useNow, whenText } from "../components/ideasC/common";

function CaseCard({ c, now }: { c: DetectiveCase; now: number }) {
  const due = isRevealDue(c, now);
  const left = timeLeft(c.reveal_at, now);
  return (
    <Link to={`/detective/${c.id}`} className="card flex h-full flex-col p-5 transition-colors hover:border-ink-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
      <div className="flex items-start gap-3">
        <CoverPlate seed={caseSeed(c)} title={c.title} className="h-14 w-14" />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <h3 className="min-w-0 break-words text-base font-semibold">{c.title}</h3>
            {c.status === "revealed" ? <Badge tone="success">Revealed</Badge> : due ? <Badge tone="warn">Ready to reveal</Badge> : <Badge tone="accent">Open</Badge>}
          </div>
          <p className="mt-1 text-sm text-fg-muted">by {displayName(c.creator)}</p>
        </div>
      </div>
      <p className="mt-auto pt-4 text-xs text-fg-subtle">
        {c.guess_count} {c.guess_count === 1 ? "guess" : "guesses"}
        {c.status === "open" && left ? ` · Reveals in ${left}` : null}
        {c.status === "revealed" && c.revealed_at ? ` · Revealed ${whenText(c.revealed_at)}` : null}
      </p>
    </Link>
  );
}

export default function DetectiveBoard() {
  const [params, setParams] = useSearchParams();
  const status: CaseStatus = params.get("status") === "revealed" ? "revealed" : "open";
  const now = useNow();
  const q = useQuery({ queryKey: detectiveKeys.list({ status }), queryFn: () => listCases({ status }) });
  const items = q.data ?? [];

  return (
    <div className="container-onus py-12 sm:py-16">
      <Breadcrumbs trail={[{ to: "/play", label: "Play" }]} current="Prompt Detective" />
      <div className="mt-6">
        <PageHeader
          eyebrow="Prompt Detective"
          title="Guess the hidden prompt"
          description="Each case is a song whose style prompt is hidden. Listen, then guess the style tags. You get one point for each real tag you match. The answer and the top detectives show at the reveal time."
          actions={
            <ButtonLink to="/detective/new">
              <Plus className="h-4 w-4" aria-hidden /> Open a case
            </ButtonLink>
          }
        />
      </div>
      <div className="mt-10">
        <Segmented
          label="Status"
          options={[
            { key: "open", label: "Open cases" },
            { key: "revealed", label: "Revealed" },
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
            icon={<Search className="h-5 w-5" aria-hidden />}
            title={status === "open" ? "No open cases right now" : "No cases revealed yet"}
            body={status === "open" ? "Open a case with one of your songs. Others guess your style tags until the reveal." : "When a case reaches its reveal time, the answer and the scores show up here."}
            variant="flyer"
            kicker={status === "open" ? "No cases on file" : "Case files sealed"}
            tabs={status === "open" ? [{ label: "Open a case", to: "/detective/new" }] : undefined}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((c) => (
              <CaseCard key={c.id} c={c} now={now} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
