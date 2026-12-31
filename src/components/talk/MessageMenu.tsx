import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Copy, CornerUpLeft, Flag, Pencil, Plus, Trash2 } from "lucide-react";
import { friendlyError } from "../../lib/errors";
import { EMOJI_NAMES, MORE_EMOJI, QUICK_EMOJI, menuSpot } from "../../lib/features/messageActions";
import { ConfirmDialog } from "../Dialog";
import { ReportButton } from "../ReportButton";
import { useToast } from "../Toast";
import { cx } from "../ui";
import { useTalkHere } from "./useTalk";

export interface MenuAction {
  label: string;
  icon: ReactNode;
  run: () => void;
  danger?: boolean;
}
const WIDTH = 296;
const icon = "h-[1.15rem] w-[1.15rem]";

/** Everything that opens from a message: the menu, "delete this?" and the report. Once for each conversation. */
export function MessageMenus({ goneWords = "It goes away for everyone.", onReport }: { goneWords?: string; onReport?: (id: string, reason: string) => Promise<void> }) {
  const talk = useTalkHere();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const remove = async () => {
    if (!talk.removing) return;
    setBusy(true);
    setError(null);
    try {
      await talk.remove(talk.removing);
      talk.ask(null);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {talk.menu && <Menu key={talk.menu.item.id} canReport={Boolean(onReport)} />}
      <ConfirmDialog
        open={Boolean(talk.removing)}
        onClose={() => {
          talk.ask(null);
          setError(null);
        }}
        onConfirm={() => void remove()}
        title="Delete this message?"
        description={goneWords}
        confirmLabel="Delete"
        danger
        loading={busy}
        error={error}
      />
      {onReport && talk.reporting && <ReportButton key={talk.reporting.id} opened={() => talk.report(null)} onSend={(why) => onReport(talk.reporting!.id, why)} />}
    </>
  );
}

function Menu({ canReport }: { canReport: boolean }) {
  const talk = useTalkHere();
  const toast = useToast();
  const { item, from, lift } = talk.menu!;
  const panel = useRef<HTMLDivElement>(null);
  const fresh = useRef(false);
  const [all, setAll] = useState(false);
  const [spot, setSpot] = useState<{ top: number; left: number; width: number; lift: number; max: number; end: boolean } | null>(null);
  const mine = talk.marks(item).filter((m) => m.me).map((m) => m.e);

  const copy = () => {
    void navigator.clipboard?.writeText(item.body).then(() => toast.success("Copied"), () => toast.error("Your browser didn't let ONUS copy that."));
  };
  const actions: MenuAction[] = item.gone
    ? []
    : [
        { label: "Reply", icon: <CornerUpLeft className={icon} aria-hidden />, run: () => talk.reply(item) },
        ...(item.mine ? [{ label: "Edit", icon: <Pencil className={icon} aria-hidden />, run: () => talk.edit(item) }] : []),
        ...(item.body ? [{ label: "Copy", icon: <Copy className={icon} aria-hidden />, run: copy }] : []),
        ...(item.mine ? [{ label: "Delete", icon: <Trash2 className={icon} aria-hidden />, run: () => talk.ask(item), danger: true }] : []),
      ];
  if (!item.mine && canReport) actions.push({ label: "Report", icon: <Flag className={icon} aria-hidden />, run: () => talk.report(item), danger: true });
  if (!item.gone) actions.push(...(talk.more?.(item) ?? []));

  // Measured before it is drawn, and again when the emoji unfold, the phone turns or folds, or the keyboard goes.
  useLayoutEffect(() => {
    const put = () => {
      const p = panel.current;
      if (!p) return;
      const v = window.visualViewport;
      const view = { top: v?.offsetTop ?? 0, height: v?.height ?? window.innerHeight };
      const wide = document.documentElement.clientWidth;
      const box = from.getBoundingClientRect();
      const width = Math.min(Math.max(WIDTH, lift ? box.width : 0), wide - 16);
      const end = from.closest<HTMLElement>("[data-side]")?.dataset.side === "end";
      const h = (s: string) => p.querySelector<HTMLElement>(s)?.offsetHeight ?? 0;
      const at = menuSpot(lift ? { top: box.top, height: box.height } : { top: box.bottom + h(".msg-emoji") + 12, height: 0 }, view, h(".msg-emoji"), h(".msg-list"));
      const left = Math.max(8, Math.min(end ? box.right - width : box.left, wide - width - 8));
      setSpot({ ...at, left, width, end });
    };
    put();
    const watch = [window.visualViewport, window].filter(Boolean) as EventTarget[];
    for (const t of watch) t.addEventListener("resize", put);
    return () => {
      for (const t of watch) t.removeEventListener("resize", put);
    };
  }, [from, lift, all]);

  const { close } = talk;
  const closing = useRef(close);
  closing.current = close;
  const ready = Boolean(spot);
  useEffect(() => {
    if (!ready) return;
    const before = document.activeElement as HTMLElement | null;
    // Not for a finger: the first emoji would look picked.
    if (!lift) panel.current?.querySelector<HTMLElement>("button")?.focus();
    else panel.current?.focus({ preventScroll: true });
    const stay = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = stay;
      if (!lift && document.activeElement === document.body) before?.focus?.({ preventScroll: true });
    };
  }, [lift, ready]);

  const pick = (e: string) => {
    talk.react(item, e);
    close();
  };
  const onKey = (e: KeyboardEvent) => {
    const list = [...(panel.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const i = list.indexOf(document.activeElement as HTMLButtonElement);
    const to = e.key === "ArrowDown" || e.key === "ArrowRight" || (e.key === "Tab" && !e.shiftKey) ? i + 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" || e.key === "Tab" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? list.length - 1 : null;
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    } else if (to !== null) list[(to + list.length) % list.length]?.focus();
    else return;
    e.preventDefault();
  };

  return createPortal(
    <div className="msg-menu" data-lift={lift || undefined} data-end={spot?.end || undefined}>
      {/* pointerdown, not click: the finger that opened this is still on the screen */}
      <div className="msg-dim" aria-hidden onPointerDown={close} onContextMenu={(e) => e.preventDefault()} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={item.mine ? "Your message" : `Message from ${item.name}`}
        tabIndex={-1}
        onKeyDown={onKey}
        onPointerDownCapture={() => (fresh.current = true)}
        onPointerDown={(e) => e.target === e.currentTarget && close()}
        onClickCapture={(e) => {
          // Letting go of the hold can land on a button that opened under the finger. Only a new press counts.
          if (!lift || fresh.current || e.detail === 0) return;
          e.preventDefault();
          e.stopPropagation();
        }}
        className="msg-panel"
        style={spot ? { top: spot.top, left: spot.left, width: spot.width, maxHeight: spot.max } : { visibility: "hidden", width: WIDTH }}
      >
        {!item.gone && (
          <div className="msg-emoji" role="group" aria-label="Add an emoji">
            {[...QUICK_EMOJI, ...(all ? MORE_EMOJI : [])].map((e) => (
              <button key={e} type="button" aria-label={EMOJI_NAMES[e]} aria-pressed={mine.includes(e)} onClick={() => pick(e)}>
                {e}
              </button>
            ))}
            {!all && (
              <button type="button" aria-label="More emoji" onClick={() => setAll(true)}>
                <Plus className="h-5 w-5" aria-hidden />
              </button>
            )}
          </div>
        )}
        {lift && spot && spot.lift > 0 && <Lifted from={from} height={spot.lift} />}
        <div className="msg-list">
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              className={cx(a.danger && "text-danger")}
              onClick={() => {
                close();
                a.run();
              }}
            >
              {a.icon} {a.label}
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** A still copy of the message, drawn above the dimmed page. */
function Lifted({ from, height }: { from: HTMLElement; height: number }) {
  const at = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const copy = from.cloneNode(true) as HTMLElement;
    for (const x of copy.querySelectorAll("iframe, audio, video, script, .msg-more")) x.remove(); // a copied player would start again
    for (const x of [copy, ...copy.querySelectorAll("[id], [data-testid]")]) for (const a of ["id", "data-testid"]) x.removeAttribute(a);
    copy.style.transform = "";
    copy.style.width = `${from.offsetWidth}px`;
    at.current?.setAttribute("inert", "");
    at.current?.replaceChildren(copy);
  }, [from]);
  return <div ref={at} aria-hidden className="msg-lifted" style={{ height }} />;
}
