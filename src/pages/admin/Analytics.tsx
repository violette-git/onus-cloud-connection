import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, X } from "lucide-react";
import { FUNNEL_STEP_KEYS, adminKeys, fetchAnalytics, fetchSignupSources, fetchTrendingGuard, funnelPct, rangeForDay, realPath, sourceHost, type AdminAnalytics as AnalyticsData, type AnalyticsDay } from "../../lib/features/admin";
import { foundViaLabel } from "../../lib/foundVia";
import { Bars, FunnelBars, RetentionGrid, shortDay } from "./charts";
import { AdminHeader, AnyLink, CapGate, EmptyLine, Kpi, KpiGrid, LinkRow, Loadable, MoreLink, Panel, PillTabs, SongLink, Table, Td, Th, UserLink, fmt, useCan, useTab } from "./kit";

const RANGES = ["7", "30", "90"] as const;
type Range = (typeof RANGES)[number];
type SeriesKey = keyof Omit<AnalyticsDay, "day">;

const SERIES: Array<{ key: SeriesKey; label: string; tone: "acid" | "flare" | "sky" | "tangerine"; unit?: string }> = [
  { key: "visitors", label: "Visitors", tone: "acid" },
  { key: "page_views", label: "Page views", tone: "sky" },
  { key: "song_plays", label: "Song plays", tone: "tangerine" },
  { key: "radio_minutes", label: "Radio minutes", tone: "flare", unit: " min" },
  { key: "signups", label: "Sign-ups", tone: "acid" },
  { key: "likes", label: "Likes", tone: "flare" },
];

/** Admin pages that explain a route pattern with an id in it (those have no single page to open). */
const PATTERN_HOME: Array<[RegExp, string]> = [
  [/^\/songs\/:/, "/admin/songs"],
  [/^\/u\/:/, "/admin/users"],
  [/^\/chat\/:/, "/chat"],
  [/^\/posts\/:/, "/forum"],
];
function pageHref(path: string): string | null {
  const real = realPath(path);
  if (real) return real;
  return PATTERN_HOME.find(([re]) => re.test(path))?.[1] ?? null;
}

export default function AdminAnalytics() {
  return (
    <CapGate cap="analytics">
      <AnalyticsBody />
    </CapGate>
  );
}

