import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { sunoLookup } from "../lib/features/sunoLink";
import { looksPasted, watchBox, type BoxNote } from "../lib/features/new/sunoLink";

/**
 * Turns a short Suno link in a box into the full song link: right after a paste, when the person leaves the box, and
 * on Enter. Give the box `change`, `blur` and `keyDown`; show `note`. Submitting still needs settleSunoLink().
 */
export function useSunoLink(value: string, onChange: (text: string) => void) {
  const now = useRef<string | null>(value);
  const send = useRef(onChange);
  now.current = value;
  send.current = onChange;
  const [note, setNote] = useState<BoxNote | null>(null);
  const check = useMemo(
    () =>
      watchBox(sunoLookup, {
        text: () => now.current,
        swap: (url) => {
          now.current = url;
          send.current(url);
        },
        say: setNote,
      }),
    [],
  );
  // Nothing may be put in a box that is gone (another tool picked, a row removed).
  useEffect(() => {
    now.current = value;
    return () => {
      now.current = null;
    };
  }, []);

  const current = note && note.text === value ? note : null;
  const offline = current?.kind === "failed" && current.problem === "offline";
  useEffect(() => {
    if (!offline) return;
    const again = () => void check(value);
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, [offline, value, check]);

  const change = useCallback(
    (next: string) => {
      const before = now.current ?? "";
      now.current = next;
      send.current(next);
      if (looksPasted(before, next)) void check(next);
    },
    [check],
  );
  const blur = useCallback(() => void check(now.current ?? ""), [check]);
  const keyDown = useCallback((e: KeyboardEvent) => void (e.key === "Enter" && check(now.current ?? "")), [check]);
  return { note: current, change, blur, keyDown };
}
