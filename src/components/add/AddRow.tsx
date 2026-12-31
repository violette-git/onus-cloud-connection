/** One song in the "Add songs" list: a compact line, what it still needs, and its details when opened. */
import { memo, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, Check, ChevronDown, ExternalLink, ImagePlus } from "lucide-react";
import type { AddRow, RowPatch } from "../../hooks/useAddSongs";
import { useSunoLink } from "../../hooks/useSunoLink";
import { canonicalSunoUrl } from "../../lib/features/songTools";
import { hasShortLink, looksPasted } from "../../lib/features/new/sunoLink";
import { canChoose, pageWrong, toolChoices, toolIdOf, type RowPlan, type SongDetails, type ToolChoice } from "../../lib/features/new/addSongs";
import { friendlyError } from "../../lib/errors";
import { openPhoto } from "../../lib/features/pictures";
import { findSunoLink } from "../../lib/suno";
import { clockText } from "../../lib/features/radio";
import type { SendPhase } from "../SongFile";
import type { MySongForFiles } from "../../lib/features/songFile";
import { TITLE_MAX } from "../../lib/fileMatch";
import { AI_LEVELS, aiLevelInfo, toolInfo, toolLinkOk, type AiLevel } from "../../lib/tools";
import { CoverPlate } from "../CoverPlate";
import { SunoLinkLine } from "../SunoLinkField";
import { Button, cx } from "../ui";
import { DetailsFields, OwnTool } from "./MadeWith";

const songName = (s: { title: string } | undefined) => s?.title.trim() || "Untitled song";

export function phaseText(p: SendPhase): string {
  if (p.kind === "copying") return `Making a smaller copy, ${Math.round(p.fraction * 100)}%`;
  if (p.kind === "sending") return `Sending, ${Math.round(p.fraction * 100)}%`;
  return "Adding";
}

/** The song's picture: the one in the file, or an ONUS plate. */
export function RowCover({ row, className = "h-12 w-12" }: { row: Pick<AddRow, "key" | "title" | "coverUrl">; className?: string }) {
  return row.coverUrl ? (
    <img src={row.coverUrl} alt="" loading="lazy" decoding="async" className={cx("shrink-0 rounded-cut-sm bg-ink-900 object-cover", className)} />
  ) : (
    <CoverPlate seed={row.key} title={row.title} className={cx("shrink-0", className)} />
  );
}

