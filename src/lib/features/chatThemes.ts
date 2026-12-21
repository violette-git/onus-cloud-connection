import { useSyncExternalStore } from "react";

/**
 * Color themes for the chat rooms. Each message sits in its own bubble, each person's name gets
 * a steady color, your own messages get a tint, and messages from Discord get a Discord-blue edge.
 * The choice is kept on this device only (localStorage), like the other display choices.
 *
 * Every text color here passes WCAG AA (4.5:1) on its bubble; scripts/chat-test.mjs checks it.
 */
export type ChatThemeId = "night" | "riso" | "paper" | "dusk";

export interface ChatTheme {
  id: ChatThemeId;
  label: string;
  /** Message area background. */
  bg: string;
  bubble: string;
  border: string;
  text: string;
  muted: string;
  /** Your own messages. */
  mineBubble: string;
  mineEdge: string;
  /** Messages from Discord: the edge and the small tag. */
  discord: string;
  /** Name colors, picked per person. */
  names: readonly string[];
  /** riso: each bubble is tinted with its person's color. */
  tintBubbles?: boolean;
}

export const CHAT_THEMES: readonly ChatTheme[] = [
  {
    id: "night",
    label: "Night",
    bg: "#0E0D0B",
    bubble: "#1B1A15",
    border: "#3B382E",
    text: "#F3EEE2",
    muted: "#B3AB99",
    mineBubble: "#23270F",
    mineEdge: "#D7FF3F",
    discord: "#8EA1FF",
    names: ["#D7FF3F", "#FF7DBA", "#7CC8FF", "#FF8A3D", "#C9A7FF", "#5FE3B4"],
  },
  {
    id: "riso",
    label: "Riso",
    bg: "#15140F",
    bubble: "#1B1A15",
    border: "#3B382E",
    text: "#F3EEE2",
    muted: "#C9C1AE",
    mineBubble: "#2A3110",
    mineEdge: "#D7FF3F",
    discord: "#8EA1FF",
    names: ["#D7FF3F", "#FF7DBA", "#7CC8FF", "#FF8A3D", "#C9A7FF", "#5FE3B4"],
    tintBubbles: true,
  },
  {
    id: "paper",
    label: "Paper",
    bg: "#F3EEE2",
    bubble: "#FBF8F1",
    border: "#D9D2C2",
    text: "#1B1A15",
    muted: "#5A5446",
    mineBubble: "#EEF5D2",
    mineEdge: "#5E7A00",
    discord: "#3B4CCA",
    names: ["#4F6B00", "#B0246B", "#1A64A6", "#A64B0A", "#6B45B8", "#0F7550"],
  },
  {
    id: "dusk",
    label: "Dusk",
    bg: "#14112A",
    bubble: "#1F1A3D",
    border: "#3A3366",
    text: "#F1EDFF",
    muted: "#BDB5E0",
    mineBubble: "#2C2150",
    mineEdge: "#FF7DBA",
    discord: "#9AACFF",
    names: ["#FF9CCB", "#7CC8FF", "#D7FF3F", "#FFB27A", "#C9A7FF", "#7FF0C6"],
  },
];

export const DEFAULT_CHAT_THEME: ChatThemeId = "night";

export function chatTheme(id: string | null | undefined): ChatTheme {
  return CHAT_THEMES.find((t) => t.id === id) ?? (CHAT_THEMES[0] as ChatTheme);
}

/** A steady color for one person: the same name always gets the same color. */
export function nameColor(theme: ChatTheme, key: string): string {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return theme.names[Math.abs(h) % theme.names.length] ?? theme.text;
}

/** Mixes color a into b (amount 0..1 of a), as #rrggbb. */
export function mix(a: string, b: string, amount: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v * amount + (y[i] ?? 0) * (1 - amount)).toString(16).padStart(2, "0")).join("")}`;
}

/** The bubble color for one message. */
export function bubbleColor(theme: ChatTheme, mine: boolean, personColor: string): string {
  if (mine) return theme.mineBubble;
  return theme.tintBubbles ? mix(personColor, theme.bubble, 0.13) : theme.bubble;
}

/* ---------- the saved choice ---------- */

const KEY = "onus:chat-theme";
const EVENT = "onus:chat-theme-change";

function read(): ChatThemeId {
  if (typeof window === "undefined") return DEFAULT_CHAT_THEME;
  try {
    return chatTheme(window.localStorage.getItem(KEY)).id;
  } catch {
    return DEFAULT_CHAT_THEME;
  }
}

export function saveChatTheme(id: ChatThemeId) {
  try {
    window.localStorage.setItem(KEY, id);
  } catch {
    /* Private mode or full storage: the choice still applies on this page. */
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  const onStorage = (e: StorageEvent) => e.key === KEY && cb();
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useChatTheme(): [ChatTheme, (id: ChatThemeId) => void] {
  const id = useSyncExternalStore(subscribe, read, () => DEFAULT_CHAT_THEME);
  return [chatTheme(id), saveChatTheme];
}
