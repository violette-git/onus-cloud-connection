/**
 * Bulk labels: the model version and AI label of many songs at once (admin_song_labels and
 * admin_song_labels_set, migration 20261222130000). These are what the tags on covers and cards show.
 */
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchSongLabels, setSongLabels, type LabelMissing } from "../../lib/features/admin";
import { AI_LEVELS, toolInfo } from "../../lib/tools";
import { MODEL_CHOICES, normalizeModel } from "../../lib/models";
import { MadeTagsView } from "../../components/MadeTags";
import { friendlyError } from "../../lib/errors";
import { useToast } from "../../components/Toast";
import { SearchBox, useOffset } from "./SearchBox";
import { AdminHeader, CapGate, EmptyLine, Loadable, Pager, Panel, PillTabs, RowButton, SongLink, Table, Td, Th, fmt, shortDate, useTab } from "./kit";

const PAGE = 100;
const MISSING = ["either", "ai_level", "model", "any"] as const;
const MISSING_LABEL: Record<LabelMissing, string> = { either: "Missing a label", ai_level: "No AI label", model: "No model", any: "All songs" };
const KEEP = "__keep";
const CLEAR = "__clear";

export default function AdminLabels() {
  return (
    <CapGate cap="songs">
      <LabelsBody />
    </CapGate>
  );
}

