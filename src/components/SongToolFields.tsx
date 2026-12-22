/**
 * The "made with" part of a song: which AI music tool, the link to the song (Suno link, or the song's page
 * on the tool's own site), the plan, the model version and the 4-level AI label. Used by /songs/new, the
 * song edit form and the AI label prompt. The rules are in src/lib/features/songToolRules.ts.
 */
import { useId, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { setSongAiLevel } from "../lib/features/songTools";
import { friendlyError } from "../lib/errors";
import { AlertCircle, BadgeCheck, CircleAlert, CircleCheck, ExternalLink, Info, Radio } from "lucide-react";
import { AI_LEVELS, PROVENANCE_LABEL, TOOLS, aiLevelInfo, planLabel, toolInfo, type AiLevel, type ProvenanceStatus, type ToolId } from "../lib/tools";
import { formatDate } from "../lib/format";
import type { Song } from "../lib/types";
import { canonicalSunoUrl, radioPreview, type SongToolErrors, type SongToolFields } from "../lib/features/songToolRules";
import { parseSunoUrl } from "../lib/suno";
import { TextField } from "./Field";
import { SunoEmbed } from "./SunoEmbed";
import { cx } from "./ui";
import { LINK_ONLY_NOTE, MUSIC_LINK_HINT } from "../lib/musicLinks";
import { MODEL_CHOICES, modelFilterHref, modelTag, normalizeModel } from "../lib/models";
import { useMadeTagsHidden } from "./MadeTags";
import { CREDITS_MAX } from "../lib/features/songToolRules";

/** The fields every tool form starts from. */
export const EMPTY_TOOL_FIELDS: SongToolFields = {
  tool: "suno",
  sunoUrl: "",
  sourceUrl: "",
  madePlan: null,
  modelVersion: "",
  aiLevel: null,
  credits: "",
  elevenEnterpriseLicense: false,
};

function ErrorLine({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <p id={id} className="field-error mt-1 flex items-start gap-1.5" role="alert">
      <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>{error}</span>
    </p>
  );
}

/** Radio cards, one per tool. */
/** Human-made songs: tool "other" with the Human-made label, shown as their own choice (same rights rules as every song). */
export const HUMAN_MADE_NOTE =
  "Human-made songs follow the same rules as every song on ONUS: it must be your own song, you hold the rights, and you confirm that before its file can play on the radio.";

export function ToolPicker({
  value,
  onChange,
  error,
  human = false,
  onHuman,
}: {
  value: ToolId;
  onChange: (t: ToolId) => void;
  error?: string;
  /** The song is marked as made by people (tool "other" plus the Human-made label). */
  human?: boolean;
  /** Shows the "Made by people" choice. */
  onHuman?: () => void;
}) {
  const id = useId();
  return (
    <fieldset aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="field-label">Which tool did you make it with?</legend>
      <div className="mt-1 grid gap-2 sm:grid-cols-2" role="radiogroup">
        {TOOLS.map((t) => (
          <label
            key={t.id}
            className={cx(
              "flex min-h-[64px] cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 text-sm transition-colors",
              value === t.id && !human ? "border-accent-text bg-ink-900 text-fg" : "border-ink-600 text-fg-soft hover:border-fg-muted",
            )}
          >
            <input
              type="radio"
              name={id}
              value={t.id}
              checked={value === t.id && !human}
              onChange={() => onChange(t.id)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[#D7FF3F]"
            />
            <span>
              <span className="block font-semibold text-fg">{t.label}</span>
              <span className="mt-0.5 block text-xs text-fg-muted">{t.blurb}</span>
            </span>
          </label>
        ))}
        {onHuman ? (
          <label
            className={cx(
              "flex min-h-[64px] cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 text-sm transition-colors",
              human ? "border-accent-text bg-ink-900 text-fg" : "border-ink-600 text-fg-soft hover:border-fg-muted",
            )}
          >
            <input type="radio" name={id} value="human" checked={human} onChange={onHuman} className="mt-0.5 h-4 w-4 shrink-0 accent-[#D7FF3F]" />
            <span>
              <span className="block font-semibold text-fg">Made by people</span>
              <span className="mt-0.5 block text-xs text-fg-muted">No AI tool. Upload the file of a song you made yourself</span>
            </span>
          </label>
        ) : null}
      </div>
      <ErrorLine id={`${id}-error`} error={error} />
    </fieldset>
  );
}

/** Chip-style radio buttons with a "not set" choice, for optional picks. */
function OptionalChoice({
  legend,
  hint,
  options,
  value,
  onChange,
  noneLabel,
  error,
}: {
  legend: string;
  hint?: ReactNode;
  options: ReadonlyArray<{ value: string; label: string; title?: string }>;
  value: string | null;
  onChange: (v: string | null) => void;
  noneLabel: string;
  error?: string;
}) {
  const id = useId();
  const all = [{ value: "", label: noneLabel }, ...options];
  return (
    <fieldset aria-describedby={[hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined}>
      <legend className="field-label">
        {legend} <span className="ml-1 font-normal text-fg-subtle">(optional)</span>
      </legend>
      {hint ? (
        <p id={`${id}-hint`} className="-mt-1 mb-2 text-xs text-fg-muted">
          {hint}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2" role="radiogroup">
        {all.map((o) => {
          const on = (value ?? "") === o.value;
          return (
            <label
              key={o.value || "none"}
              title={"title" in o ? o.title : undefined}
              className={cx(
                "inline-flex min-h-[36px] cursor-pointer items-center gap-2 rounded-sm border px-3 text-sm",
                on ? "border-accent-text text-fg" : "border-ink-600 text-fg-soft hover:border-fg-muted",
              )}
            >
              <input type="radio" name={id} value={o.value} checked={on} onChange={() => onChange(o.value || null)} className="h-4 w-4 accent-[#D7FF3F]" />
              {o.label}
            </label>
          );
        })}
      </div>
      <ErrorLine id={`${id}-error`} error={error} />
    </fieldset>
  );
}

/** The 4-level AI label as radio rows with their help text, plus "Not sure yet". */
export function AiLevelPicker({
  value,
  onChange,
  error,
  compact,
  required,
  legend = "AI label",
}: {
  value: AiLevel | null | undefined;
  onChange: (v: AiLevel | null) => void;
  error?: string;
  /** One row of short chips (the label prompt card); the help text shows on hover. */
  compact?: boolean;
  /** The song forms: no "Not sure yet", the artist has to pick one. */
  required?: boolean;
  legend?: string;
}) {
  const id = useId();
  if (compact)
    return (
      <OptionalChoice
        legend={legend}
        options={AI_LEVELS.map((l) => ({ value: l.id, label: l.label, title: l.help }))}
        value={value ?? null}
        onChange={(v) => onChange((v as AiLevel | null) ?? null)}
        noneLabel="Not sure yet"
        error={error}
      />
    );
  const rows: { id: AiLevel | ""; label: string; help: string }[] = required
    ? [...AI_LEVELS]
    : [...AI_LEVELS, { id: "", label: "Not sure yet", help: "You can add the label later from the song page." }];
  return (
    <fieldset aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}>
      <legend className="field-label">
        {legend} <span className="ml-1 font-normal text-fg-subtle">{required ? "(required)" : "(optional)"}</span>
      </legend>
      <p id={`${id}-hint`} className="-mt-1 mb-2 text-xs text-fg-muted">
        {required
          ? "Every song needs one. You decide which fits: there is no wrong answer, and it shows on the song's cover and page."
          : "Tell listeners how much of the song AI made. It shows on the song page."}
      </p>
      <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
        {rows.map((l) => {
          const on = (value ?? "") === l.id;
          return (
            <label
              key={l.id || "none"}
              className={cx(
                "flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 text-sm",
                on ? "border-accent-text bg-ink-900" : "border-ink-600 hover:border-fg-muted",
              )}
            >
              <input type="radio" name={id} value={l.id} checked={on} onChange={() => onChange((l.id || null) as AiLevel | null)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#D7FF3F]" />
              <span>
                <span className="block font-medium text-fg">{l.label}</span>
                <span className="mt-0.5 block text-xs text-fg-muted">{l.help}</span>
              </span>
            </label>
          );
        })}
      </div>
      <ErrorLine id={`${id}-error`} error={error} />
    </fieldset>
  );
}

/** "Can it play on ONUS Radio" in plain words, from the tool rules. */
export function RadioLine({ fields, className }: { fields: SongToolFields; className?: string }) {
  const r = radioPreview(fields);
  return (
    <p className={cx("flex items-start gap-2 rounded-lg border px-4 py-3 text-sm", r.ok ? "border-ink-600 text-fg-muted" : "border-warn/40 text-fg-soft", className)} role="status">
      {r.ok ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" aria-hidden /> : <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden />}
      <span>
        <span className="font-medium text-fg">{r.ok ? "Can play on ONUS Radio once you add the file. " : "Won't play on ONUS Radio. "}</span>
        {r.text}
      </span>
    </p>
  );
}

/**
 * Every tool field after the tool picker: the link (with the Suno player preview), the Udio notice, the
 * plan, the Eleven Music license box, the model version, the AI label and the radio line.
 */
export function SongToolDetails({
  value,
  onChange,
  errors,
  showPreview = true,
}: {
  value: SongToolFields;
  onChange: (next: SongToolFields) => void;
  errors: SongToolErrors;
  /** Show the Suno player under a valid Suno link (the add-song page). */
  showPreview?: boolean;
}) {
  const info = toolInfo(value.tool);
  const set = (patch: Partial<SongToolFields>) => onChange({ ...value, ...patch });
  const sunoId = value.tool === "suno" ? canonicalSunoUrl(value.sunoUrl)?.slice("https://suno.com/song/".length) ?? null : null;
  const short = value.tool === "suno" && parseSunoUrl(value.sunoUrl ?? "")?.kind === "short";
  const enterpriseId = useId();
  return (
    <div className="space-y-6">
      {info.linkOnly ? (
        <div className="flex gap-3 rounded-lg border border-warn/40 bg-ink-900 px-4 py-3 text-sm text-fg-soft" role="note">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden />
          <p>
            {info.label} songs are links on ONUS. They open on {info.site ? new URL(info.site).hostname.replace(/^www\./, "") : `${info.label}'s site`} and don't play on ONUS Radio or in the
            ONUS app.
          </p>
        </div>
      ) : null}

      {value.tool === "suno" ? (
        <>
          <TextField
            label="Suno song link"
            type="url"
            inputMode="url"
            autoComplete="off"
            value={value.sunoUrl ?? ""}
            onChange={(e) => set({ sunoUrl: e.target.value })}
            placeholder="https://suno.com/song/..."
            error={errors.sunoUrl}
            hint={
              short
                ? "That is a short link. Open it in your browser, then copy the full song link from the address bar."
                : "Only links to a song page work, the kind with a long id after /song/."
            }
          />
          <div className="flex gap-3 rounded-lg border border-ink-600 bg-ink-900 px-4 py-3 text-sm text-fg-muted">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" aria-hidden />
            <p>
              Where to find it: in Suno, open your song, choose <span className="font-medium text-fg-soft">Share</span>, then{" "}
              <span className="font-medium text-fg-soft">Copy link</span>. If you get a short suno.com/s/ link, open it in your browser and copy the full address instead.
            </p>
          </div>
          {showPreview && sunoId ? (
            <div>
              <p className="field-label">Preview</p>
              <SunoEmbed id={sunoId} url={`https://suno.com/song/${sunoId}`} title="Your song" />
            </div>
          ) : null}
        </>
      ) : (
        <TextField
          label={info.linkOnly ? `${info.label} song link` : info.id === "other" ? "Link to the song" : `Link to the song on ${info.label}`}
          optional={!info.linkOnly}
          type="url"
          inputMode="url"
          autoComplete="off"
          value={value.sourceUrl ?? ""}
          onChange={(e) => set({ sourceUrl: e.target.value })}
          placeholder={info.linkExample ?? "https://..."}
          error={errors.sourceUrl}
          hint={
            info.linkOnly
              ? "Listeners press it to hear the song on its own site."
              : info.id === "other"
                ? `${MUSIC_LINK_HINT} ${LINK_ONLY_NOTE}`
                : `Shown on the song page as "Open on ${info.label}".`
          }
        />
      )}

      {info.plans.length ? (
        <OptionalChoice
          legend={`Which ${info.id === "eleven_music" ? "ElevenLabs" : info.label} plan were you on when you made it?`}
          hint={info.id === "suno" ? "Song files for the radio need a paid plan download. You confirm the plan again when you add the file." : undefined}
          options={info.plans.map((p) => ({ value: p.id, label: p.label }))}
          value={value.madePlan ?? null}
          onChange={(v) => set({ madePlan: v })}
          noneLabel="Skip"
          error={errors.madePlan}
        />
      ) : null}

      {info.id === "eleven_music" ? (
        <label htmlFor={enterpriseId} className="flex min-h-[28px] cursor-pointer items-start gap-3 text-sm text-fg-soft">
          <input
            id={enterpriseId}
            type="checkbox"
            checked={Boolean(value.elevenEnterpriseLicense)}
            onChange={(e) => set({ elevenEnterpriseLicense: e.target.checked })}
            className="mt-0.5 h-5 w-5 shrink-0 accent-[#D7FF3F]"
          />
          <span>
            <span className="font-medium text-fg">I have an ElevenLabs Enterprise music license</span>
            <span className="mt-0.5 block text-xs text-fg-muted">
              Only then can the song play on ONUS Radio. It still plays on the site and in the app from the Creator plan up.
            </span>
          </span>
        </label>
      ) : null}

      <TextField
        label="Model version"
        optional
        autoComplete="off"
        maxLength={40}
        list={MODEL_CHOICES[value.tool] ? `models-${value.tool}` : undefined}
        value={value.modelVersion ?? ""}
        onChange={(e) => set({ modelVersion: e.target.value })}
        onBlur={(e) => {
          const n = normalizeModel(value.tool, e.target.value);
          if (n && n !== e.target.value) set({ modelVersion: n });
        }}
        placeholder={MODEL_CHOICES[value.tool]?.[0] ?? "v1"}
        error={errors.modelVersion}
        hint={
          value.tool === "suno"
            ? "Pick the Suno version you made it with. When you add a Suno download, ONUS reads it from the file for you."
            : "The version of the tool's model, if you know it. It shows on the song's cover."
        }
      />
      {MODEL_CHOICES[value.tool] ? (
        <datalist id={`models-${value.tool}`}>
          {MODEL_CHOICES[value.tool]!.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
      ) : null}

      <AiLevelPicker required value={value.aiLevel} onChange={(v) => set({ aiLevel: v })} error={errors.aiLevel} />

      <TextField
        label="Credits"
        optional
        autoComplete="off"
        maxLength={CREDITS_MAX}
        showCount
        value={value.credits ?? ""}
        onChange={(e) => set({ credits: e.target.value })}
        placeholder="My lyrics and vocals, Suno instrumental, mastered by me"
        error={errors.credits}
        hint="Who or what made each part, in your own words. It shows on the song page."
      />

      <RadioLine fields={value} />
    </div>
  );
}

/** "Open on <tool>" for a song's own page on its tool's site. */
export function ToolLink({ tool, url, className }: { tool: string | null | undefined; url: string; className?: string }) {
  const info = toolInfo(tool);
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className={cx("inline-flex items-center gap-1 font-medium text-accent-text hover:underline", className)}>
      Open on {info.id === "other" ? "its site" : info.label} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
    </a>
  );
}

type ToolSong = Pick<Song, "made_with" | "made_plan" | "model_version" | "ai_level" | "credits" | "source_url" | "eleven_enterprise_license" | "radio_ok" | "provenance_status" | "provenance_source" | "provenance_checked_at">;

const SOURCE_NAME: Record<string, string> = { suno_c2pa: "Suno content credential", eleven_watermark: "ElevenLabs watermark" };

function Badge({ children, title, tone = "plain" }: { children: ReactNode; title?: string; tone?: "plain" | "good" | "warn" }) {
  return (
    <span
      title={title}
      className={cx(
        "inline-flex min-h-[26px] items-center gap-1.5 rounded-md border px-2 text-xs font-medium",
        tone === "good" ? "border-accent-text/50 text-accent-text" : tone === "warn" ? "border-warn/50 text-fg-soft" : "border-ink-600 text-fg-soft",
      )}
    >
      {children}
    </span>
  );
}

/** Plain words for a content credential result. */
export function provenanceText(song: Pick<ToolSong, "made_with" | "provenance_status" | "provenance_source">): string | null {
  const status = song.provenance_status as ProvenanceStatus | null | undefined;
  if (!status) return null;
  const tool = toolInfo(song.made_with);
  if (status === "verified") return `Made with ${tool.label}, checked by its ${song.provenance_source === "eleven_watermark" ? "watermark" : "content credential"}`;
  const source = SOURCE_NAME[song.provenance_source ?? ""] ?? "content credential";
  return `${PROVENANCE_LABEL[status]} (${source})`;
}

/** The small row of "made with" badges under a song's title: tool, plan, model, AI label, content credential. */
export function SongToolBadges({ song, className, ownerSongId }: { song: ToolSong; className?: string; ownerSongId?: string }) {
  const tool = toolInfo(song.made_with);
  const plan = planLabel(tool.id, song.made_plan);
  const ai = aiLevelInfo(song.ai_level);
  const check = provenanceText(song);
  const verified = song.provenance_status === "verified";
  const tagsHidden = useMadeTagsHidden();
  return (
    <div className={cx("flex flex-wrap items-center gap-1.5", className)} aria-label="How this song was made">
      {song.source_url ? (
        <a
          href={song.source_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[26px] items-center gap-1.5 rounded-md border border-ink-600 px-2 text-xs font-medium text-accent-text hover:border-fg-muted"
        >
          Made with {tool.label}
          <span className="sr-only">, open on {tool.id === "other" ? "its site" : tool.label}</span>
          <ExternalLink className="h-3 w-3" aria-hidden />
        </a>
      ) : (
        <Badge>Made with {tool.label}</Badge>
      )}
      {plan ? <Badge title={`The ${tool.label} plan the artist was on`}>{plan} plan</Badge> : null}
      {!tagsHidden && modelTag(tool.id, song.model_version) ? (
        <Link
          to={modelFilterHref(tool.id, song.model_version!)}
          title="The AI model version that made it. Opens more songs made with this model."
          className="inline-flex min-h-[26px] items-center gap-1.5 rounded-md border border-ink-600 px-2 text-xs font-medium text-fg-soft hover:border-fg-muted hover:text-fg"
        >
          Model: {modelTag(tool.id, song.model_version)}
          <span className="sr-only">, see more songs made with it</span>
        </Link>
      ) : null}
      {tagsHidden ? null : ai ? (
        <Badge title={`${ai.label}: ${ai.help}`}>
          AI label: {ai.label}
          <span className="sr-only">. {ai.help}</span>
        </Badge>
      ) : ownerSongId ? null : (
        <Badge title="The artist hasn't said how much of this song AI made">No AI label yet</Badge>
      )}
      {check ? (
        <Badge tone={verified ? "good" : "warn"} title={song.provenance_checked_at ? `Checked ${formatDate(song.provenance_checked_at)}` : undefined}>
          {verified ? <BadgeCheck className="h-3.5 w-3.5" aria-hidden /> : null}
          {check}
          {song.provenance_checked_at ? <span className="text-fg-subtle">, {formatDate(song.provenance_checked_at)}</span> : null}
        </Badge>
      ) : null}
      {check && !verified && tool.checkPage ? (
        <a href={tool.checkPage} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[26px] items-center gap-1 text-xs font-medium text-accent-text hover:underline">
          Check it yourself <ExternalLink className="h-3 w-3" aria-hidden />
        </a>
      ) : null}
    </div>
  );
}

/** Owner only: a one-tap AI label picker on the song page when the song has no label yet. */
export function AiLabelQuickPick({ songId, className }: { songId: string; className?: string }) {
  const qc = useQueryClient();
  const [saving, setSaving] = useState<AiLevel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const pick = async (level: AiLevel) => {
    setSaving(level);
    setError(null);
    try {
      await setSongAiLevel(songId, level);
      await qc.invalidateQueries({ queryKey: ["song", songId] });
    } catch (err) {
      setError(friendlyError(err, "ONUS could not save the label just now. Try again."));
    } finally {
      setSaving(null);
    }
  };
  return (
    <div className={cx("rounded-md border border-dashed border-ink-600 p-3", className)} role="group" aria-labelledby={`${id}-h`}>
      <p id={`${id}-h`} className="text-sm font-medium text-fg-soft">Add an AI label so listeners know how this song was made</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {AI_LEVELS.map((l) => (
          <button
            key={l.id}
            type="button"
            disabled={saving !== null}
            onClick={() => void pick(l.id)}
            title={l.help}
            className="inline-flex min-h-[36px] items-center rounded-md border border-ink-600 px-3 text-xs font-medium text-fg-soft hover:border-fg-muted hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring disabled:opacity-60"
          >
            {saving === l.id ? "Saving..." : l.label}
          </button>
        ))}
      </div>
      {error ? <p className="field-error mt-2" role="alert">{error}</p> : null}
    </div>
  );
}

/** Whether a song can play on ONUS Radio, and why not, in plain words. */
export function songRadioStatus(song: ToolSong, file: { status: string; on_radio: boolean } | null | undefined): { ok: boolean; text: string } {
  const pre = radioPreview({
    tool: (song.made_with ?? "suno") as ToolId,
    madePlan: song.made_plan ?? null,
    elevenEnterpriseLicense: Boolean(song.eleven_enterprise_license),
  });
  if (!pre.ok || song.radio_ok === false) return { ok: false, text: `Can't play on ONUS Radio. ${pre.text}` };
  if (file?.status === "active" && file.on_radio) return { ok: true, text: "Plays on ONUS Radio." };
  if (file?.status === "active") return { ok: true, text: "Can play on ONUS Radio. The artist keeps it off the station for now." };
  return { ok: true, text: "Can play on ONUS Radio once the artist adds the song's audio file." };
}

export function SongRadioLine({ song, file, className }: { song: ToolSong; file: { status: string; on_radio: boolean } | null | undefined; className?: string }) {
  const r = songRadioStatus(song, file);
  return (
    <p className={cx("inline-flex items-start gap-1.5 text-sm", r.ok ? "text-fg-muted" : "text-fg-soft", className)}>
      <Radio className={cx("mt-0.5 h-4 w-4 shrink-0", r.ok ? "text-accent-text" : "text-warn")} aria-hidden />
      <span>{r.text}</span>
    </p>
  );
}
