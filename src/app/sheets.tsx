/**
 * Slide-up sheets. An open sheet is part of the address history (location.state.sheet), so the phone's
 * back button closes it and never leaves the screen underneath.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import { useSpace } from "./shape";

export type SheetName = "comments" | "next" | "queue" | "more" | "addto" | "make" | "sleep" | "wake" | "send" | "repost";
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

/** The screens that are the player itself. */
export const isPlayer = (path: string) => path === "/" || path === "/radio" || path === "/player";

export type BesideView = "list" | "talk";
export interface BesideState {
  /** There is room beside the player (an open fold or bigger). */
  on: boolean;
  view: BesideView;
  list: "next" | "queue";
  /** The song the comments are about, and whether the player has moved on to another one. */
  talk: string | null;
  behind: boolean;
  /** Follows the player again. */
  catchUp: () => void;
  /** Shows the queue (or what is next) or the comments: beside the player when there is room, in a sheet when not. */
  show: (view: BesideView) => void;
  /** Marks the player's own button for what is showing beside it. */
  key: (view: BesideView) => { pressed?: boolean; tone?: "acid" };
  box: RefObject<HTMLElement>;
}

/** Someone is writing in here: a comment box has the cursor or has words in it. */
const writing = (el: HTMLElement | null) => Boolean(el && [...el.querySelectorAll("textarea")].some((t) => t === document.activeElement || t.value.trim()));

/**
 * What sits beside the player on an open fold. The phone's folding turns one into the other: a sheet that
 * is open when the phone opens shows the same thing beside the player, and is a sheet again when it closes.
 * (A comment being typed is kept by its draft, so it is there on both sides.)
 */
export function useBeside(list: "next" | "queue", songId: string | null): BesideState {
  const { open, show: showSheet, close } = useSheet();
  const on = useSpace().shape === "wide";
  const [view, setView] = useState<BesideView>("list");
  const [talk, setTalk] = useState(songId);
  const box = useRef<HTMLElement>(null);
  /** It was a sheet before the phone opened. */
  const wasSheet = useRef(false);
  const was = useRef(false);

  useLayoutEffect(() => {
    if (was.current === on) return;
    was.current = on;
    if (on) {
      wasSheet.current = open?.name === "comments" || open?.name === list;
      if (!open || !wasSheet.current) return;
      setView(open.name === "comments" ? "talk" : "list");
      if (open.id) setTalk(open.id);
      // The sheet's own step in the history goes, so back never seems to do nothing.
      close();
    } else {
      if (!open && view === "talk" && talk) showSheet("comments", talk);
      else if (!open && view === "list" && wasSheet.current) showSheet(list);
      wasSheet.current = false;
    }
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps

  // The comments follow the song, but never away from under someone who is writing one.
  useLayoutEffect(() => {
    if (!writing(box.current)) setTalk(songId);
  }, [songId]);

  const show = (v: BesideView) => {
    if (!on) return v === "list" ? showSheet(list) : songId ? showSheet("comments", songId) : undefined;
    wasSheet.current = false;
    setView(v);
    if (v === "talk" && !writing(box.current)) setTalk(songId);
  };
  return { on, view, list, talk, behind: talk !== songId, catchUp: () => setTalk(songId), show, key: (v) => (on ? { pressed: view === v, tone: "acid" } : {}), box };
}

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** beside: this one has a place next to the player on an open fold (useBeside), so it is not drawn over it there. */
export function Sheet({ title, note, onClose, tall = false, beside = false, children }: { title: ReactNode; note?: ReactNode; onClose: () => void; tall?: boolean; beside?: boolean; children: ReactNode }) {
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
    <div className="oa-over" data-beside={beside || undefined}>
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