function AnalyticsBody() {
  const [params] = useSearchParams();
  const dayParam = params.get("day");
  const day = dayParam && /^\d{4}-\d{2}-\d{2}$/.test(dayParam) ? dayParam : null;
  const tab = useTab<Range>("days", RANGES, "30");
  // A day link without a range opens the smallest range that holds that day.
  const range: Range = params.get("days") ? tab : day ? (String(rangeForDay(day)) as Range) : tab;
  const days = Number(range);
  const q = useQuery({ queryKey: adminKeys.analytics(days), queryFn: () => fetchAnalytics(days), placeholderData: (prev) => prev });
  const canUsers = useCan("users");
  const canSongs = useCan("songs");
  const canLis = useCan("listeners");
  const dayHref = (d: string) => `/admin/analytics?days=${range}&day=${d}#an-day`;
  return (
    <>
      <AdminHeader
        kicker="Admin"
        title="Analytics"
        line="Counts only, never people: visits, plays, sign-ups, how members move through ONUS and who comes back. Press any number or bar for more."
        actions={<PillTabs param="days" label="Time range" value={range} options={RANGES.map((r) => ({ value: r, label: `${r} days` }))} />}
      />
      <Loadable q={q} rows={6}>
        {(d) => {
          const sum = (k: SeriesKey) => d.series.reduce((a, s) => a + (s[k] ?? 0), 0);
          const visitors = sum("visitors");
          const views = sum("page_views");
          const selected = day ? d.series.findIndex((s) => s.day === day) : -1;
          return (
            <div className="space-y-6">
              {day && <DayPanel d={d} day={day} index={selected} range={range} canUsers={canUsers} canSongs={canSongs} canLis={canLis} />}

              <KpiGrid>
                <Kpi label="Visitors" value={fmt(visitors)} note={`Daily visitors added up over ${d.days} days`} to="#an-visitors" />
                <Kpi label="Page views" value={fmt(views)} note={visitors ? `${(views / Math.max(visitors, 1)).toFixed(1)} per visitor` : "No visits yet"} to="#an-top-pages" />
                <Kpi label="Song plays" value={fmt(sum("song_plays"))} note="On the site and the app" to="#an-top-songs" />
                <Kpi label="Radio minutes" value={fmt(sum("radio_minutes"))} note="Minutes of radio heard" tone="flare" to={canLis ? "/admin/listeners" : "#an-radio_minutes"} />
                <Kpi label="Sign-ups" value={fmt(sum("signups"))} note={`In the last ${d.days} days`} to={canUsers ? `/admin/users?since=${d.days}d` : "#an-signups"} />
                <Kpi label="New songs" value={fmt(sum("songs"))} note="Songs added" to={canSongs ? `/admin/songs?since=${d.days}d` : undefined} />
                <Kpi label="Likes" value={fmt(sum("likes"))} note="Song and post likes" to="#an-likes" />
                <Kpi label="Came back" value={`${funnelPct(d.funnel)}%`} note="Of sign-ups, active a week later" to={canUsers ? `/admin/users?step=came_back&days=${d.days}` : "#an-funnel"} />
              </KpiGrid>

              <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                {SERIES.map((s) => (
                  <Panel key={s.key} title={s.label} meta={`${fmt(sum(s.key))} total`} id={`an-${s.key}`}>
                    <Bars
                      title={`${s.label} per day`}
                      tone={s.tone}
                      unit={s.unit}
                      height={96}
                      data={d.series.map((x) => ({ label: shortDay(x.day), value: x[s.key] ?? 0 }))}
                      hrefFor={(i) => dayHref(d.series[i]!.day)}
                      selected={selected >= 0 ? selected : null}
                    />
                  </Panel>
                ))}
              </div>
              <p className="-mt-3 text-xs text-fg-subtle">Press a bar to open that day.</p>

              <TrendingGuardPanel />

              <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
                <Panel title="Sign-up funnel" meta={`Last ${d.days} days`} id="an-funnel">
                  {d.funnel.length ? (
                    <>
                      <FunnelBars title="Sign-up funnel" steps={d.funnel} hrefFor={canUsers ? (i) => (FUNNEL_STEP_KEYS[i] ? `/admin/users?step=${FUNNEL_STEP_KEYS[i]}&days=${d.days}` : null) : undefined} />
                      {canUsers && <p className="mt-3 text-xs text-fg-subtle">Press a step to see those members.</p>}
                    </>
                  ) : (
                    <EmptyLine>No sign-ups in this range yet.</EmptyLine>
                  )}
                </Panel>
                <Panel title="Weekly retention" meta="Percent of each signup week still active" id="an-retention">
                  {d.retention.length ? (
                    <>
                      <RetentionGrid title="Weekly retention" cohorts={d.retention} rowHref={canUsers ? (w) => `/admin/users?cohort=${w}` : undefined} />
                      {canUsers && <p className="mt-2 text-xs text-fg-subtle">Press a week to see who joined that week.</p>}
                    </>
                  ) : (
                    <EmptyLine>Retention shows up after the first full week of sign-ups.</EmptyLine>
                  )}
                </Panel>
              </div>

              <div className="grid gap-6 xl:grid-cols-3">
                <Panel title="Top songs" meta={canSongs ? <MoreLink to="/admin/songs">All songs</MoreLink> : "By plays"} id="an-top-songs" bodyClass="p-0">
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
                          <LinkRow key={s.song_id} to={canSongs ? `/admin/songs/${s.song_id}` : `/songs/${s.song_id}`}>
                            <Td>
                              <span className="mr-2 font-mono text-xs text-fg-subtle">{String(i + 1).padStart(2, "0")}</span>
                              {canSongs ? (
                                <SongLink id={s.song_id} title={s.title} />
                              ) : (
                                <AnyLink to={`/songs/${s.song_id}`} className="font-medium text-fg hover:text-accent-text">
                                  {s.title}
                                </AnyLink>
                              )}
                              {s.handle && <UserLink handle={s.handle} className="ml-1.5 text-xs text-fg-muted" />}
                            </Td>
                            <Td right>{fmt(s.plays)}</Td>
                          </LinkRow>
                        ))}
                      </tbody>
                    </Table>
                  ) : (
                    <EmptyLine>No plays in this range yet.</EmptyLine>
                  )}
                </Panel>
                <Panel title="Top pages" meta="By views" id="an-top-pages" bodyClass="p-0">
                  <ShareTable label="Top pages by views" rows={d.top_pages.map((p) => ({ key: p.path, name: p.path, n: p.views, href: pageHref(p.path) }))} head="Page" empty="No page views in this range yet." />
                </Panel>
                <Panel title="Where visits come from" meta="By visits" id="an-sources" bodyClass="p-0">
                  <ShareTable
                    label="Visit sources"
                    rows={d.sources.map((s) => {
                      const host = sourceHost(s.ref);
                      return { key: s.ref ?? "direct", name: host ?? s.ref ?? "Direct or unknown", n: s.visits, href: host ? `https://${host}` : null };
                    })}
                    head="Source"
                    empty="No visits in this range yet."
                  />
                </Panel>
              </div>
            </div>
          );
        }}
      </Loadable>
      <FoundViaPanel />
    </>
  );
}

