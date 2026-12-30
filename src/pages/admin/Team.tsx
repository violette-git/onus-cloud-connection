import { useId, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Button } from "../../components/ui";
import { friendlyError } from "../../lib/errors";
import { ROLE_LABEL, ROLE_WORDS, adminKeys, fetchTeam, useRoleSet, type AdminRole, type TeamRow } from "../../lib/features/admin";
import { ActionDialog } from "./ActionDialog";
import { AdminHeader, AnyLink, CapGate, EmptyLine, LinkRow, Loadable, MoreLink, Panel, Pill, Table, Td, Th, UserLink, shortDate, useCan, useWhoami } from "./kit";

const ROLES: AdminRole[] = ["owner", "moderator", "curator"];

export default function AdminTeam() {
  return (
    <CapGate cap="roles">
      <TeamBody />
    </CapGate>
  );
}

function TeamBody() {
  const q = useQuery({ queryKey: adminKeys.team, queryFn: fetchTeam });
  const set = useRoleSet();
  const me = useWhoami();
  const [handle, setHandle] = useState("");
  const [role, setRole] = useState<AdminRole>("moderator");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [removing, setRemoving] = useState<TeamRow | null>(null);
  const handleId = useId();
  const roleId = useId();

  const owners = q.data?.filter((t) => t.role === "owner").length ?? 0;
  const canAudit = useCan("audit");

  const add = (e: FormEvent) => {
    e.preventDefault();
    const h = handle.trim().replace(/^@/, "");
    if (!h) return setError("Type the member's handle.");
    setError(null);
    setDone(null);
    set.mutate(
      { handle: h, role },
      {
        onSuccess: () => {
          setDone(`@${h} is now ${ROLE_LABEL[role].toLowerCase()}.`);
          setHandle("");
        },
        onError: (err) => setError(friendlyError(err)),
      },
    );
  };

  return (
    <>
      <AdminHeader kicker="Admin" title="Team" line="Who can open the admin console and what each role may do. Changes take effect on their next page load." />
      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <Panel title="People with a role" meta={canAudit ? <MoreLink to="/admin/audit?action=role.set">Role changes</MoreLink> : q.data ? `${q.data.length}` : null} id="team-list" bodyClass="p-0">
          <Loadable q={q} rows={3}>
            {(rows) =>
              rows.length === 0 ? (
                <EmptyLine>Nobody has a role yet.</EmptyLine>
              ) : (
                <Table label="Team" minWidth={600}>
                  <thead>
                    <tr>
                      <Th>Member</Th>
                      <Th>Role</Th>
                      <Th>Added</Th>
                      <Th right>Change</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((t) => {
                      const lastOwner = t.role === "owner" && owners <= 1;
                      return (
                        <LinkRow key={t.user_id} to={`/admin/users/${t.user_id}`}>
                          <Td>
                            <Link to={`/admin/users/${t.user_id}`} className="font-medium text-fg hover:text-accent-text">
                              {t.display_name || t.handle}
                            </Link>
                            <span className="block text-xs text-fg-muted">
                              @{t.handle}
                              {t.handle === me.handle ? " (you)" : ""}
                            </span>
                          </Td>
                          <Td l="Role">
                            <Pill tone={t.role === "owner" ? "accent" : t.role === "moderator" ? "flare" : "success"}>{ROLE_LABEL[t.role]}</Pill>
                          </Td>
                          <Td l="Added" className="whitespace-nowrap text-xs text-fg-muted">
                            {shortDate(t.added_at)}
                            {t.added_by_handle ? (
                              <>
                                {" by "}
                                <UserLink handle={t.added_by_handle} />
                              </>
                            ) : null}
                            {canAudit && (
                              <AnyLink to={`/admin/audit?target=${t.user_id}`} className="ml-1.5 font-mono text-[0.625rem] uppercase text-fg-subtle hover:text-accent-text">
                                history
                              </AnyLink>
                            )}
                          </Td>
                          <Td l="Change" wide right>
                            <span className="inline-flex items-center gap-2">
                              <label className="sr-only" htmlFor={`role-${t.user_id}`}>
                                Role for @{t.handle}
                              </label>
                              <select
                                id={`role-${t.user_id}`}
                                className="rounded-sm border border-line bg-ink-900 px-2 py-1.5 text-sm text-fg disabled:opacity-50"
                                value={t.role}
                                disabled={set.isPending || lastOwner}
                                onChange={(e) => t.handle && set.mutate({ handle: t.handle, role: e.target.value as AdminRole }, { onError: (err) => setError(friendlyError(err)) })}
                              >
                                {ROLES.map((r) => (
                                  <option key={r} value={r}>
                                    {ROLE_LABEL[r]}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                className="btn-quiet btn-quiet-danger disabled:opacity-40"
                                disabled={lastOwner || set.isPending}
                                title={lastOwner ? "ONUS always keeps at least one owner" : undefined}
                                onClick={() => setRemoving(t)}
                              >
                                Remove
                              </button>
                            </span>
                          </Td>
                        </LinkRow>
                      );
                    })}
                  </tbody>
                </Table>
              )
            }
          </Loadable>
        </Panel>

        <div className="space-y-6">
          <Panel title="Add someone" id="team-add">
            <form onSubmit={add} className="space-y-4">
              <div>
                <label htmlFor={handleId} className="field-label">
                  Their ONUS handle
                </label>
                <input id={handleId} className="input font-mono" placeholder="@handle" autoComplete="off" spellCheck={false} value={handle} onChange={(e) => setHandle(e.target.value)} />
              </div>
              <div>
                <label htmlFor={roleId} className="field-label">
                  Role
                </label>
                <select id={roleId} className="input" value={role} onChange={(e) => setRole(e.target.value as AdminRole)}>
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </select>
                <p className="field-hint">{ROLE_WORDS[role]}</p>
              </div>
              <Button type="submit" loading={set.isPending}>
                Give role
              </Button>
              {error && (
                <p role="alert" className="text-sm text-danger">
                  {error}
                </p>
              )}
              {done && (
                <p role="status" className="text-sm text-success">
                  {done}
                </p>
              )}
            </form>
          </Panel>
          <Panel title="What each role can do" id="team-roles">
            <dl className="space-y-3 text-sm">
              {ROLES.map((r) => (
                <div key={r}>
                  <dt className="font-semibold text-fg">{ROLE_LABEL[r]}</dt>
                  <dd className="mt-0.5 text-fg-muted">{ROLE_WORDS[r]}</dd>
                </div>
              ))}
            </dl>
          </Panel>
        </div>
      </div>
      {removing && (
        <ActionDialog
          open
          onClose={() => setRemoving(null)}
          title={`Remove @${removing.handle}'s role?`}
          description={`They stay an ONUS member but can no longer open the admin console.${removing.role === "owner" ? " Removing an owner also removes them as a radio admin." : ""}`}
          confirmLabel="Remove role"
          danger
          onConfirm={() => set.mutateAsync({ handle: removing.handle ?? "", role: null })}
        />
      )}
    </>
  );
}
