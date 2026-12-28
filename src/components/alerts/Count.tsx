import type { CSSProperties } from "react";
import { countText } from "../../lib/features/new/waiting";
import "./alerts.css";

/** The number that waits. `on` puts it on the corner of an icon, whose own name says the number for screen readers. */
export function Count({ n, on, style }: { n: number; on?: boolean; style?: CSSProperties }) {
  if (n < 1) return null;
  return (
    // The key stamps it again when the number changes.
    <i key={n} className="al-n" data-on={on || undefined} style={style} aria-hidden>
      {countText(n)}
    </i>
  );
}
