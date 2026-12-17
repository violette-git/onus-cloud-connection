import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Ticket, Users, ArrowUpRight } from "lucide-react";
import type { CollabPost, ProfileMini, SongRequest } from "../lib/types";
import { displayName, formatDate, formatTokens, timeAgo } from "../lib/format";
import { STATUS_LABEL } from "../lib/constants";
import { Avatar } from "./Avatar";
import { StatusBadgeTone } from "./StatusStepper";
import { Badge, Tag, cx } from "./ui";

export function PersonLine({ profile, suffix, size = "xs" }: { profile: ProfileMini | null | undefined; suffix?: string; size?: "xs" | "sm" }) {
  return (
    <span className="flex min-w-0 items-center gap-2 text-sm text-fg-muted">
      <Avatar profile={profile} size={size} />
      <span className="min-w-0 truncate">
        <span className="text-fg-soft">{displayName(profile)}</span>
        {suffix && <span className="font-mono text-xs text-fg-muted"> · {suffix}</span>}
      </span>
    </span>
  );
}

export function TagList({ tags, max = 4 }: { tags: string[] | null | undefined; max?: number }) {
  const list = tags ?? [];
  if (!list.length) return null;
  const shown = list.slice(0, max);
  return (
    <div className="flex flex-wrap gap-1.5">
      {shown.map((t) => (
        <Tag key={t}>{t}</Tag>
      ))}
      {list.length > max && <Tag>+{list.length - max}</Tag>}
    </div>
  );
}

export function RequestCard({ request, showStatus = false, chipIn = false }: { request: SongRequest; showStatus?: boolean; chipIn?: boolean }) {
  return (
    <Link to={`/requests/${request.id}`} className="card card-hover group flex h-full flex-col p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
      <div className="flex items-start justify-between gap-3">
        <h3 className="line-clamp-2 text-lg font-bold leading-snug text-fg">{request.title}</h3>
        {showStatus ? (
          <Badge tone={StatusBadgeTone(request.status)} className="shrink-0">
            {STATUS_LABEL[request.status]}
          </Badge>
        ) : (
          <ArrowUpRight className="h-4 w-4 shrink-0 text-fg-subtle transition-colors group-hover:text-accent-text" aria-hidden />
        )}
      </div>
      {chipIn && (
        <p className="mt-2">
          <Badge tone="accent">
            <Users className="h-3 w-3" aria-hidden /> Chip-In
          </Badge>
          <span className="sr-only"> A group song: people can pledge song tokens and a memory.</span>
        </p>
      )}
      {request.occasion && <p className="mt-1 truncate text-sm text-fg-muted">For: {request.occasion}</p>}
      <div className="mt-4">
        <TagList tags={request.genres} />
      </div>
      <div className="mt-auto pt-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
          <span className={cx("inline-flex items-center gap-1.5", request.budget_tokens === null ? "text-fg-muted" : "font-medium text-fg")}>
            <Ticket className="h-3.5 w-3.5 text-fg-subtle" aria-hidden />
            {formatTokens(request.budget_tokens, "Open token budget")}
          </span>
          {request.deadline && (
            <span className="inline-flex items-center gap-1.5 text-fg-muted">
              <CalendarDays className="h-3.5 w-3.5 text-fg-subtle" aria-hidden />
              Due {formatDate(request.deadline)}
            </span>
          )}
        </div>
        <div className="mt-4 border-t border-ink-600 pt-4">
          <PersonLine profile={request.requester} suffix={timeAgo(request.created_at)} />
        </div>
      </div>
    </Link>
  );
}

export function CollabCard({ post }: { post: CollabPost }) {
  return (
    <Link to={`/collabs/${post.id}`} className="card card-hover group flex h-full flex-col p-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
      <div className="flex items-start justify-between gap-3">
        <h3 className="line-clamp-2 text-lg font-bold leading-snug text-fg">{post.title}</h3>
        {post.status === "closed" ? (
          <Badge className="shrink-0">Closed</Badge>
        ) : (
          <ArrowUpRight className="h-4 w-4 shrink-0 text-fg-subtle transition-colors group-hover:text-accent-text" aria-hidden />
        )}
      </div>
      <p className="mt-2 line-clamp-2 text-sm text-fg-muted">{post.description}</p>
      {(post.looking_for?.length ?? 0) > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          <Users className="mr-0.5 h-3.5 w-3.5 text-fg-subtle" aria-label="Looking for" />
          {post.looking_for!.map((l) => (
            <Badge key={l} tone="accent">
              {l}
            </Badge>
          ))}
        </div>
      )}
      <div className="mt-auto pt-5">
        <TagList tags={post.genres} max={3} />
        <div className="mt-4 border-t border-ink-600 pt-4">
          <PersonLine profile={post.author} suffix={timeAgo(post.created_at)} />
        </div>
      </div>
    </Link>
  );
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-3">{eyebrow}</p>}
        <h1 className="text-[2.5rem] font-extrabold leading-[0.95] sm:text-5xl">{title}</h1>
        <span className="tape-rule" aria-hidden />
        {description && <p className="mt-4 max-w-2xl text-fg-soft">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/**
 * One choice on a hub page (Make, Play): an icon, a title, one or two sentences and a
 * short link that says where it goes. The same shape on both hubs, so people learn it once.
 */
export function HubCard({ to, icon, title, body, cta }: { to: string; icon: ReactNode; title: string; body: string; cta: string }) {
  return (
    <li className="card card-hover flex flex-col p-5 sm:p-6">
      <span className="stamp mb-4">{icon}</span>
      <h2 className="text-xl font-[750]">{title}</h2>
      <p className="mt-1.5 flex-1 text-sm text-fg-muted">{body}</p>
      <Link to={to} className="link mt-4 inline-flex min-h-[28px] items-center text-sm font-semibold">
        {cta}
      </Link>
    </li>
  );
}
