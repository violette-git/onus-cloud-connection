/**
 * Bulk labels: genres, style, model version and AI label of many songs at once (admin_song_labels and
 * admin_song_genres_set, migration 20261224010000; admin_song_labels_set, migration 20261222130000).
 * Genres steer what each radio channel plays. The model and AI label are the tags on covers and cards.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ExternalLink } from "lucide-react";
import { fetchSongLabels, setSongGenres, setSongLabels, type AdminLabelRow, type LabelMissing } from "../../lib/features/admin";
import { genresSavedText, undoGroups, type GenreMode, type PreviousGenres } from "../../lib/features/adminLogic";
import { STYLE_MAX } from "../../lib/features/lyrics";
import { GENRE_PRESETS, LIMITS } from "../../lib/constants";
import { AI_LEVELS, toolInfo } from "../../lib/tools";
import { MODEL_CHOICES, normalizeModel } from "../../lib/models";
import { ChipInput } from "../../components/ChipInput";
import { TextArea } from "../../components/Field";
import { MadeTagsView } from "../../components/MadeTags";
import { Button, cx } from "../../components/ui";
import { friendlyError } from "../../lib/errors";
import { useToast } from "../../components/Toast";
import { SearchBox, useOffset } from "./SearchBox";
import { AdminHeader, CapGate, EmptyLine, Loadable, Pager, Panel, PillTabs, Table, Td, Th, fmt, shortDate, useTab } from "./kit";

const PAGE = 100;
const MISSING = ["either", "genres", "ai_level", "model", "any"] as const;
const MISSING_LABEL: Record<LabelMissing, string> = { either: "Missing a label", genres: "No genres", ai_level: "No AI label", model: "No model", any: "All songs" };
const KEEP = "__keep";
const CLEAR = "__clear";
const MODES: Array<{ id: GenreMode; label: string }> = [
  { id: "add", label: "Add" },
  { id: "replace", label: "Replace" },
  { id: "remove", label: "Remove" },
];
// The scroll margin keeps a focused row clear of the sticky "Set labels" bar.
const CHECK = "h-5 w-5 scroll-mt-32 accent-[#D7FF3F]";
/** A 44px press area around a table checkbox. */
const CHECK_AREA = "-m-3 flex w-fit cursor-pointer p-3";

export default function AdminLabels() {
  return (
    <CapGate cap="songs">
      <LabelsBody />
    </CapGate>
  );
}

