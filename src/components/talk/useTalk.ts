import { createContext, useContext, useRef, useState, type RefObject } from "react";
import { friendlyError } from "../../lib/errors";
import { deleteMessage, editMessage, pressMarks, reactMessage, type Mark, type TalkKind } from "../../lib/features/messageActions";
import { useToast } from "../Toast";
import type { MenuAction } from "./MessageMenu";

/** One message, as the menu, the swipe and the reply line need it. The same for all four kinds. */
export interface TalkItem {
  /** Its id, or a party message's key. */
  id: string;
  body: string;
  mine: boolean;
  /** Who wrote it. */
  name: string;
  hasSong?: boolean;
  /** Taken away by its writer: only a report is left. */
  gone?: boolean;
  marks: Mark[];
}
export type TalkChange = "edit" | "delete" | "react";
interface Open {
  item: TalkItem;
  /** The message on the page, which the menu lifts up, or the button that opened it. */
  from: HTMLElement;
  lift: boolean;
}

export interface Talk {
  kind: TalkKind;
  /** Signed out: the emoji show, nothing can be pressed. */
  on: boolean;
  menu: Open | null;
  open: (item: TalkItem, from: HTMLElement, lift: boolean) => void;
  close: () => void;
  replyTo: TalkItem | null;
  reply: (item: TalkItem) => void;
  /** The message being changed, with its words so far. */
  editing: { item: TalkItem; text: string } | null;
  edit: (item: TalkItem) => void;
  setText: (text: string) => void;
  /** Saves the change. Gives back what went wrong, or null. */
  save: () => Promise<string | null>;
  /** Leaves reply or edit. */
  clear: () => void;
  removing: TalkItem | null;
  ask: (item: TalkItem | null) => void;
  remove: (item: TalkItem) => Promise<void>;
  reporting: TalkItem | null;
  report: (item: TalkItem | null) => void;
  react: (item: TalkItem, emoji: string) => void;
  marks: (item: TalkItem) => Mark[];
  /** The box you write in. */
  box: RefObject<HTMLTextAreaElement & HTMLInputElement>;
  /** More for the menu, by the page: Hide for an admin, Report at a party. */
  more?: (item: TalkItem) => MenuAction[];
}

const TalkContext = createContext<Talk | null>(null);
export const TalkProvider = TalkContext.Provider;
export const useTalkHere = (): Talk => useContext(TalkContext)!;

/** Moves to the box with the cursor at the end. Has to run inside the press, or a phone keeps its keyboard down. */
function toBox(box: RefObject<HTMLTextAreaElement & HTMLInputElement>) {
  const el = box.current;
  if (!el) return;
  el.focus();
  window.requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length));
}

/** `changed` looks at the conversation again; its promise ends when the new messages are on the page. */
export function useTalk(kind: TalkKind, on: boolean, changed: (what: TalkChange) => Promise<unknown>, more?: Talk["more"]): Talk {
  const toast = useToast();
  const [menu, setMenu] = useState<Open | null>(null);
  const [replyTo, setReply] = useState<TalkItem | null>(null);
  const [editing, setEditing] = useState<Talk["editing"]>(null);
  const [removing, ask] = useState<TalkItem | null>(null);
  const [reporting, report] = useState<TalkItem | null>(null);
  /** Emoji pressed a moment ago, by message, until the answer is in the list. */
  const [pressed, setPressed] = useState<Record<string, Record<string, boolean>>>({});
  const box = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  const marks = (item: TalkItem) => (pressed[item.id] ? pressMarks(item.marks, pressed[item.id]!) : item.marks);

  return {
    kind, on, menu, replyTo, editing, removing, reporting, ask, report, box, more, marks,
    open: (item, from, lift) => setMenu({ item, from, lift }),
    close: () => setMenu(null),
    reply: (item) => {
      setEditing(null);
      setReply(item);
      toBox(box);
    },
    edit: (item) => {
      setReply(null);
      setEditing({ item, text: item.body });
      toBox(box);
    },
    setText: (text) => setEditing((e) => e && { ...e, text }),
    clear: () => {
      setReply(null);
      setEditing(null);
    },
    save: async () => {
      if (!editing) return null;
      const text = editing.text.trim();
      if (!text && !editing.item.hasSong) return "Write something first, or delete the message.";
      try {
        if (text !== editing.item.body) {
          await editMessage(kind, editing.item.id, text);
          await changed("edit");
        }
        setEditing(null);
        return null;
      } catch (err) {
        return friendlyError(err);
      }
    },
    remove: async (item) => {
      await deleteMessage(kind, item.id);
      if (editing?.item.id === item.id) setEditing(null);
      if (replyTo?.id === item.id) setReply(null);
      await changed("delete");
    },
    react: (item, emoji) => {
      const turnOn = !marks(item).some((m) => m.e === emoji && m.me);
      setPressed((p) => ({ ...p, [item.id]: { ...p[item.id], [emoji]: turnOn } }));
      const settle = () =>
        setPressed((p) => {
          if (p[item.id]?.[emoji] !== turnOn) return p; // pressed again meanwhile
          const { [emoji]: _, ...left } = p[item.id]!;
          const { [item.id]: __, ...others } = p;
          return Object.keys(left).length ? { ...others, [item.id]: left } : others;
        });
      reactMessage(kind, item.id, emoji, turnOn)
        .then(() => changed("react"))
        .catch((err) => toast.error(friendlyError(err)))
        .finally(settle);
    },
  };
}
