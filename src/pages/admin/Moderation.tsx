import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { adminKeys, fetchModQueue, fetchPictures, modItemLabel, modItemLink, useModResolve, usePictureRemove, type ModAction, type ModItem } from "../../lib/features/admin";
import type { PictureKind } from "../../lib/features/pictures";
import { ActionDialog } from "./ActionDialog";
import { ActiveFilter, AdminHeader, AnyLink, CapGate, EmptyLine, Loadable, MoreLink, Panel, Pill, PillTabs, RowButton, UserLink, ago, dateTime, useCan, useTab } from "./kit";

const STATUSES = ["open", "dismissed", "actioned", "all"] as const;
type Tab = (typeof STATUSES)[number];
const TAB_LABEL: Record<Tab, string> = { open: "Open", dismissed: "Dismissed", actioned: "Actioned", all: "All" };
const EMPTY: Record<Tab, string> = {
  all: "No reports yet.",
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
  const status = useTab<Tab>("status", STATUSES, "open");
  const [params] = useSearchParams();
  const author = (params.get("author") ?? "").replace(/^@/, "").toLowerCase();
  const q0 = useQuery({ queryKey: adminKeys.mod(status), queryFn: () => fetchModQueue(status) });
  // ?author=handle narrows the queue to one member's things (filtered here; the queue is small).
  const q = author ? { ...q0, data: q0.data?.filter((i) => (i.author_handle ?? "").toLowerCase() === author) } : q0;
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
            options={STATUSES.map((s) => ({ value: s, label: TAB_LABEL[s], count: s === status ? q.data?.length : undefined }))}
          />
        }
      />
      {author && <ActiveFilter label={<>Things by @{author}</>} clear={["author"]} note={<UserLink handle={author}>Open @{author}</UserLink>} />}
      <Loadable q={q} rows={4}>
        {(items) =>
          items.length === 0 ? (
            <Panel title="Queue" id="mod-empty">
              <EmptyLine>{author ? `Nothing by @${author} here.` : EMPTY[status]}</EmptyLine>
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
              <span className="block text-fg-soft">{pending.item.preview || modItemLabel(pending.item)}</span>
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

/** Where the console explains a reported item: the song's or member's admin page, else nothing. */
function adminHref(item: ModItem): string | null {
  if (item.kind === "song") return `/admin/songs/${item.target_id}`;
  if (item.kind === "profile") return `/admin/users/${item.target_id}`;
  if (item.kind === "radio_track" && item.preview) return `/admin/songs?q=${encodeURIComponent(item.preview.replace(/\s*\(song file\)$/i, ""))}&filter=has_file`;
  return null;
}

function ModRow({ item, onAction }: { item: ModItem; onAction: (a: ModAction) => void }) {
  const href = modItemLink(item);
  const canSongs = useCan("songs");
  const canUsers = useCan("users");
  const inner = adminHref(item);
  const innerOk = inner && (inner.startsWith("/admin/users") ? canUsers : canSongs) ? inner : null;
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
            <Pill tone="accent">{modItemLabel(item)}</Pill>
            {item.hidden && <Pill tone="warn">Hidden</Pill>}
            {item.status !== "open" && (
              <AnyLink to={`/admin/moderation?status=${item.status}`}>
                <Pill tone={item.status === "actioned" ? "success" : "muted"}>{item.status}</Pill>
              </AnyLink>
            )}
          </div>
          <blockquote className="mt-2.5 border-l-2 border-line pl-3 text-[0.9375rem] leading-relaxed text-fg">
            {innerOk ? (
              <AnyLink to={innerOk} className="hover:text-accent-text hover:underline hover:decoration-line hover:underline-offset-4">
                {item.preview || "No preview for this item."}
              </AnyLink>
            ) : (
              item.preview || "No preview for this item."
            )}
          </blockquote>
          {item.kind === "profile" && <MemberPictures user={item.target_id} name={item.preview ?? "this member"} />}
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
                {canUsers ? (
                  <UserLink id={item.author_id} handle={item.author_handle} className="text-fg-soft" />
                ) : (
                  <Link to={`/u/${item.author_handle}`} className="text-fg-soft hover:text-fg">
                    @{item.author_handle}
                  </Link>
                )}
                {" · "}
              </>
            ) : null}
            First report {dateTime(item.first_at)} · last {ago(item.last_at)}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 md:w-44 md:flex-col md:items-stretch">
          {innerOk && (
            <MoreLink to={innerOk} className="min-h-[32px] justify-center rounded-sm border border-line px-2.5 hover:border-fg">
              Admin details
            </MoreLink>
          )}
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
          ) : item.kind === "profile" ? null : (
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

/** A reported member's picture and banner, each with its own way off ONUS. */
function MemberPictures({ user, name }: { user: string; name: string }) {
  const q = useQuery({ queryKey: [...adminKeys.all, "pictures", user], queryFn: () => fetchPictures(user) });
  const remove = usePictureRemove();
  const [asked, setAsked] = useState<PictureKind | null>(null);
  const shown = ([["avatar", "Picture", q.data?.avatar_url], ["banner", "Banner", q.data?.banner_url]] as const).filter(([, , url]) => url);
  if (shown.length === 0) return null;
  return (
    <div className="mt-3 flex flex-wrap items-end gap-4">
      {shown.map(([kind, label, url]) => (
        <div key={kind} className="flex flex-col items-start gap-2">
          <img src={url!} alt={`${label} of ${name}`} className={kind === "avatar" ? "h-20 w-20 rounded-full object-cover" : "h-20 w-60 max-w-full rounded object-cover"} referrerPolicy="no-referrer" />
          <RowButton tone="danger" onClick={() => setAsked(kind)}>
            Remove {label.toLowerCase()}
          </RowButton>
        </div>
      ))}
      {asked && (
        <ActionDialog
          open
          onClose={() => setAsked(null)}
          title={asked === "avatar" ? "Remove their picture?" : "Remove their banner?"}
          description="It comes off their page everywhere and the file is deleted. The open reports on this member are marked actioned."
          confirmLabel="Remove it"
          danger
          note
          onConfirm={(note) => remove.mutateAsync({ user, kind: asked, note })}
        />
      )}
    </div>
  );
}
