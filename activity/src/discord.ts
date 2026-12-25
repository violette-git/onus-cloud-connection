/**
 * The Discord side of the Activity, written by hand (no SDK package): read the launch query, send the
 * HANDSHAKE, wait for READY, and send the one command the player uses (OPEN_EXTERNAL_LINK).
 *
 * The message shapes follow @discord/embedded-app-sdk 2.5.0 (output/Discord.mjs), read on Dec 25 2026:
 *   to Discord:   [0, { v: 1, encoding: "json", client_id, frame_id }]                 HANDSHAKE
 *                 [1, { cmd, args, nonce }]                                           FRAME (a command)
 *   from Discord: [1, { cmd: "DISPATCH", evt: "READY", data }]                       READY
 *                 [1, { cmd, evt: null | "ERROR", nonce, data }]                     a command's reply
 *                 [2, { code, message }]                                             CLOSE
 *                 [3, ...]                                                           HELLO (old apps, ignored)
 * Messages go to window.parent.opener (a popped-out Activity) or window.parent, at the referrer's origin
 * (or "*" when there is no referrer), and only messages from Discord's own origins are read.
 *
 * The pure parts (readLaunchParams, handshakeMessage, commandMessage, readIncoming) are tested by
 * scripts/activity-test.mjs.
 */

export const Opcode = { HANDSHAKE: 0, FRAME: 1, CLOSE: 2, HELLO: 3 } as const;

export type DiscordPlatform = "desktop" | "mobile";

export interface LaunchParams {
  frameId: string;
  instanceId: string | null;
  platform: DiscordPlatform | null;
  channelId: string | null;
  guildId: string | null;
  locationId: string | null;
  mobileAppVersion: string | null;
}

const SNOWFLAKE = /^[0-9]{15,22}$/;
const TOKEN = /^[A-Za-z0-9._:-]{1,200}$/;
const tok = (v: string | null) => (v && TOKEN.test(v) ? v : null);
const flake = (v: string | null) => (v && SNOWFLAKE.test(v) ? v : null);

/** The launch query Discord adds to the iframe address, or null when there is no frame_id (a normal browser). */
export function readLaunchParams(search: string): LaunchParams | null {
  const q = new URLSearchParams(search);
  const frameId = tok(q.get("frame_id"));
  if (!frameId) return null;
  const platform = q.get("platform");
  return {
    frameId,
    instanceId: tok(q.get("instance_id")),
    platform: platform === "desktop" || platform === "mobile" ? platform : null,
    channelId: flake(q.get("channel_id")),
    guildId: flake(q.get("guild_id")),
    locationId: tok(q.get("location_id")),
    mobileAppVersion: tok(q.get("mobile_app_version")),
  };
}

export type HandshakeMessage = [0, { v: 1; encoding: "json"; client_id: string; frame_id: string }];
export function handshakeMessage(clientId: string, frameId: string): HandshakeMessage {
  return [Opcode.HANDSHAKE, { v: 1, encoding: "json", client_id: clientId, frame_id: frameId }];
}

export type CommandMessage = [1, { cmd: string; args: Record<string, unknown>; nonce: string }];
export function commandMessage(cmd: string, args: Record<string, unknown>, nonce: string): CommandMessage {
  return [Opcode.FRAME, { cmd, args, nonce }];
}

/** Origins the SDK accepts messages from, plus the page's own. */
export function allowedOrigins(selfOrigin: string): Set<string> {
  return new Set([
    selfOrigin,
    "https://discord.com",
    "https://discordapp.com",
    "https://ptb.discord.com",
    "https://ptb.discordapp.com",
    "https://canary.discord.com",
    "https://canary.discordapp.com",
    "https://staging.discord.co",
    "https://pax.discord.com",
    "null",
  ]);
}

export type Incoming =
  | { kind: "ready"; data: unknown }
  | { kind: "event"; evt: string; data: unknown }
  | { kind: "reply"; nonce: string; cmd: string; ok: boolean; data: unknown }
  | { kind: "close"; code: number | null; message: string | null };

