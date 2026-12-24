/**
 * Tape Deck live status, read in the browser from the stream's own /now (the deck at home feeding
 * Cloudflare). Shared by Overview, Radio and Health.
 */
import { useQuery } from "@tanstack/react-query";
import { agoText, type StreamNow } from "../../lib/features/radioStream";
import { DECK_POLL_MS, adminKeys, fetchDeckNow, heartbeatState } from "../../lib/features/admin";

export { heartbeatState };
import { AnyLink, MoreLink, Panel, Pill, UserLink, useCan } from "./kit";

export function useDeckNow() {
  return useQuery({ queryKey: adminKeys.deckNow, queryFn: ({ signal }) => fetchDeckNow(signal), refetchInterval: DECK_POLL_MS, retry: 0 });
}

export function heartbeatAge(now: StreamNow | undefined): number | null {
  if (!now) return null;
  return now.heartbeat_age_ms ?? (now.heartbeat_ms != null && now.server_now_ms != null ? now.server_now_ms - now.heartbeat_ms : null);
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
  const canSongs = useCan("songs");
  const canRadio = useCan("radio");
  const canHealth = useCan("health");
  const canLis = useCan("listeners");
  const songHref = now?.kind === "song" && now.song_id ? (canSongs ? `/admin/songs/${now.song_id}` : `/songs/${now.song_id}`) : null;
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
            <p className="mt-1 text-lg font-semibold leading-snug text-fg">
              {songHref && now?.title ? (
                <>
                  <AnyLink to={songHref} className="hover:text-accent-text">
                    {now.title}
                  </AnyLink>
                  {now.handle && (
                    <>
                      {" by "}
                      <UserLink handle={now.handle} className="text-fg-soft" />
                    </>
                  )}
                </>
              ) : (
                nowPlayingText(now)
              )}
            </p>
            {now?.block?.name && (
              <p className="mt-0.5 text-sm text-fg-muted">
                Show: {now.block.name}
                {now.channel ? (
                  <>
                    {" on "}
                    {canLis ? (
                      <AnyLink to={`/admin/listeners?ch=${encodeURIComponent(now.channel)}#ls-channel`} className="underline decoration-line underline-offset-4 hover:text-fg">
                        {now.channel}
                      </AnyLink>
                    ) : (
                      now.channel
                    )}
                  </>
                ) : null}
              </p>
            )}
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
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            {canRadio && <MoreLink to="/admin/radio">Stream switch</MoreLink>}
            {canHealth && <MoreLink to="/admin/health#health-deck">Health checks</MoreLink>}
            <MoreLink to={now?.channel ? `/radio?ch=${encodeURIComponent(now.channel)}` : "/radio"}>Hear it</MoreLink>
          </p>
        </div>
      )}
    </Panel>
  );
}
