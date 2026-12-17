import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { Sparkles } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { ACCIDENT_KINDS, accidentKeys, fetchMyMeToos, formatSeconds, listVault } from "../lib/features/accidents";
import type { AccidentKind } from "../lib/types";
import { PageHeader } from "../components/Cards";
import { ChipRow } from "../components/Filters";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { Badge, Button, ButtonLink, Chip } from "../components/ui";
import { ACCIDENT_LABEL } from "../components/ideasC/common";
import { MeTooButton } from "../components/ideasC/HappyAccidents";

export default function Vault() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const kind = ACCIDENT_KINDS.find((k) => k === params.get("kind")) ?? null;
  const q = useQuery({ queryKey: accidentKeys.vault(kind ? { kind } : {}), queryFn: () => listVault(kind ? { kind } : {}) });
  const items = q.data ?? [];
  const ids = items.map((a) => a.id);
  const mine = useQuery({ queryKey: accidentKeys.myMeToos(user?.id, ids), enabled: Boolean(user) && ids.length > 0, queryFn: () => fetchMyMeToos(user!.id, ids) });
  const setKind = (k: AccidentKind | null) => setParams(k ? new URLSearchParams({ kind: k }) : new URLSearchParams(), { replace: true });

  return (
    <div className="container-onus py-12 sm:py-16">
      <Breadcrumbs trail={[{ to: "/play", label: "Play" }]} current="Happy Accident Vault" />
      <div className="mt-6">
        <PageHeader
          eyebrow="Happy Accident Vault"
          title="The best surprises"
          description="Moments where the AI did something nobody asked for, marked by listeners on song pages. The ones most people heard too come first."
        />
      </div>
      <div className="mt-10">
        <ChipRow label="Kind of surprise">
          <Chip selected={!kind} onClick={() => setKind(null)}>
            All kinds
          </Chip>
          {ACCIDENT_KINDS.map((k) => (
            <Chip key={k} selected={kind === k} onClick={() => setKind(kind === k ? null : k)}>
              {ACCIDENT_LABEL[k].label}
            </Chip>
          ))}
        </ChipRow>
        {kind && <p className="mt-3 text-sm text-fg-muted">{ACCIDENT_LABEL[kind].blurb}</p>}
      </div>
      <div className="mt-8">
        {q.isLoading ? (
          <SkeletonCards count={3} />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="h-5 w-5" aria-hidden />}
            title={kind ? "None of this kind yet" : "The vault is empty"}
            body="Open any song, listen, and press Mark a moment when something surprising happens. It shows up here."
            action={
              kind ? (
                <Button variant="secondary" onClick={() => setKind(null)}>
                  Show all kinds
                </Button>
              ) : (
                <ButtonLink to="/explore">Find a song</ButtonLink>
              )
            }
          />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((a) => (
              <li key={a.id} className="card flex flex-col p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="accent">{ACCIDENT_LABEL[a.kind].label}</Badge>
                  {a.creator_verdict && <Badge>{a.creator_verdict === "on_purpose" ? "Creator says: on purpose" : "Creator says: pure accident"}</Badge>}
                </div>
                <h3 className="mt-3 break-words text-base font-semibold">
                  <Link to={`/songs/${a.song_id}#accident-${a.id}`} className="underline decoration-fg-subtle/40 underline-offset-4 hover:decoration-fg">
                    {a.song_title}
                  </Link>
                </h3>
                <p className="mt-1 text-sm text-fg-muted">
                  at <span className="font-mono tabular-nums text-fg-soft">{formatSeconds(a.at_seconds)}</span>
                </p>
                {a.note && <p className="mt-3 line-clamp-3 break-words text-sm text-fg-soft">{a.note}</p>}
                {a.creator_prompt_note && <p className="mt-2 line-clamp-2 text-sm text-fg-muted">The prompt behind it: {a.creator_prompt_note}</p>}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
                  <MeTooButton
                    accidentId={a.id}
                    markedBy={a.marked_by}
                    count={a.metoo_count}
                    mine={Boolean(mine.data?.has(a.id))}
                    onChanged={() => void qc.invalidateQueries({ queryKey: accidentKeys.all })}
                  />
                  <Link to={`/songs/${a.song_id}#accident-${a.id}`} className="link text-sm">
                    Hear it at {formatSeconds(a.at_seconds)}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
