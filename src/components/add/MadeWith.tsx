/** What the songs without a Suno link were made with: one question for them all, and the details they share. */
import { useState, type RefObject } from "react";
import { choiceLabel, type SongDetails, type ToolChoice } from "../../lib/features/new/addSongs";
import { GENRE_PRESETS, LIMITS } from "../../lib/constants";
import { CREDITS_MAX } from "../../lib/features/songToolRules";
import { ChipInput } from "../ChipInput";
import { TextField } from "../Field";
import { ChoicePicker } from "../SongFile";
import { StyleField } from "../StyleField";
import { cx } from "../ui";

/** Genres, style and credits, for all the songs or for one. */
export function DetailsFields({ value, onChange }: { value: SongDetails; onChange: (c: Partial<SongDetails>) => void }) {
  return (
    <>
      <ChipInput label="Genres" optional roomy value={value.genres} onChange={(genres) => onChange({ genres })} presets={GENRE_PRESETS} max={LIMITS.songGenres} maxLength={LIMITS.tagLength} />
      <StyleField value={value.style} onChange={(style) => onChange({ style })} />
      <TextField
        label="Credits"
        optional
        autoComplete="off"
        maxLength={CREDITS_MAX}
        showCount
        value={value.credits}
        onChange={(e) => onChange({ credits: e.target.value })}
        placeholder="My lyrics and vocals, mastered by me"
        hint="Who or what made each part, in your own words. It shows on the song page."
      />
    </>
  );
}

export function MadeWith({
  boxRef,
  asked,
  options,
  tool,
  onTool,
  error,
  makes,
  details,
  filled,
  onDetails,
}: {
  boxRef: RefObject<HTMLDivElement>;
  /** How many songs the question is about. None: only the details are left to give. */
  asked: number;
  options: { value: ToolChoice; label: string }[];
  tool: ToolChoice | null;
  onTool: (t: ToolChoice) => void;
  error?: string;
  /** How many new songs take the details. */
  makes: number;
  details: SongDetails;
  /** Some of it comes from the person's last song. */
  filled: boolean;
  onDetails: (c: Partial<SongDetails>) => void;
}) {
  /** What came from the last song stays one short line until somebody wants to change it. */
  const [open, setOpen] = useState(false);
  const short = filled && !open;
  return (
    <div ref={boxRef} data-made-with className="card mb-6 scroll-mt-24 flex min-w-0 flex-col gap-6 p-5">
      {asked ? <ChoicePicker legend={asked === 1 ? "What did you make this with?" : "What did you make these with?"} options={options} value={tool} onChange={onTool} error={error} /> : null}
      {makes ? (
        <section aria-labelledby="made-details" className={cx("flex min-w-0 flex-col", !short && "gap-5")}>
          <div>
            <h2 id="made-details" className="text-lg">
              {makes === 1 ? "About this song" : "For all of these"}
            </h2>
            {filled ? (
              <p className="flex flex-wrap items-center gap-x-4 text-sm text-fg-muted">
                Filled in from your last song.
                {short ? (
                  <button type="button" onClick={() => setOpen(true)} className="link inline-flex min-h-11 items-center font-semibold">
                    Change
                  </button>
                ) : null}
                <button type="button" onClick={() => onDetails({ genres: [], style: "", credits: "" })} className="link inline-flex min-h-11 items-center font-semibold">
                  Clear
                </button>
              </p>
            ) : null}
          </div>
          {short ? (
            <dl data-filled className="flex flex-col gap-1 text-sm">
              {[
                ["Genres", details.genres.join(", ")],
                ["Style", details.style],
                ["Credits", details.credits],
              ].map(([name, text]) =>
                text ? (
                  <div key={name} className="flex min-w-0 gap-2">
                    <dt className="w-14 shrink-0 text-fg-muted">{name}</dt>
                    <dd className="line-clamp-2 min-w-0 text-fg [overflow-wrap:anywhere]">{text}</dd>
                  </div>
                ) : null,
              )}
            </dl>
          ) : (
            <DetailsFields value={details} onChange={onDetails} />
          )}
        </section>
      ) : null}
    </div>
  );
}

/** "Made with" for one song: the same as the rest, or its own. */
export function OwnTool({ id, value, rest, options, disabled, onChange }: { id: string; value: ToolChoice | null; rest: ToolChoice | null; options: { value: ToolChoice; label: string }[]; disabled: boolean; onChange: (t: ToolChoice | null) => void }) {
  return (
    <div>
      <label htmlFor={id} className="field-label">
        Made with
      </label>
      <select id={id} className="input" value={value ?? ""} disabled={disabled} onChange={(e) => onChange((e.target.value || null) as ToolChoice | null)}>
        <option value="">Same as the rest{rest ? ` (${choiceLabel(rest)})` : ""}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
