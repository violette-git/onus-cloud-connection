import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { MOD_KIND_LABEL, adminKeys, fetchModQueue, modItemLink, useModResolve, type ModAction, type ModItem, type ModStatus } from "../../lib/features/admin";
import { ActionDialog } from "./ActionDialog";
import { AdminHeader, CapGate, EmptyLine, Loadable, Panel, Pill, PillTabs, RowButton, ago, dateTime, useTab } from "./kit";

const STATUSES = ["open", "dismissed", "actioned"] as const;
const EMPTY: Record<ModStatus, string> = {
  open: "Nothing to review. Every report has been handled.",
  dismissed: "No dismissed reports yet.",
  actioned: "No reports have led to action yet.",
};
const ACTION_WORDS: Record<ModAction, { title: string; body: string; confirm: string; danger: boolean }> = {
  dismiss: { title: "Dismiss these reports?", body: "The item stays up and its open reports are marked dismissed.", confirm: "Dismiss", danger: false },
  hide: { title: "Hide this from ONUS?", body: "Only the author and admins will see it. You can unhide it later from the Actioned tab.", confirm: "Hide it", danger: true },
  unhide: { title: "Show this again?", body: "Everyone will be able to see it again.", confirm: "Unhide", danger: false },
  remove_file: { title: "Remove this song file?", body: "The file stops playing on the radio and in the app. The song page stays up.", confirm: "Remove file", danger: true },
};

export default function AdminModeration() {
  return (
    <CapGate cap="moderate">
      <ModerationBody />
    </CapGate>
  );
}

function ModerationBody() {
  const status = useTab<ModStatus>("status", STATUSES, "open");
  const q = useQuery({ queryKey: adminKeys.mod(status), queryFn: () => fetchModQueue(status) });
  const resolve = useModResolve();
  const [pending, setPending] = useState<{ item: ModItem; action: ModAction } | null>(null);
  const words = pending ? ACTION_WORDS[pending.action] : null;

  return (
    <>
      <AdminHeader
        kicker="Admin"
        title="Moderation"
        line="Reports from members, grouped by the thing reported. Look, then dismiss, hide or remove. Every choice goes in the audit log."
        actions={
          <PillTabs
            param="status"
            label="Report status"
            value={status}
            options={STATUSES.map((s) => ({ value: s, label: s === "open" ? "Open" : s === "dismissed" ? "Dismissed" : "Actioned", count: s === status ? q.data?.length : undefined }))}
          />
        }
      />
      <Loadable q={q} rows={4}>
        {(items) =>
          items.length === 0 ? (
            <Panel title="Queue" id="mod-empty">
              <EmptyLine>{EMPTY[status]}</EmptyLine>
            </Panel>
          ) : (
            <ul className="space-y-3" aria-label="Reported items">
              {items.map((item) => (
                <ModRow key={`${item.kind}-${item.target_id}`} item={item} onAction={(action) => setPending({ item, action })} />
              ))}
            </ul>
          )
        }
      </Loadable>
      {pending && words && (
        <ActionDialog
          open
          onClose={() => setPending(null)}
          title={words.title}
          description={
            <>
              <span className="block text-fg-soft">{pending.item.preview || MOD_KIND_LABEL[pending.item.kind]}</span>
              <span className="mt-2 block">{words.body}</span>
            </>
          }
          confirmLabel={words.confirm}
          danger={words.danger}
          note
          onConfirm={(note) => resolve.mutateAsync({ kind: pending.item.kind, target: pending.item.target_id, action: pending.action, note })}
        />
      )}
    </>
  );
}

function ModRow({ item, onAction }: { item: ModItem; onAction: (a: ModAction) => void }) {
  const href = modItemLink(item);
  const isFile = item.kind === "radio_track";
  return (
    <li className="card overflow-hidden">
      <div className="flex flex-col gap-4 p-4 sm:p-5 md:flex-row md:items-start">
        <div className="flex shrink-0 items-center gap-3 md:w-28 md:flex-col md:items-start md:gap-2">
          <p className="font-display text-4xl font-extrabold leading-none tabular-nums text-accent-text stretch-75" aria-label={`${item.report_count} reports`}>
            {item.report_count}
          </p>
          <p className="label">{item.report_count === 1 ? "Report" : "Reports"}</p>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone="accent">{MOD_KIND_LABEL[item.kind] ?? item.kind}</Pill>
            {item.hidden && <Pill tone="warn">Hidden</Pill>}
            {item.status !== "open" && <Pill tone={item.status === "actioned" ? "success" : "muted"}>{item.status}</Pill>}
          </div>
          <blockquote className="mt-2.5 border-l-2 border-line pl-3 text-[0.9375rem] leading-relaxed text-fg">{item.preview || "No preview for this item."}</blockquote>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {item.reasons.map((r) => (
              <span key={r} className="rounded-sm bg-ink-800 px-2 py-0.5 text-xs text-fg-soft">
                {r}
              </span>
            ))}
          </div>
          <p className="mt-3 text-xs text-fg-muted">
            {item.author_handle ? (
              <>
                By{" "}
                <Link to={`/u/${item.author_handle}`} className="text-fg-soft hover:text-fg">
                  @{item.author_handle}
                </Link>
                {" · "}
              </>
            ) : null}
            First report {dateTime(item.first_at)} · last {ago(item.last_at)}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 md:w-44 md:flex-col md:items-stretch">
          {href && (
            <Link to={href} className="inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-sm border border-line px-2.5 font-mono text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-fg-soft hover:border-fg hover:text-fg">
              Open on ONUS <ExternalLink className="h-3 w-3" aria-hidden />
            </Link>
          )}
          {item.status === "open" && (
            <RowButton onClick={() => onAction("dismiss")} label={`Dismiss reports on ${item.preview ?? "this item"}`}>
              Dismiss
            </RowButton>
          )}
          {item.hidden ? (
            <RowButton onClick={() => onAction("unhide")}>Unhide</RowButton>
          ) : (
            <RowButton tone="danger" onClick={() => onAction("hide")}>
              Hide
            </RowButton>
          )}
          {isFile && (
            <RowButton tone="danger" onClick={() => onAction("remove_file")}>
              Remove file
            </RowButton>
          )}
        </div>
      </div>
    </li>
  );
}
