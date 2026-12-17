import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import { cx } from "./ui";

type ToastTone = "error" | "success" | "info";
interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastApi {
  show: (message: string, tone?: ToastTone) => void;
  error: (message: string) => void;
  success: (message: string) => void;
}

const noop: ToastApi = { show: () => undefined, error: () => undefined, success: () => undefined };
const ToastContext = createContext<ToastApi>(noop);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setItems((list) => list.filter((t) => t.id !== id)), []);
  const show = useCallback((message: string, tone: ToastTone = "info") => {
    const id = nextId.current++;
    setItems((list) => [...list.slice(-2), { id, message, tone }]);
  }, []);
  const api = useMemo<ToastApi>(() => ({ show, error: (m) => show(m, "error"), success: (m) => show(m, "success") }), [show]);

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

function ToastView({ item, onDismiss }: { item: ToastItem; onDismiss: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onDismiss, 4500);
    return () => window.clearTimeout(t);
  }, [onDismiss]);
  const Icon = item.tone === "error" ? AlertTriangle : CheckCircle2;
  return (
    <div
      role={item.tone === "error" ? "alert" : "status"}
      className="pointer-events-auto flex w-full max-w-sm animate-pop-in items-start gap-3 rounded-card border border-ink-500 bg-ink-850 px-4 py-3 text-sm shadow-2xl"
    >
      <Icon className={cx("mt-0.5 h-4 w-4 shrink-0", item.tone === "error" ? "text-danger" : "text-success")} aria-hidden />
      <p className="min-w-0 flex-1 text-fg-soft">{item.message}</p>
      <button type="button" onClick={onDismiss} className="-mr-1 rounded p-0.5 text-fg-subtle hover:text-fg" aria-label="Dismiss">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function useToast(): ToastApi {
  return useContext(ToastContext);
}
