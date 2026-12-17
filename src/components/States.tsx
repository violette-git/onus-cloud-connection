import type { ReactNode } from "react";
import { RefreshCw, WifiOff, AlertTriangle } from "lucide-react";
import { friendlyError, isNetworkError } from "../lib/errors";
import { Link } from "react-router-dom";
import { Button, cx } from "./ui";
import { SignalBars } from "./OnAir";

/** A tear-off tab on a Dead Air flyer: a real link or button. */
export type FlyerTab = { label: string; icon?: ReactNode } & ({ to: string; onClick?: never } | { onClick: () => void; to?: never });

/**
 * Empty state. The default "card" is a quiet box for small inline empties. The "flyer" variant is
 * the Dead Air flyer for the main boards: a paper flyer taped to the wall, with a condensed headline,
 * one line of body and tear-off tabs at the bottom that are the real actions. Simpler look keeps it straight and plain.
 */
export function EmptyState({
  icon,
  title,
  body,
  action,
  className,
  variant = "card",
  kicker = "Dead air",
  tabs,
  headingLevel,
}: {
  icon?: ReactNode;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
  className?: string;
  variant?: "card" | "flyer";
  /** Flyer only: the small mono line above the headline. */
  kicker?: string;
  /** Flyer only: the tear-off tabs. Use these instead of action, which is drawn for dark backgrounds. */
  tabs?: FlyerTab[];
  /** Defaults to 2 for the flyer (it sits under the page h1) and 3 for the card. 1 is for a flyer that is the whole page (404). */
  headingLevel?: 1 | 2 | 3;
}) {
  if (variant === "flyer") {
    const H = headingLevel === 3 ? "h3" : headingLevel === 1 ? "h1" : "h2";
    return (
      <div className={cx("px-2 pb-4 pt-6 sm:px-6", className)}>
        <div className="flyer">
          <div className="flyer-halftone halftone" aria-hidden />
          <div className="relative px-6 pb-6 pt-7 sm:px-9 sm:pt-9">
            <p className="font-mono text-label font-semibold uppercase text-accent-fg">{kicker}</p>
            <H className="flyer-title mt-2">{title}</H>
            {body && <p className="mt-3 max-w-md text-base leading-relaxed text-accent-fg">{body}</p>}
            {action && !tabs?.length && <div className="mt-5">{action}</div>}
          </div>
          {tabs && tabs.length > 0 && (
            <div className="flyer-tabs">
              {tabs.map((t) =>
                t.to !== undefined ? (
                  <Link key={t.label} to={t.to} className="flyer-tab">
                    {t.icon}
                    {t.label}
                  </Link>
                ) : (
                  <button key={t.label} type="button" onClick={t.onClick} className="flyer-tab">
                    {t.icon}
                    {t.label}
                  </button>
                ),
              )}
            </div>
          )}
        </div>
      </div>
    );
  }
  const H = headingLevel === 2 || headingLevel === 1 ? "h2" : "h3";
  return (
    <div className={cx("flex flex-col items-center rounded-card border border-dashed border-line/70 bg-ink-900/70 px-6 py-12 text-center", className)}>
      {icon && <div className="stamp mb-4">{icon}</div>}
      <H className={cx("text-base font-semibold", H === "h2" && "normal-case stretch-87")}>{title}</H>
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
        "flex flex-col items-center rounded-card border border-ink-600 bg-ink-900/70 text-center",
        compact ? "px-5 py-8" : "px-6 py-12",
        className,
      )}
    >
      <div className="mb-4 flex h-10 w-10 items-center justify-center border-[1.5px] border-warn/70 text-warn">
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
      <p role="status" className="label flex items-center gap-3 text-accent-text">
        <SignalBars className="text-accent-text" />
        <span>Tuning in</span>
        <span className="sr-only">: loading this page</span>
      </p>
      <div className="skeleton mt-6 h-10 w-1/2 max-w-sm" />
      <div className="skeleton mt-4 h-4 w-2/3 max-w-lg" />
      <div className="skeleton mt-10 h-48 w-full" />
    </div>
  );
}
