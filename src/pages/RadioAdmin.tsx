/**
 * /admin/radio: the switch for the ONUS server stream. Only radio admins (radio_is_admin()) see the
 * switch. Turning it off sends every listener back to the shared-clock radio within about 10 s.
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { PageHeader } from "../components/Cards";
import { HostsAdminCard } from "../components/radio-player/HostsAdminCard";
import { Toggle } from "../components/Field";
import { ErrorState, PageLoading } from "../components/States";
import { friendlyError } from "../lib/errors";
import {
  STREAM_BASE,
  STREAM_POLL_MS,
  agoText,
  fetchIsRadioAdmin,
  fetchRadioSettings,
  fetchStreamNow,
  setRadioStream,
  streamKeys,
} from "../lib/features/radioStream";

export default function RadioAdminPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const admin = useQuery({ queryKey: streamKeys.admin(user?.id ?? ""), queryFn: fetchIsRadioAdmin, enabled: Boolean(user) });
  const settings = useQuery({ queryKey: streamKeys.settings, queryFn: fetchRadioSettings, enabled: admin.data === true });
  const live = useQuery({
    queryKey: streamKeys.now,
    queryFn: ({ signal }) => fetchStreamNow(signal),
    enabled: admin.data === true,
    refetchInterval: STREAM_POLL_MS,
    retry: 0,
  });
  const [error, setError] = useState<string | null>(null);
  const flip = useMutation({
    mutationFn: (on: boolean) => setRadioStream(on),
    onSuccess: (row) => {
      setError(null);
      qc.setQueryData(streamKeys.settings, row);
      void qc.invalidateQueries({ queryKey: streamKeys.now });
    },
    onError: (err) => setError(friendlyError(err)),
  });

  if (admin.isLoading) return <PageLoading />;
  if (admin.data !== true) {
    return (
      <div className="container-onus py-12 sm:py-16">
        <PageHeader eyebrow="Admin" title="Radio stream" />
        <p className="mt-6 max-w-xl text-fg-soft">
          Sorry, this page is only for ONUS radio admins. You can still listen on the <Link to="/radio" className="link">Radio page</Link>.
        </p>
      </div>
    );
  }

  const row = settings.data;
  const now = live.data;
  const onAir = now?.fresh === true;
  const heartbeatAge = now?.heartbeat_age_ms ?? (now?.heartbeat_ms != null && now.server_now_ms != null ? now.server_now_ms - now.heartbeat_ms : null);

  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader
        eyebrow="Admin"
        title="Radio stream"
        description="When the stream is on and the tape deck is on air, listeners hear the live server stream. Otherwise they hear the shared-clock radio, as before."
      />

      <section className="card mt-8 space-y-4 p-6 sm:p-8" aria-labelledby="switch-h">
        <h2 id="switch-h" className="text-lg font-[750]">
          Stream switch
        </h2>
        {settings.isLoading ? (
          <PageLoading />
        ) : settings.isError ? (
          <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />
        ) : (
          <>
            <Toggle
              checked={row?.stream_enabled === true}
              onChange={(next) => flip.mutate(next)}
              label={flip.isPending ? "Saving..." : row?.stream_enabled ? "Stream is on" : "Stream is off"}
              description="Off sends every listener to the shared-clock radio within about 10 seconds."
            />
            <p className="text-sm text-fg-muted">
              Last changed: {row?.updated_at ? new Date(row.updated_at).toLocaleString() : "never"}
            </p>
            {error && (
              <p role="alert" className="text-sm text-warn">
                {error}
              </p>
            )}
          </>
        )}
      </section>

      <section className="card mt-8 space-y-3 p-6 sm:p-8" aria-labelledby="status-h">
        <h2 id="status-h" className="text-lg font-[750]">
          Live status
        </h2>
        {live.isLoading ? (
          <PageLoading />
        ) : live.isError ? (
          <p className="text-sm text-warn">The stream at {STREAM_BASE} did not answer. Listeners are on the shared clock.</p>
        ) : (
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
            <dt className="text-fg-muted">Listeners hear</dt>
            <dd data-testid="admin-mode">{onAir ? "The live stream" : "The shared clock"}</dd>
            <dt className="text-fg-muted">Tape deck on air</dt>
            <dd>{onAir ? "Yes" : "No"}</dd>
            <dt className="text-fg-muted">Last heartbeat</dt>
            <dd>{agoText(heartbeatAge)}</dd>
            <dt className="text-fg-muted">Now playing</dt>
            <dd>{now?.title ? `${now.title}${now.handle ? ` by @${now.handle}` : ""}` : "Nothing reported"}</dd>
          </dl>
        )}
      </section>

      <HostsAdminCard />
    </div>
  );
}
