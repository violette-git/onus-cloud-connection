/**
 * Who the ONUS Radio hosts are and where each one talks. The owner's choice lives in the database
 * (radio_hosts_cast()); this file reads it, and holds the starting line-up for the recorder and the tests.
 *
 * No imports, so node can load this file directly.
 */

export interface Host {
  id: string;
  name: string;
  /** A voice id from voices.ts, and the voice before the last change (on air until the new one is recorded). */
  voice: string;
  prev_voice: string | null;
}
export interface ChannelHosts {
  channel: string;
  host: string;
  /** Joins in over the start of some songs; null: nobody does here. */
  second: string | null;
  /** Songs of these genres are introduced by swap_host instead. */
  swap_genres: string[];
  swap_host: string | null;
}
export interface HostCast {
  enabled: boolean;
  second_host: boolean;
  /** Channels that are not in the list have these two. */
  host: string;
  second: string;
  hosts: Host[];
  cast: ChannelHosts[];
}

/** The same as the migration puts in (20261226050000_onus_host_voices.sql). */
export const FIRST_CAST: HostCast = {
  enabled: true,
  second_host: true,
  host: "main",
  second: "second",
  hosts: [
    { id: "main", name: "Dez", voice: "kokoro-aoede", prev_voice: null },
    { id: "chill", name: "Hush", voice: "kokoro-nicole", prev_voice: null },
    { id: "loud", name: "Pepper", voice: "supertonic-f2", prev_voice: null },
    { id: "second", name: "Pops", voice: "supertonic-m5", prev_voice: null },
  ],
  cast: [
    { channel: "beats", host: "main", second: "second", swap_genres: ["R&B", "Soul"], swap_host: "chill" },
    { channel: "drift", host: "chill", second: "second", swap_genres: [], swap_host: null },
    { channel: "indie", host: "chill", second: "second", swap_genres: [], swap_host: null },
    { channel: "experimental", host: "loud", second: "second", swap_genres: [], swap_host: null },
    { channel: "rush", host: "loud", second: null, swap_genres: [], swap_host: null },
    { channel: "heavy", host: "loud", second: null, swap_genres: [], swap_host: null },
  ],
};

const text = (x: unknown): string | null => (typeof x === "string" && x.trim() !== "" ? x.trim() : null);

/** The database's answer, or null when it holds no usable line-up. */
export function readCast(raw: unknown): HostCast | null {
  const r = (Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown> | null;
  if (!r || typeof r !== "object" || !Array.isArray(r.hosts)) return null;
  const hosts = (r.hosts as Array<Record<string, unknown> | null>).flatMap((h) => {
    const id = text(h?.id), name = text(h?.name), voice = text(h?.voice);
    return id && name && voice ? [{ id, name, voice, prev_voice: text(h?.prev_voice) }] : [];
  });
  const known = (x: unknown): string | null => hosts.find((h) => h.id === x)?.id ?? null;
  const host = known(r.host);
  if (!host) return null;
  const cast = (Array.isArray(r.cast) ? (r.cast as Array<Record<string, unknown> | null>) : []).flatMap((c) => {
    const channel = text(c?.channel), who = known(c?.host);
    if (!channel || !who) return [];
    const swap_genres = Array.isArray(c?.swap_genres) ? c.swap_genres.filter((g): g is string => typeof g === "string") : [];
    return [{ channel, host: who, second: known(c?.second), swap_genres, swap_host: known(c?.swap_host) }];
  });
  return { enabled: r.enabled === true, second_host: r.second_host === true, host, second: known(r.second) ?? host, hosts, cast };
}

const norm = (g: string) => g.trim().toLowerCase();

/** Who introduces a song on a channel, and who joins in. The same rule as radio_host_pick() in the database. */
export function pickHosts(c: HostCast, channel: string, genres: readonly string[]): { host: string; second: string | null } {
  const row = c.cast.find((x) => x.channel === channel);
  if (!row) return { host: c.host, second: c.second_host && c.second !== c.host ? c.second : null };
  const swap = row.swap_host && (row.swap_genres.length === 0 || genres.some((g) => row.swap_genres.some((w) => norm(w) === norm(g))));
  return { host: swap && row.swap_host ? row.swap_host : row.host, second: c.second_host ? row.second : null };
}
