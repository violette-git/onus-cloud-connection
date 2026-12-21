/**
 * The postMessage talk with YouTube's and Vimeo's official players, so ONUS knows when a video starts
 * (it then claims the play lock) and can pause it when something else starts.
 *
 *   YouTube: the embed needs enablejsapi=1 and origin=<this site>. The page says "listening" and asks
 *            for onStateChange; the player answers with JSON strings. State 1 is playing, 2 paused, 0 ended.
 *            Pause: {"event":"command","func":"pauseVideo","args":[]}.
 *   Vimeo:   the page asks {"method":"addEventListener","value":"play"} (and pause, ended) once the
 *            player says {"event":"ready"}. Pause: {"method":"pause"}.
 *
 * Pure: no React and no DOM, so playLock.test.mjs loads this file directly.
 */

export type EmbedKind = "youtube" | "vimeo";

/** What a player said, in ONUS terms. */
export type EmbedSignal = "ready" | "playing" | "stopped" | null;

const YOUTUBE_ORIGIN = /^https:\/\/www\.youtube(-nocookie)?\.com$/;
const VIMEO_ORIGIN = /^https:\/\/player\.vimeo\.com$/;

export function embedOriginOk(kind: EmbedKind, origin: string): boolean {
  return (kind === "youtube" ? YOUTUBE_ORIGIN : VIMEO_ORIGIN).test(origin);
}

/** The origin to post commands to. */
export function embedTargetOrigin(kind: EmbedKind, src: string): string {
  try {
    return new URL(src).origin;
  } catch {
    return kind === "youtube" ? "https://www.youtube-nocookie.com" : "https://player.vimeo.com";
  }
}

function asObject(data: unknown): Record<string, unknown> | null {
  if (typeof data === "string") {
    try {
      const parsed: unknown = JSON.parse(data);
      return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  return data && typeof data === "object" ? (data as Record<string, unknown>) : null;
}

function youTubeState(state: unknown): EmbedSignal {
  if (state === 1) return "playing";
  if (state === 0 || state === 2) return "stopped";
  return null;
}

/** Reads one message from a player. Anything unknown is null. */
export function readEmbedMessage(kind: EmbedKind, data: unknown): EmbedSignal {
  const msg = asObject(data);
  if (!msg) return null;
  const event = msg.event;
  if (kind === "youtube") {
    if (event === "onReady" || event === "initialDelivery") return "ready";
    if (event === "onStateChange") return youTubeState(msg.info);
    if (event === "infoDelivery") {
      const info = msg.info as { playerState?: unknown } | null | undefined;
      return info && typeof info === "object" ? youTubeState(info.playerState) : null;
    }
    return null;
  }
  if (event === "ready") return "ready";
  if (event === "play") return "playing";
  if (event === "pause" || event === "ended") return "stopped";
  return null;
}

/** The messages that ask a player to report its play state. Sent on load and again on "ready". */
export function embedHelloMessages(kind: EmbedKind, id: string): string[] {
  if (kind === "youtube") {
    return [
      JSON.stringify({ event: "listening", id, channel: "widget" }),
      JSON.stringify({ event: "command", func: "addEventListener", args: ["onStateChange"], id, channel: "widget" }),
    ];
  }
  return ["play", "pause", "ended"].map((value) => JSON.stringify({ method: "addEventListener", value }));
}

/** The message that pauses a player. */
export function embedPauseMessage(kind: EmbedKind, id: string): string {
  return kind === "youtube"
    ? JSON.stringify({ event: "command", func: "pauseVideo", args: [], id, channel: "widget" })
    : JSON.stringify({ method: "pause" });
}