/** Answers to the optional "How did you find ONUS?" sign-up question. Counts only. */
function FoundViaPanel() {
  const q = useQuery({ queryKey: adminKeys.signupSources, queryFn: fetchSignupSources });
  return (
    <Panel title="How people found ONUS" meta="Asked at sign-up, optional" id="an-found-via" className="mt-6" bodyClass="p-0">
      <Loadable q={q} rows={4}>
        {(d) =>
          d.counts.length ? (
            <>
              <Table label="How people found ONUS" minWidth={320}>
                <thead>
                  <tr>
                    <Th>Answer</Th>
                    <Th right>Last 30 days</Th>
                    <Th right>All time</Th>
                  </tr>
                </thead>
                <tbody>
                  {d.counts.map((c) => (
                    <tr key={c.found_via}>
                      <Td>{foundViaLabel(c.found_via)}</Td>
                      <Td right>{fmt(c.last_30d)}</Td>
                      <Td right>{fmt(c.all_time)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <p className="px-4 py-3 text-xs text-fg-subtle sm:px-5">
                {fmt(d.answered_30d)} of {fmt(d.members_30d)} new members answered in the last 30 days, {fmt(d.answered_all)} of {fmt(d.members_all)} all time.
                {d.other_answers.length > 0 && <> Somewhere else: {d.other_answers.map((o) => (o.n > 1 ? `${o.text} (${o.n})` : o.text)).join(", ")}.</>}
              </p>
            </>
          ) : (
            <EmptyLine>No answers yet. New members can pick one when they create an account.</EmptyLine>
          )
        }
      </Loadable>
    </Panel>
  );
}

/** One day's numbers, opened from a bar (here or on the Overview). */
function DayPanel({ d, day, index, range, canUsers, canSongs, canLis }: { d: AnalyticsData; day: string; index: number; range: Range; canUsers: boolean; canSongs: boolean; canLis: boolean }) {
  const row = index >= 0 ? d.series[index] : undefined;
  const prev = index > 0 ? d.series[index - 1]?.day : undefined;
  const next = index >= 0 && index < d.series.length - 1 ? d.series[index + 1]?.day : undefined;
  const avg = (k: SeriesKey) => (d.series.length ? d.series.reduce((a, s) => a + (s[k] ?? 0), 0) / d.series.length : 0);
  const vs = (k: SeriesKey) => {
    if (!row) return undefined;
    const a = avg(k);
    if (a <= 0) return "No average yet";
    const pct = Math.round(((row[k] - a) / a) * 100);
    return pct === 0 ? `Same as the ${range} day average` : `${pct > 0 ? "+" : ""}${pct}% vs the ${range} day average`;
  };
  const close = `/admin/analytics?days=${range}`;
  return (
    <Panel
      title={`Day: ${shortDay(day)}`}
      id="an-day"
      className="border-accent/50"
      meta={
        <span className="flex items-center gap-3">
          {prev && <MoreLink to={`/admin/analytics?days=${range}&day=${prev}#an-day`}>Day before</MoreLink>}
          {next && <MoreLink to={`/admin/analytics?days=${range}&day=${next}#an-day`}>Day after</MoreLink>}
          <AnyLink to={close} className="inline-flex items-center gap-1 text-fg-muted hover:text-fg" ariaLabel="Close the day view">
            <X className="h-3.5 w-3.5" aria-hidden /> Close
          </AnyLink>
        </span>
      }
      bodyClass="p-0"
    >
      {!row ? (
        <EmptyLine>That day is not in the last {range} days. Pick a longer range above.</EmptyLine>
      ) : (
        <>
          <KpiGrid className="rounded-none border-0 xl:grid-cols-4">
            <Kpi label="Visitors" value={fmt(row.visitors)} note={vs("visitors")} to="#an-visitors" />
            <Kpi label="Page views" value={fmt(row.page_views)} note={vs("page_views")} to="#an-top-pages" />
            <Kpi label="Song plays" value={fmt(row.song_plays)} note={vs("song_plays")} to="#an-top-songs" />
            <Kpi label="Radio minutes" value={fmt(row.radio_minutes)} note={vs("radio_minutes")} tone="flare" to={canLis ? "/admin/listeners" : "#an-radio_minutes"} />
            <Kpi label="Sign-ups" value={fmt(row.signups)} note={canUsers ? "See who joined" : vs("signups")} to={canUsers ? `/admin/users?day=${day}` : "#an-signups"} />
            <Kpi label="New songs" value={fmt(row.songs)} note={canSongs ? "See the songs" : vs("songs")} to={canSongs ? `/admin/songs?day=${day}` : undefined} />
            <Kpi label="Likes" value={fmt(row.likes)} note={vs("likes")} to="#an-likes" />
            <Kpi label="Retention cohort" value={shortDay(cohortWeekOf(d, day) ?? day)} note="The signup week this day is in" tone="fg" to={canUsers && cohortWeekOf(d, day) ? `/admin/users?cohort=${cohortWeekOf(d, day)}` : "#an-retention"} />
          </KpiGrid>
          <p className="border-t border-ink-700 px-4 py-3 text-xs text-fg-subtle sm:px-5">
            The bars below mark this day. Top songs, pages and sources cover the whole {range} days: ONUS does not keep them per day.
          </p>
        </>
      )}
    </Panel>
  );
}

/** What the chart did not count, so the owner can check it is fair. */
function TrendingGuardPanel() {
  const q = useQuery({ queryKey: adminKeys.trendingGuard, queryFn: fetchTrendingGuard });
  return (
    <Panel title="Trending: votes left out" meta="Last 14 days" id="an-trending">
      <Loadable q={q} rows={3}>
        {(d) =>
          !d.linked.length && !d.left_out.length && !d.bursts.length && !d.less.length ? (
            <EmptyLine>Every vote counted.</EmptyLine>
          ) : (
            <div className="space-y-4 text-sm text-fg-soft">
              {d.linked.map((g) => (
                <p key={g.join()}>{g.map((h) => `@${h}`).join(" and ")} used the same browser, so they count as one person. It can be a family sharing a computer.</p>
              ))}
              {d.bursts.map((b) => (
                <p key={b.song_id}>
                  <AnyLink to={`/songs/${b.song_id}`} className="link">
                    {b.title}
                  </AnyLink>{" "}
                  got votes from {b.accounts} accounts made the same day. After the first few, each counts a quarter.
                </p>
              ))}
              {d.less.map((l) => (
                <p key={`${l.handle} ${l.artist ?? ""}`}>
                  {l.reason === "many"
                    ? `@${l.handle} likes nearly everything, so each like counts ${Math.round(Number(l.worth) * 100)}%.`
                    : `@${l.handle} and @${l.artist} mostly love each other's songs, so those votes count half. Friends can do that without meaning anything by it.`}
                </p>
              ))}
              {d.left_out.length > 0 && (
                <Table label="Votes left out" minWidth={420}>
                  <thead>
                    <tr>
                      <Th>Song</Th>
                      <Th>Vote</Th>
                      <Th>Why</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.left_out.map((v) => (
                      <tr key={`${v.song_id}${v.handle}${v.kind}`}>
                        <Td>
                          <AnyLink to={`/songs/${v.song_id}`} className="link">
                            {v.title}
                          </AnyLink>
                        </Td>
                        <Td>
                          {v.kind} by @{v.handle}
                        </Td>
                        <Td>{v.reason === "artist" ? `Same browser as @${v.artist}` : "Counted once for this browser"}</Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </div>
          )
        }
      </Loadable>
    </Panel>
  );
}

/** The retention cohort week (from the server's list) that holds a day, if any. */
function cohortWeekOf(d: AnalyticsData, day: string): string | null {
  const t = Date.parse(`${day}T00:00:00Z`);
  for (const c of d.retention) {
    const s = Date.parse(`${c.cohort_week.slice(0, 10)}T00:00:00Z`);
    if (t >= s && t < s + 7 * 86_400_000) return c.cohort_week.slice(0, 10);
  }
  return null;
}

/** Name (a link where there is somewhere to go), a thin share bar and the count. */
function ShareTable({ rows, head, label, empty }: { rows: Array<{ key: string; name: string; n: number; href?: string | null }>; head: string; label: string; empty: string }) {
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
        {rows.map((r) => {
          const ext = r.href ? /^https?:\/\//.test(r.href) : false;
          const cells = (
            <>
              <Td>
                {r.href ? (
                  <AnyLink to={r.href} className="inline-flex max-w-full items-center gap-1 truncate font-mono text-xs text-fg-soft hover:text-accent-text" title={ext ? `Open ${r.name} in a new tab` : `Open ${r.href}`}>
                    <span className="truncate">{r.name}</span>
                    {ext && <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />}
                  </AnyLink>
                ) : (
                  <span className="block truncate font-mono text-xs text-fg-soft">{r.name}</span>
                )}
                <span className="mt-1 block h-1 bg-ink-700" aria-hidden>
                  <span className="block h-full bg-accent/70" style={{ width: `${(r.n / max) * 100}%` }} />
                </span>
              </Td>
              <Td right>{fmt(r.n)}</Td>
            </>
          );
          return r.href && !ext ? (
            <LinkRow key={r.key} to={r.href}>
              {cells}
            </LinkRow>
          ) : (
            <tr key={r.key}>{cells}</tr>
          );
        })}
      </tbody>
    </Table>
  );
}
