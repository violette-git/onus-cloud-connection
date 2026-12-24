/**
 * Slide-up sheets. An open sheet is part of the address history (location.state.sheet), so the phone's
 * back button closes it and never leaves the screen underneath.
 */
import { useCallback, useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { X } from "lucide-react";

export type SheetName = "comments" | "next" | "queue" | "more" | "addto" | "make";
export interface OpenSheet {
  name: SheetName;
  /** The song the sheet is about, when it is about one. */
  id?: string;
}
interface NavState {
  sheet?: OpenSheet;
}

export function useSheet() {
  const navigate = useNavigate();
  const location = useLocation();
  const open = (location.state as NavState | null)?.sheet ?? null;
  const show = useCallback(
    (name: SheetName, id?: string) => {
      // One sheet at a time: going from More to Add to a playlist swaps them, so back closes both.
      navigate(location.pathname + location.search, { state: { sheet: { name, id } }, replace: Boolean(open), preventScrollReset: true });
    },
    [navigate, location.pathname, location.search, open],
  );
  const close = useCallback(() => navigate(-1), [navigate]);
  /** Leaves for another screen, so back from there does not reopen the sheet. */
  const leave = useCallback((to: string) => navigate(to, { replace: Boolean(open) }), [navigate, open]);
  return { open, show, close, leave };
}

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Sheet({ title, note, onClose, tall = false, children }: { title: ReactNode; note?: ReactNode; onClose: () => void; tall?: boolean; children: ReactNode }) {
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    box.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      // A dialog opened from the sheet (new playlist, give heat) handles its own keys.
      if (document.querySelector('[aria-modal="true"]:not(.oa-sheet)')) return;
      if (e.key === "Escape") closeRef.current();
      if (e.key !== "Tab" || !box.current) return;
      const items = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null);
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      before?.focus?.({ preventScroll: true });
    };
  }, []);

  // Drag the handle: down closes, up opens it fully.
  const drag = useRef<{ y: number; d: number } | null>(null);
  const settle = () => {
    const el = box.current;
    const d = drag.current?.d ?? 0;
    drag.current = null;
    if (!el) return;
    el.style.transition = "";
    el.style.transform = "";
    if (d > 90) {
      if (el.dataset.full && d < 260) delete el.dataset.full;
      else closeRef.current();
    } else if (d < -40 && tall) el.dataset.full = "1";
  };

  return createPortal(
    <div className="oa-over">
      <div className="oa-shade" onClick={onClose} aria-hidden />
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="oa-sheet" data-tall={tall || undefined}>
        <div
          className="oa-grab"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest("button")) return;
            drag.current = { y: e.clientY, d: 0 };
            e.currentTarget.setPointerCapture(e.pointerId);
            if (box.current) box.current.style.transition = "none";
          }}
          onPointerMove={(e) => {
            if (!drag.current || !box.current) return;
            drag.current.d = e.clientY - drag.current.y;
            box.current.style.transform = `translateY(${Math.max(drag.current.d, -14)}px)`;
          }}
          onPointerUp={settle}
          onPointerCancel={settle}
        >
          <div className="min-w-0 flex-1">
            <h2 id={titleId}>{title}</h2>
            {note && <p className="oa-note truncate">{note}</p>}
          </div>
          <button type="button" className="oa-tap" onClick={onClose} aria-label="Close">
            <X className="h-6 w-6" aria-hidden />
          </button>
        </div>
        <div className="oa-scroll">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
