import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { adminKeys, fetchProvenanceQueue, useProvenanceSet, type ProvenanceDecision, type ProvenanceItem } from "../../lib/features/admin";
import { aiLevelInfo, planLabel, toolInfo } from "../../lib/tools";
import { ActionDialog } from "./ActionDialog";
import { ActiveFilter, AdminHeader, AnyLink, CapGate, EmptyLine, Kpi, KpiGrid, Loadable, MoreLink, Panel, Pill, RowButton, SongLink, UserLink, ago, shortDate, useCan } from "./kit";

/** ?show= narrows the queue to songs missing one thing (the KPI tiles link here). */
const SHOWS = {
  rights: { label: "Rights not confirmed", test: (i: ProvenanceItem) => !i.rights_confirmed_at },
  license: { label: "No streaming permission", test: (i: ProvenanceItem) => !i.stream_license_at },
} as const;
type Show = keyof typeof SHOWS;

const STATUS_WORD: Record<string, string> = { verified: "Verified", no_record: "No record", unclear: "Unclear", error: "Check failed" };

const DECISION: Record<ProvenanceDecision, { title: string; body: string; confirm: string; danger: boolean }> = {
  approve: { title: "Clear this song for the radio?", body: "Marks the song as checked by an ONUS admin. If nothing else blocks it, it can play on ONUS Radio.", confirm: "Approve", danger: false },
  reject: { title: "Keep this song off the radio?", body: "Marks the song as having no record and takes its file off the radio. The song page stays up.", confirm: "Reject", danger: true },
  reset: { title: "Reset the check?", body: "Clears the provenance result so the song is checked again from the start.", confirm: "Reset", danger: false },
};

export default function AdminProvenance() {
  return (
    <CapGate cap="provenance">
      <ProvenanceBody />
    </CapGate>
  );
}

function ProvenanceBody() {
  const q = useQuery({ queryKey: adminKeys.provenance, queryFn: fetchProvenanceQueue });
  const set = useProvenanceSet();
  const [pending, setPending] = useState<{ item: ProvenanceItem; decision: ProvenanceDecision } | null>(null);
  const words = pending ? DECISION[pending.decision] : null;
  const [params] = useSearchParams();
  const showRaw = params.get("show");
  const show: Show | null = showRaw === "rights" || showRaw === "license" ? showRaw : null;
  return (
    <>
      <AdminHeader
        kicker="Admin"
        title="Provenance"
        line="Provenance means where a song came from and whether ONUS may play it. These songs have a file but are not cleared for the radio yet."
      />
      <Loadable q={q} rows={4}>
        {(items) => {
          const noRights = items.filter((i) => !i.rights_confirmed_at).length;
          const noLicense = items.filter((i) => !i.stream_license_at).length;
          const shown = show ? items.filter(SHOWS[show].test) : items;
          return (
            <div className="space-y-6">
              <KpiGrid className="xl:grid-cols-3">
                <Kpi label="Waiting" value={items.length} note="Songs with a file, not cleared for radio" tone={items.length ? "warn" : "fg"} to="/admin/provenance#prov-list" />
                <Kpi label="Rights not confirmed" value={noRights} note="The artist has not confirmed rights" tone="fg" to="/admin/provenance?show=rights#prov-list" />
                <Kpi label="No streaming permission" value={noLicense} note="The artist has not allowed streaming" tone="fg" to="/admin/provenance?show=license#prov-list" />
              </KpiGrid>
              {show && <ActiveFilter label={SHOWS[show].label} clear={["show"]} />}
              {shown.length === 0 && show ? (
                <Panel title="Queue" id="prov-list">
                  <EmptyLine>No waiting songs are missing that.</EmptyLine>
                </Panel>
              ) : items.length === 0 ? (
                <Panel title="Queue" id="prov-empty">
                  <EmptyLine>All clear. Every song with a file is cleared for the radio.</EmptyLine>
                </Panel>
              ) : (
                <ul className="space-y-3" aria-label="Songs waiting for review" id="prov-list">
                  {shown.map((item) => (
                    <ProvRow key={item.song_id} item={item} onDecide={(decision) => setPending({ item, decision })} />
                  ))}
                </ul>
              )}
            </div>
          );
        }}
      </Loadable>
      {pending && words && (
        <ActionDialog
          open
          onClose={() => setPending(null)}
          title={words.title}
          description={
            <>
              <span className="block text-fg-soft">{pending.item.title}</span>
              <span className="mt-2 block">{words.body}</span>
            </>
          }
          confirmLabel={words.confirm}
          danger={words.danger}
          note
          noteLabel="Why (saved in the audit log)"
          onConfirm={(note) => set.mutateAsync({ song: pending.item.song_id, decision: pending.decision, note })}
        />
      )}
    </>
  );
}

