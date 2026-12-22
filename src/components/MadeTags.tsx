import { createContext, useContext, type ReactNode } from "react";
import { aiTag, madeTag } from "../lib/models";
import { useSongTags, type SongTagFields } from "../hooks/useSongTags";
import { cx } from "./ui";

/**
 * The tag pair for a song: the AI model that made it ("Suno v5", or just "Suno" when the version is not
 * known) and the artist's AI label ("AI", "AI+Human"). Each tag shows only when the song has that data.
 *
 * - inline: text-size chips for rows, captions and players (readable by screen readers).
 * - cover: a stamp over cover art (inside SongCoverPlate, which is aria-hidden, so the inline tags
 *   or the song page carry the same words for screen readers). Sizes follow the cover itself
 *   (index.css, container queries): hidden on tiny plates, small on rows, larger on big covers.
 */
const HiddenCtx = createContext(false);

/**
 * Hides every model and AI tag inside it (covers, rows, players, the song page's badges), for
 * places where they must not show, like a blind AI-or-human listening game: <HideMadeTags>...</HideMadeTags>.
 */
export function HideMadeTags({ hidden = true, children }: { hidden?: boolean; children: ReactNode }) {
  return <HiddenCtx.Provider value={hidden}>{children}</HiddenCtx.Provider>;
}

/** True inside <HideMadeTags>. */
export function useMadeTagsHidden(): boolean {
  return useContext(HiddenCtx);
}

export function MadeTagsView({ song, variant = "inline", className }: { song: SongTagFields | null; variant?: "inline" | "cover"; className?: string }) {
  const hidden = useMadeTagsHidden();
  if (!song || hidden) return null;
  const made = madeTag(song.made_with, song.model_version);
  const model = made?.text ?? null;
  const madeTitle = made ? (made.exact ? `Made with ${made.text}` : `Made with ${made.text}, model version not known`) : "";
  const ai = aiTag(song.ai_level);
  if (!model && !ai) return null;
  if (variant === "cover") {
    return (
      <span className={cx("cover-tags", className)}>
        {model ? <span className="cover-tag cover-tag-model">{model}</span> : null}
        {ai ? <span className="cover-tag cover-tag-ai" data-level={song.ai_level ?? undefined}>{ai.short}</span> : null}
      </span>
    );
  }
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1", className)}>
      {model ? (
        <span className="made-tag made-tag-model" title={madeTitle}>
          <span className="sr-only">Made with </span>
          {model}
        </span>
      ) : null}
      {ai ? (
        <span className="made-tag made-tag-ai" data-level={song.ai_level ?? undefined} title={`The artist's AI label: ${ai.label}`}>
          <span className="sr-only">The artist's AI label: </span>
          {ai.short}
          <span className="sr-only">, {ai.label}</span>
        </span>
      ) : null}
    </span>
  );
}

/** MadeTagsView that looks the song's fields up by id when the caller has only the id. */
export function MadeTags({ id, song, variant, className, hidden }: { id: string | null | undefined; song?: object | null; variant?: "inline" | "cover"; className?: string; hidden?: boolean }) {
  const ctxHidden = useMadeTagsHidden();
  const off = hidden || ctxHidden;
  const tags = useSongTags(off ? null : id, song);
  if (off) return null;
  return <MadeTagsView song={tags} variant={variant} className={className} />;
}
