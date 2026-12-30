import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { CornerUpLeft, MoreHorizontal, X } from "lucide-react";
import { EDGE, EMOJI_NAMES, SWIPE_READY, readMove, swipeAt } from "../../lib/features/messageActions";
import { snippet } from "../../lib/features/chatLogic";
import { cx } from "../ui";
import { useTalkHere, type TalkItem } from "./useTalk";
import "./talk.css";

const HOLD_MS = 420;
const buzz = (ms: number) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* not every phone */
  }
};

/**
 * One message under a finger: hold it for the menu, swipe it to the right to reply. Moving up or down is still scrolling,
 * a short press still opens a song or a link, and the edge of the screen stays the phone's own back gesture. With a mouse
 * or a keyboard the same menu is behind the three dots (MoreButton).
 */
export function MessageRow({ item, side = "start", className, children }: { item: TalkItem; side?: "start" | "end"; className?: string; children: ReactNode }) {
  const talk = useTalkHere();
  const row = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const touch = useRef<{ id: number; x: number; y: number; mode: "wait" | "swipe"; dx: number; hold: number } | null>(null);
  /** The finger that opened the menu or swiped must not also press what is under it. */
  const eat = useRef(false);
  const latest = useRef({ talk, item });
  latest.current = { talk, item };
  const live = talk.on && !(item.gone && (item.mine || talk.kind !== "group"));

  const place = (px: number | null, ready = false) => {
    if (!row.current || !body.current) return;
    row.current.dataset.pull = px === null ? "" : ready ? "ready" : "on";
    body.current.style.transform = px ? `translateX(${px}px)` : "";
    row.current.style.setProperty("--pull", String(Math.min(1, (px ?? 0) / SWIPE_READY)));
  };
  const drop = () => {
    if (touch.current) window.clearTimeout(touch.current.hold);
    touch.current = null;
    place(null);
  };
  useEffect(() => () => window.clearTimeout(touch.current?.hold), []);

  const hold = () => {
    drop();
    eat.current = true;
    buzz(12);
    const { talk: t, item: i } = latest.current;
    if (body.current) t.open(i, body.current, true);
  };
  const down = (e: PointerEvent) => {
    eat.current = false;
    if (e.pointerType === "mouse" || !e.isPrimary || !live) return;
    touch.current = { id: e.pointerId, x: e.clientX, y: e.clientY, mode: "wait", dx: 0, hold: window.setTimeout(hold, HOLD_MS) };
  };
  const move = (e: PointerEvent) => {
    const t = touch.current;
    if (!t || e.pointerId !== t.id) return;
    const dx = e.clientX - t.x;
    if (t.mode === "wait") {
      const what = readMove(dx, e.clientY - t.y);
      if (what === "wait") return;
      if (what === "page" || t.x < EDGE || item.gone) return drop();
      window.clearTimeout(t.hold);
      t.mode = "swipe";
      row.current?.setPointerCapture(e.pointerId);
    }
    const ready = dx >= SWIPE_READY;
    if (ready && t.dx < SWIPE_READY) buzz(8);
    t.dx = dx;
    place(swipeAt(dx), ready);
  };
  const up = (e: PointerEvent) => {
    const t = touch.current;
    if (!t || e.pointerId !== t.id) return;
    const reply = t.mode === "swipe" && t.dx >= SWIPE_READY;
    if (t.mode === "swipe") eat.current = true;
    drop();
    if (reply) talk.reply(item);
  };

  return (
    <div
      ref={row}
      data-msg={item.id}
      data-side={side}
      data-live={live || undefined}
      data-open={talk.menu?.item.id === item.id || undefined}
      className={cx("msg-row group/msg", className)}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={drop}
      onContextMenu={(e: MouseEvent) => {
        // A phone's own menu for a held link or picture would cover ours. A mouse keeps its right click.
        if (touch.current || eat.current) e.preventDefault();
      }}
      onClickCapture={(e) => {
        if (!eat.current) return;
        eat.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <span className="msg-arrow" aria-hidden>
        <CornerUpLeft className="h-4 w-4" />
      </span>
      <div ref={body} className="msg-body">
        {children}
      </div>
    </div>
  );
}

/** The way in for a mouse, a keyboard and a screen reader. On a touch screen it is there but not drawn. */
export function MoreButton({ item, className }: { item: TalkItem; className?: string }) {
  const talk = useTalkHere();
  if (!talk.on || (item.gone && (item.mine || talk.kind !== "group"))) return null;
  const said = item.body ? `: ${snippet(item.body, 40)}` : "";
  return (
    <button type="button" aria-haspopup="dialog" aria-expanded={talk.menu?.item.id === item.id} aria-label={`Reply, emoji and more for ${item.mine ? "your message" : `the message from ${item.name}`}${said}`} onClick={(e) => talk.open(item, e.currentTarget, false)} className={cx("msg-more", className)}>
      <MoreHorizontal className="h-5 w-5" aria-hidden />
    </button>
  );
}

/** The emoji a message has. Press one to add yours or take it back. */
export function Marks({ item, className }: { item: TalkItem; className?: string }) {
  const talk = useTalkHere();
  const marks = talk.marks(item);
  if (!marks.length) return null;
  return (
    <div className={cx("msg-marks", className)} role="group" aria-label="Emoji on this message">
      {marks.map((m) => (
        <button key={m.e} type="button" disabled={!talk.on} aria-pressed={m.me} aria-label={`${EMOJI_NAMES[m.e] ?? m.e}, ${m.n}. ${m.me ? "Take yours back" : "Add yours"}`} onClick={() => talk.react(item, m.e)}>
          <span aria-hidden>{m.e}</span>
          {m.n > 1 && <span aria-hidden>{m.n}</span>}
        </button>
      ))}
    </div>
  );
}

/** Goes to a message on the page and lights it up for a moment. */
function goTo(id: string) {
  const el = document.querySelector<HTMLElement>(`[data-msg="${CSS.escape(id)}"]`);
  if (!el) return;
  el.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  el.dataset.found = "";
  window.setTimeout(() => delete el.dataset.found, 1600);
}

/** The message this one answers, in one line. `parent` is undefined when it is too old to be on the page, or gone. */
export function Quote({ parent }: { parent: Pick<TalkItem, "id" | "name" | "body" | "mine" | "gone" | "hasSong"> | undefined }) {
  if (!parent || parent.gone) return <p className="msg-quote">{parent ? "A deleted message" : "An earlier message"}</p>;
  return (
    <button type="button" className="msg-quote" onClick={() => goTo(parent.id)}>
      <span className="sr-only">Answers </span>
      <b>{parent.mine ? "You" : parent.name}</b> <span>{parent.body ? snippet(parent.body, 80) : parent.hasSong ? "A song" : ""}</span>
    </button>
  );
}

/** Above the box you write in: what you answer or change, and a way out. */
export function TalkBar() {
  const talk = useTalkHere();
  const about = talk.editing?.item ?? talk.replyTo;
  if (!about) return null;
  return (
    <div className="msg-bar" data-testid="talk-bar">
      <span className="min-w-0 flex-1">
        <b className="block">{talk.editing ? "Editing your message" : `Reply to ${about.mine ? "yourself" : about.name}`}</b>
        <span className="block truncate text-fg-muted">{about.body ? snippet(about.body, 90) : "A song"}</span>
      </span>
      <button type="button" onClick={talk.clear} aria-label={talk.editing ? "Stop editing" : "Don't reply"}>
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}

const HINT = "onus:message-hint";
/** Said once on each touch screen, until it is pressed away or used. */
export function TalkHint({ show }: { show: boolean }) {
  const talk = useTalkHere();
  const [seen, setSeen] = useState(() => {
    try {
      return Boolean(localStorage.getItem(HINT)) || !matchMedia("(pointer: coarse)").matches;
    } catch {
      return true;
    }
  });
  // Once the menu is closed again, so nothing moves behind it.
  const opened = useRef(false);
  if (talk.menu) opened.current = true;
  const used = !talk.menu && (opened.current || Boolean(talk.replyTo));
  const done = () => {
    setSeen(true);
    try {
      localStorage.setItem(HINT, "1");
    } catch {
      /* says it again next time */
    }
  };
  useEffect(() => {
    if (used && !seen) done();
  });
  if (seen || !show || !talk.on) return null;
  return (
    <p className="msg-hint">
      <span>Hold a message for emoji, edit and delete. Swipe it right to reply.</span>
      <button type="button" onClick={done}>
        Got it
      </button>
    </p>
  );
}
