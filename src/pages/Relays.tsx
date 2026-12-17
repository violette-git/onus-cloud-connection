import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Plus, Repeat2 } from "lucide-react";
import type { RelayStatus } from "../lib/types";
import { listPlayersFor, listRelays, relayKeys } from "../lib/features/relay";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { PageHeader } from "../components/Cards";
import { Segmented } from "../components/Filters";
import { RelayCard } from "../components/Relay";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { Button, ButtonLink } from "../components/ui";

const PAGE = 24;
const EMPTY: Record<RelayStatus, { title: string; body: string }> = {
  gathering: { title: "No relays are running", body: "Start one and invite friends. You add the first piece." },
  finished: { title: "No songs are being made right now", body: "When every piece is in, the last player makes the song. Those relays show here." },
  revealed: { title: "Nothing revealed yet", body: "Finished relays show here with the song and the whole chain." },
};

export default function RelaysPage() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("status");
  const status: RelayStatus = raw === "finished" || raw === "revealed" ? raw : "gathering";
  const [limit, setLimit] = useState(PAGE);

  const q = useQuery({
    queryKey: [...relayKeys.list({ status }), limit],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const list = await listRelays({ status, limit: limit + 1 });
      const players = await listPlayersFor(list.map((r) => r.id));
      const seats = new Map<string, number>();
      for (const p of players) seats.set(p.relay_id, (seats.get(p.relay_id) ?? 0) + 1);
      return { list, seats };
    },
  });
  const all = q.data?.list ?? [];
  const items = all.slice(0, limit);

  return (
    <div className="container-onus py-12 sm:py-16">
      <Breadcrumbs trail={[{ to: "/make", label: "Make" }]} current="Prompt relays" />
      <div className="mt-6">
        <PageHeader
          eyebrow="Prompt relay"
          title="Prompt relays"
          description="A word game for songs. 4 to 8 players each add one piece, like a style tag or a lyric line, while seeing only the piece before theirs. The last player makes the song on Suno, then everyone sees the whole chain."
          actions={
            <ButtonLink to="/relays/new">
              <Plus className="h-4 w-4" aria-hidden /> Start a relay
            </ButtonLink>
          }
        />
      </div>
      <div className="mt-10">
        <Segmented
          label="Show relays that are"
          options={[
            { key: "gathering", label: "Adding pieces" },
            { key: "finished", label: "Making the song" },
            { key: "revealed", label: "Revealed" },
          ]}
          value={status}
          onChange={(v) => {
            const next = new URLSearchParams(params);
            if (v === "gathering") next.delete("status");
            else next.set("status", v);
            setParams(next, { replace: true });
            setLimit(PAGE);
          }}
        />
      </div>
      <div className="mt-8">
        {q.isLoading ? (
          <SkeletonCards count={6} />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Repeat2 className="h-5 w-5" aria-hidden />}
            title={EMPTY[status].title}
            body={EMPTY[status].body}
            variant="flyer"
            kicker="Dead air"
            tabs={[{ label: "Start a relay", to: "/relays/new" }]}
          />
        ) : (
          <>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((r) => (
                <li key={r.id}>
                  <RelayCard relay={r} seats={q.data?.seats.get(r.id) ?? 0} />
                </li>
              ))}
            </ul>
            {all.length > limit && (
              <div className="mt-10 flex justify-center">
                <Button variant="secondary" onClick={() => setLimit((l) => l + PAGE)} loading={q.isFetching}>
                  Show more relays
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
