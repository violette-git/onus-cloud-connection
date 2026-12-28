/**
 * Tiny inline SVG charts for the admin console. No chart library. Every chart carries an aria-label
 * that says what it shows in words, and every bar has a title tooltip with its exact value.
 */
import type { MouseEvent, ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { cx } from "../../components/ui";
import { funnelKept, retentionAlpha } from "../../lib/features/adminLogic";

const fmt = (n: number) => n.toLocaleString("en-US");

export interface BarPoint {
  /** Full label for the tooltip, like "Dec 3". */
  label: string;
  value: number;
}

/**
 * Vertical bars with a baseline and labels for the first and last point. Scales to its container width.
 * `tone` picks the fill: acid (default), flare, sky or tangerine.
 */
export function Bars({
  data,
  title,
  height = 120,
  tone = "acid",
  unit = "",
  className,
  hrefFor,
  selected,
  linkHint,
}: {
  data: BarPoint[];
  title: string;
  height?: number;
  tone?: "acid" | "flare" | "sky" | "tangerine";
  unit?: string;
  className?: string;
  /** Makes each bar a link (to that day's view). */
  hrefFor?: (index: number) => string | null;
  /** Index of the bar to highlight (the day or hour being looked at). */
  selected?: number | null;
  /** Short words under the chart saying what a click opens, like "Click a day for its members". */
  linkHint?: string;
}) {
  const navigate = useNavigate();
  const go = (e: MouseEvent, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigate(href);
  };
  const hasSel = selected != null && selected >= 0 && selected < data.length;
  const fill = { acid: "#D7FF3F", flare: "#FF5AA8", sky: "#7CC8FF", tangerine: "#FF8A3D" }[tone];
  const n = Math.max(data.length, 1);
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((a, d) => a + d.value, 0);
  const peak = data.reduce<BarPoint | null>((best, d) => (!best || d.value > best.value ? d : best), null);
  const W = n * 10;
  const H = 100;
  const gap = n > 60 ? 1 : 2.4;
  const summary = data.length
    ? `${title}: ${data.length} bars from ${data[0]!.label} to ${data[data.length - 1]!.label}, total ${fmt(total)}${unit}, highest ${fmt(peak!.value)}${unit} on ${peak!.label}.`
    : `${title}: no data yet.`;
  return (
    <figure className={cx("min-w-0", className)}>
      <svg viewBox={`0 0 ${W} ${H + 1}`} preserveAspectRatio="none" role={hrefFor ? "group" : "img"} aria-label={summary} className="block w-full" style={{ height }}>
        {[0.5, 1].map((f) => (
          <line key={f} x1={0} x2={W} y1={H - H * f} y2={H - H * f} stroke="#3B382E" strokeWidth={0.5} vectorEffect="non-scaling-stroke" strokeDasharray="2 3" />
        ))}
        {data.map((d, i) => {
          const h = d.value > 0 ? Math.max(1.5, (d.value / max) * (H - 4)) : 0;
          const on = hasSel && i === selected;
          const opacity = hasSel ? (on ? 1 : 0.38) : i === data.length - 1 ? 1 : 0.82;
          const tip = `${d.label}: ${fmt(d.value)}${unit}`;
          const href = hrefFor?.(i) ?? null;
          const bar = <rect x={i * 10 + gap / 2} width={10 - gap} y={H - h} height={h} fill={fill} opacity={opacity} />;
          if (!href)
            return (
              <g key={i}>
                {on && <rect x={i * 10} width={10} y={0} height={H} fill="#F4EFE3" opacity={0.07} />}
                {bar}
                <title>{tip}</title>
              </g>
            );
          return (
            <a key={i} href={href} onClick={(e) => go(e, href)} aria-label={tip} className="group/bar cursor-pointer outline-none">
              <rect x={i * 10} width={10} y={0} height={H} className={cx("fill-transparent group-hover/bar:fill-[rgb(244_239_227/0.07)] group-focus-visible/bar:fill-[rgb(215_255_63/0.22)]", on && "fill-[rgb(244_239_227/0.07)]")} />
              {bar}
              <title>{tip}</title>
            </a>
          );
        })}
        <line x1={0} x2={W} y1={H + 0.5} y2={H + 0.5} stroke="#7D7563" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      </svg>
      {data.length > 0 && (
        <figcaption className="mt-1.5 flex justify-between font-mono text-[0.6875rem] uppercase tracking-[0.06em] text-fg-subtle" aria-hidden>
          <span>{data[0]!.label}</span>
          <span>max {fmt(max)}</span>
          <span>{data[data.length - 1]!.label}</span>
        </figcaption>
      )}
      {linkHint && data.length > 0 && <p className="mt-1 text-[0.6875rem] text-fg-subtle">{linkHint}</p>}
    </figure>
  );
}

/** A small line of the last few values (errors per day). */
export function Sparkline({ values, label, width = 84, height = 24, className }: { values: number[]; label: string; width?: number; height?: number; className?: string }) {
  const max = Math.max(1, ...values);
  const n = values.length;
  const step = n > 1 ? width / (n - 1) : width;
  const pts = values.map((v, i) => `${(i * step).toFixed(1)},${(height - 2 - (v / max) * (height - 4)).toFixed(1)}`).join(" ");
  const last = values[n - 1] ?? 0;
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`${label}: ${values.map(fmt).join(", ")}, oldest first.`}
      className={cx("block shrink-0 overflow-visible", className)}
    >
      <line x1={0} x2={width} y1={height - 1.5} y2={height - 1.5} stroke="#3B382E" strokeWidth={1} />
      {n > 1 && <polyline points={pts} fill="none" stroke="#FF7DBA" strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />}
      {n > 0 && <circle cx={(n - 1) * step} cy={height - 2 - (last / max) * (height - 4)} r={2.4} fill="#FF7DBA" />}
    </svg>
  );
}

