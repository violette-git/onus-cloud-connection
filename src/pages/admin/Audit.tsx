import { Link } from "react-router-dom";
import { useInfiniteQuery } from "@tanstack/react-query";
import { adminKeys, fetchAudit, type AuditRow } from "../../lib/features/admin";
import { Button } from "../../components/ui";
import { AdminHeader, CapGate, EmptyLine, Loadable, Panel, Table, Td, Th, dateTime, fmt } from "./kit";

const PAGE = 100;

/** "mod_hide" to "Mod hide". */
export function actionWords(action: string): string {
  const s = action.replace(/_/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** A short line from the detail json: "days: 7, reason: spam". */
export function detailText(detail: Record<string, unknown> | null | undefined): string {
  if (!detail || typeof detail !== "object") return "";
  return Object.entries(detail)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
    .join(", ")
    .slice(0, 240);
}

function targetLink(r: AuditRow): string | null {
  if (!r.target_id) return null;
  if (r.target_type === "user" && /^[0-9a-f-]{36}$/i.test(r.target_id)) return `/admin/users/${r.target_id}`;
  if (r.target_type === "song") return `/songs/${r.target_id}`;
  if (r.target_type === "post") return `/posts/${r.target_id}`;
  return null;
}

export function AuditTable({ rows }: { rows: AuditRow[] }) {
  return (
    <Table label="Audit log" minWidth={760}>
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
          const href = targetLink(r);
          const target = `${r.target_type ?? ""}${r.target_id ? ` ${r.target_id.length > 12 ? `${r.target_id.slice(0, 8)}...` : r.target_id}` : ""}`.trim();
          return (
            <tr key={r.id}>
              <Td className="whitespace-nowrap text-fg-muted">{dateTime(r.at)}</Td>
              <Td className="whitespace-nowrap text-fg-soft">{r.actor_handle ? `@${r.actor_handle}` : "System"}</Td>
              <Td>
                <span className="font-mono text-xs text-accent-text" title={actionWords(r.action)}>
                  {r.action}
                </span>
              </Td>
              <Td mono className="whitespace-nowrap">
                {href ? (
                  <Link to={href} className="text-fg-soft underline decoration-line underline-offset-4 hover:text-fg">
                    {target}
                  </Link>
                ) : (
                  <span className="text-fg-muted">{target || "None"}</span>
                )}
              </Td>
              <Td className="max-w-[360px] text-xs text-fg-muted">{detailText(r.detail)}</Td>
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
  const q = useInfiniteQuery({
    queryKey: adminKeys.audit,
    queryFn: ({ pageParam }) => fetchAudit(pageParam, PAGE),
    initialPageParam: null as number | null,
    getNextPageParam: (last) => (last.length < PAGE ? undefined : (last[last.length - 1]?.id ?? undefined)),
  });
  const rows = q.data?.pages.flat() ?? [];
  return (
    <>
      <AdminHeader kicker="Admin" title="Audit log" line="Every change an admin made in this console, newest first. Nobody can edit or delete these rows." />
      <Panel title="Changes" meta={q.data ? `${fmt(rows.length)} shown` : null} id="audit-list" bodyClass="p-0">
        <Loadable q={{ ...q, data: q.data ? rows : undefined }} rows={8}>
          {(list) =>
            list.length === 0 ? (
              <EmptyLine>No admin changes yet.</EmptyLine>
            ) : (
              <>
                <AuditTable rows={list} />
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
