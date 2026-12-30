import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Toggle } from "../../components/Field";
import { friendlyError } from "../../lib/errors";
import { adminKeys, fetchFlags, useFlagSet, type FeatureFlag } from "../../lib/features/admin";
import { StreamSwitch } from "./StreamSwitch";
import { AdminHeader, CapGate, EmptyLine, Loadable, MoreLink, Panel, Pill, ago, useCan } from "./kit";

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

/** Pages where a flag's effect shows, so the switch is never a dead end. */
const FLAG_SEE: Record<string, { to: string; label: string }> = {
  hosts: { to: "/admin/radio", label: "Hosts on the Radio page" },
  discord_link: { to: "/chat", label: "Chat rooms" },
  signups: { to: "/admin/users?since=7d", label: "Newest members" },
  song_files: { to: "/admin/songs?filter=has_file", label: "Songs with a file" },
  paid_spot: { to: "/admin/paid-spot", label: "Who has the paid spot" },
  discord_tester_call: { to: "/admin/discord", label: "Tester call on the Discord page" },
};

function FlagRow({ flag }: { flag: FeatureFlag }) {
  const set = useFlagSet();
  const canAudit = useCan("audit");
  const see = FLAG_SEE[flag.key];
  const [error, setError] = useState<string | null>(null);
  return (
    <li id={`flag-${flag.key}`} className="scroll-mt-6 border-b border-ink-700 px-4 py-4 last:border-b-0 sm:px-5">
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
        {canAudit && <MoreLink to={`/admin/audit?target=${encodeURIComponent(flag.key)}`}>History</MoreLink>}
        {see && <MoreLink to={see.to}>{see.label}</MoreLink>}
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-warn">
          {error}
        </p>
      )}
    </li>
  );
}
