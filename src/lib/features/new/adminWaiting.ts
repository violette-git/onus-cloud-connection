/** Words for what waits on an admin: the Admin row on the You tab and the phone menu of the console. */
export interface AdminWaitingCounts {
  open_reports?: number;
  open_errors?: number;
  provenance_waiting?: number;
  song_checks?: number;
  android_test?: number;
}

const WORDS: Array<[keyof AdminWaitingCounts, string, string]> = [
  ["open_reports", "report", "reports"],
  ["song_checks", "song to check", "songs to check"],
  ["provenance_waiting", "song to clear", "songs to clear"],
  ["android_test", "tester to add", "testers to add"],
  ["open_errors", "error", "errors"],
];

/** "5 reports, 4 songs to clear and 3 errors", or null when nothing waits. */
export function adminWaitingLine(k: AdminWaitingCounts): string | null {
  const parts = WORDS.filter(([key]) => (k[key] ?? 0) > 0).map(([key, one, many]) => `${k[key]!.toLocaleString("en-US")} ${k[key] === 1 ? one : many}`);
  if (!parts.length) return null;
  return parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}
export const adminWaitingTotal = (k: AdminWaitingCounts): number => WORDS.reduce((a, [key]) => a + (k[key] ?? 0), 0);

/* The phone remembers whether you are an admin, so the row is there at once and members are not asked about on every visit.
 * It only decides whether a link shows. Every page and every action behind it is checked by the database. */
export interface KeptRole {
  user: string;
  admin: boolean;
  at: number;
}
const ASK_AGAIN_MS = 24 * 60 * 60_000;

/** What was kept for this member, or null when nothing (or another member's answer) is there. */
export function readKeptRole(raw: string | null, user: string): KeptRole | null {
  if (!raw) return null;
  try {
    const k = JSON.parse(raw) as Partial<KeptRole>;
    return k.user === user && typeof k.admin === "boolean" && typeof k.at === "number" ? { user, admin: k.admin, at: k.at } : null;
  } catch {
    return null;
  }
}
/** Someone who was no admin is asked about once a day. An admin is asked about each time the app starts. */
export const askRole = (kept: KeptRole | null, now: number): boolean => !kept || kept.admin || now < kept.at || now - kept.at > ASK_AGAIN_MS;
