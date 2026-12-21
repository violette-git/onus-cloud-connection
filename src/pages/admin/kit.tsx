/**
 * Building blocks for the admin console pages: page header, KPI tiles, panels, tables, status pills,
 * pill tabs and the one-line empty state. Structure follows the Spott ops console; the look is ONUS
 * "Pirate Signal" (ink, cream, acid).
 */
import type { ReactNode } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { cx } from "../../components/ui";
import { ErrorState } from "../../components/States";
import type { AdminCap, AdminWhoami } from "../../lib/features/admin";
import { ROLE_LABEL } from "../../lib/features/admin";

export const fmt = (n: number | null | undefined) => (n == null ? "0" : n.toLocaleString("en-US"));
export const fmt1 = (n: number | null | undefined) => (n == null ? "0" : n.toLocaleString("en-US", { maximumFractionDigits: 1 }));

/* ---------------- context ---------------- */

export function useWhoami(): AdminWhoami {
  return useOutletContext<AdminWhoami>();
}
export function useCan(cap: AdminCap): boolean {
  return useWhoami().caps.includes(cap);
}

/** Shows the page only when the signed-in admin's role has the cap. */
export function CapGate({ cap, children }: { cap: AdminCap; children: ReactNode }) {
  const me = useWhoami();
  if (me.caps.includes(cap)) return <>{children}</>;
  return (
    <div className="max-w-xl py-10">
      <p className="label">Not on your list</p>
      <h1 className="display mt-3 text-5xl">Not for this role</h1>
      <p className="mt-4 text-fg-soft">
        {me.role ? `${ROLE_LABEL[me.role]}s` : "Your role"} do not open this page. An ONUS owner can change your role on the Team page.
      </p>
    </div>
  );
}

/* ---------------- page header ---------------- */

export function AdminHeader({ kicker, title, line, actions }: { kicker?: string; title: string; line: string; actions?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-col gap-4 border-b border-ink-600 pb-6 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {kicker && <p className="eyebrow mb-2">{kicker}</p>}
        <h1 className="display text-[2.75rem] leading-[0.9] sm:text-6xl">{title}</h1>
        <p className="mt-3 max-w-2xl text-sm text-fg-muted sm:text-base">{line}</p>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/* ---------------- KPI tiles ---------------- */

export function KpiGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("grid grid-cols-2 gap-px overflow-hidden rounded-card border border-ink-600 bg-ink-600 sm:grid-cols-3 xl:grid-cols-4", className)}>{children}</div>;
}

