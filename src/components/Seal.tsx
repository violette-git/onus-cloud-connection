import { useId, useMemo } from "react";
import { sealSvg } from "../lib/seal";
import { cx } from "./ui";

/**
 * The flare wax seal of a sealed song, made from the ONUS mark. When open, its two halves slide
 * apart along the mark's S-curve (CSS in index.css, only when motion is allowed; otherwise they
 * are simply apart). Decorative and aria-hidden: the page's words say whether it is sealed or
 * opened. Hidden in Simpler look, where the page shows a plain icon instead.
 */
export function Seal({ open = false, label, stamp = false, className }: { open?: boolean; label?: string; stamp?: boolean; className?: string }) {
  // Only a press slides the halves (stamp); a seal that loads already open just shows open.
  const raw = useId();
  const id = `seal${raw.replace(/[^a-zA-Z0-9]/g, "")}`;
  const html = useMemo(() => sealSvg(id), [id]);
  return (
    <span className={cx("seal-wrap relative mx-auto block", className)} aria-hidden>
      <span className="seal block" data-open={open || undefined} data-animate={stamp || undefined} dangerouslySetInnerHTML={{ __html: html }} />
      {label && (
        <span className="absolute inset-x-0 -bottom-2 flex justify-center">
          <span key={label} className={cx("tape", stamp && "moving:animate-stamp")}>
            {label}
          </span>
        </span>
      )}
    </span>
  );
}
