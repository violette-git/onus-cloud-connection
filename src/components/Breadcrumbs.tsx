import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";

export interface Crumb {
  to: string;
  label: string;
}

/**
 * "You are here" trail for detail pages. The links lead back up; the last item
 * names the current page and is not a link.
 */
export function Breadcrumbs({ trail, current }: { trail: Crumb[]; current?: string | null }) {
  return (
    <nav aria-label="You are here">
      <ol className="flex min-w-0 flex-wrap items-center gap-x-1 text-sm text-fg-muted">
        {trail.map((c, i) => (
          <li key={c.to} className="flex min-w-0 items-center gap-1">
            {i > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-fg-subtle" aria-hidden />}
            <Link to={c.to} className="inline-flex min-h-[28px] items-center rounded-md underline decoration-fg-subtle/60 underline-offset-4 hover:text-fg hover:decoration-fg">
              {c.label}
            </Link>
          </li>
        ))}
        {current && (
          <li className="flex min-w-0 max-w-full items-center gap-1">
            <ChevronRight className="h-3.5 w-3.5 shrink-0 text-fg-subtle" aria-hidden />
            <span aria-current="page" className="min-w-0 max-w-[16rem] truncate text-fg-soft sm:max-w-[28rem]" title={current}>
              {current}
            </span>
          </li>
        )}
      </ol>
    </nav>
  );
}
