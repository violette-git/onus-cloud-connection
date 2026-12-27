import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { useAuth } from "../auth/AuthProvider";

const PREFIX = "onus:draft:";
/** What open forms hold right now: a form that takes another's place (a phone unfolds) starts before the old one can save. */
const open = new Map<string, unknown>();

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** What is saved for a form, without opening it. */
export function peekDraft<T>(uid: string | null | undefined, name: string): T | null {
  return uid ? (load<T | null>(`${PREFIX}${uid}:${name}`, null).value ?? null) : null;
}

/** Keeps something for a form on this device, or forgets it (null). Other pages use this to hand words over. */
export function putDraft(uid: string, name: string, value: unknown): void {
  try {
    if (value === null) storage()?.removeItem(`${PREFIX}${uid}:${name}`);
    else storage()?.setItem(`${PREFIX}${uid}:${name}`, JSON.stringify({ v: value, at: Date.now() }));
  } catch {
    // Storage full or blocked: nothing is kept.
  }
}

/** Removes every saved draft on this device (used on sign out). */
export function clearAllDrafts() {
  open.clear();
  const s = storage();
  if (!s) return;
  for (let i = s.length - 1; i >= 0; i--) {
    const k = s.key(i);
    if (k?.startsWith(PREFIX)) s.removeItem(k);
  }
}

export interface DraftControls<T> {
  /** True when the form opened with text saved from an earlier visit. */
  restored: boolean;
  /** True when the current text is saved on this device. */
  saved: boolean;
  /** Empties the form and forgets the draft. Returns what was there, for Undo. */
  clear: () => T;
  /** Puts back a value (for Undo). */
  restore: (value: T) => void;
}

/**
 * Form state that is also kept in this browser, per signed-in person and per form, so
 * people do not lose what they typed if they leave, get interrupted or the page reloads
 * (COGA: avoid data loss; WCAG 3.3.7). Pass a null key to turn saving off (for example
 * when editing something that already exists).
 */
export function useDraft<T>(name: string | null, initial: T): [T, Dispatch<SetStateAction<T>>, DraftControls<T>] {
  const { user } = useAuth();
  const key = name && user ? `${PREFIX}${user.id}:${name}` : null;
  const initialRef = useRef(initial);
  const initialJson = useRef(JSON.stringify(initial));

  const [state, setState] = useState(() => load(key, initialRef.current));
  // A new key (another song, another person, or sign-in finishing) loads that key's draft.
  let current = state;
  if (state.key !== key) {
    current = load(key, initialRef.current);
    setState(current);
  }
  const { value, restored, saved } = current;
  const valueRef = useRef(value);
  valueRef.current = value;

  const setValue = useCallback<Dispatch<SetStateAction<T>>>((next) => {
    setState((s) => ({ ...s, value: typeof next === "function" ? (next as (prev: T) => T)(s.value) : next }));
  }, []);

  useEffect(() => {
    if (!key) return;
    if (JSON.stringify(value) === initialJson.current) open.delete(key);
    else open.set(key, value);
    const s = storage();
    if (!s) return;
    if (JSON.stringify(value) === initialJson.current) {
      s.removeItem(key);
      setState((st) => (st.saved ? { ...st, saved: false } : st));
      return;
    }
    const t = window.setTimeout(() => {
      try {
        s.setItem(key, JSON.stringify({ v: value, at: Date.now() }));
        setState((st) => (st.key === key && !st.saved ? { ...st, saved: true } : st));
      } catch {
        // Storage full or blocked: the form still works, it just is not kept.
      }
    }, 400);
    return () => window.clearTimeout(t);
  }, [key, value]);

  // The form can go away right after a letter (a phone unfolds, a page changes): what was typed is kept then too.
  const keyRef = useRef(key);
  keyRef.current = key;
  useEffect(
    () => () => {
      if (keyRef.current) open.delete(keyRef.current);
      if (!keyRef.current || JSON.stringify(valueRef.current) === initialJson.current) return;
      try {
        storage()?.setItem(keyRef.current, JSON.stringify({ v: valueRef.current, at: Date.now() }));
      } catch {
        // Storage full or blocked, as above.
      }
    },
    [],
  );

  const clear = useCallback(() => {
    const before = valueRef.current;
    valueRef.current = initialRef.current;
    if (key) {
      open.delete(key);
      storage()?.removeItem(key);
    }
    setState({ key, value: initialRef.current, restored: false, saved: false });
    return before;
  }, [key]);

  const restore = useCallback((v: T) => setValue(v), [setValue]);

  return [value, setValue, { restored, saved, clear, restore }];
}

function load<T>(key: string | null, initial: T): { key: string | null; value: T; restored: boolean; saved: boolean } {
  if (key) {
    if (open.has(key)) return { key, value: open.get(key) as T, restored: true, saved: true };
    const raw = storage()?.getItem(key);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { v?: T } | null;
        if (parsed && typeof parsed === "object" && "v" in parsed) return { key, value: parsed.v as T, restored: true, saved: true };
      } catch {
        // A broken entry is ignored and replaced on the next save.
      }
    }
  }
  return { key, value: initial, restored: false, saved: false };
}
