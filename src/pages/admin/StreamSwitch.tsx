/** The ONUS server stream switch (radio_settings.stream_enabled), shared by the Radio and Flags pages. */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Toggle } from "../../components/Field";
import { friendlyError } from "../../lib/errors";
import { adminKeys, fetchStreamSettings, useStreamSwitch } from "../../lib/features/admin";
import { Loadable, dateTime } from "./kit";

export function StreamSwitch({ showChanged = true }: { showChanged?: boolean }) {
  const settings = useQuery({ queryKey: adminKeys.streamSettings, queryFn: fetchStreamSettings });
  const flip = useStreamSwitch();
  const [error, setError] = useState<string | null>(null);
  return (
    <Loadable q={settings} rows={1}>
      {(row) => {
        const on = row?.stream_enabled === true;
        return (
          <div className="space-y-2">
            <Toggle
              checked={on}
              disabled={flip.isPending}
              onChange={(next) => {
                setError(null);
                flip.mutate(next, { onError: (err) => setError(friendlyError(err)) });
              }}
              label={flip.isPending ? "Saving..." : on ? "Stream is on" : "Stream is off"}
              description="Off sends every listener to the shared-clock radio within about 10 seconds."
            />
            {showChanged && <p className="text-xs text-fg-muted">Last changed: {row?.updated_at ? dateTime(row.updated_at) : "never"}</p>}
            {error && (
              <p role="alert" className="text-sm text-warn">
                {error}
              </p>
            )}
          </div>
        );
      }}
    </Loadable>
  );
}
