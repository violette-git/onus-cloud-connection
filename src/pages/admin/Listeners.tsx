import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Radio, X } from "lucide-react";
import { LISTENERS_POLL_MS, adminKeys, fetchListeners, type AdminListeners as ListenersData, type ListenerChannel } from "../../lib/features/admin";
import { Bars, shortHour } from "./charts";
import { DeckCard } from "./DeckStatus";
import { AdminHeader, AnyLink, CapGate, EmptyLine, Kpi, KpiGrid, LinkRow, Loadable, MoreLink, Panel, Table, Td, Th, ago, fmt, fmt1, useCan } from "./kit";

export default function AdminListeners() {
  return (
    <CapGate cap="listeners">
      <ListenersBody />
    </CapGate>
  );
}

const chHref = (id: string) => `/admin/listeners?ch=${encodeURIComponent(id)}#ls-channel`;

function ListenersBody() {
  const q = useQuery({ queryKey: adminKeys.listeners, queryFn: fetchListeners, refetchInterval: LISTENERS_POLL_MS });
  const [params] = useSearchParams();
  const ch = params.get("ch");
  const hour = params.get("hour");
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
          const peakIdx = d.hourly.reduce((best, h, i) => (h.listeners > (d.hourly[best]?.listeners ?? -1) ? i : best), 0);
          const peak = d.hourly[peakIdx]?.listeners ?? 0;
          const hourIdx = hour ? d.hourly.findIndex((h) => h.hour === hour) : -1;
          const channel = ch ? d.channels.find((c) => c.channel_id === ch) ?? null : null;
          return (
            <div className="space-y-6">
              {ch && <ChannelPanel id={ch} c={channel} d={d} />}

              <KpiGrid>
                <Kpi label="Listening now" value={fmt(d.total_now)} note="Heard in the last 2.5 minutes" tone="flare" live to="#ls-channels" />
                <Kpi label="Busiest channel" value={top && top.listeners_now > 0 ? fmt(top.listeners_now) : "0"} note={top && top.listeners_now > 0 ? top.name : "Nobody tuned in"} to={top ? chHref(top.channel_id) : undefined} />
                <Kpi label="Minutes today" value={fmt(minutes)} note="All channels together" to="/admin/analytics?days=7#an-radio_minutes" />
                <Kpi
                  label="Sessions, 7 days"
                  value={fmt(sessions)}
                  note={`Peak hour today: ${fmt(peak)}`}
                  to="#ls-channels"
                  noteTo={d.hourly[peakIdx] ? `/admin/listeners?hour=${encodeURIComponent(d.hourly[peakIdx]!.hour)}#ls-hourly` : undefined}
                />
              </KpiGrid>

              <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
                <Panel
                  title="Listeners per hour"
                  meta={
                    hourIdx >= 0 ? (
                      <AnyLink to="/admin/listeners#ls-hourly" className="inline-flex items-center gap-1 hover:text-fg" ariaLabel="Clear the hour">
                        <X className="h-3.5 w-3.5" aria-hidden /> Clear hour
                      </AnyLink>
                    ) : (
                      "Last 24 hours"
                    )
                  }
                  id="ls-hourly"
                >
                  {d.hourly.length ? (
                    <>
                      <Bars
                        title="Listeners per hour"
                        tone="flare"
                        height={150}
                        data={d.hourly.map((h) => ({ label: shortHour(h.hour), value: h.listeners }))}
                        hrefFor={(i) => `/admin/listeners?hour=${encodeURIComponent(d.hourly[i]!.hour)}${ch ? `&ch=${encodeURIComponent(ch)}` : ""}#ls-hourly`}
                        selected={hourIdx >= 0 ? hourIdx : null}
                        linkHint={hourIdx >= 0 ? undefined : "Press an hour to look at it."}
                      />
                      {hourIdx >= 0 && (
                        <p className="mt-3 text-sm text-fg-soft">
                          <span className="font-semibold text-flare-text">{shortHour(d.hourly[hourIdx]!.hour)}</span>: {fmt(d.hourly[hourIdx]!.listeners)} listeners on all channels together
                          {peakIdx === hourIdx ? ", the busiest hour today" : ""}. ONUS counts hours for all channels together, so the{" "}
                          <AnyLink to="#ls-channels" className="link">
                            channel table
                          </AnyLink>{" "}
                          below shows each channel now, today and over 7 days.
                        </p>
                      )}
                    </>
                  ) : (
                    <EmptyLine>No listening in the last 24 hours.</EmptyLine>
                  )}
                </Panel>
                <DeckCard />
              </div>

              <Panel title="Channels" meta={`${d.channels.length} channels`} id="ls-channels" bodyClass="p-0" className={hourIdx >= 0 ? "border-flare-text/50" : undefined}>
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
                        <LinkRow key={c.channel_id} to={chHref(c.channel_id)} selected={c.channel_id === ch}>
                          <Td>
                            <AnyLink to={chHref(c.channel_id)} className="font-semibold text-fg hover:text-accent-text">
                              {c.name}
                            </AnyLink>
                            <span className="ml-2 font-mono text-xs text-fg-subtle">{c.channel_id}</span>
                          </Td>
                          <Td l="Now" right>
                            <span className={c.listeners_now > 0 ? "font-semibold text-flare-text" : "text-fg-subtle"}>{fmt(c.listeners_now)}</span>
                          </Td>
                          <Td l="Minutes today" right>{fmt(c.minutes_today)}</Td>
                          <Td l="Sessions, 7 d" right>{fmt(c.sessions_7d)}</Td>
                          <Td l="Avg session" right>{fmt1(c.avg_session_min_7d)} min</Td>
                          <Td l="Peak, 7 d" right>{fmt(c.peak_7d)}</Td>
                        </LinkRow>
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

/** One channel, opened from its row: its numbers, how it compares, and where to hear it. */
function ChannelPanel({ id, c, d }: { id: string; c: ListenerChannel | null; d: ListenersData }) {
  const canSongs = useCan("songs");
  const canRadio = useCan("radio");
  const share = c && d.total_now > 0 ? Math.round((c.listeners_now / d.total_now) * 100) : 0;
  const radioHref = `/radio?ch=${encodeURIComponent(id)}`;
  return (
    <Panel
      title={c ? `Channel: ${c.name}` : "Channel"}
      id="ls-channel"
      className="border-flare-text/50"
      bodyClass="p-0"
      meta={
        <AnyLink to="/admin/listeners" className="inline-flex items-center gap-1 hover:text-fg" ariaLabel="Close the channel view">
          <X className="h-3.5 w-3.5" aria-hidden /> Close
        </AnyLink>
      }
    >
      {!c ? (
        <EmptyLine>No channel called "{id}". Pick one from the table below.</EmptyLine>
      ) : (
        <>
          <KpiGrid className="rounded-none border-0 xl:grid-cols-5">
            <Kpi label="Listening now" value={fmt(c.listeners_now)} note={`${share}% of everyone tuned in`} tone="flare" live to={radioHref} title={`Hear ${c.name}`} />
            <Kpi label="Minutes today" value={fmt(c.minutes_today)} note="Minutes heard on this channel" to="/admin/analytics?days=7#an-radio_minutes" />
            <Kpi label="Sessions, 7 d" value={fmt(c.sessions_7d)} note="Listening runs, gaps under 5 min" to="#ls-channels" />
            <Kpi label="Avg session" value={`${fmt1(c.avg_session_min_7d)}`} note="Minutes, last 7 days" to="#ls-channels" />
            <Kpi label="Peak, 7 d" value={fmt(c.peak_7d)} note="Most listeners at once" to="#ls-hourly" />
          </KpiGrid>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-ink-700 px-4 py-3 sm:px-5">
            <AnyLink to={radioHref} className="inline-flex items-center gap-1.5 text-sm font-semibold text-fg hover:text-accent-text">
              <Radio className="h-4 w-4" aria-hidden /> Hear {c.name}
            </AnyLink>
            {canSongs && <MoreLink to="/admin/songs?filter=on_radio">Songs cleared for the radio</MoreLink>}
            {canRadio && <MoreLink to="/admin/radio">Stream switch and Tape Deck</MoreLink>}
          </div>
        </>
      )}
    </Panel>
  );
}
