import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Avatar } from "../../components/Avatar";
import { PAGE_SIZE, ROLE_LABEL, adminKeys, fetchUsers } from "../../lib/features/admin";
import { SearchBox, useOffset } from "./SearchBox";
import { AdminHeader, CapGate, EmptyLine, Loadable, Pager, Panel, Pill, Table, Td, Th, ago, fmt, shortDate } from "./kit";

/** Is a ban in force right now? ("infinity" means no end.) */
export function isBanned(until: string | null | undefined): boolean {
  if (!until) return false;
  if (until === "infinity") return true;
  const t = new Date(until).getTime();
  return Number.isFinite(t) ? t > Date.now() : true;
}

export default function AdminUsers() {
  return (
    <CapGate cap="users">
      <UsersBody />
    </CapGate>
  );
}

function UsersBody() {
  const [params] = useSearchParams();
  const query = params.get("q") ?? "";
  const [offset, setOffset] = useOffset(PAGE_SIZE);
  const q = useQuery({ queryKey: adminKeys.users(query, offset), queryFn: () => fetchUsers({ query, offset }), placeholderData: (prev) => prev });
  const showEmail = Boolean(q.data?.rows.some((r) => r.email));
  return (
    <>
      <AdminHeader kicker="Admin" title="Users" line="ONUS members with counts of what they made and how often they were reported. Open one for more, or to ban." />
      <div className="mb-4">
        <SearchBox label="Search members" placeholder="Handle or name" />
      </div>
      <Panel title="Members" meta={q.data ? `${fmt(q.data.total)} found` : null} id="users-list" bodyClass="p-0">
        <Loadable q={q} rows={8}>
          {(d) =>
            d.rows.length === 0 ? (
              <EmptyLine>{query ? `Nobody matches "${query}".` : "No members yet."}</EmptyLine>
            ) : (
              <>
                <Table label="Members" minWidth={showEmail ? 940 : 800}>
                  <thead>
                    <tr>
                      <Th>Member</Th>
                      {showEmail && <Th>Email</Th>}
                      <Th>Status</Th>
                      <Th right>Songs</Th>
                      <Th right>Files</Th>
                      <Th right>Reports</Th>
                      <Th right>Joined</Th>
                      <Th right>Last active</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.rows.map((u) => (
                      <tr key={u.id} className="hover:bg-ink-800/50">
                        <Td>
                          <Link to={`/admin/users/${u.id}`} className="flex items-center gap-2.5">
                            <Avatar profile={u} size="sm" />
                            <span className="min-w-0">
                              <span className="block truncate font-medium text-fg hover:text-accent-text">{u.display_name || u.handle}</span>
                              <span className="block truncate text-xs text-fg-muted">@{u.handle}</span>
                            </span>
                          </Link>
                        </Td>
                        {showEmail && (
                          <Td mono className="text-fg-soft">
                            {u.email ?? ""}
                          </Td>
                        )}
                        <Td>
                          <span className="flex flex-wrap gap-1">
                            {u.role && <Pill tone="accent">{ROLE_LABEL[u.role]}</Pill>}
                            {isBanned(u.banned_until) ? <Pill tone="danger">Banned</Pill> : !u.role && <Pill tone="success">Member</Pill>}
                          </span>
                        </Td>
                        <Td right>{fmt(u.songs)}</Td>
                        <Td right>{fmt(u.files)}</Td>
                        <Td right>
                          <span className={u.reports_against ? "font-semibold text-warn" : "text-fg-subtle"}>{fmt(u.reports_against)}</span>
                        </Td>
                        <Td right className="whitespace-nowrap text-fg-muted">
                          {shortDate(u.created_at)}
                        </Td>
                        <Td right className="whitespace-nowrap text-fg-muted">
                          {u.last_active_at ? ago(u.last_active_at) : "never"}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
                <Pager offset={offset} pageSize={PAGE_SIZE} total={d.total} onChange={setOffset} />
              </>
            )
          }
        </Loadable>
      </Panel>
    </>
  );
}
