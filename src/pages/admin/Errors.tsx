import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight } from "lucide-react";
import { adminKeys, fetchErrorEvents, fetchErrors, useErrorSet, type ErrorGroup, type ErrorStatus } from "../../lib/features/admin";
import { cx } from "../../components/ui";
import { Sparkline } from "./charts";
import { AdminHeader, CapGate, EmptyLine, Loadable, Panel, Pill, PillTabs, RowButton, SkeletonRows, ago, dateTime, fmt, useTab, type PillTone } from "./kit";

const STATUSES = ["open", "resolved", "ignored"] as const;
const STATUS_LABEL: Record<ErrorStatus, string> = { open: "Open", resolved: "Resolved", ignored: "Ignored" };
const SOURCE_TONE: Record<string, PillTone> = { web: "accent", worker: "warn", tapedeck: "flare", android: "success" };
const SOURCE_LABEL: Record<string, string> = { web: "Website", worker: "Worker", tapedeck: "Tape Deck", android: "Android" };
const EMPTY: Record<ErrorStatus, string> = {
  open: "No open errors. Everything is running clean.",
  resolved: "Nothing marked resolved yet.",
  ignored: "Nothing ignored.",
};

export default function AdminErrors() {
  return (
    <CapGate cap="errors">
      <ErrorsBody />
    </CapGate>
  );
}

function ErrorsBody() {
  const status = useTab<ErrorStatus>("status", STATUSES, "open");
  const q = useQuery({ queryKey: adminKeys.errors(status), queryFn: () => fetchErrors(status) });
  return (
    <>
      <AdminHeader
        kicker="Admin"
        title="Errors"
        line="Crashes and failures from the website, the Worker, the Tape Deck and the Android app, grouped when they look alike."
        actions={<PillTabs param="status" label="Error status" value={status} options={STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s], count: s === status ? q.data?.length : undefined }))} />}
      />
      <Panel title="Error groups" meta={q.data ? `${q.data.length} groups` : null} id="errors-list" bodyClass="p-0">
        <Loadable q={q} rows={5}>
          {(groups) =>
            groups.length === 0 ? (
              <EmptyLine>{EMPTY[status]}</EmptyLine>
            ) : (
              <ul>
                {groups.map((g) => (
                  <ErrorRow key={g.fingerprint} g={g} />
                ))}
              </ul>
            )
          }
        </Loadable>
      </Panel>
    </>
  );
}

function ErrorRow({ g }: { g: ErrorGroup }) {
  const [open, setOpen] = useState(false);
  const set = useErrorSet();
  const panelId = `err-${g.fingerprint.replace(/[^a-z0-9-]/gi, "")}`;
  const act = (s: ErrorStatus) => set.mutate({ fingerprint: g.fingerprint, status: s });
  return (
    <li className="border-b border-ink-700 last:border-b-0">
      <div className="flex flex-col gap-3 px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center">
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={panelId} className="flex min-w-0 flex-1 items-start gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
          {open ? <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-fg-subtle" aria-hidden /> : <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-fg-subtle" aria-hidden />}
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <Pill tone={SOURCE_TONE[g.source] ?? "muted"}>{SOURCE_LABEL[g.source] ?? g.source}</Pill>
              <span className="font-mono text-xs text-fg-subtle">{g.last_release ?? "unknown release"}</span>
            </span>
            <span className="mt-1.5 block break-words font-mono text-[0.8125rem] leading-relaxed text-fg">{g.message}</span>
            <span className="mt-1 block text-xs text-fg-muted">
              Last {ago(g.last_seen)}
              {g.last_path ? ` on ${g.last_path}` : ""} · first {dateTime(g.first_seen)}
            </span>
          </span>
        </button>
        <div className="flex shrink-0 items-center gap-4 pl-7 lg:pl-0">
          <Sparkline values={g.spark.length ? g.spark : [0]} label="Errors per day, last 7 days" />
          <div className="w-16 text-right">
            <p className="font-display text-2xl font-extrabold leading-none tabular-nums text-flare-text stretch-75">{fmt(g.count)}</p>
            <p className="label mt-0.5">times</p>
          </div>
          <div className="flex gap-1.5">
            {g.status !== "resolved" && (
              <RowButton tone="primary" disabled={set.isPending} onClick={() => act("resolved")}>
                Resolve
              </RowButton>
            )}
            {g.status !== "ignored" && (
              <RowButton disabled={set.isPending} onClick={() => act("ignored")}>
                Ignore
              </RowButton>
            )}
            {g.status !== "open" && (
              <RowButton disabled={set.isPending} onClick={() => act("open")}>
                Reopen
              </RowButton>
            )}
          </div>
        </div>
      </div>
      <div id={panelId} hidden={!open} className={cx("border-t border-ink-700 bg-ink-900 px-4 py-4 sm:px-5")}>
        {open && <ErrorEvents fingerprint={g.fingerprint} />}
      </div>
    </li>
  );
}

function ErrorEvents({ fingerprint }: { fingerprint: string }) {
  const q = useQuery({ queryKey: adminKeys.errorEvents(fingerprint), queryFn: () => fetchErrorEvents(fingerprint) });
  if (q.isLoading) return <SkeletonRows rows={2} />;
  return (
    <Loadable q={q}>
      {(events) =>
        events.length === 0 ? (
          <EmptyLine>No events kept for this group (they are kept 90 days).</EmptyLine>
        ) : (
          <ol className="space-y-3">
            {events.map((e, i) => (
              <li key={`${e.at}-${i}`}>
                <p className="mb-1 font-mono text-xs text-fg-muted">
                  {dateTime(e.at)}
                  {e.path ? ` · ${e.path}` : ""}
                  {e.release ? ` · ${e.release}` : ""}
                </p>
                <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-sm border border-ink-600 bg-ink-950 p-3 font-mono text-xs leading-relaxed text-fg-soft">{e.stack || "No stack trace was sent."}</pre>
              </li>
            ))}
          </ol>
        )
      }
    </Loadable>
  );
}
