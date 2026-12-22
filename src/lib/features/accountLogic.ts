/** True when what was typed matches the handle (an @ in front, spaces around and letter case don't matter). */
export function handleMatches(typed: string, handle: string): boolean {
  const t = typed.trim().replace(/^@/, "").toLowerCase();
  return t.length > 0 && t === handle.trim().toLowerCase();
}
