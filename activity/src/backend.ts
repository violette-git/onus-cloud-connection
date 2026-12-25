/**
 * Where the player's data comes from: the same Supabase RPCs the site calls (radio_lineup,
 * radio_channel_now, radio_now as the flagship's backup) and the Tape Deck's /now, all read with the
 * public publishable key and nothing else. Inside Discord every address goes through toProxied.
 *
 * The answers are read by the site's own pure parsers (parseLineup, readSync, parseStreamNow), so the
 * player understands exactly what the site understands.
 */
import { FLAGSHIP_CHANNEL, normalizeChannelId, parseLineup, type RadioLineup } from "../../src/lib/features/radioChannels";
import { readSync, type RadioSync } from "../../src/lib/features/radioClock";
import { parseStreamNow, type StreamNow } from "../../src/lib/features/streamNow";
import { STREAM_BASE, SUPABASE_KEY, SUPABASE_URL } from "./config";
import { toProxied } from "./proxy";

export interface Backend {
  /** True for ?mock=1: built-in sample data, no network, no audio. */
  readonly mock: boolean;
  /** The station's channels, or null when the lineup is missing (then the player is one station, the flagship). */
  lineup(): Promise<RadioLineup | null>;
  /** One channel's shared clock. */
  channelNow(id: string): Promise<RadioSync>;
  /** The Tape Deck's now playing. Throws when it does not answer. */
  streamNow(): Promise<StreamNow>;
}

type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

const TIMEOUT_MS = 10_000;

async function withTimeout(fetcher: Fetcher, url: string, init: RequestInit): Promise<Response> {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), TIMEOUT_MS);
  try {
    return await fetcher(url, { ...init, signal: ac.signal });
  } finally {
    clearTimeout(t);
  }
}

export function realBackend(inDiscord: boolean, fetcher: Fetcher = (i, init) => fetch(i, init)): Backend {
  const addr = (url: string) => {
    const p = toProxied(url, inDiscord);
    if (!p) throw new Error(`No URL mapping for ${new URL(url).host}.`);
    return p;
  };
  const rpc = async (name: string, body: Record<string, unknown>): Promise<unknown> => {
    const res = await withTimeout(fetcher, addr(`${SUPABASE_URL}/rest/v1/rpc/${name}`), {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${SUPABASE_KEY}`, accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`ONUS answered ${res.status}.`);
    return res.json();
  };
  const timed = async (name: string, body: Record<string, unknown>): Promise<RadioSync> => {
    const sentAt = Date.now();
    const data = await rpc(name, body);
    return readSync(data, sentAt, Date.now());
  };
  return {
    mock: false,
    async lineup() {
      try {
        return parseLineup(await rpc("radio_lineup", {}));
      } catch {
        return null;
      }
    },
    async channelNow(id: string) {
      const ch = normalizeChannelId(id) ?? FLAGSHIP_CHANNEL;
      try {
        return await timed("radio_channel_now", { p_channel: ch });
      } catch (e) {
        // Same as the site: the flagship falls back to radio_now().
        if (ch === FLAGSHIP_CHANNEL) return timed("radio_now", {});
        throw e;
      }
    },
    async streamNow() {
      const res = await withTimeout(fetcher, addr(`${STREAM_BASE}/now`), { headers: { accept: "application/json" }, cache: "no-store" });
      if (!res.ok) throw new Error(`The stream answered ${res.status}.`);
      if (!(res.headers.get("content-type") ?? "").includes("json")) throw new Error("The stream sent an answer ONUS did not understand.");
      return parseStreamNow(await res.json());
    },
  };
}
