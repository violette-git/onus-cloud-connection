import { useEffect, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { FormError, TextField, Toggle } from "../../components/Field";
import { Button } from "../../components/ui";
import { friendlyError } from "../../lib/errors";
import { adminApiKey, fetchApiOverview, setApiKeyCap, setApiSettings, switchApiKeyOff, switchApiKeyOn, useApiWrite, type AdminApiKey, type ApiKeyState, type ApiSettings } from "../../lib/features/publicApiAdmin";
import { ActionDialog } from "./ActionDialog";
import { Bars, shortDay } from "./charts";
import { AdminHeader, CapGate, EmptyLine, Kpi, KpiGrid, Loadable, MoreLink, Panel, Pill, RowButton, Table, Td, Th, UserLink, fmt, shortDate, useCan, type PillTone } from "./kit";

export default function AdminApi() {
  return (
    <CapGate cap="flags">
      <ApiBody />
    </CapGate>
  );
}

function ApiBody() {
  const q = useQuery({ queryKey: adminApiKey, queryFn: fetchApiOverview });
  const canAudit = useCan("audit");
  return (
    <>
      <AdminHeader
        kicker="Admin"
        title="API"
        line="Other apps look up public songs, artists, playlists and the radio here, with a key of their own. They can only read. Song files, emails and messages are never in an answer."
        actions={
          <span className="flex flex-wrap gap-4">
            <MoreLink to="/developers">Developers page</MoreLink>
            {canAudit && <MoreLink to="/admin/audit?target=settings">History</MoreLink>}
          </span>
        }
      />
      <Loadable q={q} rows={6}>
        {(d) => {
          const today = d.days[d.days.length - 1];
          const on = d.keys.filter((k) => k.state === "on").length;
          return (
            <div className="space-y-6">
              <KpiGrid>
                <Kpi label="Calls today" value={fmt(today?.calls)} note={`Of ${fmt(d.settings.total_daily)} for the whole API`} tone="flare" to="#api-days" />
                <Kpi label="Calls, 30 days" value={fmt(d.days.reduce((a, x) => a + x.calls, 0))} note="Days start at midnight UTC" to="#api-days" />
                <Kpi label="Keys on" value={fmt(on)} note={`${fmt(d.keys_total)} made in all`} to="#api-keys" />
                <Kpi label="Said no" value={fmt(d.opted_out)} note="People other apps can't look up" />
              </KpiGrid>
              <Panel title="On or off" id="api-switch" meta={d.settings.enabled ? <Pill tone="success">On</Pill> : <Pill tone="warn">Off</Pill>}>
                <Switch settings={d.settings} />
              </Panel>
              <Panel title="Calls a day" meta="Last 30 days" id="api-days">
                <Bars title="Calls a day" tone="flare" height={150} data={d.days.map((x) => ({ label: shortDay(x.day), value: x.calls }))} />
              </Panel>
              <Panel title="Limits" id="api-limits">
                <Limits key={`${d.settings.per_key_daily}-${d.settings.total_daily}-${d.settings.per_key_minute}`} settings={d.settings} />
              </Panel>
              <Panel title="Keys" meta={d.keys.length < d.keys_total ? `Showing ${fmt(d.keys.length)} of ${fmt(d.keys_total)}` : `${fmt(d.keys_total)} keys`} id="api-keys" bodyClass="p-0">
                {d.keys.length ? <Keys keys={d.keys} usual={d.settings.per_key_daily} /> : <EmptyLine>No keys yet. People make their own on the developers page.</EmptyLine>}
              </Panel>
            </div>
          );
        }}
      </Loadable>
    </>
  );
}

function Switch({ settings }: { settings: ApiSettings }) {
  const set = useApiWrite(setApiSettings);
  return (
    <div className="space-y-3">
      <Toggle
        checked={settings.enabled}
        disabled={set.isPending}
        onChange={(enabled) => set.mutate({ enabled })}
        label="Answer other apps"
        description="Off means every key gets a short message that the API is switched off, right away. Keys stay as they are."
      />
      <FormError message={set.isError ? friendlyError(set.error) : null} />
    </div>
  );
}

const LIMITS = [
  { key: "perKeyDaily", from: "per_key_daily", label: "Calls a day for one key", max: 100_000, hint: "For every key without a limit of its own." },
  { key: "totalDaily", from: "total_daily", label: "Calls a day for the whole API", max: 90_000, hint: "The site's free plan has room for 100,000 calls a day, the site's own included." },
  { key: "perKeyMinute", from: "per_key_minute", label: "Calls a minute for one key", max: 600, hint: "Stops one app from asking everything at once." },
] as const;

function Limits({ settings }: { settings: ApiSettings }) {
  const set = useApiWrite(setApiSettings);
  const [v, setV] = useState(() => Object.fromEntries(LIMITS.map((l) => [l.key, String(settings[l.from])])) as Record<(typeof LIMITS)[number]["key"], string>);
  const [tried, setTried] = useState(false);
  const wrong = (l: (typeof LIMITS)[number]) => (/^\d+$/.test(v[l.key]) && Number(v[l.key]) >= 1 && Number(v[l.key]) <= l.max ? null : `Use a whole number from 1 to ${fmt(l.max)}.`);
  const changed = LIMITS.some((l) => v[l.key] !== String(settings[l.from]));
  const save = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (LIMITS.some(wrong)) return;
    set.mutate({ perKeyDaily: Number(v.perKeyDaily), totalDaily: Number(v.totalDaily), perKeyMinute: Number(v.perKeyMinute) });
  };
  return (
    <form onSubmit={save} noValidate className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-3">
        {LIMITS.map((l) => (
          <TextField key={l.key} label={l.label} inputMode="numeric" autoComplete="off" value={v[l.key]} onChange={(e) => setV({ ...v, [l.key]: e.target.value.replace(/[\s,]/g, "") })} hint={l.hint} error={(tried && wrong(l)) || undefined} />
        ))}
      </div>
      <FormError message={set.isError ? friendlyError(set.error) : null} />
      <Button type="submit" size="sm" className="!min-h-[44px]" loading={set.isPending} disabled={!changed}>
        Save limits
      </Button>
    </form>
  );
}

