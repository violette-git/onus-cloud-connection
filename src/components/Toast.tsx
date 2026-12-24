import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import { cx } from "./ui";

type ToastTone = "error" | "success" | "info";
interface ToastAction {
  label: string;
  onClick: () => void;
}
interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  action?: ToastAction;
}

interface ToastApi {
  show: (message: string, tone?: ToastTone, action?: ToastAction) => void;
  error: (message: string) => void;
  /** An optional action, such as Undo, shows as a button in the message. */
  success: (message: string, action?: ToastAction) => void;
}

const noop: ToastApi = { show: () => undefined, error: () => undefined, success: () => undefined };
const ToastContext = createContext<ToastApi>(noop);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setItems((list) => list.filter((t) => t.id !== id)), []);
  const show = useCallback((message: string, tone: ToastTone = "info", action?: ToastAction) => {
    const id = nextId.current++;
    setItems((list) => [...list.slice(-2), { id, message, tone, action }]);
  }, []);
  const api = useMemo<ToastApi>(() => ({ show, error: (m) => show(m, "error"), success: (m, action) => show(m, "success", action) }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-6 sm:items-end sm:px-6"
      >
        {items.map((t) => (
          <ToastView key={t.id} item={t} onDismiss={() => dismiss(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** How long a success or info message stays. Errors stay until closed. */
const TOAST_MS = 9000;

function ToastView({ item, onDismiss }: { item: ToastItem; onDismiss: () => void }) {
  const [paused, setPaused] = useState(false);
  const sticky = item.tone === "error";
  // The timer restarts after each pause, so a message never vanishes while someone reads it
  // with the pointer on it or keyboard focus in it (COGA: avoid timeouts; WCAG 2.2.1).
  useEffect(() => {
    if (sticky || paused) return;
    const t = window.setTimeout(onDismiss, TOAST_MS);
    return () => window.clearTimeout(t);
  }, [onDismiss, paused, sticky]);
  const Icon = item.tone === "error" ? AlertTriangle : CheckCircle2;
  return (
    <div
      role={item.tone === "error" ? "alert" : "status"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={cx(
        "pointer-events-auto flex w-full max-w-sm moving:animate-pop-in items-start gap-3 rounded-card border bg-ink-850 py-3 pl-4 pr-2 text-sm shadow-2xl",
        item.tone === "error" ? "border-danger/60" : "border-line",
      )}
    >
      <Icon className={cx("mt-0.5 h-4 w-4 shrink-0", item.tone === "error" ? "text-danger" : "text-success")} aria-hidden />
      <p className="min-w-0 flex-1 text-fg-soft">
        {item.tone === "error" && <span className="sr-only">Problem: </span>}
        {item.message}
      </p>
      {item.action && (
        <button
          type="button"
          onClick={() => {
            item.action?.onClick();
            onDismiss();
          }}
          className="-my-1 inline-flex min-h-[32px] shrink-0 items-center rounded-md px-2.5 max-[859px]:-my-2.5 max-[859px]:min-h-11 text-sm font-semibold text-accent-text hover:bg-ink-700"
        >
          {item.action.label}
        </button>
      )}
      <button
        type="button"
        onClick={onDismiss}
        className="-my-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-fg-subtle max-[859px]:-my-2.5 max-[859px]:h-11 max-[859px]:w-11 hover:bg-ink-700 hover:text-fg"
        aria-label="Close message"
        data-tip="Close"
        data-tip-pos="top"
        data-tip-align="end"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}

export function useToast(): ToastApi {
  return useContext(ToastContext);
}
