import { useId, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink, Music } from "lucide-react";
import { Avatar } from "../../components/Avatar";
import { InviteButton } from "../../components/testInvite/InviteButton";
import { Button } from "../../components/ui";
import { ROLE_LABEL, adminKeys, fetchUserDetail, fetchUserIdByHandle, isBanned, utcDay, useUserBan, useUserUnban } from "../../lib/features/admin";
import { ActionDialog } from "./ActionDialog";
import { AuditTable } from "./Audit";
import { UserTokens } from "./UserTokens";
import { AnyLink, CapGate, EmptyLine, Kpi, KpiGrid, Loadable, MoreLink, Panel, Pill, Table, Td, Th, UserLink, ago, dateTime, fmt, shortDate, useCan } from "./kit";

const BAN_LENGTHS: Array<{ value: string; label: string }> = [
  { value: "1", label: "1 day" },
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "none", label: "No end date" },
];

export default function AdminUserDetail() {
  return (
    <CapGate cap="users">
      <UserDetailBody />
    </CapGate>
  );
}

function UserDetailBody() {
  const { id: param = "" } = useParams();
  // Links that only know a handle use /admin/users/@handle; look the id up first.
  const byHandle = param.startsWith("@") ? decodeURIComponent(param.slice(1)) : null;
  const idQ = useQuery({ queryKey: adminKeys.userByHandle(byHandle ?? ""), queryFn: () => fetchUserIdByHandle(byHandle!), enabled: Boolean(byHandle) });
  const id = byHandle ? (idQ.data ?? "") : param;
  const q0 = useQuery({ queryKey: adminKeys.user(id), queryFn: () => fetchUserDetail(id), enabled: Boolean(id) });
  // When the handle matched nobody, show "not found" rather than loading forever.
  const q =
    byHandle && idQ.isError
      ? { ...q0, isLoading: false, isError: true, error: idQ.error, refetch: idQ.refetch }
      : byHandle && idQ.isSuccess && !idQ.data
        ? { ...q0, isLoading: false, isError: false, data: null }
        : byHandle && idQ.isPending
          ? { ...q0, isLoading: true }
          : q0;
  const canBan = useCan("ban");
  const canSongs = useCan("songs");
  const canMod = useCan("moderate");
  const canAudit = useCan("audit");
  const canRoles = useCan("roles");
  const canInvite = useCan("emails");
  const ban = useUserBan();
  const unban = useUserUnban();
  const [dialog, setDialog] = useState<"ban" | "unban" | null>(null);
  const [length, setLength] = useState("7");
  const [reason, setReason] = useState("");
  const lenId = useId();
  const reasonId = useId();

  return (
    <>
      <Link to="/admin/users" className="mb-5 inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.08em] text-fg-muted hover:text-fg">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> All users
      </Link>
      <Loadable q={q} rows={6}>
        {(d) => {
          if (!d) return <EmptyLine>That member was not found. They may have deleted their account.</EmptyLine>;
          const p = d.profile;
          const banned = isBanned(p.banned_until);
          const h = encodeURIComponent(`@${p.handle}`);
          return (
            <div className="space-y-6">
              <header className="flex flex-col gap-5 border-b border-ink-600 pb-6 md:flex-row md:items-end md:justify-between">
                <div className="flex min-w-0 items-center gap-4">
                  <Avatar profile={p} size="lg" />
                  <div className="min-w-0">
                    <h1 className="display truncate text-4xl leading-[0.9] sm:text-5xl">{p.display_name || p.handle}</h1>
                    <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-fg-muted">
                      @{p.handle}
                      {p.role && (canRoles ? <AnyLink to="/admin/team"><Pill tone="accent">{ROLE_LABEL[p.role]}</Pill></AnyLink> : <Pill tone="accent">{ROLE_LABEL[p.role]}</Pill>)}
                      {banned && <Pill tone="danger">Banned{p.banned_until && p.banned_until !== "infinity" ? ` until ${shortDate(p.banned_until)}` : ""}</Pill>}
                    </p>
                    <p className="mt-1 text-xs text-fg-subtle">
                      Joined{" "}
                      <AnyLink to={`/admin/users?day=${utcDay(p.created_at) ?? ""}`} className="underline decoration-line underline-offset-4 hover:text-fg" title="Everyone who joined that day">
                        {shortDate(p.created_at)}
                      </AnyLink>{" "}
                      · last active {p.last_active_at ? ago(p.last_active_at) : "never"}
                      {p.email ? ` · ${p.email}` : ""}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link to={`/u/${p.handle}`} className="inline-flex h-9 items-center gap-1.5 rounded border-[1.5px] border-line px-3 text-sm font-semibold text-fg hover:border-fg">
                    Profile <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                  {canSongs && (
                    <Link to={`/admin/songs?q=${h}`} className="inline-flex h-9 items-center gap-1.5 rounded border-[1.5px] border-line px-3 text-sm font-semibold text-fg hover:border-fg">
                      <Music className="h-3.5 w-3.5" aria-hidden /> Their songs
                    </Link>
                  )}
                  {canInvite && <InviteButton userId={p.id} />}
                  {canBan && !p.role && (banned ? (
                    <Button size="sm" variant="secondary" onClick={() => setDialog("unban")}>
                      Lift ban
                    </Button>
                  ) : (
                    <Button size="sm" variant="danger" onClick={() => setDialog("ban")}>
                      Ban member
                    </Button>
                  ))}
                </div>
              </header>

              <KpiGrid className="xl:grid-cols-4">
                <Kpi label="Songs" value={fmt(d.counts.songs)} note="Open their songs" to={canSongs ? `/admin/songs?q=${h}` : `/u/${p.handle}`} />
                <Kpi label="Song files" value={fmt(d.counts.files)} note="Songs with a file" to={canSongs ? `/admin/songs?q=${h}&filter=has_file` : `/u/${p.handle}`} />
                <Kpi label="Comments" value={fmt(d.counts.comments)} note="On their profile" to={`/u/${p.handle}`} />
                <Kpi label="Posts" value={fmt(d.counts.posts)} note="On their profile" to={`/u/${p.handle}`} />
                <Kpi label="Likes given" value={fmt(d.counts.likes_given)} tone="fg" note="On their profile" to={`/u/${p.handle}`} />
                <Kpi label="Following" value={fmt(d.counts.follows)} tone="fg" note="Who they follow" to={`/u/${p.handle}/following`} />
                <Kpi label="Followers" value={fmt(d.counts.followers)} tone="fg" note="Who follows them" to={`/u/${p.handle}/followers`} />
                <Kpi
                  label="Reports against"
                  value={fmt(p.reports_against)}
                  tone={p.reports_against ? "warn" : "fg"}
                  note={canMod ? "In the moderation queue" : undefined}
                  to={canMod ? `/admin/moderation?status=all&author=${encodeURIComponent(p.handle)}` : undefined}
                />
              </KpiGrid>
              <p className="text-xs text-fg-subtle">Counts only. ONUS keeps no record of what a member listened to.</p>

              <UserTokens userId={p.id} handle={p.handle} />

              <Panel title="Bans" meta={`${d.bans.length}`} id="ud-bans" bodyClass="p-0">
                {d.bans.length === 0 ? (
                  <EmptyLine>Never banned.</EmptyLine>
                ) : (
                  <Table label="Bans" minWidth={560}>
                    <thead>
                      <tr>
                        <Th>Reason</Th>
                        <Th>Banned</Th>
                        <Th>Until</Th>
                        <Th>Status</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.bans.map((b, i) => (
                        <tr key={b.id ?? i}>
                          <Td className="text-fg-soft">{b.reason || "No reason given"}</Td>
                          <Td l="Banned" className="whitespace-nowrap text-fg-muted">
                            {dateTime(b.banned_at)}
                            {b.banned_by_handle ? (
                              <>
                                {" by "}
                                <UserLink handle={b.banned_by_handle} />
                              </>
                            ) : null}
                          </Td>
                          <Td l="Until" className="whitespace-nowrap text-fg-muted">{b.until ? shortDate(b.until) : "No end"}</Td>
                          <Td l="Status">{b.lifted_at ? <Pill tone="muted">Lifted {shortDate(b.lifted_at)}</Pill> : isBanned(b.until ?? "infinity") ? <Pill tone="danger">In force</Pill> : <Pill tone="muted">Ended</Pill>}</Td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
              </Panel>

              <Panel title="Admin actions on this member" meta={canAudit ? <MoreLink to={`/admin/audit?target=${p.id}`}>Full audit log</MoreLink> : "Last 20"} id="ud-audit" bodyClass="p-0">
                {d.audit.length === 0 ? <EmptyLine>No admin has acted on this member.</EmptyLine> : <AuditTable rows={d.audit} />}
              </Panel>

              <ActionDialog
                open={dialog === "ban"}
                onClose={() => setDialog(null)}
                title={`Ban @${p.handle}?`}
                description="They are signed out and cannot sign in until the ban ends. Their songs stay up; hide them on the Moderation page if needed."
                confirmLabel="Ban member"
                danger
                typeToConfirm={p.handle}
                onConfirm={() => ban.mutateAsync({ user: p.id, days: length === "none" ? null : Number(length), reason: reason.trim() || null })}
              >
                <div>
                  <label htmlFor={lenId} className="field-label">
                    How long
                  </label>
                  <select id={lenId} className="input" value={length} onChange={(e) => setLength(e.target.value)}>
                    {BAN_LENGTHS.map((b) => (
                      <option key={b.value} value={b.value}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor={reasonId} className="field-label">
                    Reason (saved in the audit log)
                  </label>
                  <input id={reasonId} className="input" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
                </div>
              </ActionDialog>
              <ActionDialog
                open={dialog === "unban"}
                onClose={() => setDialog(null)}
                title={`Lift the ban on @${p.handle}?`}
                description="They can sign in again right away."
                confirmLabel="Lift ban"
                onConfirm={() => unban.mutateAsync(p.id)}
              />
            </div>
          );
        }}
      </Loadable>
    </>
  );
}
