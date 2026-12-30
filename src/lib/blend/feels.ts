/** How every song feels and where its beats are, asked for once a visit. Also the listener's switch for smooth blends. */
import type { Feels } from "../features/new/blend";

let asked: Promise<Feels> | null = null;
let have: Feels = {};
export function loadFeels(): Promise<Feels> {
  asked ??= fetch("/radio/levels/feel")
    .then((r) => (r.ok ? (r.json() as Promise<Feels>) : {}))
    .catch(() => ({}))
    .then((f) => (have = f));
  return asked;
}
/** What is known now. Empty until loadFeels() is back. */
export const feelsNow = (): Feels => have;

const KEY = "onus:blends";
export function blendsOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}
export function setBlends(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* private mode: it stays on */
  }
}