/** The label for one song: small radio boxes, with "same as the rest" first. */
function OwnLabel({ value, onChange, disabled }: { value: AiLevel | null; onChange: (v: AiLevel | null) => void; disabled: boolean }) {
  const id = useId();
  return (
    <fieldset disabled={disabled}>
      <legend className="field-label">AI label for this song</legend>
      <div className="flex flex-wrap gap-2" role="radiogroup">
        {[{ id: null, label: "Same as the rest" }, ...AI_LEVELS].map((l) => (
          <label key={l.id ?? "same"} className={cx("inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-sm border px-3 text-sm", value === l.id ? "border-accent-text text-fg" : "border-ink-600 text-fg-soft hover:border-fg-muted")}>
            <input type="radio" name={id} checked={value === l.id} onChange={() => onChange(l.id)} className="h-4 w-4 accent-[#D7FF3F]" />
            {l.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The song's own picture, for songs whose file brings none along. */
function PickCover({ row, disabled, onPick }: { row: AddRow; disabled: boolean; onPick: (cover: Blob, url: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        tabIndex={-1}
        aria-hidden
        data-testid="row-cover"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setError(null);
          openPhoto(file).then(
            (p) => onPick(file, p.url),
            (err) => setError(friendlyError(err)),
          );
        }}
      />
      <div className="flex items-center gap-3">
        <RowCover row={row} className="h-16 w-16" />
        <Button variant="secondary" size="sm" className="h-11" disabled={disabled} onClick={() => input.current?.click()}>
          <ImagePlus className="h-4 w-4" aria-hidden /> {row.coverUrl ? "Change cover" : "Add a cover"}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="field-error">
          {error}
        </p>
      ) : (
        <p className="field-hint">Everyone can see it. ONUS uses the middle square of the picture.</p>
      )}
    </div>
  );
}

/** Enter goes to the next box in the list, and after the last one to what comes next on the page. */
function toNext(e: KeyboardEvent<HTMLInputElement>) {
  if (e.key !== "Enter") return;
  e.preventDefault();
  const list = e.currentTarget.closest("[data-add-list]");
  const boxes = Array.from(list?.querySelectorAll<HTMLInputElement>("[data-ask]") ?? []);
  const next = boxes[boxes.indexOf(e.currentTarget) + 1] ?? document.querySelector<HTMLElement>("[data-add-next] input, [data-add-next] button");
  next?.focus();
}

interface Props {
  row: AddRow;
  plan: RowPlan;
  /** It needed something a moment ago, so its boxes stay while they are filled in. */
  held: boolean;
  open: boolean;
  onOpen: (key: string | null) => void;
  songs: Map<string, MySongForFiles>;
  /** The person's own songs that have no file yet. */
  targets: MySongForFiles[];
  /** What this one was made with, null while nobody has said, and what the rest were made with. */
  choice: ToolChoice | null;
  rest: ToolChoice | null;
  /** Genres, style and credits this one gets unless it has its own. Null for Suno songs. */
  details: SongDetails | null;
  /** Why it can't play on the radio, in words. */
  noRadio: string | null;
  locked: boolean;
  onPatch: RowPatch;
  onRemove: (key: string) => void;
}

export const AddSongRow = memo(
  function AddSongRow({ row, plan, held, open, onOpen, songs, targets, choice, rest, details, noRadio, locked, onPatch, onRemove }: Props) {
    const id = useId();
    const busy = locked || row.state === "queued" || row.state === "working" || row.state === "done";
    /** A change by hand also clears what went wrong last time. */
    const set = (c: Partial<AddRow>) => onPatch(row.key, row.state === "failed" ? { ...c, state: "idle", message: null } : c);
    const link = useSunoLink(row.link, (l) => set({ link: l, linkError: null, finding: false }));
    const makes = !plan.songId && !row.madeSongId;
    const song = plan.songId ? songs.get(plan.songId) : undefined;
    const tool = choice ? toolIdOf(choice) : "suno";
    const title = song && row.pick ? songName(song) : row.title.trim() || (song ? songName(song) : row.name);

    // A box that was asked for stays while the row is held, or it would vanish at the first letter typed.
    const asked = useRef({ title: false, link: false, page: false });
    asked.current = { title: plan.need === "title" || (held && asked.current.title), link: plan.need === "link" || (held && asked.current.link), page: plan.need === "page" || (held && asked.current.page) };
    const boxes = makes && plan.group !== "settled";
    const askTitle = boxes && asked.current.title;
    const askLink = boxes && asked.current.link && choice === "suno";
    const askPage = boxes && asked.current.page && choice !== "suno";
    const hear = row.page ? (toolLinkOk("other", row.page.trim()) ? row.page.trim() : null) : row.link;
    const moving = plan.group === "moving";

    const titleBox = (label: ReactNode, ask: boolean) => (
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={`${id}-t${ask ? "a" : ""}`} className="field-label">
            {label}
          </label>
          {ask && row.kind === "link" && !row.linkError && hear ? (
            <a href={hear} target="_blank" rel="noopener noreferrer" className="link -my-3 inline-flex min-h-11 items-center gap-1 text-sm">
              {row.page ? "Hear it" : "Hear it on Suno"} <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
          ) : null}
        </div>
        <input
          id={`${id}-t${ask ? "a" : ""}`}
          className="input"
          value={row.title}
          maxLength={TITLE_MAX}
          autoComplete="off"
          enterKeyHint={ask ? "next" : "done"}
          disabled={busy}
          onChange={(e) => set({ title: e.target.value })}
          {...(ask ? { "data-ask": "", onKeyDown: toNext } : {})}
        />
      </div>
    );
    const linkBox = (ask: boolean) => {
      const bad = link.note?.kind === "failed" || Boolean(row.linkError) || Boolean(row.link.trim() && !canonicalSunoUrl(row.link) && !hasShortLink(row.link));
      return (
        <div>
          <label htmlFor={`${id}-l${ask ? "a" : ""}`} className="field-label">
            Suno link
          </label>
          <input
            id={`${id}-l${ask ? "a" : ""}`}
            className="input"
            type="url"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint={ask ? "next" : "done"}
            placeholder="https://suno.com/song/..."
            value={row.link}
            disabled={busy}
            onChange={(e) => link.change(e.target.value)}
            onBlur={link.blur}
            onKeyDown={(e) => {
              link.keyDown(e);
              if (ask) toNext(e);
            }}
            aria-invalid={bad || undefined}
            aria-describedby={`${id}-lh`}
            {...(ask ? { "data-ask": "" } : {})}
          />
          <p id={`${id}-lh`} className={cx("field-hint", link.note?.kind === "failed" && "text-danger")}>
            <SunoLinkLine note={link.note} failures hint={canonicalSunoUrl(row.link) ? "Suno link ready." : "On Suno, open the song and choose Share, then Copy link."} />
          </p>
        </div>
      );
    };
    /** The song's page anywhere but Suno. Only a song without a file has to have one. */
    const pageBox = (ask: boolean) => {
      const page = row.page.trim();
      const bad = plan.need === "page" || !toolLinkOk(tool, page);
      const boxId = `${id}-p${ask ? "a" : ""}`;
      return (
        <div>
          <label htmlFor={boxId} className="field-label">
            Song link {row.kind === "file" ? <span className="ml-1 font-normal text-fg-subtle">(optional)</span> : null}
          </label>
          <input
            id={boxId}
            className="input"
            type="url"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint={ask ? "next" : "done"}
            placeholder={toolInfo(tool).linkExample ?? "https://..."}
            value={row.page}
            maxLength={400}
            disabled={busy}
            onChange={(e) => {
              const suno = looksPasted(row.page, e.target.value) ? findSunoLink(e.target.value) : null;
              // A Suno link pasted here makes it a Suno song after all.
              if (suno && suno.kind !== "other") set({ link: suno.url, linkError: null, page: "", ...(row.kind === "file" ? { tool: "suno" } : { bare: false, tool: null }) });
              else set({ page: e.target.value });
            }}
            aria-invalid={bad || undefined}
            aria-describedby={`${boxId}h`}
            {...(ask ? { "data-ask": "", onKeyDown: toNext } : {})}
          />
          <p id={`${boxId}h`} className={cx("field-hint", bad && page && "text-danger")}>
            {bad && page ? pageWrong(choice ?? "other") : row.kind === "link" ? "People press it to hear the song on its own site." : tool === "other" ? "Link to it anywhere, if it has one." : `Its page on ${toolInfo(tool).label}, if it has one.`}
          </p>
        </div>
      );
    };
    const pickBox = (label: string, among: MySongForFiles[], ask: boolean) => (
      <div>
        <label htmlFor={`${id}-s`} className="field-label">
          {label}
        </label>
        <select id={`${id}-s`} className="input" value={row.pick ?? (plan.songId || (ask ? "" : "new"))} disabled={busy} onChange={(e) => set({ pick: e.target.value || null })}>
          {ask ? <option value="">Choose the song</option> : null}
          <option value="new">A new song</option>
          {among.map((s) => (
            <option key={s.id} value={s.id}>
              {songName(s)}
            </option>
          ))}
        </select>
      </div>
    );

    const mine = targets.filter((s) => toolInfo(s.made_with).id === tool);
    // The song it went with stays in the list, so another take with its name can be made a new song.
    if (song && tool !== "suno" && !mine.includes(song)) mine.push(song);
    const warn = plan.group === "needs";
    return (
      <li className={cx("min-w-0 border-b border-ink-600 last:border-b-0", warn && "bg-warn/[0.06]")}>
        <button type="button" onClick={() => onOpen(open ? null : row.key)} aria-expanded={open} aria-controls={`${id}-more`} className="flex min-h-[4.25rem] w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-ink-800 focus-visible:outline-offset-[-2px] sm:px-4">
          <RowCover row={row} />
          <span className="min-w-0 flex-1">
            <span className={cx("block truncate font-semibold", plan.group === "settled" ? "text-fg-muted" : "text-fg")}>{title}</span>
            <span className={cx("mt-0.5 flex items-start gap-1.5 text-sm leading-snug", warn ? "text-warn" : "text-fg-muted")}>
              {warn ? <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> : plan.group === "ready" || row.state === "done" ? <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden /> : null}
              <span className="min-w-0">{row.state === "working" ? phaseText(row.phase) : row.state === "done" ? "Added" : plan.text}</span>
            </span>
          </span>
          <ChevronDown className={cx("h-5 w-5 shrink-0 text-fg-muted transition-transform", open && "rotate-180")} aria-hidden />
          <span className="sr-only">{open ? "Close details" : "Open details"}</span>
        </button>
        {moving && row.state === "working" ? (
          <progress
            className="radio-progress block h-1 w-full"
            max={100}
            value={row.phase.kind === "copying" ? Math.round(row.phase.fraction * 50) : row.phase.kind === "sending" ? 50 + Math.round(row.phase.fraction * 50) : undefined}
            aria-label={`Progress for ${title}`}
          />
        ) : null}

        {!open && !busy && (askTitle || askLink || askPage || ["which", "file", "name", "elsewhere"].includes(plan.need ?? "")) ? (
          <div className="flex flex-col gap-3 px-3 pb-4 sm:pl-[4.75rem] sm:pr-4">
            {askTitle ? titleBox("Title", true) : null}
            {askLink ? linkBox(true) : null}
            {askPage ? pageBox(true) : null}
            {plan.need === "which" ? pickBox("Which song is it?", plan.among.map((s) => songs.get(s)).filter((s): s is MySongForFiles => Boolean(s)), true) : null}
            {plan.need === "file" && !plan.songId ? (
              <div>
                <Button variant="secondary" size="sm" className="h-11" onClick={() => set({ noFile: true })}>
                  Add it without the file
                </Button>
              </div>
            ) : null}
            {plan.need === "name" ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <Button variant="secondary" size="sm" className="h-11" onClick={() => set({ anyway: true })}>
                  Add it anyway
                </Button>
                <p className="min-w-0 flex-1 basis-52 text-sm text-fg-muted">ONUS may take a look at it before it plays on the radio or in the app.</p>
              </div>
            ) : null}
            {plan.need === "elsewhere" && song ? (
              <Link to={`/songs/${song.id}#song-file`} className="link inline-flex min-h-11 items-center text-sm font-semibold">
                Open {songName(song)} ({toolInfo(song.made_with).label})
              </Link>
            ) : null}
          </div>
        ) : null}

        {open ? (
          <div id={`${id}-more`} className="flex flex-col gap-5 px-3 pb-5 pt-1 sm:pl-[4.75rem] sm:pr-4">
            {row.kind === "file" ? (
              <p className="break-words text-sm text-fg-muted [overflow-wrap:anywhere]">
                {row.name}
                {row.file ? `, ${(row.file.size / 1024 / 1024).toFixed(1)} MB` : ""}
                {row.seconds ? `, ${clockText(row.seconds)}` : ""}
                {row.artist ? `, made by ${row.artist} on Suno` : ""}
              </p>
            ) : null}
            {canChoose(row) ? <OwnTool id={`${id}-m`} value={row.tool ?? (choice !== rest ? choice : null)} rest={rest} options={toolChoices([row])} disabled={busy} onChange={(t) => set({ tool: t })} /> : null}
            {row.kind === "file" && !row.madeSongId && (tool === "suno" || mine.length || row.pick) ? pickBox("This file is", mine, false) : null}
            {makes ? titleBox("Title", false) : null}
            {makes ? (tool === "suno" ? linkBox(false) : pageBox(false)) : null}
            {makes && details ? (
              <>
                <PickCover
                  row={row}
                  disabled={busy}
                  onPick={(cover, coverUrl) => {
                    if (row.coverUrl) URL.revokeObjectURL(row.coverUrl);
                    set({ cover, coverUrl });
                  }}
                />
                <fieldset disabled={busy} className="flex min-w-0 flex-col gap-5">
                  <legend className="sr-only">Details of this song</legend>
                  <DetailsFields value={{ ...details, ...row.own }} onChange={(c) => set({ own: { ...row.own, ...c } })} />
                </fieldset>
              </>
            ) : null}
            {song?.ai_level && !row.madeSongId ? <p className="text-sm text-fg-soft">AI label: {aiLevelInfo(song.ai_level)?.label}</p> : choice === "human" ? <p className="text-sm text-fg-soft">AI label: {aiLevelInfo("no_ai")?.label}</p> : <OwnLabel value={row.level} onChange={(level) => set({ level })} disabled={busy} />}
            {row.kind === "file" ? (
              <div className="flex flex-col gap-1">
                {noRadio ? (
                  <p className="py-2 text-sm text-fg-soft">Won't play on ONUS Radio. {noRadio}</p>
                ) : (
                  <Tick checked={row.onRadio} disabled={busy} onChange={(onRadio) => set({ onRadio })}>
                    Play it on ONUS Radio
                  </Tick>
                )}
                <Tick checked={row.explicit} disabled={busy} onChange={(explicit) => set({ explicit })}>
                  Explicit lyrics
                </Tick>
                {row.noFile || row.problem ? (
                  <Tick checked={row.noFile} disabled={busy} onChange={(noFile) => set({ noFile })}>
                    Add it without the file
                  </Tick>
                ) : null}
              </div>
            ) : null}
            {!busy ? (
              <div>
                <Button variant="secondary" size="sm" className="h-11" onClick={() => onRemove(row.key)}>
                  Leave this song out
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </li>
    );
  },
  (a, b) =>
    a.row === b.row &&
    a.held === b.held &&
    a.open === b.open &&
    a.locked === b.locked &&
    a.songs === b.songs &&
    a.targets === b.targets &&
    a.choice === b.choice &&
    a.rest === b.rest &&
    a.details === b.details &&
    a.noRadio === b.noRadio &&
    a.plan.group === b.plan.group &&
    a.plan.need === b.plan.need &&
    a.plan.text === b.plan.text &&
    a.plan.among.join() === b.plan.among.join() &&
    a.plan.songId === b.plan.songId &&
    a.plan.withFile === b.plan.withFile,
);

/** A tick box on a row as tall as a thumb. */
export function Tick({ checked, onChange, disabled, children }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; children: ReactNode }) {
  return (
    <label className={cx("flex min-h-11 items-center gap-3 text-sm text-fg", disabled ? "opacity-70" : "cursor-pointer")}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 shrink-0 accent-[#D7FF3F]" />
      <span>{children}</span>
    </label>
  );
}