/** One message from the parent window, or null for anything that is not Discord's or not understood. */
export function readIncoming(origin: string, data: unknown, selfOrigin: string): Incoming | null {
  if (!allowedOrigins(selfOrigin).has(origin)) return null;
  if (!Array.isArray(data) || data.length < 2) return null;
  const [op, body] = data as [unknown, unknown];
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (op === Opcode.CLOSE) return { kind: "close", code: typeof b.code === "number" ? b.code : null, message: typeof b.message === "string" ? b.message : null };
  if (op !== Opcode.FRAME) return null;
  const cmd = typeof b.cmd === "string" ? b.cmd : "";
  const evt = typeof b.evt === "string" ? b.evt : null;
  if (cmd === "DISPATCH") {
    if (evt === "READY") return { kind: "ready", data: b.data ?? null };
    return evt ? { kind: "event", evt, data: b.data ?? null } : null;
  }
  if (typeof b.nonce !== "string" || !b.nonce) return null;
  return { kind: "reply", nonce: b.nonce, cmd, ok: evt !== "ERROR", data: b.data ?? null };
}

/** A nonce for a command: a random UUID where the browser has one. */
export function makeNonce(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

interface MessageTarget {
  postMessage(message: unknown, targetOrigin: string): void;
}

/** The live connection to the Discord client. Commands wait for READY. */
export class DiscordBridge {
  ready = false;
  closed = false;
  private readonly pending = new Map<string, { resolve: (v: unknown) => void; reject: (e: unknown) => void }>();
  private readonly waitingForReady: Array<() => void> = [];
  private readonly target: MessageTarget | null;
  private readonly targetOrigin: string;
  private readonly onMessage: (e: MessageEvent) => void;

  constructor(
    private readonly win: Window,
    clientId: string,
    params: LaunchParams,
    private readonly onReady: () => void = () => {},
  ) {
    const parent = win.parent as Window & { opener?: Window | null };
    this.target = (parent?.opener ?? parent ?? null) as MessageTarget | null;
    let origin = "*";
    try {
      if (win.document.referrer) origin = new URL(win.document.referrer).origin;
    } catch {
      origin = "*";
    }
    this.targetOrigin = origin;
    this.onMessage = (e: MessageEvent) => this.handle(e.origin, e.data);
    win.addEventListener("message", this.onMessage);
    this.target?.postMessage(handshakeMessage(clientId, params.frameId), this.targetOrigin);
  }

  private handle(origin: string, data: unknown) {
    const m = readIncoming(origin, data, this.win.location.origin);
    if (!m) return;
    if (m.kind === "ready") {
      if (this.ready) return;
      this.ready = true;
      for (const fn of this.waitingForReady.splice(0)) fn();
      this.onReady();
    } else if (m.kind === "reply") {
      const p = this.pending.get(m.nonce);
      if (!p) return;
      this.pending.delete(m.nonce);
      if (m.ok) p.resolve(m.data);
      else p.reject(m.data);
    } else if (m.kind === "close") {
      this.closed = true;
    }
  }

  /** Waits up to `ms` for READY. */
  whenReady(ms = 8000): Promise<boolean> {
    if (this.ready) return Promise.resolve(true);
    return new Promise((resolve) => {
      const t = setTimeout(() => resolve(false), ms);
      this.waitingForReady.push(() => {
        clearTimeout(t);
        resolve(true);
      });
    });
  }

  async send(cmd: string, args: Record<string, unknown>, timeoutMs = 10_000): Promise<unknown> {
    if (!(await this.whenReady())) throw new Error("Discord did not answer the handshake.");
    const nonce = makeNonce();
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => {
        this.pending.delete(nonce);
        reject(new Error(`Discord did not answer ${cmd}.`));
      }, timeoutMs);
      this.pending.set(nonce, {
        resolve: (v) => {
          clearTimeout(t);
          resolve(v);
        },
        reject: (e) => {
          clearTimeout(t);
          reject(e);
        },
      });
      this.target?.postMessage(commandMessage(cmd, args, nonce), this.targetOrigin);
    });
  }

  /** Asks Discord to open a link in the person's browser (Discord shows its own "leaving Discord" check). */
  async openExternalLink(url: string): Promise<boolean> {
    const r = (await this.send("OPEN_EXTERNAL_LINK", { url })) as { opened?: boolean | null } | null;
    return r?.opened !== false;
  }
}
