const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

/**
 * Song tokens: what people put toward making a song on Suno. ONUS only records how many.
 * 40 -> "40 song tokens", 1 -> "1 song token", empty -> "Open".
 */
export function formatTokens(tokens: number | null | undefined, empty = "Open"): string {
  if (tokens === null || tokens === undefined) return empty;
  return `${whole.format(tokens)} song ${tokens === 1 ? "token" : "tokens"}`;
}

/** Parse a whole number of song tokens like "40" or "1,000". Returns undefined if it is not a whole number. */
export function parseTokens(value: string): number | undefined {
  const trimmed = value.trim().replace(/,/g, "");
  if (!/^\d+$/.test(trimmed)) return undefined;
  return Number(trimmed);
}

export function tokensInput(tokens: number | null | undefined): string {
  return tokens === null || tokens === undefined ? "" : String(tokens);
}

/** "YYYY-MM-DD" is a calendar date: parse it as local time so it never shifts a day. */
function parseDate(value: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(value);
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "";
  const d = parseDate(value);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return d.toLocaleDateString("en-US", sameYear ? { month: "short", day: "numeric" } : { month: "short", day: "numeric", year: "numeric" });
}

export function formatDateTime(value: string): string {
  const d = new Date(value);
  return `${formatDate(value)}, ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
}

export function timeAgo(value: string): string {
  const diff = Date.now() - new Date(value).getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min}m ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.round(hr / 24);
  if (day < 7) return `${day}d ago`;
  return formatDate(value);
}

export function todayISO(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export function displayName(p: { display_name: string | null; handle: string } | null | undefined): string {
  if (!p) return "Unknown";
  return p.display_name?.trim() || `@${p.handle}`;
}

export function initials(p: { display_name: string | null; handle: string } | null | undefined): string {
  const source = p?.display_name?.trim() || p?.handle || "?";
  const parts = source.split(/[\s_]+/).filter(Boolean);
  const letters = parts.length > 1 ? (parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "") : source.slice(0, 2);
  return letters.toUpperCase();
}