/** Funnel steps as horizontal bars: the count, and the percent kept from the step before. */
export function FunnelBars({ steps, title, hrefFor }: { steps: Array<{ step: string; n: number }>; title: string; hrefFor?: (index: number) => string | null }) {
  const top = Math.max(1, steps[0]?.n ?? 1);
  const summary = `${title}: ${steps.map((s) => `${s.step} ${fmt(s.n)}`).join(", ")}.`;
  const keptAll = funnelKept(steps);
  return (
    <ol className="space-y-3" aria-label={summary}>
      {steps.map((s, i) => {
        const kept = keptAll[i] ?? null;
        const pct = Math.max(0.5, (s.n / top) * 100);
        return (
          <li key={s.step}>
            <FunnelStepBody href={hrefFor?.(i) ?? null}>
              <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                <span className="text-fg-soft group-hover:text-fg">
                  <span className="mr-2 font-mono text-label text-fg-subtle">{String(i + 1).padStart(2, "0")}</span>
                  {s.step}
                </span>
                <span className="font-mono tabular-nums text-fg">
                  {fmt(s.n)}
                  {kept != null && <span className="ml-2 text-fg-subtle">{kept}% of step {i}</span>}
                </span>
              </div>
              <div className="h-3 w-full bg-ink-800" aria-hidden>
                <div className="h-full bg-accent" style={{ width: `${pct}%`, opacity: 1 - i * 0.16 }} />
              </div>
            </FunnelStepBody>
          </li>
        );
      })}
    </ol>
  );
}

function FunnelStepBody({ href, children }: { href: string | null; children: ReactNode }) {
  if (!href) return <>{children}</>;
  return (
    <Link to={href} className="group -mx-2 block rounded-sm px-2 py-1 transition-colors hover:bg-ink-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
      {children}
    </Link>
  );
}

/**
 * Weekly retention cohorts: one row per signup week, one cell per week after signup, tinted by the
 * percent still active and showing the number. Empty cells are weeks that have not happened yet.
 */
export function RetentionGrid({
  cohorts,
  title,
  rowHref,
}: {
  cohorts: Array<{ cohort_week: string; size: number; weeks: Array<number | null> }>;
  title: string;
  /** Makes each cohort (its week label and its cells) a link to that week's members. */
  rowHref?: (cohortWeek: string) => string;
}) {
  const weeks = Math.max(8, ...cohorts.map((c) => c.weeks.length));
  const avgW1 = (() => {
    const vals = cohorts.map((c) => c.weeks[1]).filter((v): v is number => typeof v === "number");
    return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  })();
  const summary = `${title}: ${cohorts.length} weekly cohorts${avgW1 != null ? `, on average ${avgW1}% came back in week 1` : ""}.`;
  return (
    <div className="relative overflow-x-auto" role="figure" aria-label={summary}>
      <table className="w-full min-w-[560px] border-separate border-spacing-[3px] text-center font-mono text-xs tabular-nums">
        <thead>
          <tr className="text-fg-subtle">
            <th scope="col" className="px-2 py-1 text-left font-medium uppercase tracking-[0.06em]">
              Week of
            </th>
            <th scope="col" className="px-2 py-1 text-right font-medium uppercase tracking-[0.06em]">
              People
            </th>
            {Array.from({ length: weeks }, (_, w) => (
              <th key={w} scope="col" className="px-1 py-1 font-medium">
                W{w}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cohorts.map((c) => {
            const href = rowHref?.(c.cohort_week) ?? null;
            return (
            <tr key={c.cohort_week} className={href ? "group" : undefined}>
              <th scope="row" className="whitespace-nowrap px-2 py-1.5 text-left font-medium text-fg-soft">
                {href ? (
                  <Link to={href} className="underline decoration-line underline-offset-4 hover:text-accent-text" title={`Members who joined the week of ${shortDay(c.cohort_week)}`}>
                    {shortDay(c.cohort_week)}
                  </Link>
                ) : (
                  shortDay(c.cohort_week)
                )}
              </th>
              <td className="px-2 py-1.5 text-right text-fg-muted">{href ? <Link to={href} tabIndex={-1} className="hover:text-fg">{fmt(c.size)}</Link> : fmt(c.size)}</td>
              {Array.from({ length: weeks }, (_, w) => {
                const v = c.weeks[w];
                if (v == null)
                  return (
                    <td key={w} className="bg-ink-900/60">
                      <span className="sr-only">Not yet</span>
                    </td>
                  );
                const a = retentionAlpha(v);
                return (
                  <td
                    key={w}
                    title={`Week ${w}: ${v}% of ${fmt(c.size)}`}
                    className={cx("p-0", a > 0.55 ? "text-accent-fg" : "text-fg", href && "group-hover:outline group-hover:outline-1 group-hover:outline-line")}
                    style={{ backgroundColor: `rgb(215 255 63 / ${a.toFixed(2)})` }}
                  >
                    {href ? (
                      <Link to={href} tabIndex={-1} className="block px-1 py-1.5">
                        {v}%
                      </Link>
                    ) : (
                      <span className="block px-1 py-1.5">{v}%</span>
                    )}
                  </td>
                );
              })}
            </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** "Dec 3" from "2026-12-03" (read as a calendar day, not shifted by time zone). */
export function shortDay(day: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(day);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** "3 PM" from an ISO hour. */
export function shortHour(isoHour: string): string {
  return new Date(isoHour).toLocaleTimeString("en-US", { hour: "numeric" });
}
