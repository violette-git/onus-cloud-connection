import type { ReactNode } from "react";
import { RefreshCw, WifiOff, AlertTriangle } from "lucide-react";
import { friendlyError, isNetworkError } from "../lib/errors";
import { Button, cx } from "./ui";

export function EmptyState({
  icon,
  title,
  body,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex flex-col items-center rounded-card border border-dashed border-ink-500 bg-ink-900/60 px-6 py-12 text-center", className)}>
      {icon && <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full border border-ink-500 bg-ink-800 text-fg-muted">{icon}</div>}
      <h3 className="text-base font-semibold">{title}</h3>
      {body && <p className="mt-1.5 max-w-md text-sm text-fg-muted">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry, className, compact = false }: { error: unknown; onRetry?: () => void; className?: string; compact?: boolean }) {
  const offline = isNetworkError(error);
  const Icon = offline ? WifiOff : AlertTriangle;
  return (
    <div
      role="status"
      className={cx(
        "flex flex-col items-center rounded-card border border-ink-600 bg-ink-900/60 text-center",
        compact ? "px-5 py-8" : "px-6 py-12",
        className,
      )}
    >
      <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full border border-warn/30 bg-warn/10 text-warn">
        <Icon className="h-5 w-5" aria-hidden />
      </div>
      <h3 className="text-base font-semibold">{offline ? "Can't reach ONUS right now" : "Something went wrong"}</h3>
      <p className="mt-1.5 max-w-md text-sm text-fg-muted">{friendlyError(error)}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-5" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Try again
        </Button>
      )}
    </div>
  );
}

export function SkeletonCards({ count = 3, className }: { count?: number; className?: string }) {
  return (
    <div className={cx("grid gap-4 sm:grid-cols-2 lg:grid-cols-3", className)} aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card p-5">
          <div className="skeleton h-4 w-2/3" />
          <div className="skeleton mt-3 h-3 w-1/3" />
          <div className="mt-6 flex gap-2">
            <div className="skeleton h-5 w-14" />
            <div className="skeleton h-5 w-16" />
          </div>
          <div className="skeleton mt-6 h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function PageLoading() {
  return (
    <div className="container-onus py-16" aria-busy="true">
      <div className="skeleton h-8 w-1/2 max-w-sm" />
      <div className="skeleton mt-4 h-4 w-2/3 max-w-lg" />
      <div className="skeleton mt-10 h-48 w-full" />
    </div>
  );
}
