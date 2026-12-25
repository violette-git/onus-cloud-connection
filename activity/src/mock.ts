/**
 * ?mock=1: clearly labeled sample data, so the player can be looked at (and screenshotted) with no
 * network. The answers are shaped like the real RPCs and go through the same parsers. Nothing here is
 * ever shown outside mock mode.
 */
import { parseLineup, type RadioLineup } from "../../src/lib/features/radioChannels";
import { readSync, type RadioSync } from "../../src/lib/features/radioClock";
import { parseStreamNow, type StreamNow } from "../../src/lib/features/streamNow";
import type { Backend } from "./backend";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** The sample lineup: the flagship (live), three genre channels and the new ONUS Rush. */
export function mockLineupRaw(extra: Array<Record<string, unknown>> = []): Record<string, unknown> {
  return {
    version: 1,
    station: "ONUS Radio",
    tz: "America/Chicago",
    host: { name: "Vesper" },
    channels: [
      {
        id: "onus",
        name: "ONUS Radio 24/7",
        tagline: "Everything on ONUS",
        live: true,
        sort: 0,
        track_count: 144,
        genres: [],
        blocks: [
          { id: "late-night", name: "Late Night", start_min: 0, end_min: 360, days: null, genres: [], lean: 0 },
          { id: "first-light", name: "First Light", start_min: 360, end_min: 600, days: null, genres: [], lean: 0 },
          { id: "daytime", name: "Daytime", start_min: 600, end_min: 1080, days: null, genres: [], lean: 0 },
          { id: "prime", name: "Prime Time", start_min: 1080, end_min: 1440, days: null, genres: [], lean: 0 },
        ],
      },
      { id: "heavy", name: "Heavy", tagline: "Metal, rock and punk", live: false, sort: 1, track_count: 31, genres: ["Metal", "Rock", "Punk"], blocks: [] },
      { id: "beats", name: "Beats", tagline: "Hip hop and R&B", live: false, sort: 2, track_count: 40, genres: ["Hip Hop", "R&B"], blocks: [] },
      { id: "drift", name: "Drift", tagline: "Ambient and lo-fi", live: false, sort: 3, track_count: 22, genres: ["Ambient", "Lo-fi"], blocks: [] },
      { id: "rush", name: "ONUS Rush", tagline: "Hardstyle and drum and bass", live: false, sort: 4, track_count: 18, genres: ["Hardstyle", "Drum and Bass"], blocks: [] },
      ...extra,
    ],
  };
}

const SAMPLE_SONGS: Record<string, Array<[string, string, number]>> = {
  onus: [
    ["Sample: Porch Light Letters", "sample_artist", 214],
    ["Sample: Blue Hour Ferry", "sample_maker", 187],
    ["Sample: Paper Kites", "sample_artist", 241],
  ],
  heavy: [
    ["Sample: Iron Orchard", "sample_heavy", 232],
    ["Sample: Rust Choir", "sample_heavy", 205],
  ],
  beats: [
    ["Sample: Corner Store Psalm", "sample_beats", 198],
    ["Sample: Late Bus", "sample_beats", 176],
  ],
  drift: [
    ["Sample: Tide Tables", "sample_drift", 260],
    ["Sample: Slow Kettle", "sample_drift", 230],
  ],
  rush: [
    ["Sample: Redline Kitchen", "sample_rush", 204],
    ["Sample: Ten Flights Up", "sample_rush", 221],
    ["Sample: Night Shift Sprint", "sample_rush", 189],
  ],
};

/** A shared clock answer for `id`, built around `now` so a song is part way through. */
export function mockChannelNowRaw(id: string, now: number): Record<string, unknown> {
  const songs = SAMPLE_SONGS[id] ?? SAMPLE_SONGS.onus!;
  const name = id === "onus" ? "ONUS Radio 24/7" : (mockLineupRaw().channels as Array<{ id: string; name: string }>).find((c) => c.id === id)?.name ?? id;
  const HOST = 10;
  const cycle = songs.reduce((n, s) => n + s[2] + HOST, 0) * 1000;
  // A fixed clock: cycles start at whole multiples of the cycle length, so every answer agrees
  // (a resync never moves the song), like the real shared clock.
  const first = Math.floor(now / cycle) - 1;
  const items: Array<Record<string, unknown>> = [];
  const base = Object.keys(SAMPLE_SONGS).indexOf(id) * 10;
  for (let round = first; round < first + 3; round++) {
    let start = round * cycle;
    songs.forEach(([title, handle, seconds], i) => {
      const n = Math.max(0, base) + i + 1;
      const track = { id: uuid(9000 + n), song_id: uuid(n), title, handle, audio_key: `radio/${"0".repeat(31)}${n % 10}.mp3`, content_type: "audio/mpeg", duration_ms: seconds * 1000, first_upload: false, cover_url: null };
      const itemId = round * 100 + i * 2;
      items.push({ id: itemId, kind: "host", starts_ms: start, ends_ms: start + HOST * 1000, line: `That was a sample. Next up, ${title.replace("Sample: ", "")}.`, track });
      start += HOST * 1000;
      items.push({ id: itemId + 1, kind: "song", starts_ms: start, ends_ms: start + seconds * 1000, line: null, track });
      start += seconds * 1000;
    });
  }
  const live = items.filter((it) => (it.ends_ms as number) > now - 60_000);
  return { server_now_ms: now, on_air: true, track_count: songs.length, host: { name: "Vesper" }, items: live, channel: { id, name, live: id === "onus" }, block: null, next_block: null };
}

export function mockBackend(now: () => number = Date.now, extraChannels: Array<Record<string, unknown>> = []): Backend {
  return {
    mock: true,
    async lineup(): Promise<RadioLineup | null> {
      return parseLineup(mockLineupRaw(extraChannels));
    },
    async channelNow(id: string): Promise<RadioSync> {
      const t = now();
      return readSync(mockChannelNowRaw(id, t), t, t);
    },
    async streamNow(): Promise<StreamNow> {
      // The deck is off in mock mode, so the flagship plays its shared clock like every other channel.
      return parseStreamNow({ fresh: false });
    },
  };
}
