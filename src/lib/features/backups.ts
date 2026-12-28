/**
 * The nightly safety copy, in words for the admin pages. Data comes from the database function
 * admin_backups(); the copies are made by the Cloudflare timer in tools/backups.
 */
export interface AdminBackups {
  on: boolean;
  last_copy_at: string | null;
  keep_days: number;
  last_run: { at: string; ok: boolean; detail: { error?: string; step?: string } } | null;
  last_copy: { at: string; detail: { bytes?: number; copies?: number; not_covered?: string[] } } | null;
  files: { at: string; detail: { total?: number; saved?: number; waiting?: number; full?: boolean } | null } | null;
}

export interface BackupRow {
  state: "ok" | "warn" | "bad";
  label: string;
  value: string;
  why: string;
}

const HOUR = 3_600_000;
/** A copy is made every 24 hours. Three hours late is a missed night. */
const LATE_HOURS = 27;

const hoursSince = (at: string | null | undefined, now: number): number => (at ? (now - new Date(at).getTime()) / HOUR : Infinity);
const nights = (h: number): string => (h === Infinity ? "never" : h < 1 ? "just now" : h < 48 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} days ago`);
const lastError = (b: AdminBackups, step: string): string => (b.last_run && !b.last_run.ok && b.last_run.detail.step === step && b.last_run.detail.error ? ` The last try said: ${b.last_run.detail.error}` : "");

export function backupRows(b: AdminBackups, now: number): BackupRow[] {
  if (!b.on) return [{ state: "warn", label: "Nightly copy", value: "not on yet", why: "Nothing is being copied. It starts once the recovery code is made." }];
  const age = hoursSince(b.last_copy_at, now);
  const late = age > LATE_HOURS;
  const rows: BackupRow[] = [
    {
      state: late ? "bad" : "ok",
      label: "Database copy",
      value: nights(age),
      why: late
        ? `A night was missed. It tries again every hour.${lastError(b, "database")}`
        : `Accounts, songs, posts and rules, locked. ${b.last_copy?.detail.copies ?? 0} copies kept, each for ${b.keep_days} days.`,
    },
  ];
  const f = b.files;
  const d = f?.detail;
  const fAge = hoursSince(f?.at, now);
  if (!f || !d) rows.push({ state: "warn", label: "Song files and pictures", value: "starting", why: `The first copy has not run yet.${lastError(b, "files")}` });
  else if (fAge > LATE_HOURS) rows.push({ state: "bad", label: "Song files and pictures", value: nights(fAge), why: `The copy has stopped.${lastError(b, "files")}` });
  else if (d.full) rows.push({ state: "bad", label: "Song files and pictures", value: `${d.waiting ?? 0} not copied`, why: "The free storage is nearly full, so new files are not being copied." });
  else
    rows.push({
      state: d.waiting ? "warn" : "ok",
      label: "Song files and pictures",
      value: `${d.saved ?? 0} of ${d.total ?? 0}`,
      why: d.waiting ? "Still catching up. It copies more every hour." : `Every file has a second copy. A deleted file stays in it for ${b.keep_days} days.`,
    });
  const missing = b.last_copy?.detail.not_covered ?? [];
  if (missing.length) rows.push({ state: "warn", label: "Left out of the copy", value: String(missing.length), why: `The copy writer does not know these yet: ${missing.slice(0, 3).join(", ")}.` });
  return rows;
}

/** One line for every admin page when something needs fixing, or null. */
export function backupAlarm(b: AdminBackups | undefined, now: number): string | null {
  if (!b?.on) return null;
  const bad = backupRows(b, now).find((r) => r.state === "bad");
  return bad ? `${bad.label}: ${bad.value}. ${bad.why}` : null;
}