export function Kpi({ label, value, note, tone = "accent", live }: { label: string; value: ReactNode; note?: ReactNode; tone?: "accent" | "flare" | "warn" | "danger" | "fg"; live?: boolean }) {
  const color = { accent: "text-accent-text", flare: "text-flare-text", warn: "text-warn", danger: "text-danger", fg: "text-fg" }[tone];
  return (
    <div className="min-w-0 bg-ink-850 px-4 py-4 sm:px-5 sm:py-5">
      <p className="label flex items-center gap-2 truncate">
        {live && <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-flare moving:animate-pulse" aria-hidden />}
        {label}
      </p>
      <p className={cx("mt-2 font-display text-[2.5rem] font-extrabold leading-none tabular-nums stretch-75 sm:text-5xl", color)}>{value}</p>
      {note && <p className="mt-2 truncate text-xs text-fg-muted">{note}</p>}
    </div>
  );
}

/* ---------------- panels ---------------- */

export function Panel({ title, meta, children, className, bodyClass, id }: { title: string; meta?: ReactNode; children: ReactNode; className?: string; bodyClass?: string; id?: string }) {
  const hid = id ? `${id}-h` : undefined;
  return (
    <section className={cx("card min-w-0 overflow-hidden", className)} aria-labelledby={hid}>
      <div className="flex items-center justify-between gap-3 border-b border-ink-600 px-4 py-3 sm:px-5">
        <h2 id={hid} className="font-mono text-label font-semibold uppercase text-fg-soft">
          {title}
        </h2>
        {meta && <div className="flex shrink-0 items-center gap-2 text-xs text-fg-muted">{meta}</div>}
      </div>
      <div className={cx("p-4 sm:p-5", bodyClass)}>{children}</div>
    </section>
  );
}

/* ---------------- tables ---------------- */

export function Table({ children, label, minWidth = 640 }: { children: ReactNode; label: string; minWidth?: number }) {
  return (
    <div className="-mx-px overflow-x-auto">
      <table aria-label={label} className="w-full border-collapse text-sm" style={{ minWidth }}>
        {children}
      </table>
    </div>
  );
}

export function Th({ children, right, className }: { children?: ReactNode; right?: boolean; className?: string }) {
  return (
    <th scope="col" className={cx("whitespace-nowrap bg-ink-800 px-3 py-2 font-mono text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-fg-muted first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5", right ? "text-right" : "text-left", className)}>
      {children}
    </th>
  );
}

export function Td({ children, right, mono, className, colSpan }: { children?: ReactNode; right?: boolean; mono?: boolean; className?: string; colSpan?: number }) {
  return (
    <td colSpan={colSpan} className={cx("border-b border-ink-700 px-3 py-2.5 align-middle first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5", right && "text-right tabular-nums", mono && "font-mono text-xs", className)}>
      {children}
    </td>
  );
}

/** A small inline action in a table row. */
export function RowButton({ children, onClick, tone = "default", disabled, label }: { children: ReactNode; onClick: () => void; tone?: "default" | "primary" | "danger"; disabled?: boolean; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={cx(
        "inline-flex min-h-[32px] items-center gap-1.5 whitespace-nowrap rounded-sm border px-2.5 font-mono text-[0.6875rem] font-semibold uppercase tracking-[0.06em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring disabled:pointer-events-none disabled:opacity-50",
        tone === "primary" && "border-accent bg-accent text-accent-fg hover:bg-accent-hover",
        tone === "danger" && "border-danger/60 text-danger hover:bg-danger/10",
        tone === "default" && "border-line text-fg-soft hover:border-fg hover:text-fg",
      )}
    >
      {children}
    </button>
  );
}

/* ---------------- pills and tabs ---------------- */

export type PillTone = "success" | "warn" | "danger" | "muted" | "accent" | "flare";
const PILL: Record<PillTone, string> = {
  success: "border-success text-success",
  warn: "border-warn text-warn",
  danger: "border-danger text-danger",
  muted: "border-fg-subtle text-fg-muted",
  accent: "border-accent text-accent-text",
  flare: "border-flare-text text-flare-text",
};
export function Pill({ tone = "muted", children, className }: { tone?: PillTone; children: ReactNode; className?: string }) {
  return <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-px font-mono text-[0.6875rem] font-semibold uppercase leading-5 tracking-[0.06em]", PILL[tone], className)}>{children}</span>;
}

/** Pill tabs bound to one search param, so the choice survives a reload and can be linked. */
export function PillTabs<T extends string>({ param, options, value, label }: { param: string; options: Array<{ value: T; label: string; count?: number }>; value: T; label: string }) {
  const [params, setParams] = useSearchParams();
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-full border border-ink-600 bg-ink-900 p-1">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => {
              const next = new URLSearchParams(params);
              next.set(param, o.value);
              next.delete("page");
              setParams(next, { replace: true });
            }}
            className={cx(
              "inline-flex min-h-8 items-center gap-1.5 rounded-full px-3.5 font-mono text-xs font-semibold uppercase tracking-[0.06em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
              on ? "bg-accent text-accent-fg" : "text-fg-muted hover:bg-ink-800 hover:text-fg",
            )}
          >
            {o.label}
            {o.count != null && <span className={cx("tabular-nums", on ? "text-accent-fg/70" : "text-fg-subtle")}>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** Read a tab choice from the URL, falling back to the first allowed value. */
export function useTab<T extends string>(param: string, allowed: readonly T[], fallback: T): T {
  const [params] = useSearchParams();
  const v = params.get(param) as T | null;
  return v && allowed.includes(v) ? v : fallback;
}

/* ---------------- states ---------------- */

export function EmptyLine({ children }: { children: ReactNode }) {
  return <p className="px-1 py-6 text-center text-sm text-fg-muted">{children}</p>;
}

/** Loading, error or the content, for one query. */
export function Loadable<T>({ q, children, rows = 3 }: { q: { isLoading: boolean; isError: boolean; error: unknown; data: T | undefined; refetch: () => unknown }; children: (data: T) => ReactNode; rows?: number }) {
  if (q.isLoading) return <SkeletonRows rows={rows} />;
  if (q.isError || q.data === undefined) return <ErrorState compact error={q.error} onRetry={() => void q.refetch()} />;
  return <>{children(q.data)}</>;
}

export function SkeletonRows({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton h-8 w-full" />
      ))}
    </div>
  );
}

/** A green, amber or red check with a label, a value and a short why. */
export function HealthCheck({ state, label, value, why }: { state: "ok" | "warn" | "bad"; label: string; value: ReactNode; why?: ReactNode }) {
  const ring = { ok: "border-success text-success", warn: "border-warn text-warn", bad: "border-danger text-danger" }[state];
  const word = { ok: "Good", warn: "Look", bad: "Fix" }[state];
  return (
    <div className="flex items-start gap-3 border-b border-ink-700 px-4 py-3.5 last:border-b-0 sm:px-5">
      <span className={cx("mt-0.5 inline-flex h-6 min-w-[3.25rem] shrink-0 items-center justify-center rounded-full border font-mono text-[0.625rem] font-bold uppercase tracking-[0.08em]", ring)}>{word}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="font-semibold text-fg">{label}</p>
          <p className="font-mono text-sm tabular-nums text-fg-soft">{value}</p>
        </div>
        {why && <p className="mt-0.5 text-sm text-fg-muted">{why}</p>}
      </div>
    </div>
  );
}

/** "4 min ago" style text from an ISO time. */
export function ago(value: string | null | undefined): string {
  if (!value) return "never";
  const ms = Date.now() - new Date(value).getTime();
  if (!Number.isFinite(ms)) return "unknown";
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

export function shortDate(value: string | null | undefined): string {
  if (!value) return "";
  if (value === "infinity") return "no end";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-US", sameYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
}

export function dateTime(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return `${shortDate(value)}, ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
}

/** Pager for offset lists. */
export function Pager({ offset, pageSize, total, onChange }: { offset: number; pageSize: number; total: number; onChange: (offset: number) => void }) {
  if (total <= pageSize) return null;
  const from = offset + 1;
  const to = Math.min(total, offset + pageSize);
  return (
    <div className="flex items-center justify-between gap-3 border-t border-ink-700 px-4 py-3 text-sm sm:px-5">
      <p className="font-mono text-xs tabular-nums text-fg-muted">
        {fmt(from)} to {fmt(to)} of {fmt(total)}
      </p>
      <div className="flex gap-2">
        <RowButton onClick={() => onChange(Math.max(0, offset - pageSize))} disabled={offset === 0}>
          Previous
        </RowButton>
        <RowButton onClick={() => onChange(offset + pageSize)} disabled={to >= total}>
          Next
        </RowButton>
      </div>
    </div>
  );
}
