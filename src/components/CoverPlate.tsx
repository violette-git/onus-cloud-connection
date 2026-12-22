import { createElement, useMemo, useState, type ReactNode } from "react";
import { useSongCover, type CoverSong } from "../lib/cover";
import { plateTree, type SvgNode } from "../lib/plate";
import { cx } from "./ui";
import { MadeTags } from "./MadeTags";

function propName(k: string): string {
  if (k === "class") return "className";
  if (k.startsWith("data-") || k.startsWith("aria-")) return k;
  return k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
}

function toReact(node: SvgNode, key?: number): ReactNode {
  const props: Record<string, unknown> = { key };
  for (const [k, v] of Object.entries(node.a ?? {})) props[propName(k)] = v;
  const kids = node.c?.map((c, i) => toReact(c, i)) ?? [];
  return createElement(node.t, props, node.text ?? null, ...kids);
}

/**
 * Cover art: the cover stored on the song when ONUS has one (coverUrl, see src/lib/cover.ts),
 * drawn over the generative two-ink plate, which shows whenever there is no cover or it fails to load.
 * Decorative: aria-hidden, so the song title must be real text nearby. Fixed square box, so
 * no layout shift. Simpler look swaps the pattern for one flat shape (index.css, .cp-flat).
 */
export function CoverPlate({
  seed,
  title,
  className,
  cut = "sm",
  coverUrl,
  children,
}: {
  seed: string;
  title?: string;
  /** The song's cover image (Suno image host only); the plate shows when missing or broken. */
  coverUrl?: string | null;
  className?: string;
  /** The ONUS cut corners: small on rows and cards, large on the song page. */
  cut?: "sm" | "lg";
  /** Overlays such as the Listening tape and signal bars. */
  children?: ReactNode;
}) {
  const svg = useMemo(() => {
    const tree = plateTree({ seed, title }, "both");
    tree.a = { ...tree.a, width: "100%", height: "100%", focusable: "false", class: "block h-full w-full" };
    return toReact(tree);
  }, [seed, title]);
  const round = cut === "lg" ? "rounded-cut" : "rounded-cut-sm";
  const [broken, setBroken] = useState<string | null>(null);
  const showImg = coverUrl && broken !== coverUrl;
  return (
    <span className={cx("cover-plate block aspect-square shrink-0", round, children ? "relative" : undefined, className)} aria-hidden>
      <span className={cx("relative block h-full w-full overflow-hidden bg-ink-900", round)}>
        {svg}
        {showImg && (
          <img
            src={coverUrl}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setBroken(coverUrl)}
            className="absolute inset-0 h-full w-full object-cover"
          />
        )}
      </span>
      {children}
    </span>
  );
}

/**
 * CoverPlate for an ONUS song: shows its stored cover when there is one (no lookup), with the
 * model and AI tags stamped on it when the song has them (looked up by id when the caller passed
 * only an id). tags={false} leaves them off; <HideMadeTags> around a part of the page hides them all.
 */
export function SongCoverPlate({
  song,
  title,
  className,
  cut,
  tags = true,
  children,
}: {
  song: CoverSong & { made_with?: string | null; model_version?: string | null; ai_level?: string | null };
  title?: string;
  className?: string;
  cut?: "sm" | "lg";
  tags?: boolean;
  children?: ReactNode;
}) {
  const cover = useSongCover(song);
  return (
    <CoverPlate seed={song.id} title={title} className={className} cut={cut} coverUrl={cover}>
      {tags ? <MadeTags id={song.id} song={song} variant="cover" /> : null}
      {children}
    </CoverPlate>
  );
}
