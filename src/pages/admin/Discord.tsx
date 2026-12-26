/**
 * /admin/discord: the live ONUS Discord parts. Shows what is configured (bot token, tick secret,
 * interactions endpoint, server widget) and runs the one-button setup, which only adds what is missing
 * (forums, #trending, the ONUS Live stage, #pick-your-roles, the three panels, the widget, the
 * interactions address and the /onus command), and whether the twice-a-day tester call in #general is on. Owner only, same as the server check (radio_is_admin).
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { friendlyError } from "../../lib/errors";
import { discordKeys, fetchDiscordStatus, postTesterCallNow, runDiscordSetup, type DiscordStatus, type SetupResult, type TesterCallNow } from "../../lib/features/discordAdmin";
import { centralTime } from "../../lib/features/discordStatus";
import { Button } from "../../components/ui";
import { AdminHeader, CapGate, HealthCheck, Loadable, Panel, Pill, ago } from "./kit";

const SERVER_URL = "https://discord.com/channels/1584665726160212010";
const INVITE = "https://discord.gg/CVFN7fKTy3";

export default function AdminDiscord() {
  return (
    <CapGate cap="radio">
      <DiscordBody />
    </CapGate>
  );
}

function DiscordBody() {
  const q = useQuery({ queryKey: discordKeys.status, queryFn: fetchDiscordStatus, staleTime: 30_000 });
  const qc = useQueryClient();
  const [result, setResult] = useState<SetupResult | null>(null);
  const [callResult, setCallResult] = useState<TesterCallNow | null>(null);
  const callNow = useMutation({
    mutationFn: postTesterCallNow,
    onSuccess: (r) => {
      setCallResult(r);
      void qc.invalidateQueries({ queryKey: discordKeys.status });
    },
  });
  const setup = useMutation({
    mutationFn: runDiscordSetup,
    onSuccess: (r) => {
      setResult(r);
      void qc.invalidateQueries({ queryKey: discordKeys.status });
    },
  });
  return (
    <>
      <AdminHeader
        kicker="Admin"
        title="Discord"
        line="Live panels in the ONUS server (now playing, trending, role picker), the /onus command and the server widget on /chat. Set up only adds what is missing; it never deletes or renames anything."
        actions={
          <span className="flex flex-wrap gap-3 text-sm">
            <a href={SERVER_URL} target="_blank" rel="noopener noreferrer" className="link">
              Open the server
            </a>
            <a href={INVITE} target="_blank" rel="noopener noreferrer" className="link">
              Invite link
            </a>
          </span>
        }
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Configured" id="discord-status" bodyClass="p-0">
          <Loadable q={q} rows={4}>
            {(s) => <StatusList s={s} />}
          </Loadable>
        </Panel>
        <Panel title="Set up / refresh" id="discord-setup">
          <p className="text-sm text-fg-muted">
            Press this after a deploy. It makes the forums, #trending, the ONUS Live stage, #pick-your-roles and the app tester channels if they are missing, posts or updates the
            panels, switches the server widget on, points Discord at the interactions address and registers /onus. Running it again changes nothing that is
            already right.
          </p>
          <Button className="mt-4" onClick={() => setup.mutate()} loading={setup.isPending} disabled={q.data?.on === false}>
            {setup.isPending ? "Setting up..." : "Set up / refresh Discord"}
          </Button>
          {q.data?.on === false && <p className="mt-2 text-sm text-warn">Add DISCORD_BOT_TOKEN in Cloudflare Pages first.</p>}
          {setup.isError && (
            <p role="alert" className="mt-3 text-sm text-warn">
              {friendlyError(setup.error)}
            </p>
          )}
          {result && <StepList result={result} />}
        </Panel>
        <Panel title="Tester call in #general" id="discord-tester-call">
          <p className="text-sm text-fg-muted">
            Goes up by itself at noon and 7 PM Central while it is switched on in Flags, and each new one replaces the last. Use this only to post the newest time's call now, for
            example when one was missed. It posts once per time; pressing again does nothing.
          </p>
          <Button className="mt-4" onClick={() => callNow.mutate()} loading={callNow.isPending} disabled={q.data?.tester_call?.on !== true}>
            {callNow.isPending ? "Posting..." : "Post the tester call now"}
          </Button>
          {q.data?.tester_call?.on !== true && <p className="mt-2 text-sm text-fg-subtle">Switch it on in Flags first.</p>}
          {callNow.isError && (
            <p role="alert" className="mt-3 text-sm text-warn">
              {friendlyError(callNow.error)}
            </p>
          )}
          {callResult && (
            <p className="mt-3 text-sm text-fg-muted">
              {callResult.action === "posted" ? "Posted in #general." : callResult.action === "already-posted" ? "Already posted for this time." : callResult.action === "off" ? "It is switched off." : callResult.detail ?? `Result: ${callResult.action}`}
            </p>
          )}
        </Panel>
      </div>
    </>
  );
}

function StatusList({ s }: { s: DiscordStatus }) {
  if (!s.on) {
    return <HealthCheck state="bad" label="Bot token" value="Not set" why="Add the Pages secret DISCORD_BOT_TOKEN. Until then every Discord route answers off." />;
  }
  return (
    <div>
      <HealthCheck
        state={s.token === true ? "ok" : "bad"}
        label="Bot token"
        value={s.token === true ? "Set" : "Refused by Discord"}
        why={s.token === true ? undefined : "Discord did not accept the token. Reset it in the Discord developer portal and update the Pages secret."}
      />
      <HealthCheck
        state={s.tick_secret ? "ok" : "warn"}
        label="Tick secret"
        value={s.tick_secret ? "Set" : "Not set"}
        why={s.tick_secret ? `Panels last refreshed ${s.last_tick ? ago(s.last_tick) : "not since this worker started"}.` : "Add DISCORD_TICK_SECRET in Pages and the same value as TICK_SECRET on the discord-tick cron Worker, so the panels refresh every 5 minutes."}
      />
      <HealthCheck
        state={s.interactions_ok ? "ok" : "warn"}
        label="Interactions endpoint"
        value={s.interactions_ok ? "Set" : "Not set"}
        why={s.interactions_ok ? "Slash commands and role buttons reach onus.social." : "Press Set up to point Discord at onus.social/api/discord/interactions."}
      />
      <HealthCheck
        state={s.widget?.enabled ? "ok" : "warn"}
        label="Server widget"
        value={s.widget?.enabled ? (s.widget.online != null ? `${s.widget.online} online` : "On") : "Off"}
        why={s.widget?.enabled ? "The /chat page shows who is online." : "Press Set up to switch it on. /chat keeps the plain invite link until then."}
      />
      {s.tester_call && (
        <HealthCheck
          state={s.tester_call.on ? "ok" : "warn"}
          label="Tester call"
          value={s.tester_call.on ? "On" : "Off"}
          why={`${s.tester_call.on ? `Next post at ${centralTime(s.tester_call.next_at) ?? "unknown"} Central.` : `Nothing posts while it is off. Switched on, the next post would go up at ${centralTime(s.tester_call.next_at) ?? "unknown"} Central.`} Last post: ${centralTime(s.tester_call.last_at) ?? "none"}.`}
          to="/admin/flags#flag-discord_tester_call"
          toLabel="Switch it on Flags"
        />
      )}
      <p className="flex flex-wrap items-center gap-2 px-4 py-3 text-xs text-fg-subtle sm:px-5">
        Public key: <Pill tone="muted">{s.public_key ?? "unknown"}</Pill>
      </p>
    </div>
  );
}

function StepList({ result }: { result: SetupResult }) {
  const tone = { ok: "success", skipped: "muted", failed: "danger" } as const;
  const word = { ok: "Done", skipped: "Skipped", failed: "Failed" } as const;
  return (
    <div className="mt-4" role="status">
      <p className="text-sm font-semibold text-fg">{result.ok ? "All steps finished." : "Some steps did not finish. Press it again in a minute."}</p>
      <ul className="mt-2 divide-y divide-ink-700 rounded-sm border border-ink-700">
        {result.steps.map((s, i) => (
          <li key={`${s.step}-${i}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2 text-sm">
            <Pill tone={tone[s.status]}>{word[s.status]}</Pill>
            <span className="font-medium text-fg">{s.step}</span>
            {s.detail && <span className="text-fg-muted">{s.detail}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
