/**
 * /admin/songs/:id: one song for admins. Facts, file, radio review (provenance), reports and plays, with
 * hide or unhide (moderators) and approve, reject or reset for the radio (curators). Reads
 * admin_song_detail; until that function is in the database, it shows what the songs list and the
 * provenance queue know and says so.
 */
import { useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, ExternalLink } from "lucide-react";
import { adminKeys, fetchSongCover, fetchSongDetail, useCoverRemove, useModResolve, useProvenanceSet, utcDay, type AdminSongRow, type ProvenanceDecision } from "../../lib/features/admin";
import { aiLevelInfo, planLabel, toolInfo } from "../../lib/tools";
import { ActionDialog } from "./ActionDialog";
import { AuditTable } from "./Audit";
import { Bars, shortDay } from "./charts";
import { AnyLink, CapGate, EmptyLine, Kpi, KpiGrid, Loadable, MoreLink, Panel, Pill, RowButton, UserLink, ago, dateTime, fmt, shortDate, useCan } from "./kit";

const STATUS_WORD: Record<string, string> = { verified: "Verified", no_record: "No record", unclear: "Unclear", error: "Check failed" };
const DECISION: Record<ProvenanceDecision, { title: string; body: string; confirm: string; danger: boolean }> = {
  approve: { title: "Clear this song for the radio?", body: "Marks the song as checked by an ONUS admin. If nothing else blocks it, it can play on ONUS Radio.", confirm: "Approve", danger: false },
  reject: { title: "Keep this song off the radio?", body: "Marks the song as having no record and takes its file off the radio. The song page stays up.", confirm: "Reject", danger: true },
  reset: { title: "Reset the check?", body: "Clears the provenance result so the song is checked again from the start.", confirm: "Reset", danger: false },
};

export default function AdminSongDetail() {
  return (
    <CapGate cap="songs">
      <SongDetailBody />
    </CapGate>
  );
}