function LabelsBody() {
  const [params, setParams] = useSearchParams();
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
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<GenreMode>("add");
  const [genres, setGenres] = useState<string[]>([]);
  const [genreDraft, setGenreDraft] = useState("");
  const [clearGenres, setClearGenres] = useState(false);
  const [style, setStyle] = useState("");
  const [clearStyle, setClearStyle] = useState(false);
  const [saving, setSaving] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const applyRef = useRef<HTMLButtonElement>(null);
  const rows = q.data?.rows ?? [];
  const pageIds = useMemo(() => rows.map((r) => r.id), [rows]);
  const allOnPage = pageIds.length > 0 && pageIds.every((id) => picked.has(id));
  const tools = new Set(rows.filter((r) => picked.has(r.id)).map((r) => r.made_with ?? "suno"));
  const tool = tools.size === 1 ? [...tools][0]! : "other";
  const modelValue = clearModel ? "" : model.trim() ? normalizeModel(tool, model) : null;
  const badModel = !clearModel && model.trim() !== "" && !modelValue;
  const levelValue = level === KEEP ? null : level === CLEAR ? "" : level;
  const everyGenre = mode === "remove" && clearGenres;
  const setsGenres = everyGenre || genres.length > 0;
  const styleValue = clearStyle ? "" : style.trim() || null;
  const setsStyle = styleValue !== null;
  const setsLabels = levelValue !== null || modelValue !== null;
  const setsAny = setsGenres || setsStyle || setsLabels;
  // A genre typed but not added yet would be left out of the save without a word.
  const typing = !everyGenre && genreDraft.trim() !== "";
  const ready = picked.size > 0 && !badModel && !typing && setsAny;

  // A page can empty out after a save (the songs no longer match the filter): go back to the first one.
  const pastEnd = !!q.data && !q.isPlaceholderData && q.data.rows.length === 0 && q.data.total > 0 && offset > 0;
  useEffect(() => {
    if (pastEnd) setOffset(0);
  }, [pastEnd, setOffset]);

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

  // When the focused button goes away (Clear, Apply, Undo), focus goes here, not to the top of the page.
  const keepFocus = (to: { current: HTMLButtonElement | null } = toggleRef) =>
    window.setTimeout(() => {
      const now = document.activeElement;
      if (!now || now === document.body || !now.getClientRects().length) to.current?.focus({ preventScroll: true });
    }, 60);

  const refresh = () =>
    Promise.all([["admin"], ["song-tags"], ["song"], ["explore"]].map((queryKey) => qc.invalidateQueries({ queryKey })));

  const undo = async (previous: PreviousGenres[]) => {
    keepFocus();
    try {
      for (const g of undoGroups(previous)) {
        await setSongGenres({ songs: g.songs, mode: "replace", genres: g.genres, clearAll: g.genres.length === 0, style: g.style });
      }
      toast.success(`Put back ${songCount(previous.length)}.`);
    } catch (err) {
      toast.error(friendlyError(err, "ONUS could not undo that just now. Try again."));
    } finally {
      await refresh();
    }
  };

  const apply = async () => {
    if (!ready) return;
    setSaving(true);
    let saved = false;
    const ids = [...picked];
    const previous: PreviousGenres[] = [];
    const undoAction = () => (previous.length ? { label: setsLabels ? `Undo ${setsGenres ? "genres" : "style"}` : "Undo", onClick: () => void undo(previous) } : undefined);
    try {
      let labeled = 0;
      let modelSet = 0;
      let capped = 0;
      for (let i = 0; i < ids.length; i += 200) {
        const songs = ids.slice(i, i + 200);
        if (setsLabels) {
          const r = await setSongLabels({ songs, aiLevel: levelValue, model: modelValue });
          labeled += r.labeled;
          modelSet += r.modelSet;
        }
        if (setsGenres || setsStyle) {
          const r = await setSongGenres({ songs, mode, genres, clearAll: everyGenre, style: styleValue });
          capped += r.capped;
          previous.push(...r.previous);
        }
      }
      const parts = [
        modelValue !== null ? `model on ${fmt(modelSet)}` : null,
        levelValue !== null ? `AI label on ${fmt(labeled)} of your own` : null,
      ].filter(Boolean);
      const lines = [
        setsGenres || setsStyle ? genresSavedText(previous.length, capped, setsGenres ? (setsStyle ? "genres and style" : "genres") : "style", LIMITS.songGenres) : null,
        parts.length ? `Saved the ${parts.join(" and the ")}.` : null,
      ].filter(Boolean);
      toast.success(lines.join(" "), undoAction());
      // Everything goes back to "leave as it is": the fields fold away, so a kept choice would be out of sight.
      setPicked(new Set());
      setMode("add");
      setLevel(KEEP);
      setModel("");
      setClearModel(false);
      setGenres([]);
      setClearGenres(false);
      setStyle("");
      setClearStyle(false);
      setOpen(false);
      saved = true;
    } catch (err) {
      // Part of a big batch may be saved already, so Undo stays on offer.
      toast.show(friendlyError(err, "ONUS could not save that just now. Try again."), "error", undoAction());
    } finally {
      await refresh();
      setSaving(false);
      keepFocus(saved ? toggleRef : applyRef);
    }
  };

  const showFilter = (value: string) => {
    const next = new URLSearchParams(params);
    next.set("missing", value);
    next.delete("page");
    setParams(next, { replace: true });
  };

  return (
    <>
      <AdminHeader kicker="Admin" title="Labels" line="Pick songs, then set their genres, style and model version together, and the AI label on your own songs. Tap a title to listen." />
      <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <SearchBox label="Search songs" placeholder="Title or @handle" />
        <label className="flex items-center gap-3 text-sm lg:hidden">
          <span className="shrink-0 font-medium text-fg">Show</span>
          <select className="input h-11 py-0" value={missing} onChange={(e) => showFilter(e.target.value)}>
            {MISSING.map((m) => (
              <option key={m} value={m}>
                {MISSING_LABEL[m]}
              </option>
            ))}
          </select>
        </label>
        <div className="hidden lg:block">
          <PillTabs param="missing" label="Show" value={missing} options={MISSING.map((m) => ({ value: m, label: MISSING_LABEL[m] }))} />
        </div>
      </div>

      {/* Under the top bar on phones (phone.css sets its height), at the very top next to the sidebar. */}
      <section aria-label="Set labels" className="sticky top-[var(--desk-top,0px)] z-20 mb-4 rounded-card border border-line bg-ink-900">
        <div className="flex items-center gap-2 px-3 py-2 sm:px-4">
          <p className="mr-auto text-sm tabular-nums text-fg-soft" aria-live="polite">
            {fmt(picked.size)} picked
          </p>
          {picked.size > 0 && (
            <button
              type="button"
              onClick={() => {
                setPicked(new Set());
                keepFocus();
              }}
              disabled={saving}
              className="btn-quiet min-h-11 px-3"
            >
              Clear
            </button>
          )}
          <button
            ref={toggleRef}
            type="button"
            aria-expanded={open}
            aria-controls="label-fields"
            onClick={() => setOpen((o) => !o)}
            className={cx(
              "inline-flex min-h-11 items-center gap-2 rounded border-[1.5px] px-3.5 font-display text-sm font-semibold uppercase tracking-[0.04em] stretch-87 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring simple:normal-case simple:tracking-normal simple:stretch-100",
              picked.size > 0 && !open ? "border-accent bg-accent text-accent-fg hover:bg-accent-hover" : "border-line text-fg hover:border-fg hover:bg-ink-800",
            )}
          >
            Set labels
            <ChevronDown className={cx("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden />
          </button>
        </div>

        <div id="label-fields" hidden={!open}>
          <div className="max-h-[min(52dvh,calc(100dvh-15rem))] space-y-5 overflow-y-auto overscroll-contain border-t border-ink-600 px-3 py-4 sm:px-4">
            <div className="space-y-3">
              <div role="group" aria-label="What to do with the genres" className="grid grid-cols-3 gap-1 rounded-card border border-ink-600 p-1 sm:max-w-sm">
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={mode === m.id}
                    onClick={() => setMode(m.id)}
                    className={cx(
                      "min-h-11 rounded-sm font-mono text-xs font-semibold uppercase tracking-[0.06em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
                      mode === m.id ? "bg-accent text-accent-fg" : "text-fg-muted hover:bg-ink-800 hover:text-fg",
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              {mode === "remove" && (
                <CheckLine checked={clearGenres} onChange={setClearGenres}>
                  Remove every genre
                </CheckLine>
              )}
              {!everyGenre && (
                <ChipInput
                  roomy
                  label={mode === "add" ? "Genres to add" : mode === "replace" ? "Genres to use instead" : "Genres to remove"}
                  value={genres}
                  onChange={setGenres}
                  onDraft={setGenreDraft}
                  presets={GENRE_PRESETS}
                  max={LIMITS.songGenres}
                  maxLength={LIMITS.tagLength}
                />
              )}
            </div>

            <div>
              <TextArea
                label="Style"
                rows={2}
                optional
                maxLength={STYLE_MAX}
                showCount
                value={style}
                disabled={clearStyle}
                onChange={(e) => setStyle(e.target.value)}
                placeholder="Leave as it is"
                hint="Type style words, separated by commas. They go on every picked song in place of its style."
              />
              <CheckLine checked={clearStyle} onChange={setClearStyle}>
                Remove the style
              </CheckLine>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid content-start gap-1 text-sm">
                <span className="font-medium text-fg">AI label (your own songs)</span>
                <select className="input h-11 py-0" value={level} onChange={(e) => setLevel(e.target.value)}>
                  <option value={KEEP}>Leave as it is</option>
                  {AI_LEVELS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                  <option value={CLEAR}>Remove the label</option>
                </select>
              </label>
              <div>
                <label className="grid gap-1 text-sm">
                  <span className="font-medium text-fg">Model version</span>
                  <input
                    className="input h-11"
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
                <CheckLine checked={clearModel} onChange={setClearModel}>
                  Remove the model
                </CheckLine>
              </div>
            </div>
            {badModel ? <p className="text-sm text-danger">A model version is up to 40 letters, numbers, spaces and . _ + -</p> : null}
            {modelValue && tools.size > 1 ? <p className="text-sm text-warn">The picked songs were made with different tools. Check that this model fits all of them.</p> : null}
          </div>
          {/* Apply sits on the left on wide screens: saved messages with their Undo come up bottom right. */}
          <div className="flex flex-col gap-2 border-t border-ink-600 px-3 py-3 sm:flex-row-reverse sm:items-center sm:justify-end sm:gap-4 sm:px-4">
            {!ready && !saving && !badModel ? (
              <p className="text-sm text-fg-muted">{picked.size === 0 ? "Pick songs from the list." : typing ? "Press Add to use the genre you typed, or clear it." : "Pick a genre or fill in a field."}</p>
            ) : null}
            <Button ref={applyRef} onClick={() => void apply()} disabled={!ready} loading={saving} className="w-full sm:w-auto">
              {saving ? "Saving" : `Apply to ${songCount(picked.size)}`}
            </Button>
          </div>
        </div>
      </section>

      <Panel title="Songs" meta={q.data ? `${fmt(q.data.total)} found` : null} bodyClass="p-0">
        <Loadable q={q} rows={8}>
          {(d) =>
            d.rows.length === 0 ? (
              <EmptyLine>{query ? `No songs match "${query}".` : missing === "any" ? "No songs yet." : missing === "genres" ? "Every song here has a genre." : "Every song here has its labels."}</EmptyLine>
            ) : (
              <>
                <div className="xl:hidden">
                  <label className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-ink-600 bg-ink-800 px-4 text-sm text-fg-soft">
                    <input type="checkbox" className={CHECK} checked={allOnPage} onChange={togglePage} />
                    Pick every song on this page
                  </label>
                  <ul aria-label="Songs to label">
                    {d.rows.map((s) => (
                      <li key={s.id} className={cx("flex border-b border-ink-700", picked.has(s.id) && "bg-accent/10")}>
                        <label className="flex w-12 shrink-0 cursor-pointer justify-center pt-3.5">
                          <input type="checkbox" className={CHECK} checked={picked.has(s.id)} onChange={() => toggle(s.id)} aria-label={`Pick ${s.title}`} />
                        </label>
                        <div className="min-w-0 flex-1 pb-3 pr-4">
                          <ListenLink song={s} />
                          <p className="truncate text-xs text-fg-muted">
                            {[s.handle && `@${s.handle}`, toolInfo(s.made_with).label, shortDate(s.created_at), !s.has_file && "No song file"].filter(Boolean).join(" · ")}
                          </p>
                          <GenreChips genres={s.genres} className="mt-2" />
                          <StyleLine style={s.style} />
                          {s.model_version || s.ai_level ? (
                            <div className="mt-2">
                              <MadeTagsView song={s} />
                            </div>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="hidden xl:block">
                  <Table label="Songs to label" minWidth={860}>
                    <thead>
                      <tr>
                        <Th className="w-10">
                          <label className={CHECK_AREA}>
                            <input type="checkbox" className={CHECK} checked={allOnPage} onChange={togglePage} aria-label="Pick every song on this page" />
                          </label>
                        </Th>
                        <Th>Song</Th>
                        <Th>Genres and style</Th>
                        <Th>Made with</Th>
                        <Th>Tags now</Th>
                        <Th right>Added</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.rows.map((s) => (
                        <tr key={s.id} className={cx("border-t border-ink-600", picked.has(s.id) && "bg-accent/10")}>
                          <Td>
                            <label className={CHECK_AREA}>
                              <input type="checkbox" className={CHECK} checked={picked.has(s.id)} onChange={() => toggle(s.id)} aria-label={`Pick ${s.title}`} />
                            </label>
                          </Td>
                          <Td>
                            <ListenLink song={s} />
                            {s.handle && <span className="block text-xs text-fg-muted">@{s.handle}</span>}
                          </Td>
                          <Td className="w-[320px] max-w-[320px]">
                            <GenreChips genres={s.genres} />
                            <StyleLine style={s.style} />
                          </Td>
                          <Td className="text-fg-soft">
                            {toolInfo(s.made_with).label}
                            {!s.has_file && <span className="block text-xs text-fg-subtle">No song file</span>}
                          </Td>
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
                </div>
                <Pager offset={offset} pageSize={PAGE} total={d.total} onChange={setOffset} />
              </>
            )
          }
        </Loadable>
      </Panel>
    </>
  );
}

const songCount = (n: number) => `${fmt(n)} ${n === 1 ? "song" : "songs"}`;

/** The song's own page in a new tab, so listening does not lose the picked songs. */
function ListenLink({ song }: { song: AdminLabelRow }) {
  return (
    <a
      href={`/songs/${song.id}`}
      target="_blank"
      rel="noopener noreferrer"
      className="flex min-h-11 max-w-full scroll-mt-32 items-center gap-1.5 font-medium text-fg hover:text-accent-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring xl:min-h-8"
    >
      <span className="min-w-0 break-words">{song.title}</span>
      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-fg-subtle" aria-hidden />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

function GenreChips({ genres, className }: { genres: string[]; className?: string }) {
  if (!genres.length) return <p className={cx("text-xs text-warn", className)}>No genres</p>;
  return (
    <ul aria-label="Genres" className={cx("flex flex-wrap gap-1", className)}>
      {genres.map((g) => (
        <li key={g} className="max-w-full break-words rounded-full border border-ink-600 px-2 font-mono text-[0.6875rem] leading-5 text-fg-soft">
          {g}
        </li>
      ))}
    </ul>
  );
}

function StyleLine({ style }: { style: string | null }) {
  if (!style) return null;
  return (
    <p className="mt-1.5 truncate text-xs text-fg-muted" title={style}>
      {style}
    </p>
  );
}

function CheckLine({ checked, onChange, children }: { checked: boolean; onChange: (next: boolean) => void; children: string }) {
  return (
    <label className="flex min-h-11 w-fit cursor-pointer items-center gap-2.5 text-sm text-fg-soft">
      <input type="checkbox" className={CHECK} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}
