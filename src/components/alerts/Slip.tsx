import { useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AtSign, Bell, Heart, MessageCircle, X, type LucideIcon } from "lucide-react";
import type { AlertKind } from "../../lib/features/new/waiting";
import type { ProfileMini } from "../../lib/types";
import { Avatar } from "../Avatar";
import "./alerts.css";

const SIGN: Record<AlertKind, LucideIcon> = { messages: MessageCircle, talk: AtSign, likes: Heart, rest: Bell };

/** One face, or two of several people, or `icon` when nobody is named. */
export function Faces({ people, icon }: { people: ProfileMini[]; icon?: ReactNode }) {
  if (people.length < 2) return people[0] || !icon ? <Avatar profile={people[0] ?? null} size="md" /> : <span className="al-noface">{icon}</span>;
  return (
    <span className="al-faces" aria-hidden>
      <Avatar profile={people[0]!} size="sm" className="absolute left-0 top-0" />
      <Avatar profile={people[1]!} size="sm" className="absolute bottom-0 right-0" />
    </span>
  );
}

export interface SlipProps {
  kind: AlertKind;
  people: ProfileMini[];
  title: string;
  text?: string;
  /** Where a tap goes. Without it the words are not a link. */
  to?: string;
  /** Instead of the sign for its kind. */
  sign?: LucideIcon;
  onOpen?: () => void;
  onClose: () => void;
  /** Buttons or a small form under the words. A slip with something to answer should stay until it is closed. */
  children?: ReactNode;
}

/**
 * The paper slip that drops in at the top. Put it inside <SlipPlace>. It closes with its button or a push upward.
 */
export function Slip({ kind, people, title, text, to, sign, onOpen, onClose, children }: SlipProps) {
  const Sign = sign ?? SIGN[kind];
  const from = useRef<number | null>(null);
  const moved = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const shift = (y: number) => {
    if (box.current) box.current.style.transform = y ? `translateY(${y}px)` : "";
  };
  const inside = (
    <>
      <span className="al-face">
        <Faces people={people} icon={<Sign aria-hidden />} />
        {(people.length > 0 || kind === "messages") && (
          <span className="al-sign">
            <Sign aria-hidden />
          </span>
        )}
      </span>
      <span className="al-words">
        <b>{title}</b>
        {text && <span>{text}</span>}
      </span>
    </>
  );
  return (
    <div
      ref={box}
      className="al-slip"
      data-kind={kind}
      data-testid="slip"
      onPointerDown={(e) => {
        from.current = e.pointerType === "mouse" ? null : e.clientY;
        moved.current = false;
      }}
      onPointerMove={(e) => {
        if (from.current === null) return;
        const y = Math.min(0, e.clientY - from.current);
        if (y < -8) moved.current = true;
        shift(y);
      }}
      onPointerUp={(e) => {
        const y = from.current === null ? 0 : e.clientY - from.current;
        from.current = null;
        if (y < -28) onClose();
        else shift(0);
      }}
      onPointerCancel={() => {
        from.current = null;
        shift(0);
      }}
      onClickCapture={(e) => {
        if (!moved.current) return;
        moved.current = false;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {to ? (
        <Link to={to} className="al-open" onClick={onOpen} draggable={false}>
          {inside}
        </Link>
      ) : (
        <div className="al-open">{inside}</div>
      )}
      <button type="button" className="al-shut" onClick={onClose} aria-label="Close this alert">
        <X aria-hidden />
      </button>
      {children && <div className="al-more">{children}</div>}
    </div>
  );
}

/** Where slips drop in, on every screen of the website and the app. Always there, so a screen reader hears each new one. */
export function SlipPlace({ children }: { children?: ReactNode }) {
  return (
    <div className="al-slips" role="status" aria-live="polite">
      {children}
    </div>
  );
}
