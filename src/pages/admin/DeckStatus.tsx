/**
 * Tape Deck live status, read in the browser from the stream's own /now (the deck at home feeding
 * Cloudflare). Shared by Overview, Radio and Health.
 */
import { useQuery } from "@tanstack/react-query";
import { agoText, type StreamNow } from "../../lib/features/radioStream";
import { DECK_POLL_MS, adminKeys, fetchDeckNow } from "../../lib/features/admin";
import { Panel, Pill } from "./kit";

export function useDeckNow() {
  return useQuery({ queryKey: adminKeys.deckNow, queryFn: ({ signal }) => fetchDeckNow(signal), refetchInterval: DECK_POLL_MS, retry: 0 });
}

export function heartbeatAge(now: StreamNow | undefined): number | null {
  if (!now) return null;
  return now.heartbeat_age_ms ?? (now.heartbeat_ms != null && now.server_now_ms != null ? now.server_now_ms - now.heartbeat_ms : null);
}

/** ok under 60 s, warn under 5 min, bad after that or when unknown. */
export function heartbeatState(ms: number | null): "ok" | "warn" | "bad" {
  if (ms == null) return "bad";
  if (ms < 60_000) return "ok";
  if (ms < 300_000) return "warn";
  return "bad";
}

export function nowPlayingText(now: StreamNow | undefined): string {
  if (!now) return "Nothing reported";
  if (now.kind === "voice") return now.artist ? `Host break (${now.artist})` : "Host break";
  if (now.kind === "live") return "Live mic";
  if (!now.title) return "Nothing reported";
  return `${now.title}${now.handle ? ` by @${now.handle}` : ""}`;
}

export function DeckCard({ className }: { className?: string }) {
  const q = useDeckNow();
  const now = q.data;
  const onAir = !q.isError && now?.fresh === true;
  const age = heartbeatAge(now);
  const state = q.isError ? "bad" : heartbeatState(age);
  return (
    <Panel
      title="Tape Deck"
      className={className}
      meta={
        q.isLoading ? null : onAir ? (
          <Pill tone="flare">
            <span className="h-1.5 w-1.5 rounded-full bg-flare-text moving:animate-pulse" aria-hidden /> On air
          </Pill>
        ) : (
          <Pill tone="muted">Off air</Pill>
        )
      }
    >
      {q.isLoading ? (
        <div className="skeleton h-16 w-full" aria-busy="true" />
      ) : q.isError ? (
        <p className="text-sm text-warn">The stream did not answer. Listeners hear the shared-clock radio until it does.</p>
      ) : (
        <div className="space-y-4">
          <div>
            <p className="label">Now playing</p>
            <p className="mt-1 text-lg font-semibold leading-snug text-fg">{nowPlayingText(now)}</p>
            {now?.block?.name && <p className="mt-0.5 text-sm text-fg-muted">Show: {now.block.name}{now.channel ? ` on ${now.channel}` : ""}</p>}
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="label">Heartbeat</dt>
              <dd className={state === "ok" ? "mt-1 text-success" : state === "warn" ? "mt-1 text-warn" : "mt-1 text-danger"}>{agoText(age)}</dd>
            </div>
            <div>
              <dt className="label">Listeners hear</dt>
              <dd className="mt-1 text-fg-soft">{onAir ? "The live stream" : "The shared clock"}</dd>
            </div>
          </dl>
        </div>
      )}
    </Panel>
  );
}
