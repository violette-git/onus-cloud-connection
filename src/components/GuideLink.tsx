import { CircleHelp } from "lucide-react";
import { Link } from "react-router-dom";
import { cx } from "./ui";

/** A quiet way from a screen where people get stuck to the guide about it. `to` is the guide's address after /help/. */
export function GuideLink({ to, children, className }: { to: string; children: string; className?: string }) {
  return (
    <Link to={`/help/${to}`} className={cx("inline-flex min-h-[32px] items-center gap-1.5 text-sm text-fg-soft underline decoration-fg-subtle/60 underline-offset-4 hover:text-fg hover:decoration-fg", className)}>
      <CircleHelp className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden />
      {children}
    </Link>
  );
}
