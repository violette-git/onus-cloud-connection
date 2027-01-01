import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight } from "lucide-react";
import { adminKeys, fetchErrorEvents, fetchErrors, realPath, useErrorSet, type ErrorGroup, type ErrorStatus } from "../../lib/features/admin";
import { cx } from "../../components/ui";
import { Sparkline } from "./charts";
import { ActiveFilter, AdminHeader, AnyLink, CapGate, EmptyLine, Loadable, MoreLink, Panel, Pill, PillTabs, RowButton, SkeletonRows, ago, dateTime, fmt, useCan, useTab, type PillTone } from "./kit";

const STATUSES = ["open", "resolved", "ignored", "all"] as const;
type Tab = (typeof STATUSES)[number];
const STATUS_LABEL: Record<Tab, string> = { open: "Open", resolved: "Resolved", ignored: "Ignored", all: "All" };
const SOURCE_TONE: Record<string, PillTone> = { web: "accent", worker: "warn", tapedeck: "flare", android: "success" };
const SOURCE_LABEL: Record<string, string> = { web: "Website", worker: "Worker", tapedeck: "Tape Deck", android: "Android" };
const EMPTY: Record<Tab, string> = {
  all: "No errors in the last 90 days.",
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
  const status = useTab<Tab>("status", STATUSES, "open");
  const [params] = useSearchParams();
  const fp = params.get("fp");
  const source = params.get("source");
  const release = params.get("release");
  const q0 = useQuery({ queryKey: adminKeys.errors(status), queryFn: () => fetchErrors(status) });
  // ?fp= opens one group (audit links), ?source= and ?release= narrow the list (filtered here).
  const q = {
    ...q0,
    data: q0.data?.filter((g) => (!fp || g.fingerprint === fp) && (!source || g.source === source) && (!release || g.last_release === release)),
  };
  const label = [fp && "One error group", source && `From ${SOURCE_LABEL[source] ?? source}`, release && `Release ${release}`].filter(Boolean).join(" · ");
  return (
    <>
      <AdminHeader
        kicker="Admin"
        title="Errors"
        line="Crashes and failures from the website, the Worker, the Tape Deck and the Android app, grouped when they look alike."
        actions={<PillTabs param="status" label="Error status" value={status} options={STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s], count: s === status ? q.data?.length : undefined }))} />}
      />
      {label && <ActiveFilter label={label} clear={["fp", "source", "release"]} />}
      <Panel title="Error groups" meta={q.data ? `${q.data.length} groups` : null} id="errors-list" bodyClass="p-0">
        <Loadable q={q} rows={5}>
          {(groups) =>
            groups.length === 0 ? (
              <EmptyLine>{label ? "No error groups match. Try the All tab." : EMPTY[status]}</EmptyLine>
            ) : (
              <ul>
                {groups.map((g) => (
                  <ErrorRow key={g.fingerprint} g={g} startOpen={g.fingerprint === fp} />
                ))}
              </ul>
            )
          }
        </Loadable>
      </Panel>
    </>
  );
}

/** Where to see or fix an error's page: the page itself when the path has no id, else its admin home. */
function pathHref(path: string | null): string | null {
  if (!path) return null;
  const real = realPath(path);
  if (real) return real;
  if (path.startsWith("/songs/:")) return "/admin/songs";
  if (path.startsWith("/u/:")) return "/admin/users";
  return null;
}

function ErrorRow({ g, startOpen }: { g: ErrorGroup; startOpen?: boolean }) {
  const [open, setOpen] = useState(Boolean(startOpen));
  const ref = useRef<HTMLLIElement>(null);
  const canHealth = useCan("health");
  useEffect(() => {
    if (startOpen) ref.current?.scrollIntoView({ block: "center" });
  }, [startOpen]);
  const pHref = pathHref(g.last_path);
  const set = useErrorSet();
  const panelId = `err-${g.fingerprint.replace(/[^a-z0-9-]/gi, "")}`;
  const act = (s: ErrorStatus) => set.mutate({ fingerprint: g.fingerprint, status: s });
  return (
    <li ref={ref} className="border-b border-ink-700 last:border-b-0">
      <div className="flex flex-col gap-3 px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={panelId} aria-label={open ? "Hide stack traces" : "Show stack traces"} className="mt-0.5 shrink-0 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
            {open ? <ChevronDown className="h-4 w-4 text-fg-subtle" aria-hidden /> : <ChevronRight className="h-4 w-4 text-fg-subtle" aria-hidden />}
          </button>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <AnyLink to={`/admin/errors?status=${g.status}&source=${encodeURIComponent(g.source)}`} title={`All ${SOURCE_LABEL[g.source] ?? g.source} errors`}>
                <Pill tone={SOURCE_TONE[g.source] ?? "muted"}>{SOURCE_LABEL[g.source] ?? g.source}</Pill>
              </AnyLink>
              {g.last_release ? (
                <AnyLink to={`/admin/errors?status=all&release=${encodeURIComponent(g.last_release)}`} className="font-mono text-xs text-fg-subtle hover:text-fg" title="Every error group from this release">
                  {g.last_release}
                </AnyLink>
              ) : (
                <span className="font-mono text-xs text-fg-subtle">unknown release</span>
              )}
              {g.source === "tapedeck" && canHealth && <MoreLink to="/admin/health#health-deck">Tape Deck status</MoreLink>}
            </span>
            <button type="button" onClick={() => setOpen((v) => !v)} className="mt-1.5 block w-full break-words text-left font-mono text-[0.8125rem] leading-relaxed text-fg hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
              {g.message}
            </button>
            <span className="mt-1 block text-xs text-fg-muted">
              Last {ago(g.last_seen)}
              {g.last_path ? (
                <>
                  {" on "}
                  {pHref ? (
                    <AnyLink to={pHref} className="font-mono underline decoration-line underline-offset-4 hover:text-fg" title={pHref === g.last_path ? "Open this page" : "Open where these live"}>
                      {g.last_path}
                    </AnyLink>
                  ) : (
                    <span className="font-mono">{g.last_path}</span>
                  )}
                </>
              ) : (
                ""
              )}{" "}
              · first {dateTime(g.first_seen)}
            </span>
          </span>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-3 pl-7 lg:flex-nowrap lg:pl-0">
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
                  {e.path ? (
                    <>
                      {" · "}
                      {pathHref(e.path) ? (
                        <AnyLink to={pathHref(e.path)!} className="underline decoration-line underline-offset-4 hover:text-fg">
                          {e.path}
                        </AnyLink>
                      ) : (
                        e.path
                      )}
                    </>
                  ) : null}
                  {e.release ? (
                    <>
                      {" · "}
                      <AnyLink to={`/admin/errors?status=all&release=${encodeURIComponent(e.release)}`} className="hover:text-fg">
                        {e.release}
                      </AnyLink>
                    </>
                  ) : null}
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
