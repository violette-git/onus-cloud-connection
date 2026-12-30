/**
 * Site errors for the owner console (contract: log_client_error). Catches uncaught errors and
 * promise rejections in the browser, plus an ErrorBoundary that shows a friendly card instead of
 * a blank page when a screen crashes. Each one is sent with supabase.rpc('log_client_error') with
 * the route pattern (no ids), the release and the random browser id; never a name or an email.
 * The same message is sent at most once a minute. Browser extension errors and ResizeObserver
 * loop noise are ignored. Nothing is sent when usage counts are off (Do Not Track or Settings).
 */
import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { supabase } from "./supabase";
import { anonId, trackingOff } from "./track";
import { isOwnComputer, normalizePath } from "./trackCore";
import { Button } from "../components/ui";
import { setHiddenErrorReporter } from "./errors";
import { freshReload, installChunkReload, isChunkLoadError, reloadOnce } from "./chunkReload";

const RELEASE = (import.meta.env.VITE_RELEASE as string | undefined) || "web";
const DEDUPE_MS = 60_000;
const lastSent = new Map<string, number>();

const EXTENSION = /(chrome|moz|safari|safari-web|ms-browser)-extension:\/\//i;
const NOISE = [/ResizeObserver loop/i, /^Script error\.?$/i];

/** True for errors that are not the site's own (extensions, ResizeObserver noise, opaque cross-origin errors). */
export function ignorableError(message: string, stack?: string, filename?: string): boolean {
  if (!message) return true;
  if (NOISE.some((re) => re.test(message))) return true;
  if (EXTENSION.test(stack ?? "") || EXTENSION.test(filename ?? "")) return true;
  return false;
}

function describe(reason: unknown): { message: string; stack?: string } {
  if (reason instanceof Error) return { message: `${reason.name && reason.name !== "Error" ? `${reason.name}: ` : ""}${reason.message}`, stack: reason.stack };
  if (typeof reason === "string") return { message: reason };
  try {
    return { message: JSON.stringify(reason) ?? String(reason) };
  } catch {
    return { message: String(reason) };
  }
}

/** Send one error. Never throws. */
export function reportError(reason: unknown, extra?: { filename?: string; componentStack?: string }): void {
  try {
    if (typeof window === "undefined" || import.meta.env.SSR || import.meta.env.DEV || trackingOff() || isOwnComputer(window.location.hostname)) return;
    const { message, stack } = describe(reason);
    const msg = (message || "Unknown error").trim().slice(0, 300);
    if (ignorableError(msg, stack, extra?.filename)) return;
    const now = Date.now();
    const prev = lastSent.get(msg);
    if (prev && now - prev < DEDUPE_MS) return;
    lastSent.set(msg, now);
    if (lastSent.size > 200) lastSent.clear();
    const fullStack = [stack, extra?.componentStack].filter(Boolean).join("\n").slice(0, 4000) || undefined;
    void supabase
      .rpc("log_client_error", {
        p: { source: "web", message: msg, stack: fullStack, path: normalizePath(window.location.pathname), release: RELEASE, anon_id: anonId() },
      })
      .then(
        () => undefined,
        () => undefined,
      );
  } catch {
    /* reporting is best effort */
  }
}

let installed = false;

/** Listen for uncaught errors and rejections. Call once from main.tsx. */
export function installErrorCapture(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  // When friendlyError swaps raw database text for a plain sentence, keep the raw text in the error log.
  setHiddenErrorReporter((err) => {
    const e = err as { message?: string; code?: string; details?: string; hint?: string } | null;
    const parts = [e?.code, e?.message, e?.details, e?.hint].filter((x) => typeof x === "string" && x.trim());
    reportError(new Error(`Shown to the user as a plain message: ${parts.join(" | ") || String(err)}`.slice(0, 300)));
  });
  window.addEventListener("error", (e: ErrorEvent) => {
    // Resource load errors (img, script) have no message; skip them.
    if (!e.message && !e.error) return;
    reportError(e.error ?? e.message, { filename: e.filename });
  });
  window.addEventListener("unhandledrejection", (e: PromiseRejectionEvent) => {
    if (isChunkLoadError(e.reason) && reloadOnce()) return;
    reportError(e.reason);
  });
  installChunkReload();
}

/** Shows a friendly card with a Reload button when a screen crashes, and reports the error. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean; update: boolean; reloading: boolean }> {
  state = { failed: false, update: false, reloading: false };

  static getDerivedStateFromError(error: unknown): { failed: boolean; update: boolean } {
    return { failed: true, update: isChunkLoadError(error) };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // A file from another version of ONUS: reload once (never loops), and only report it if that is not possible.
    if (isChunkLoadError(error) && reloadOnce()) {
      this.setState({ reloading: true });
      return;
    }
    reportError(error, { componentStack: info.componentStack ?? undefined });
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="container-onus py-16 sm:py-20">
        <div role="alert" className="mx-auto flex max-w-md flex-col items-center rounded-card border border-ink-600 bg-ink-900/70 px-6 py-12 text-center">
          <div className="mb-4 flex h-10 w-10 items-center justify-center border-[1.5px] border-warn/70 text-warn">
            <AlertTriangle className="h-5 w-5" aria-hidden />
          </div>
          <h1 className="text-xl font-extrabold">{this.state.update ? (this.state.reloading ? "Loading the new ONUS" : "ONUS just updated") : "This page hit a snag"}</h1>
          <p className="mt-2 text-sm text-fg-muted">
            {this.state.update
              ? this.state.reloading
                ? "A new version just went live, so this page is reloading."
                : "A new version just went live. Reload to get it. If it still won't load, wait a minute and reload again."
              : "Something on this screen stopped working. Reloading usually fixes it. We have a note of it."}
          </p>
          <Button className="mt-6" onClick={() => (this.state.update ? freshReload() : window.location.reload())}>
            <RefreshCw className="h-4 w-4" aria-hidden /> Reload
          </Button>
        </div>
      </div>
    );
  }
}
