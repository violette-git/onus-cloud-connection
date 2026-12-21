import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { adminKeys, fetchAnalytics, type AnalyticsDay } from "../../lib/features/admin";
import { Bars, FunnelBars, RetentionGrid, shortDay } from "./charts";
import { AdminHeader, CapGate, EmptyLine, Kpi, KpiGrid, Loadable, Panel, PillTabs, Table, Td, Th, fmt, useTab } from "./kit";

const RANGES = ["7", "30", "90"] as const;
type Range = (typeof RANGES)[number];

const SERIES: Array<{ key: keyof Omit<AnalyticsDay, "day">; label: string; tone: "acid" | "flare" | "sky" | "tangerine"; unit?: string }> = [
  { key: "visitors", label: "Visitors", tone: "acid" },
  { key: "page_views", label: "Page views", tone: "sky" },
  { key: "song_plays", label: "Song plays", tone: "tangerine" },
  { key: "radio_minutes", label: "Radio minutes", tone: "flare", unit: " min" },
  { key: "signups", label: "Sign-ups", tone: "acid" },
  { key: "likes", label: "Likes", tone: "flare" },
];

export default function AdminAnalytics() {
  return (
    <CapGate cap="analytics">
      <AnalyticsBody />
    </CapGate>
  );
}

function AnalyticsBody() {
  const range = useTab<Range>("days", RANGES, "30");
  const days = Number(range);
  const q = useQuery({ queryKey: adminKeys.analytics(days), queryFn: () => fetchAnalytics(days), placeholderData: (prev) => prev });
  return (
    <>
      <AdminHeader
        kicker="Admin"
        title="Analytics"
        line="Counts only, never people: visits, plays, sign-ups, how members move through ONUS and who comes back."
        actions={<PillTabs param="days" label="Time range" value={range} options={RANGES.map((r) => ({ value: r, label: `${r} days` }))} />}
      />
      <Loadable q={q} rows={6}>
        {(d) => {
          const sum = (k: keyof Omit<AnalyticsDay, "day">) => d.series.reduce((a, s) => a + (s[k] ?? 0), 0);
          const visitors = sum("visitors");
          const views = sum("page_views");
          return (
            <div className="space-y-6">
              <KpiGrid>
                <Kpi label="Visitors" value={fmt(visitors)} note={`Daily visitors added up over ${d.days} days`} />
                <Kpi label="Page views" value={fmt(views)} note={visitors ? `${(views / Math.max(visitors, 1)).toFixed(1)} per visitor` : "No visits yet"} />
                <Kpi label="Song plays" value={fmt(sum("song_plays"))} note="On the site and the app" />
                <Kpi label="Radio minutes" value={fmt(sum("radio_minutes"))} note="Minutes of radio heard" tone="flare" />
                <Kpi label="Sign-ups" value={fmt(sum("signups"))} note={`In the last ${d.days} days`} />
                <Kpi label="New songs" value={fmt(sum("songs"))} note="Songs added" />
                <Kpi label="Likes" value={fmt(sum("likes"))} note="Song and post likes" />
                <Kpi label="Came back" value={`${funnelPct(d.funnel)}%`} note="Of sign-ups, active a week later" />
              </KpiGrid>

              <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                {SERIES.map((s) => (
                  <Panel key={s.key} title={s.label} meta={`${fmt(sum(s.key))} total`} id={`an-${s.key}`}>
                    <Bars title={`${s.label} per day`} tone={s.tone} unit={s.unit} height={96} data={d.series.map((x) => ({ label: shortDay(x.day), value: x[s.key] ?? 0 }))} />
                  </Panel>
                ))}
              </div>

              <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
                <Panel title="Sign-up funnel" meta={`Last ${d.days} days`} id="an-funnel">
                  {d.funnel.length ? <FunnelBars title="Sign-up funnel" steps={d.funnel} /> : <EmptyLine>No sign-ups in this range yet.</EmptyLine>}
                </Panel>
                <Panel title="Weekly retention" meta="Percent of each signup week still active" id="an-retention">
                  {d.retention.length ? <RetentionGrid title="Weekly retention" cohorts={d.retention} /> : <EmptyLine>Retention shows up after the first full week of sign-ups.</EmptyLine>}
                </Panel>
              </div>

              <div className="grid gap-6 xl:grid-cols-3">
                <Panel title="Top songs" meta="By plays" id="an-top-songs" bodyClass="p-0">
                  {d.top_songs.length ? (
                    <Table label="Top songs by plays" minWidth={320}>
                      <thead>
                        <tr>
                          <Th>Song</Th>
                          <Th right>Plays</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {d.top_songs.map((s, i) => (
                          <tr key={s.song_id}>
                            <Td>
                              <span className="mr-2 font-mono text-xs text-fg-subtle">{String(i + 1).padStart(2, "0")}</span>
                              <Link to={`/songs/${s.song_id}`} className="font-medium text-fg hover:text-accent-text">
                                {s.title}
                              </Link>
                              {s.handle && <span className="ml-1.5 text-xs text-fg-muted">@{s.handle}</span>}
                            </Td>
                            <Td right>{fmt(s.plays)}</Td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  ) : (
                    <EmptyLine>No plays in this range yet.</EmptyLine>
                  )}
                </Panel>
                <Panel title="Top pages" meta="By views" id="an-top-pages" bodyClass="p-0">
                  <ShareTable label="Top pages by views" rows={d.top_pages.map((p) => ({ key: p.path, name: p.path, n: p.views }))} head="Page" empty="No page views in this range yet." />
                </Panel>
                <Panel title="Where visits come from" meta="By visits" id="an-sources" bodyClass="p-0">
                  <ShareTable label="Visit sources" rows={d.sources.map((s) => ({ key: s.ref ?? "direct", name: s.ref ?? "Direct or unknown", n: s.visits }))} head="Source" empty="No visits in this range yet." />
                </Panel>
              </div>
            </div>
          );
        }}
      </Loadable>
    </>
  );
}

function funnelPct(funnel: Array<{ n: number }>): number {
  const first = funnel[0]?.n ?? 0;
  const last = funnel[funnel.length - 1]?.n ?? 0;
  return first ? Math.round((last / first) * 100) : 0;
}

/** Name, a thin share bar and the count. */
function ShareTable({ rows, head, label, empty }: { rows: Array<{ key: string; name: string; n: number }>; head: string; label: string; empty: string }) {
  if (!rows.length) return <EmptyLine>{empty}</EmptyLine>;
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <Table label={label} minWidth={320}>
      <thead>
        <tr>
          <Th>{head}</Th>
          <Th right>Count</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key}>
            <Td>
              <span className="block truncate font-mono text-xs text-fg-soft">{r.name}</span>
              <span className="mt-1 block h-1 bg-ink-700" aria-hidden>
                <span className="block h-full bg-accent/70" style={{ width: `${(r.n / max) * 100}%` }} />
              </span>
            </Td>
            <Td right>{fmt(r.n)}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
