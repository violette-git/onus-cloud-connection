import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { FileAudio, Music, UserPlus } from "lucide-react";
import { adminKeys, fetchOverview, type RecentItem } from "../../lib/features/admin";
import { Bars, shortDay } from "./charts";
import { DeckCard } from "./DeckStatus";
import { AdminHeader, CapGate, EmptyLine, Kpi, KpiGrid, Loadable, Panel, ago, fmt, useCan } from "./kit";

const RECENT_ICON = { signup: UserPlus, song: Music, file: FileAudio } as const;
const RECENT_WORD = { signup: "New member", song: "New song", file: "New song file" } as const;

export default function AdminOverview() {
  return (
    <CapGate cap="overview">
      <OverviewBody />
    </CapGate>
  );
}

function OverviewBody() {
  const q = useQuery({ queryKey: adminKeys.overview, queryFn: fetchOverview, refetchInterval: 60_000 });
  const canMod = useCan("moderate");
  const canProv = useCan("provenance");
  const canErr = useCan("errors");
  return (
    <>
      <AdminHeader kicker="Admin" title="Overview" line="How ONUS is doing right now: members, songs, the radio and anything waiting on you." />
      <Loadable q={q} rows={6}>
        {(d) => {
          const k = d.kpis;
          const series = d.series;
          const queues = [
            canMod && { to: "/admin/moderation", label: "Reports to review", n: k.open_reports },
            canProv && { to: "/admin/provenance", label: "Songs waiting for radio review", n: k.provenance_waiting },
            canErr && { to: "/admin/errors", label: "Open error groups", n: k.open_errors },
          ].filter(Boolean) as Array<{ to: string; label: string; n: number }>;
          return (
            <div className="space-y-6">
              <KpiGrid>
                <Kpi label="Members" value={fmt(k.members)} note={`+${fmt(k.members_7d)} this week`} />
                <Kpi label="Songs" value={fmt(k.songs)} note={`+${fmt(k.songs_7d)} this week`} />
                <Kpi label="Song files" value={fmt(k.files)} note={`+${fmt(k.files_7d)} this week`} />
                <Kpi label="Listeners now" value={fmt(k.listeners_now)} note="On every radio channel" tone="flare" live />
                <Kpi label="Plays, 24 h" value={fmt(k.plays_24h)} note="Song plays on the site and app" />
                <Kpi label="Listen minutes, 24 h" value={fmt(k.listen_minutes_24h)} note="Radio minutes heard" />
                <Kpi label="Open reports" value={fmt(k.open_reports)} note="In the moderation queue" tone={k.open_reports ? "warn" : "fg"} />
                <Kpi label="Open errors" value={fmt(k.open_errors)} note="Error groups not resolved" tone={k.open_errors ? "danger" : "fg"} />
              </KpiGrid>

              <div className="grid gap-6 lg:grid-cols-2">
                <Panel title="Sign-ups" meta="Last 30 days" id="ov-signups">
                  <Bars title="Sign-ups per day" data={series.map((s) => ({ label: shortDay(s.day), value: s.signups }))} />
                </Panel>
                <Panel title="New songs" meta="Last 30 days" id="ov-songs">
                  <Bars title="New songs per day" tone="sky" data={series.map((s) => ({ label: shortDay(s.day), value: s.songs }))} />
                </Panel>
                <Panel title="Plays" meta="Last 30 days" id="ov-plays">
                  <Bars title="Song plays per day" tone="tangerine" data={series.map((s) => ({ label: shortDay(s.day), value: s.plays }))} />
                </Panel>
                <Panel title="Listen minutes" meta="Last 30 days" id="ov-minutes">
                  <Bars title="Radio listen minutes per day" tone="flare" unit=" min" data={series.map((s) => ({ label: shortDay(s.day), value: s.listen_minutes }))} />
                </Panel>
              </div>

              <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
                <Panel title="Recent activity" meta="Newest first" id="ov-recent" bodyClass="p-0">
                  {d.recent.length === 0 ? <EmptyLine>Quiet so far. New members, songs and files show up here.</EmptyLine> : <RecentList items={d.recent} />}
                </Panel>
                <div className="space-y-6">
                  <DeckCard />
                  {queues.length > 0 && (
                    <Panel title="Waiting on you" id="ov-queues" bodyClass="p-0">
                      <ul>
                        {queues.map((qq) => (
                          <li key={qq.to} className="border-b border-ink-700 last:border-b-0">
                            <Link to={qq.to} className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-ink-800 sm:px-5">
                              <span className="text-sm text-fg-soft">{qq.label}</span>
                              <span className={qq.n ? "font-display text-2xl font-extrabold tabular-nums text-accent-text stretch-75" : "font-display text-2xl font-extrabold tabular-nums text-fg-subtle stretch-75"}>{fmt(qq.n)}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </Panel>
                  )}
                </div>
              </div>
            </div>
          );
        }}
      </Loadable>
    </>
  );
}

function RecentList({ items }: { items: RecentItem[] }) {
  return (
    <ul>
      {items.map((r, i) => {
        const Icon = RECENT_ICON[r.kind] ?? Music;
        return (
          <li key={`${r.at}-${i}`} className="flex items-center gap-3 border-b border-ink-700 px-4 py-2.5 last:border-b-0 sm:px-5">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center border border-line text-fg-soft" aria-hidden>
              <Icon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-fg">{r.label}</p>
              <p className="truncate text-xs text-fg-muted">
                {RECENT_WORD[r.kind] ?? "Activity"}
                {r.handle ? (
                  <>
                    {" · "}
                    <Link to={`/u/${r.handle}`} className="hover:text-fg">
                      @{r.handle}
                    </Link>
                  </>
                ) : null}
              </p>
            </div>
            <span className="shrink-0 font-mono text-xs text-fg-subtle">{ago(r.at)}</span>
          </li>
        );
      })}
    </ul>
  );
}