function ProvRow({ item, onDecide }: { item: ProvenanceItem; onDecide: (d: ProvenanceDecision) => void }) {
  const canSongs = useCan("songs");
  const canUsers = useCan("users");
  const tool = item.made_with ? toolInfo(item.made_with) : null;
  const plan = item.made_with && item.made_plan ? planLabel(item.made_with, item.made_plan) : null;
  const level = item.ai_level ? aiLevelInfo(item.ai_level) : null;
  const statusWord = item.provenance_status ? STATUS_WORD[item.provenance_status] ?? item.provenance_status : "Not checked";
  return (
    <li className="card overflow-hidden">
      <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {canSongs ? (
              <SongLink id={item.song_id} title={item.title} className="text-lg font-semibold" />
            ) : (
              <AnyLink to={`/songs/${item.song_id}`} className="text-lg font-semibold text-fg hover:text-accent-text">
                {item.title}
              </AnyLink>
            )}
            {item.handle && (canUsers ? <UserLink handle={item.handle} className="text-sm text-fg-muted" /> : <span className="text-sm text-fg-muted">@{item.handle}</span>)}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Pill tone={item.provenance_status === "verified" ? "success" : item.provenance_status === "no_record" || item.provenance_status === "error" ? "danger" : "warn"}>{statusWord}</Pill>
            {tool && <Pill tone="muted">{tool.label}</Pill>}
            {plan && <Pill tone="muted">{plan}</Pill>}
            {item.model_version && <Pill tone="muted">{item.model_version}</Pill>}
            {level && <Pill tone="muted">{level.label}</Pill>}
          </div>
          {item.blockers.length > 0 && (
            <div className="mt-3">
              <p className="label">What keeps it off the radio</p>
              <ul className="mt-1.5 space-y-1">
                {item.blockers.map((b) => (
                  <li key={b} className="flex items-start gap-2 text-sm text-fg">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" aria-hidden />
                    {b}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-fg-muted sm:grid-cols-4">
            <div>
              <dt className="inline">Added </dt>
              <dd className="inline text-fg-soft">{shortDate(item.created_at)}</dd>
            </div>
            <div>
              <dt className="inline">Rights </dt>
              <dd className="inline text-fg-soft">
                {item.rights_confirmed_at ? (
                  ago(item.rights_confirmed_at)
                ) : (
                  <AnyLink to="/admin/provenance?show=rights" className="underline decoration-line underline-offset-4 hover:text-fg">
                    not confirmed
                  </AnyLink>
                )}
              </dd>
            </div>
            <div>
              <dt className="inline">Streaming </dt>
              <dd className="inline text-fg-soft">
                {item.stream_license_at ? (
                  "allowed"
                ) : (
                  <AnyLink to="/admin/provenance?show=license" className="underline decoration-line underline-offset-4 hover:text-fg">
                    not allowed yet
                  </AnyLink>
                )}
              </dd>
            </div>
            <div>
              <dt className="inline">Checked by </dt>
              <dd className="inline text-fg-soft">{item.provenance_source ?? "nobody yet"}</dd>
            </div>
          </dl>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 lg:w-40 lg:flex-col lg:items-stretch">
          <RowButton tone="primary" onClick={() => onDecide("approve")}>
            Approve
          </RowButton>
          <RowButton tone="danger" onClick={() => onDecide("reject")}>
            Reject
          </RowButton>
          <RowButton onClick={() => onDecide("reset")}>Reset check</RowButton>
          {canSongs && (
            <MoreLink to={`/admin/songs/${item.song_id}`} className="justify-center pt-1">
              Song details
            </MoreLink>
          )}
        </div>
      </div>
    </li>
  );
}
