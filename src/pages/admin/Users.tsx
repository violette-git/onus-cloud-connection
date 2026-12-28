import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Avatar } from "../../components/Avatar";
import { PAGE_SIZE, ROLE_LABEL, adminKeys, fetchUsers, fetchUsersWindow, isBanned, parseWindow, utcDay, type AdminUserRow } from "../../lib/features/admin";
import { SearchBox, useOffset } from "./SearchBox";
import { ActiveFilter, AdminHeader, AnyLink, CapGate, EmptyLine, LinkRow, Loadable, Pager, Panel, Pill, Table, Td, Th, WINDOW_PARAMS, ago, fmt, shortDate, useCan, windowLabel } from "./kit";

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
  const win = parseWindow((k) => params.get(k));
  const [offset, setOffset] = useOffset(PAGE_SIZE);
  const listQ = useQuery({ queryKey: adminKeys.users(query, offset), queryFn: () => fetchUsers({ query, offset }), placeholderData: (prev) => prev, enabled: !win });
  const winQ = useQuery({ queryKey: adminKeys.usersWindow(query, win), queryFn: () => fetchUsersWindow({ query, window: win! }), placeholderData: (prev) => prev, enabled: Boolean(win) });
  const q = win
    ? { ...winQ, data: winQ.data ? { total: winQ.data.rows.length, rows: winQ.data.rows.slice(offset, offset + PAGE_SIZE) } : undefined }
    : listQ;
  const showEmail = Boolean(q.data?.rows.some((r) => r.email));
  return (
    <>
      <AdminHeader kicker="Admin" title="Users" line="ONUS members, newest first, with counts of what they made and how often they were reported. Press a member for more, or to ban." />
      <div className="mb-4">
        <SearchBox label="Search members" placeholder="Handle or name" />
      </div>
      {win && (
        <ActiveFilter
          label={windowLabel(win, "Joined")}
          clear={WINDOW_PARAMS}
          note={
            winQ.data && !winQ.data.complete
              ? `Showing matches from the newest ${fmt(winQ.data.scanned)} members.`
              : win.kind === "step"
                ? "Picked here in the browser from members who joined in that range. Came back means active 7 or more days after joining."
                : "Filtered by join date here in the browser."
          }
        />
      )}
      <Panel title="Members" meta={q.data ? `${fmt(q.data.total)} found` : null} id="users-list" bodyClass="p-0">
        <Loadable q={q} rows={8}>
          {(d) =>
            d.rows.length === 0 ? (
              <EmptyLine>{query ? `Nobody matches "${query}".` : win ? "Nobody matches this view." : "No members yet."}</EmptyLine>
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
                      <UserRow key={u.id} u={u} showEmail={showEmail} />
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

function UserRow({ u, showEmail }: { u: AdminUserRow; showEmail: boolean }) {
  const canSongs = useCan("songs");
  const canMod = useCan("moderate");
  const canRoles = useCan("roles");
  const h = encodeURIComponent(`@${u.handle}`);
  return (
    <LinkRow to={`/admin/users/${u.id}`}>
      <Td>
        <AnyLink to={`/admin/users/${u.id}`} className="group flex items-center gap-2.5">
          <Avatar profile={u} size="sm" />
          <span className="min-w-0">
            <span className="block truncate font-medium text-fg group-hover:text-accent-text">{u.display_name || u.handle}</span>
            <span className="block truncate text-xs text-fg-muted">@{u.handle}</span>
          </span>
        </AnyLink>
      </Td>
      {showEmail && (
        <Td l="Email" wide mono className="text-fg-soft">
          {u.email ?? ""}
        </Td>
      )}
      <Td l="Status">
        <span className="flex flex-wrap gap-1">
          {u.role && (canRoles ? <AnyLink to="/admin/team"><Pill tone="accent">{ROLE_LABEL[u.role]}</Pill></AnyLink> : <Pill tone="accent">{ROLE_LABEL[u.role]}</Pill>)}
          {isBanned(u.banned_until) ? <Pill tone="danger">Banned</Pill> : !u.role && <Pill tone="success">Member</Pill>}
        </span>
      </Td>
      <Td l="Songs" right>{canSongs ? <AnyLink to={`/admin/songs?q=${h}`} className="hover:text-accent-text" title={`Songs by @${u.handle}`}>{fmt(u.songs)}</AnyLink> : fmt(u.songs)}</Td>
      <Td l="Files" right>{canSongs ? <AnyLink to={`/admin/songs?q=${h}&filter=has_file`} className="hover:text-accent-text" title={`Song files by @${u.handle}`}>{fmt(u.files)}</AnyLink> : fmt(u.files)}</Td>
      <Td l="Reports" right>
        {canMod && u.reports_against ? (
          <AnyLink to={`/admin/moderation?status=all&author=${encodeURIComponent(u.handle)}`} className="font-semibold text-warn hover:underline" title={`Reports on @${u.handle}'s things`}>
            {fmt(u.reports_against)}
          </AnyLink>
        ) : (
          <span className={u.reports_against ? "font-semibold text-warn" : "text-fg-subtle"}>{fmt(u.reports_against)}</span>
        )}
      </Td>
      <Td l="Joined" right className="whitespace-nowrap text-fg-muted">
        <AnyLink to={`/admin/users?day=${utcDay(u.created_at) ?? ""}`} className="hover:text-fg" title="Everyone who joined that day">
          {shortDate(u.created_at)}
        </AnyLink>
      </Td>
      <Td l="Last active" right className="whitespace-nowrap text-fg-muted">
        {u.last_active_at ? ago(u.last_active_at) : "never"}
      </Td>
    </LinkRow>
  );
}
