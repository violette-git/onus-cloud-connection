const usd0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const usd2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

export function formatMoney(cents: number | null | undefined, empty = "Open budget"): string {
  if (cents === null || cents === undefined) return empty;
  const dollars = cents / 100;
  return cents % 100 === 0 ? usd0.format(dollars) : usd2.format(dollars);
}

/** Parse a dollars string like "25" or "25.50" into integer cents. Returns undefined if invalid. */
export function dollarsToCents(value: string): number | undefined {
  const trimmed = value.trim().replace(/[$,]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return undefined;
  return Math.round(Number(trimmed) * 100);
}

export function centsToDollarsInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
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
