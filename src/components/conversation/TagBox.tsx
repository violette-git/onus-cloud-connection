import { useEffect, useId, useRef, useState, type KeyboardEvent, type TextareaHTMLAttributes } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../../auth/AuthProvider";
import { useDebounced } from "../../hooks/useDebounced";
import { MOST_TAGS, namesIn, putTag, typingTag } from "../../lib/features/new/tags";
import { displayName } from "../../lib/format";
import { supabase } from "../../lib/supabase";
import type { ProfileMini } from "../../lib/types";
import { Avatar } from "../Avatar";
import { cx } from "../ui";

type Person = ProfileMini & { id: string };

/**
 * A comment box that offers people once an @ is typed. The names sit in one row under the box, so a phone's
 * keyboard leaves them in view. Nothing is asked of ONUS before the first @.
 */
export function TagBox({
  value,
  onText,
  on,
  onKeyDown,
  ...rest
}: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange"> & {
  value: string;
  onText: (text: string) => void;
  /** What the comment is about: people in that talk are offered first. */
  on: { kind: "song" | "post"; id: string };
}) {
  const { user } = useAuth();
  const listId = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const row = useRef<HTMLUListElement>(null);
  const [typing, setTyping] = useState<{ at: number; q: string } | null>(null);
  /** The @ someone pressed Escape on. */
  const [closed, setClosed] = useState<number | null>(null);
  const [active, setActive] = useState(0);
  const q = useDebounced(typing?.q ?? "", 150);
  const full = namesIn(value).length > MOST_TAGS;
  const want = Boolean(user) && typing !== null && typing.at !== closed;
  const people = useQuery({
    queryKey: ["tag-people", user?.id, on.kind, on.id, q.toLowerCase()],
    enabled: want,
    staleTime: 60_000,
    retry: 0,
    placeholderData: (was) => was,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("tag_people", { p_q: q, p_song: on.kind === "song" ? on.id : null, p_post: on.kind === "post" ? on.id : null });
      if (error) throw error;
      return (data ?? []) as Person[];
    },
  });
  // Names still on their way for the last letters are only shown while they fit what is typed now.
  const typed = typing?.q.toLowerCase() ?? "";
  const list = want ? (people.data ?? []).filter((p) => !typed || p.handle.toLowerCase().startsWith(typed) || (p.display_name ?? "").toLowerCase().split(" ").some((w) => w.startsWith(typed))) : [];
  const open = list.length > 0;
  const at = Math.min(active, list.length - 1);

  useEffect(() => setActive(0), [typing?.at, typing?.q]);
  useEffect(() => {
    if (open) row.current?.scrollIntoView({ block: "nearest" });
  }, [open]);
  useEffect(() => {
    if (open) row.current?.children[at]?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [open, at]);

  const look = () => {
    const el = box.current;
    const now = el && el.selectionStart === el.selectionEnd ? typingTag(el.value, el.selectionStart) : null;
    setTyping((was) => (was?.at === now?.at && was?.q === now?.q ? was : now));
    if (!now) setClosed(null);
  };
  const pick = (p: Person) => {
    const el = box.current;
    if (!el || !typing) return;
    const next = putTag(value, typing.at, typing.at + 1 + typing.q.length, p.handle);
    onText(next.text);
    setTyping(null);
    // After React has put the new words in the box.
    window.setTimeout(() => {
      el.focus();
      el.setSelectionRange(next.caret, next.caret);
    }, 0);
  };
  const keys = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (open && !e.nativeEvent.isComposing && !e.metaKey && !e.ctrlKey) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        return setActive((at + (e.key === "ArrowDown" ? 1 : list.length - 1)) % list.length);
      }
      if ((e.key === "Enter" && !e.shiftKey) || (e.key === "Tab" && !e.shiftKey)) {
        e.preventDefault();
        return pick(list[at]!);
      }
      if (e.key === "Escape") {
        e.preventDefault();
        // Only the names close, not the sheet or the reply around them.
        e.nativeEvent.stopPropagation();
        return setClosed(typing!.at);
      }
    }
    onKeyDown?.(e);
  };

  return (
    <>
      <textarea
        {...rest}
        ref={box}
        value={value}
        onChange={(e) => {
          onText(e.target.value);
          look();
        }}
        onKeyDown={keys}
        onSelect={look}
        onBlur={() => setTyping(null)}
        autoComplete="off"
        aria-autocomplete="list"
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${at}` : undefined}
      />
      {open && (
        <ul ref={row} id={listId} role="listbox" aria-label="People to tag" data-testid="tag-people" className="-mt-1 flex gap-1.5 overflow-x-auto overscroll-x-contain pb-1 [scrollbar-width:thin]">
          {list.map((p, i) => (
            <li
              key={p.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === at}
              // Keeps the cursor, and a phone's keyboard, in the box.
              onPointerDown={(e) => e.preventDefault()}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(p)}
              className={cx("flex h-11 max-w-[15rem] shrink-0 cursor-pointer select-none items-center gap-2 rounded-full border py-1 pl-1.5 pr-3.5", i === at ? "border-accent bg-accent-soft" : "border-line bg-ink-900 hover:border-fg")}
            >
              <Avatar profile={p} size="sm" />
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-sm font-semibold text-fg">{displayName(p)}</span>
                <span className="block truncate text-xs text-fg-muted">@{p.handle}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <span className="sr-only" role="status">
        {open ? `${list.length} ${list.length === 1 ? "person" : "people"} to tag. Up and down to choose, Enter to tag.` : ""}
      </span>
      {full && <p className="text-xs text-fg-muted">The first {MOST_TAGS} people you name get tagged.</p>}
    </>
  );
}