function LabelsBody() {
  const [params] = useSearchParams();
  const query = params.get("q") ?? "";
  const missing = useTab<LabelMissing>("missing", MISSING, "either");
  const [offset, setOffset] = useOffset(PAGE);
  const qc = useQueryClient();
  const toast = useToast();
  const key = ["admin", "song-labels", query, missing, offset] as const;
  const q = useQuery({ queryKey: key, queryFn: () => fetchSongLabels({ query, missing, offset, limit: PAGE }), placeholderData: (prev) => prev });
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [level, setLevel] = useState<string>(KEEP);
  const [model, setModel] = useState<string>("");
  const [clearModel, setClearModel] = useState(false);
  const [saving, setSaving] = useState(false);
  const rows = q.data?.rows ?? [];
  const pageIds = useMemo(() => rows.map((r) => r.id), [rows]);
  const allOnPage = pageIds.length > 0 && pageIds.every((id) => picked.has(id));
  const tools = new Set(rows.filter((r) => picked.has(r.id)).map((r) => r.made_with ?? "suno"));
  const tool = tools.size === 1 ? [...tools][0]! : "other";
  const modelValue = clearModel ? "" : model.trim() ? normalizeModel(tool, model) : null;
  const badModel = !clearModel && model.trim() !== "" && !modelValue;
  const levelValue = level === KEEP ? null : level === CLEAR ? "" : level;
  const ready = picked.size > 0 && !badModel && (levelValue !== null || modelValue !== null);

  const toggle = (id: string) =>
    setPicked((old) => {
      const n = new Set(old);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const togglePage = () =>
    setPicked((old) => {
      const n = new Set(old);
      for (const id of pageIds) allOnPage ? n.delete(id) : n.add(id);
      return n;
    });

  const apply = async () => {
    if (!ready) return;
    setSaving(true);
    try {
      const ids = [...picked];
      let labeled = 0;
      let modelSet = 0;
      for (let i = 0; i < ids.length; i += 200) {
        const r = await setSongLabels({ songs: ids.slice(i, i + 200), aiLevel: levelValue, model: modelValue });
        labeled += r.labeled;
        modelSet += r.modelSet;
      }
      const parts = [
        modelValue !== null ? `model on ${fmt(modelSet)}` : null,
        levelValue !== null ? `AI label on ${fmt(labeled)} of your own` : null,
      ].filter(Boolean);
      toast.success(`Saved the ${parts.join(" and the ")}.`);
      setPicked(new Set());
      await Promise.all([qc.invalidateQueries({ queryKey: ["admin"] }), qc.invalidateQueries({ queryKey: ["song-tags"] })]);
    } catch (err) {
      toast.error(friendlyError(err, "ONUS could not save the labels just now. Try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <AdminHeader
        kicker="Admin"
        title="Labels"
        line="Set the model version on many songs at once, and the AI label on your own songs. These show as the tags on every cover and song card. Each artist picks the AI label for their own songs; this page never sets it on someone else's."
      />
      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <SearchBox label="Search songs" placeholder="Title or @handle" />
        <PillTabs param="missing" label="Show" value={missing} options={MISSING.map((m) => ({ value: m, label: MISSING_LABEL[m] }))} />
      </div>

      <section aria-label="Set labels" className="sticky top-0 z-20 mb-4 rounded-card border border-line bg-ink-900/95 p-4 backdrop-blur">
        <div className="flex flex-wrap items-end gap-4">
          <label className="grid gap-1 text-sm">
            <span className="font-medium text-fg">AI label (your own songs)</span>
            <select className="input h-10 py-0" value={level} onChange={(e) => setLevel(e.target.value)}>
              <option value={KEEP}>Leave as it is</option>
              {AI_LEVELS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
              <option value={CLEAR}>Remove the label</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            <span className="font-medium text-fg">Model version</span>
            <input
              className="input h-10 w-40"
              list="label-models"
              value={model}
              disabled={clearModel}
              onChange={(e) => setModel(e.target.value)}
              placeholder="Leave as it is"
              maxLength={40}
              aria-invalid={badModel || undefined}
            />
            <datalist id="label-models">
              {(MODEL_CHOICES[tool as keyof typeof MODEL_CHOICES] ?? MODEL_CHOICES.suno ?? []).map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </label>
          <label className="flex min-h-10 items-center gap-2 text-sm text-fg-soft">
            <input type="checkbox" className="h-4 w-4 accent-[#D7FF3F]" checked={clearModel} onChange={(e) => setClearModel(e.target.checked)} />
            Remove the model
          </label>
          <div className="ml-auto flex items-center gap-3">
            <span className="text-sm text-fg-muted">{fmt(picked.size)} picked</span>
            {picked.size > 0 && (
              <RowButton onClick={() => setPicked(new Set())} disabled={saving}>
                Clear
              </RowButton>
            )}
            <RowButton tone="primary" onClick={() => void apply()} disabled={!ready || saving}>
              {saving ? "Saving" : `Apply to ${fmt(picked.size)}`}
            </RowButton>
          </div>
        </div>
        {badModel ? <p className="mt-2 text-sm text-danger">A model version is up to 40 letters, numbers, spaces and . _ + -</p> : null}
        {modelValue && tools.size > 1 ? <p className="mt-2 text-sm text-warn">The picked songs were made with different tools. Check that this model fits all of them.</p> : null}
      </section>

      <Panel title="Songs" meta={q.data ? `${fmt(q.data.total)} found` : null} bodyClass="p-0">
        <Loadable q={q} rows={8}>
          {(d) =>
            d.rows.length === 0 ? (
              <EmptyLine>{query ? `No songs match "${query}".` : missing === "any" ? "No songs yet." : "Every song here has its labels."}</EmptyLine>
            ) : (
              <>
                <Table label="Songs to label" minWidth={720}>
                  <thead>
                    <tr>
                      <Th className="w-10">
                        <input type="checkbox" className="h-4 w-4 accent-[#D7FF3F]" checked={allOnPage} onChange={togglePage} aria-label="Pick every song on this page" />
                      </Th>
                      <Th>Song</Th>
                      <Th>Made with</Th>
                      <Th>Tags now</Th>
                      <Th right>Added</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.rows.map((s) => (
                      <tr key={s.id} className="border-t border-ink-600">
                        <Td>
                          <input type="checkbox" className="h-4 w-4 accent-[#D7FF3F]" checked={picked.has(s.id)} onChange={() => toggle(s.id)} aria-label={`Pick ${s.title}`} />
                        </Td>
                        <Td>
                          <SongLink id={s.id} title={s.title} />
                          {s.handle && <span className="mt-0.5 block text-xs text-fg-muted">@{s.handle}</span>}
                        </Td>
                        <Td className="text-fg-soft">{toolInfo(s.made_with).label}</Td>
                        <Td>
                          <MadeTagsView song={s} />
                          {!s.model_version && !s.ai_level ? <span className="text-xs text-fg-subtle">None yet</span> : null}
                        </Td>
                        <Td right className="whitespace-nowrap text-fg-muted">
                          {shortDate(s.created_at)}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
                <Pager offset={offset} pageSize={PAGE} total={d.total} onChange={setOffset} />
              </>
            )
          }
        </Loadable>
      </Panel>
    </>
  );
}