const STATE: Record<ApiKeyState, { tone: PillTone; words: string }> = {
  on: { tone: "success", words: "On" },
  off_owner: { tone: "muted", words: "Off, by them" },
  off_admin: { tone: "danger", words: "Off, by ONUS" },
  banned: { tone: "warn", words: "Off, banned" },
};

function Keys({ keys, usual }: { keys: AdminApiKey[]; usual: number }) {
  const on = useApiWrite(switchApiKeyOn);
  const off = useApiWrite(switchApiKeyOff);
  const [offFor, setOffFor] = useState<AdminApiKey | null>(null);
  const [capFor, setCapFor] = useState<AdminApiKey | null>(null);
  return (
    <>
      <Table label="API keys" minWidth={860}>
        <thead>
          <tr>
            <Th>Who</Th>
            <Th>Key</Th>
            <Th>State</Th>
            <Th right>Today</Th>
            <Th right>7 days</Th>
            <Th right>Limit a day</Th>
            <Th>Last used</Th>
            <Th />
          </tr>
        </thead>
        <tbody>
          {keys.map((k) => (
            <tr key={k.id} id={`key-${k.id}`} className="scroll-mt-6">
              <Td>
                <UserLink id={k.owner_id} handle={k.handle} />
              </Td>
              <Td>
                <span className="block max-w-[16rem] truncate" title={k.name}>
                  {k.name}
                </span>
                <span className="text-xs text-fg-subtle">
                  Ends in <span className="font-mono">{k.hint}</span>, made {shortDate(k.created_at)}
                </span>
              </Td>
              <Td>
                <Pill tone={STATE[k.state].tone}>{STATE[k.state].words}</Pill>
                {k.reason && <span className="mt-1 block max-w-[14rem] text-xs text-fg-muted">{k.reason}</span>}
              </Td>
              <Td right>{fmt(k.calls_today)}</Td>
              <Td right>{fmt(k.calls_7d)}</Td>
              <Td right>{k.daily_cap == null ? <span className="text-fg-subtle">{fmt(usual)}</span> : fmt(k.daily_cap)}</Td>
              <Td>{k.last_used_on ? shortDate(k.last_used_on) : "Never"}</Td>
              <Td right>
                <span className="inline-flex gap-2">
                  {k.state === "on" && <RowButton onClick={() => setCapFor(k)} label={`Change the limit of ${k.name}`}>Limit</RowButton>}
                  {k.state === "off_admin" && (
                    <RowButton onClick={() => on.mutate(k.id)} disabled={on.isPending} label={`Switch ${k.name} back on`}>
                      Switch on
                    </RowButton>
                  )}
                  {(k.state === "on" || k.state === "banned") && (
                    <RowButton tone="danger" onClick={() => setOffFor(k)} label={`Switch ${k.name} off`}>
                      Switch off
                    </RowButton>
                  )}
                </span>
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
      {on.isError && (
        <p role="alert" className="px-4 py-3 text-sm text-warn sm:px-5">
          {friendlyError(on.error)}
        </p>
      )}
      <ActionDialog
        open={offFor !== null}
        onClose={() => setOffFor(null)}
        title="Switch this key off?"
        description={offFor ? `"${offFor.name}" by @${offFor.handle} stops at once, and they can't make a new key until you switch this one back on.` : ""}
        confirmLabel="Switch it off"
        danger
        note
        noteLabel="Why (optional). They see this."
        onConfirm={(reason) => off.mutateAsync({ id: offFor!.id, reason })}
      />
      <CapDialog k={capFor} usual={usual} onClose={() => setCapFor(null)} />
    </>
  );
}

function CapDialog({ k, usual, onClose }: { k: AdminApiKey | null; usual: number; onClose: () => void }) {
  const cap = useApiWrite(setApiKeyCap);
  const [v, setV] = useState("");
  useEffect(() => setV(k?.daily_cap == null ? "" : String(k.daily_cap)), [k]);
  return (
    <ActionDialog
      open={k !== null}
      onClose={onClose}
      title="Calls a day for this key"
      description={k ? `"${k.name}" by @${k.handle}. Leave it empty for the usual ${fmt(usual)}.` : ""}
      confirmLabel="Save limit"
      onConfirm={async () => {
        const n = v.trim() === "" ? null : Number(v);
        if (n !== null && (!Number.isInteger(n) || n < 1 || n > 100_000)) throw new Error("Use a whole number from 1 to 100,000.");
        await cap.mutateAsync({ id: k!.id, cap: n });
      }}
    >
      <TextField label="Calls a day" optional inputMode="numeric" autoComplete="off" value={v} onChange={(e) => setV(e.target.value.replace(/[\s,]/g, ""))} />
    </ActionDialog>
  );
}