function SongDetailBody() {
  const { id = "" } = useParams();
  const location = useLocation();
  const hint = (location.state as { song?: AdminSongRow } | null)?.song ?? null;
  const q = useQuery({ queryKey: adminKeys.song(id), queryFn: () => fetchSongDetail(id, hint), enabled: Boolean(id) });
  const canMod = useCan("moderate");
  const canProv = useCan("provenance");
  const canAn = useCan("analytics");
  const canAudit = useCan("audit");
  const canUsers = useCan("users");
  const resolve = useModResolve();
  const prov = useProvenanceSet();
  const [hideDialog, setHideDialog] = useState<"hide" | "unhide" | null>(null);
  const [decision, setDecision] = useState<ProvenanceDecision | null>(null);

  return (
    <>
      <Link to="/admin/songs" className="mb-5 inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.08em] text-fg-muted hover:text-fg">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> All songs
      </Link>
      <Loadable q={q} rows={6}>
        {(d) => {
          if (!d)
            return (
              <div className="space-y-3">
                <EmptyLine>That song was not found. It may have been deleted.</EmptyLine>
                <p className="text-center">
                  <MoreLink to={`/songs/${id}`}>Try its page on ONUS</MoreLink>
                </p>
              </div>
            );
          const s = d.song;
          const tool = s.made_with ? toolInfo(s.made_with) : null;
          const plan = s.made_with && s.made_plan ? planLabel(s.made_with, s.made_plan) : null;
          const level = s.ai_level ? aiLevelInfo(s.ai_level) : null;
          const hidden = Boolean(s.hidden_at);
          const onRadio = s.on_radio_now ?? (s.radio_ok && s.has_file && s.file_status === "active" && !hidden);
          const toolUrl = s.suno_url || s.source_url;
          const handleQ = s.handle ? encodeURIComponent(`@${s.handle}`) : null;
          return (
            <div className="space-y-6">
              <header className="flex flex-col gap-5 border-b border-ink-600 pb-6 md:flex-row md:items-end md:justify-between">
                <div className="min-w-0">
                  <p className="eyebrow mb-2">Song</p>
                  <h1 className="display break-words text-4xl leading-[0.9] sm:text-5xl">{s.title}</h1>
                  <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-fg-muted">
                    {s.handle && (canUsers ? <UserLink id={s.owner_id || null} handle={s.handle} className="text-fg-soft" /> : <Link to={`/u/${s.handle}`}>@{s.handle}</Link>)}
                    {hidden && (
                      <AnyLink to="/admin/songs?filter=hidden">
                        <Pill tone="warn">Hidden</Pill>
                      </AnyLink>
                    )}
                    <AnyLink to={onRadio ? "/admin/songs?filter=on_radio" : "#sd-radio"}>{onRadio ? <Pill tone="success">On the radio</Pill> : <Pill tone="muted">Not on the radio</Pill>}</AnyLink>
                    {tool && <Pill tone="muted">{tool.label}</Pill>}
                    {plan && <Pill tone="muted">{plan}</Pill>}
                    {level && <Pill tone="muted">{level.label}</Pill>}
                  </p>
                  <p className="mt-1 text-xs text-fg-subtle">
                    Added{" "}
                    <AnyLink to={`/admin/songs?day=${utcDay(s.created_at) ?? ""}`} className="underline decoration-line underline-offset-4 hover:text-fg" title="Songs added that day">
                      {shortDate(s.created_at)}
                    </AnyLink>
                    {s.model_version ? ` · model ${s.model_version}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link to={`/songs/${s.id}`} className="inline-flex h-9 items-center gap-1.5 rounded border-[1.5px] border-line px-3 text-sm font-semibold text-fg hover:border-fg">
                    Open on ONUS <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                  {toolUrl && /^https:\/\//.test(toolUrl) && (
                    <a href={toolUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded border-[1.5px] border-line px-3 text-sm font-semibold text-fg hover:border-fg">
                      Open on {s.suno_url ? "Suno" : tool?.label ?? "its tool"} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                    </a>
                  )}
                  {canMod &&
                    (hidden ? (
                      <RowButton onClick={() => setHideDialog("unhide")}>Unhide</RowButton>
                    ) : (
                      <RowButton tone="danger" onClick={() => setHideDialog("hide")}>
                        Hide
                      </RowButton>
                    ))}
                </div>
              </header>

              {d.source === "partial" && (
                <p role="note" className="border-l-2 border-warn pl-3 text-sm text-fg-soft">
                  Some details (reports, plays per day, comments, the file's car version, this song's audit rows) show up once the song detail database update (admin_song_detail) is in. What is here comes from the songs list and the radio review queue.
                </p>
              )}

              <KpiGrid>
                <Kpi label="Plays, 30 d" value={fmt(s.plays_30d)} note={canAn ? "Top songs in Analytics" : "Song plays"} to={canAn ? "/admin/analytics#an-top-songs" : "#sd-plays"} />
                <Kpi label="Likes" value={fmt(s.likes)} note="On the song page" to={`/songs/${s.id}`} />
                <Kpi label="Comments" value={s.comments == null ? "?" : fmt(s.comments)} note="On the song page" tone="fg" to={`/songs/${s.id}`} />
                <Kpi
                  label="Open reports"
                  value={d.reports ? fmt(d.reports.open) : "?"}
                  note={d.reports ? `${fmt(d.reports.total)} reports in all` : "Count needs the update"}
                  tone={d.reports?.open ? "warn" : "fg"}
                  to={canMod ? "/admin/moderation" : "#sd-mod"}
                />
              </KpiGrid>

              {d.plays_daily.length > 0 && (
                <Panel title="Plays per day" meta="Last 14 days" id="sd-plays">
                  <Bars
                    title="Plays of this song per day"
                    tone="tangerine"
                    height={90}
                    data={d.plays_daily.map((p) => ({ label: shortDay(p.day), value: p.plays }))}
                    hrefFor={canAn ? (i) => `/admin/analytics?day=${d.plays_daily[i]!.day}#an-day` : undefined}
                    linkHint={canAn ? "Click a day for everything that happened on ONUS that day." : undefined}
                  />
                </Panel>
              )}

              <div className="grid gap-6 lg:grid-cols-2">
                <Panel title="Song file" id="sd-file" meta={<MoreLink to={s.has_file ? "/admin/songs?filter=has_file" : "/admin/songs?filter=no_file"}>{s.has_file ? "All songs with a file" : "Songs without a file"}</MoreLink>}>
                  {!d.file ? (
                    <EmptyLine>No song file. It can play on its page but not on the radio or in the app.</EmptyLine>
                  ) : (
                    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
                      <dt className="text-fg-muted">Status</dt>
                      <dd>
                        <Pill tone={d.file.status === "active" ? "success" : "warn"}>{d.file.status}</Pill>
                      </dd>
                      <dt className="text-fg-muted">Offered for the radio</dt>
                      <dd className="text-fg-soft">{d.file.on_radio == null ? "Unknown" : d.file.on_radio ? "Yes" : "No, turned off"}</dd>
                      <dt className="text-fg-muted">Rights confirmed</dt>
                      <dd className="text-fg-soft">{d.file.rights_confirmed_at ? dateTime(d.file.rights_confirmed_at) : "Not confirmed"}</dd>
                      <dt className="text-fg-muted">Streaming permission</dt>
                      <dd className="text-fg-soft">{d.file.stream_license_at ? dateTime(d.file.stream_license_at) : "Not given yet"}</dd>
                      <dt className="text-fg-muted">Car version</dt>
                      <dd className="text-fg-soft">
                        {d.file.has_car == null ? "Unknown" : d.file.has_car ? "Ready" : "Missing (cars stream the full file)"}
                        {d.file.has_car === false && (
                          <MoreLink to="/admin/health" className="ml-2">
                            Health
                          </MoreLink>
                        )}
                      </dd>
                      {d.file.duration_ms != null && (
                        <>
                          <dt className="text-fg-muted">Length</dt>
                          <dd className="text-fg-soft">{Math.floor(d.file.duration_ms / 60000)}:{String(Math.round((d.file.duration_ms % 60000) / 1000)).padStart(2, "0")}</dd>
                        </>
                      )}
                      {d.file.created_at && (
                        <>
                          <dt className="text-fg-muted">Uploaded</dt>
                          <dd className="text-fg-soft">{ago(d.file.created_at)}</dd>
                        </>
                      )}
                    </dl>
                  )}
                </Panel>

                {canMod && <CoverPanel song={s.id} title={s.title} />}
                <Panel title="Radio review" id="sd-radio" meta={canProv ? <MoreLink to="/admin/provenance">Review queue</MoreLink> : null}>
                  <div className="space-y-3">
                    <p className="flex flex-wrap items-center gap-2 text-sm">
                      <Pill tone={s.provenance_status === "verified" ? "success" : s.provenance_status === "no_record" || s.provenance_status === "error" ? "danger" : "warn"}>
                        {s.provenance_status ? (STATUS_WORD[s.provenance_status] ?? s.provenance_status) : "Not checked"}
                      </Pill>
                      <span className="text-fg-muted">
                        {s.provenance_source ? `Checked by ${s.provenance_source === "admin_review" ? "an ONUS admin" : s.provenance_source}` : "Nobody has checked it yet"}
                        {s.provenance_checked_at ? `, ${ago(s.provenance_checked_at)}` : ""}
                      </span>
                    </p>
                    {d.blockers.length > 0 ? (
                      <div>
                        <p className="label">What keeps it off the radio</p>
                        <ul className="mt-1.5 space-y-1">
                          {d.blockers.map((b) => (
                            <li key={b} className="flex items-start gap-2 text-sm text-fg">
                              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" aria-hidden />
                              {b}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <p className="text-sm text-fg-muted">{onRadio ? "Nothing blocks it. It can play on ONUS Radio." : s.has_file ? "Nothing listed as blocking it." : "It needs a song file first."}</p>
                    )}
                    {canProv && s.has_file && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <RowButton tone="primary" onClick={() => setDecision("approve")}>
                          Approve for radio
                        </RowButton>
                        <RowButton tone="danger" onClick={() => setDecision("reject")}>
                          Reject
                        </RowButton>
                        <RowButton onClick={() => setDecision("reset")}>Reset check</RowButton>
                      </div>
                    )}
                  </div>
                </Panel>
              </div>

              <Panel title="Reports" id="sd-mod" meta={canMod ? <MoreLink to={`/admin/moderation?status=all${s.handle ? `&author=${encodeURIComponent(s.handle)}` : ""}`}>Reports on this artist</MoreLink> : null}>
                {d.reports == null ? (
                  <p className="text-sm text-fg-muted">Report counts show up once the song detail database update is in.{canMod ? " The moderation queue has every open report." : ""}</p>
                ) : d.reports.total === 0 ? (
                  <EmptyLine>Nobody has reported this song.</EmptyLine>
                ) : (
                  <div className="space-y-2">
                    <p className="text-sm text-fg-soft">
                      {fmt(d.reports.total)} reports, {fmt(d.reports.open)} still open.
                      {hidden && s.hidden_reason ? ` Hidden because: ${s.hidden_reason}` : ""}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {d.reports.reasons.map((r) => (
                        <span key={r} className="rounded-sm bg-ink-800 px-2 py-0.5 text-xs text-fg-soft">
                          {r}
                        </span>
                      ))}
                    </div>
                    {canMod && d.reports.open > 0 && <MoreLink to="/admin/moderation">Review in the queue</MoreLink>}
                  </div>
                )}
              </Panel>

              <Panel title="Admin actions on this song" meta={canAudit ? <MoreLink to={`/admin/audit?target=${s.id}`}>Full audit log</MoreLink> : "Last 20"} id="sd-audit" bodyClass="p-0">
                {d.audit.length === 0 ? <EmptyLine>{d.source === "partial" ? "Shows up once the song detail database update is in." : "No admin has acted on this song."}</EmptyLine> : <AuditTable rows={d.audit} />}
              </Panel>

              {handleQ && (
                <p className="text-sm">
                  <MoreLink to={`/admin/songs?q=${handleQ}`}>More songs by @{s.handle}</MoreLink>
                </p>
              )}

              {hideDialog && (
                <ActionDialog
                  open
                  onClose={() => setHideDialog(null)}
                  title={hideDialog === "hide" ? "Hide this song from ONUS?" : "Show this song again?"}
                  description={
                    <>
                      <span className="block text-fg-soft">{s.title}</span>
                      <span className="mt-2 block">
                        {hideDialog === "hide" ? "Only the artist and admins will see it, and it leaves the radio schedule now. You can unhide it later." : "Everyone will be able to see it again."}
                      </span>
                    </>
                  }
                  confirmLabel={hideDialog === "hide" ? "Hide it" : "Unhide"}
                  danger={hideDialog === "hide"}
                  note
                  onConfirm={(note) => resolve.mutateAsync({ kind: "song", target: s.id, action: hideDialog, note })}
                />
              )}
              {decision && (
                <ActionDialog
                  open
                  onClose={() => setDecision(null)}
                  title={DECISION[decision].title}
                  description={
                    <>
                      <span className="block text-fg-soft">{s.title}</span>
                      <span className="mt-2 block">{DECISION[decision].body}</span>
                    </>
                  }
                  confirmLabel={DECISION[decision].confirm}
                  danger={DECISION[decision].danger}
                  note
                  noteLabel="Why (saved in the audit log)"
                  onConfirm={(note) => prov.mutateAsync({ song: s.id, decision, note })}
                />
              )}
            </div>
          );
        }}
      </Loadable>
    </>
  );
}

/** The song's cover, with a way for a moderator to take it off. Nothing when the song shows its drawn plate. */
function CoverPanel({ song, title }: { song: string; title: string }) {
  const q = useQuery({ queryKey: [...adminKeys.song(song), "cover"], queryFn: () => fetchSongCover(song) });
  const remove = useCoverRemove();
  const [asked, setAsked] = useState(false);
  if (!q.data) return null;
  return (
    <Panel title="Cover" id="sd-cover">
      <div className="flex flex-wrap items-end gap-4">
        <img src={q.data} alt={`Cover of ${title}`} className="h-28 w-28 rounded object-cover" referrerPolicy="no-referrer" />
        <RowButton tone="danger" onClick={() => setAsked(true)}>
          Remove cover
        </RowButton>
      </div>
      {asked && (
        <ActionDialog
          open
          onClose={() => setAsked(false)}
          title="Remove this cover?"
          description="It comes off the song everywhere, and an uploaded picture's file is deleted. The song shows its drawn cover again."
          confirmLabel="Remove it"
          danger
          note
          onConfirm={(note) => remove.mutateAsync({ song, note })}
        />
      )}
    </Panel>
  );
}
