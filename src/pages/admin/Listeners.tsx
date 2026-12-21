import { useQuery } from "@tanstack/react-query";
import { LISTENERS_POLL_MS, adminKeys, fetchListeners } from "../../lib/features/admin";
import { Bars, shortHour } from "./charts";
import { DeckCard } from "./DeckStatus";
import { AdminHeader, CapGate, EmptyLine, Kpi, KpiGrid, Loadable, Panel, Table, Td, Th, ago, fmt, fmt1 } from "./kit";

export default function AdminListeners() {
  return (
    <CapGate cap="listeners">
      <ListenersBody />
    </CapGate>
  );
}

function ListenersBody() {
  const q = useQuery({ queryKey: adminKeys.listeners, queryFn: fetchListeners, refetchInterval: LISTENERS_POLL_MS });
  return (
    <>
      <AdminHeader
        kicker="Admin"
        title="Listeners"
        line="Who is tuned in to ONUS Radio, per channel. Counts of anonymous listening pings only, never who listened to what."
        actions={q.dataUpdatedAt ? <span className="font-mono text-xs text-fg-subtle">Updated {ago(new Date(q.dataUpdatedAt).toISOString())}, every 30 s</span> : null}
      />
      <Loadable q={q} rows={5}>
        {(d) => {
          const top = [...d.channels].sort((a, b) => b.listeners_now - a.listeners_now)[0];
          const minutes = d.channels.reduce((a, c) => a + c.minutes_today, 0);
          const sessions = d.channels.reduce((a, c) => a + c.sessions_7d, 0);
          const peak = Math.max(0, ...d.hourly.map((h) => h.listeners));
          return (
            <div className="space-y-6">
              <KpiGrid>
                <Kpi label="Listening now" value={fmt(d.total_now)} note="Heard in the last 2.5 minutes" tone="flare" live />
                <Kpi label="Busiest channel" value={top && top.listeners_now > 0 ? fmt(top.listeners_now) : "0"} note={top && top.listeners_now > 0 ? top.name : "Nobody tuned in"} />
                <Kpi label="Minutes today" value={fmt(minutes)} note="All channels together" />
                <Kpi label="Sessions, 7 days" value={fmt(sessions)} note={`Peak hour today: ${fmt(peak)}`} />
              </KpiGrid>

              <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
                <Panel title="Listeners per hour" meta="Last 24 hours" id="ls-hourly">
                  {d.hourly.length ? (
                    <Bars title="Listeners per hour" tone="flare" height={150} data={d.hourly.map((h) => ({ label: shortHour(h.hour), value: h.listeners }))} />
                  ) : (
                    <EmptyLine>No listening in the last 24 hours.</EmptyLine>
                  )}
                </Panel>
                <DeckCard />
              </div>

              <Panel title="Channels" meta={`${d.channels.length} channels`} id="ls-channels" bodyClass="p-0">
                {d.channels.length === 0 ? (
                  <EmptyLine>No radio channels yet.</EmptyLine>
                ) : (
                  <Table label="Listeners per channel">
                    <thead>
                      <tr>
                        <Th>Channel</Th>
                        <Th right>Now</Th>
                        <Th right>Minutes today</Th>
                        <Th right>Sessions, 7 d</Th>
                        <Th right>Avg session</Th>
                        <Th right>Peak, 7 d</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.channels.map((c) => (
                        <tr key={c.channel_id}>
                          <Td>
                            <span className="font-semibold text-fg">{c.name}</span>
                            <span className="ml-2 font-mono text-xs text-fg-subtle">{c.channel_id}</span>
                          </Td>
                          <Td right>
                            <span className={c.listeners_now > 0 ? "font-semibold text-flare-text" : "text-fg-subtle"}>{fmt(c.listeners_now)}</span>
                          </Td>
                          <Td right>{fmt(c.minutes_today)}</Td>
                          <Td right>{fmt(c.sessions_7d)}</Td>
                          <Td right>{fmt1(c.avg_session_min_7d)} min</Td>
                          <Td right>{fmt(c.peak_7d)}</Td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
              </Panel>
            </div>
          );
        }}
      </Loadable>
    </>
  );
}
