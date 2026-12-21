import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Toggle } from "../../components/Field";
import { friendlyError } from "../../lib/errors";
import { adminKeys, fetchFlags, useFlagSet, type FeatureFlag } from "../../lib/features/admin";
import { StreamSwitch } from "./StreamSwitch";
import { AdminHeader, CapGate, EmptyLine, Loadable, Panel, Pill, ago } from "./kit";

export default function AdminFlags() {
  return (
    <CapGate cap="flags">
      <FlagsBody />
    </CapGate>
  );
}

function FlagsBody() {
  const q = useQuery({ queryKey: adminKeys.flags, queryFn: fetchFlags });
  return (
    <>
      <AdminHeader kicker="Admin" title="Flags" line="Switch parts of ONUS on or off for everyone, right away, without a new release. Every change goes in the audit log." />
      <div className="space-y-6">
        <Panel title="Features" meta={q.data ? `${q.data.filter((f) => f.enabled).length} of ${q.data.length} on` : null} id="flags-list" bodyClass="p-0">
          <Loadable q={q} rows={4}>
            {(flags) =>
              flags.length === 0 ? (
                <EmptyLine>No flags yet. They appear once the admin console database update is in.</EmptyLine>
              ) : (
                <ul>
                  {flags.map((f) => (
                    <FlagRow key={f.key} flag={f} />
                  ))}
                </ul>
              )
            }
          </Loadable>
        </Panel>
        <Panel title="Radio stream" id="flags-stream">
          <StreamSwitch />
        </Panel>
      </div>
    </>
  );
}

function FlagRow({ flag }: { flag: FeatureFlag }) {
  const set = useFlagSet();
  const [error, setError] = useState<string | null>(null);
  return (
    <li className="border-b border-ink-700 px-4 py-4 last:border-b-0 sm:px-5">
      <Toggle
        checked={flag.enabled}
        disabled={set.isPending}
        onChange={(next) => {
          setError(null);
          set.mutate({ key: flag.key, enabled: next }, { onError: (err) => setError(friendlyError(err)) });
        }}
        label={flag.label || flag.key}
        description={flag.description ?? undefined}
      />
      <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-fg-subtle">
        <span className="font-mono">{flag.key}</span>
        {flag.enabled ? <Pill tone="success">On</Pill> : <Pill tone="warn">Off</Pill>}
        <span>Last changed {flag.updated_at ? ago(flag.updated_at) : "never"}</span>
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-warn">
          {error}
        </p>
      )}
    </li>
  );
}
