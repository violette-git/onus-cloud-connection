import { createElement, useMemo, type ReactNode } from "react";
import { plateTree, type SvgNode } from "../lib/plate";
import { cx } from "./ui";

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
 * Generative two-ink cover art for a song that has no cover image (ONUS never shows Suno's).
 * Decorative: aria-hidden, so the song title must be real text nearby. Fixed square box, so
 * no layout shift. Simpler look swaps the pattern for one flat shape (index.css, .cp-flat).
 */
export function CoverPlate({
  seed,
  title,
  className,
  cut = "sm",
  children,
}: {
  seed: string;
  title?: string;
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
  return (
    <span className={cx("cover-plate block aspect-square shrink-0", round, children ? "relative" : undefined, className)} aria-hidden>
      <span className={cx("block h-full w-full overflow-hidden bg-ink-900", round)}>{svg}</span>
      {children}
    </span>
  );
}
