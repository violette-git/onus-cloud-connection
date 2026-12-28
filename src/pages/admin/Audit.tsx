import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { useInfiniteQuery } from "@tanstack/react-query";
import { actionWords, adminKeys, auditTargetLink, detailText, fetchAudit, type AuditRow } from "../../lib/features/admin";
import { Button } from "../../components/ui";
import { ActiveFilter, AdminHeader, AnyLink, CapGate, EmptyLine, Loadable, Panel, Table, Td, Th, UserLink, dateTime, fmt } from "./kit";

const PAGE = 100;
/** With a filter on, keep loading older pages (up to this many) until something matches. */
const MAX_AUTO_PAGES = 10;

const shortId = (id: string) => (id.length > 12 ? `${id.slice(0, 8)}...` : id);

export function AuditTable({ rows }: { rows: AuditRow[] }) {
  return (
    <Table label="Audit log" minWidth={760} cell={138}>
      <thead>
        <tr>
          <Th>When</Th>
          <Th>Who</Th>
          <Th>Action</Th>
          <Th>Target</Th>
          <Th>Detail</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const href = auditTargetLink(r);
          const target = `${r.target_type ?? ""}${r.target_id ? ` ${shortId(r.target_id)}` : ""}`.trim();
          return (
            <tr key={r.id} className="transition-colors hover:bg-ink-800/50">
              <Td className="whitespace-nowrap text-fg-muted">{dateTime(r.at)}</Td>
              <Td l="Who" className="whitespace-nowrap text-fg-soft">
                {r.actor_handle ? (
                  <>
                    <UserLink handle={r.actor_handle} />
                    <AnyLink to={`/admin/audit?actor=${encodeURIComponent(r.actor_handle)}`} className="ml-1.5 font-mono text-[0.625rem] uppercase text-fg-subtle hover:text-accent-text" title={`Everything @${r.actor_handle} did`}>
                      all
                    </AnyLink>
                  </>
                ) : (
                  "System"
                )}
              </Td>
              <Td l="Action">
                <AnyLink to={`/admin/audit?action=${encodeURIComponent(r.action)}`} className="font-mono text-xs text-accent-text hover:underline" title={`${actionWords(r.action)}: show every one`}>
                  {r.action}
                </AnyLink>
              </Td>
              <Td l="Target" mono className="whitespace-nowrap">
                {href ? (
                  <AnyLink to={href} className="text-fg-soft underline decoration-line underline-offset-4 hover:text-fg">
                    {target}
                  </AnyLink>
                ) : (
                  <span className="text-fg-muted">{target || "None"}</span>
                )}
                {r.target_id && (
                  <AnyLink to={`/admin/audit?target=${encodeURIComponent(r.target_id)}`} className="ml-1.5 font-mono text-[0.625rem] uppercase text-fg-subtle hover:text-accent-text" title="Every change to this target">
                    history
                  </AnyLink>
                )}
              </Td>
              <Td l="Detail" wide className="max-w-[360px] text-xs text-fg-muted">{detailText(r.detail)}</Td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}

export default function AdminAudit() {
  return (
    <CapGate cap="audit">
      <AuditBody />
    </CapGate>
  );
}

function AuditBody() {
  const [params] = useSearchParams();
  const target = params.get("target");
  const actor = params.get("actor")?.replace(/^@/, "") ?? null;
  const action = params.get("action");
  const filtered = Boolean(target || actor || action);
  const q = useInfiniteQuery({
    queryKey: adminKeys.audit,
    queryFn: ({ pageParam }) => fetchAudit(pageParam, PAGE),
    initialPageParam: null as number | null,
    getNextPageParam: (last) => (last.length < PAGE ? undefined : (last[last.length - 1]?.id ?? undefined)),
  });
  const all = q.data?.pages.flat() ?? [];
  // admin_audit_list has no filter, so filters apply here to the pages loaded so far.
  const rows = all.filter(
    (r) =>
      (!target || r.target_id === target) &&
      (!actor || (r.actor_handle ?? "").toLowerCase() === actor.toLowerCase()) &&
      (!action || r.action === action),
  );
  const pages = q.data?.pages.length ?? 0;
  useEffect(() => {
    if (filtered && rows.length < 20 && q.hasNextPage && !q.isFetchingNextPage && pages < MAX_AUTO_PAGES) void q.fetchNextPage();
  }, [filtered, rows.length, q.hasNextPage, q.isFetchingNextPage, pages, q]);
  const label = [target && `Target ${shortId(target)}`, actor && `By @${actor}`, action && `Action ${action}`].filter(Boolean).join(" · ");
  const targetRow = target ? all.find((r) => r.target_id === target) : undefined;
  const targetHref = targetRow ? auditTargetLink(targetRow) : null;
  return (
    <>
      <AdminHeader kicker="Admin" title="Audit log" line="Every change an admin made in this console, newest first. Nobody can edit or delete these rows. Press a target to open it." />
      {filtered && (
        <ActiveFilter
          label={label}
          clear={["target", "actor", "action"]}
          note={
            <>
              Looked through the newest {fmt(all.length)} changes.
              {targetHref && (
                <>
                  {" "}
                  <AnyLink to={targetHref} className="link">
                    Open the target
                  </AnyLink>
                </>
              )}
              {actor && (
                <>
                  {" "}
                  <UserLink handle={actor} className="link">
                    Open @{actor}
                  </UserLink>
                </>
              )}
            </>
          }
        />
      )}
      <Panel title="Changes" meta={q.data ? `${fmt(rows.length)} shown` : null} id="audit-list" bodyClass="p-0">
        <Loadable q={{ ...q, data: q.data ? rows : undefined }} rows={8}>
          {(list) =>
            list.length === 0 && !(filtered && (q.hasNextPage || q.isFetchingNextPage)) ? (
              <EmptyLine>{filtered ? "No changes match in what was loaded." : "No admin changes yet."}</EmptyLine>
            ) : (
              <>
                {list.length > 0 && <AuditTable rows={list} />}
                {q.hasNextPage && (
                  <div className="border-t border-ink-700 px-4 py-3 text-center sm:px-5">
                    <Button variant="secondary" size="sm" loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>
                      Load more
                    </Button>
                  </div>
                )}
              </>
            )
          }
        </Loadable>
      </Panel>
    </>
  );
}
