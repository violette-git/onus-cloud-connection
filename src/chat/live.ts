/**
 * chat-live: the always-on listener behind instant chat. One Durable Object in its own small Worker, because
 * Discord only pushes messages over a connection that stays open (its Gateway).
 *
 *   Discord to ONUS   every new, edited or deleted message in a linked channel goes to the database as it happens
 *   ONUS to Discord   POST /push {room}: send that room's waiting messages now, one sender per room, in order
 *
 * It has no public address: only the ONUS Pages worker reaches it, through the CHAT_LIVE binding. The bot token and
 * the database secret come with those calls and stay in memory, never in storage or logs. When Cloudflare restarts
 * the object it has neither, so its alarm asks onus.social/api/chat/live to hand them over again (that answer
 * carries nothing secret). The connection itself resumes where it stopped, so Discord replays what was missed.
 * The 5-minute rounds stay as the catch-up for anything that still slips through.
 */
import { SNOWFLAKE, discordToIngest, type DiscordMessage } from "./bridge";
import { openRooms, roomCalls, sendWaiting, syncRoom, type ChatConfig, type LiveConfig } from "./routes";

const GATEWAY = "wss://gateway.discord.gg";
const QUERY = "/?v=10&encoding=json";
/** GUILD_MESSAGES and MESSAGE_CONTENT: only messages, nothing about members or presence. */
const INTENTS = (1 << 9) | (1 << 15);
const ALARM_MS = 30_000;
const ROOMS_MS = 5 * 60_000;
/** The site hands the settings over at least every 5 minutes. Not heard from for this long: ask if it still wants the listener. */
const STALE_MS = 16 * 60_000;
/** Close codes Discord never recovers from by itself: bad token, bad intents and the like. */
const FATAL = new Set([4004, 4010, 4011, 4012, 4013, 4014]);
/** After a fatal close, try again this much later (the owner may have fixed it on Discord's side). */
const FATAL_RETRY_MS = 60 * 60_000;

interface Storage {
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<boolean>;
  getAlarm(): Promise<number | null>;
  setAlarm(at: number): Promise<void>;
  deleteAlarm(): Promise<void>;
}
interface State {
  storage: Storage;
  waitUntil(p: Promise<unknown>): void;
}
export interface LiveEnv {
  /** Tests only. */
  GATEWAY_URL?: string;
  DISCORD_API?: string;
  ALARM_MS?: number;
  STALE_MS?: number;
  /** Where to ask for the settings after a restart. */
  SITE?: string;
}
interface Session {
  id: string;
  url: string;
  seq: number;
}
type Socket = WebSocket & { accept(): void };

export class ChatLive {
  private config: LiveConfig | null = null;
  private ws: Socket | null = null;
  private connecting = false;
  private ready = false;
  private session: Session | null | undefined;
  private beat: ReturnType<typeof setTimeout> | null = null;
  private beatMs = 41_250;
  private acked = true;
  private heardAt = 0;
  private tries = 0;
  private retryAt = 0;
  private fatal: { code: number; token: string } | null = null;
  private rooms = new Map<string, string>();
  private roomsAt = 0;
  private askedAt = 0;
  private lines = new Map<string, Promise<void>>();
  private sending = new Map<string, { again: boolean; run: Promise<number> }>();
  readonly count = { in: 0, out: 0, connects: 0, resumes: 0 };

  constructor(
    private ctx: State,
    private env: LiveEnv,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const what = new URL(request.url).pathname;
    const body = request.method === "POST" ? ((await request.json().catch(() => ({}))) as { config?: LiveConfig; room?: string }) : {};
    if (body.config) await this.start(body.config);
    if (what === "/push" && body.room && this.config) return Response.json({ sent: await this.push(body.room) });
    return Response.json({ state: this.ready ? "on" : this.fatal ? "refused" : "starting", code: this.fatal?.code ?? null, ...this.count });
  }

  /** Runs every 30 seconds: keeps the object in memory, and reconnects a line that went quiet. */
  async alarm(): Promise<void> {
    await this.ctx.storage.setAlarm(Date.now() + this.alarmMs);
    if (!this.config || Date.now() - this.askedAt > (this.env.STALE_MS ?? STALE_MS)) {
      if (await this.unwanted()) return this.stop();
      if (!this.config) return;
    }
    if (this.ws && Date.now() - this.heardAt > this.beatMs * 2) this.drop();
    if (!this.ws) await this.connect();
  }

  private get alarmMs(): number {
    return this.env.ALARM_MS ?? ALARM_MS;
  }

  /**
   * Ask the site for the settings (it hands them over in a call of its own). True only when the site clearly
   * answers that instant chat is off, or is a version that doesn't know it. A site that is down changes nothing.
   */
  private async unwanted(): Promise<boolean> {
    const asked = Date.now();
    try {
      const res = await fetch(`${this.env.SITE ?? "https://onus.social"}/api/chat/live`, { method: "POST", signal: AbortSignal.timeout(10_000) });
      if (this.askedAt >= asked) return false;
      if (res.status === 404 || res.status === 405) return true;
      if (!res.ok) return false;
      // an older version of the site answers with its front page
      if (!(res.headers.get("content-type") ?? "").includes("json")) return true;
      return ((await res.json()) as { live?: string }).live === "off";
    } catch {
      return false;
    }
  }

  /** Undoing the site's side is enough: the listener hangs up and sleeps until a site asks for it again. */
  private async stop(): Promise<void> {
    this.config = null;
    this.session = null;
    this.drop(1000);
    await this.ctx.storage.delete("session");
    await this.ctx.storage.deleteAlarm();
  }

  private get chat(): ChatConfig {
    return { supabaseUrl: this.config!.supabaseUrl, supabaseKey: this.config!.supabaseKey, discordApi: this.env.DISCORD_API };
  }
  private get keys() {
    return { DISCORD_BOT_TOKEN: this.config!.token, RADIO_UPLOAD_SECRET: this.config!.secret };
  }

  private async start(config: LiveConfig): Promise<void> {
    const changed = this.config !== null && this.config.token !== config.token;
    this.config = config;
    this.askedAt = Date.now();
    if (changed) {
      this.fatal = null;
      this.retryAt = 0;
      this.session = null;
      await this.ctx.storage.delete("session");
      this.drop();
    }
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + this.alarmMs);
    if (Date.now() - this.roomsAt > ROOMS_MS) this.ctx.waitUntil(this.loadRooms());
    if (!this.ws) this.ctx.waitUntil(this.connect());
  }

  private async loadRooms(): Promise<void> {
    const list = await openRooms(this.chat, fetch);
    if (!list.length) return;
    this.rooms = new Map(list.flatMap((r) => (r.channel ? [[r.channel, r.slug] as const] : [])));
    this.roomsAt = Date.now();
  }

  /* ---------------------------------------------------------------- the connection */

  private async connect(): Promise<void> {
    if (this.connecting || this.ws || !this.config || Date.now() < this.retryAt) return;
    this.connecting = true;
    try {
      if (!this.rooms.size) await this.loadRooms();
      if (this.session === undefined) this.session = (await this.ctx.storage.get<Session>("session")) ?? null;
      const base = this.env.GATEWAY_URL ?? this.session?.url ?? GATEWAY;
      const res = await fetch(base.replace(/^ws/, "http").replace(/\/+$/, "") + QUERY, { headers: { upgrade: "websocket" } });
      const ws = (res as unknown as { webSocket?: Socket | null }).webSocket;
      if (!ws) throw new Error("no socket");
      ws.accept();
      this.ws = ws;
      this.heardAt = Date.now();
      this.acked = true;
      this.count.connects++;
      ws.addEventListener("message", (e) => this.hear(ws, String(e.data)));
      ws.addEventListener("close", (e) => this.closed(ws, e.code));
      ws.addEventListener("error", () => this.closed(ws, 1006));
    } catch {
      this.later();
    } finally {
      this.connecting = false;
    }
  }

  /** Wait a little longer after each failed try: 1 s, 2 s, 4 s, up to 5 minutes. */
  private later(ms = Math.min(300_000, 1000 * 2 ** this.tries++)): void {
    this.retryAt = Date.now() + ms;
    setTimeout(() => void this.connect(), ms + 5);
  }

  private drop(code = 4000): void {
    const ws = this.ws;
    this.gone();
    try {
      ws?.close(code, "reconnect"); // not 1000 or 1001: those would end the session on Discord's side
    } catch {
      /* already closed */
    }
  }
  private gone(): void {
    this.ws = null;
    this.ready = false;
    if (this.beat !== null) clearTimeout(this.beat);
    this.beat = null;
  }

  private closed(ws: Socket, code: number): void {
    if (this.ws !== ws) return;
    this.gone();
    if (FATAL.has(code)) {
      this.fatal = { code, token: this.config?.token ?? "" };
      this.later(FATAL_RETRY_MS);
      return;
    }
    // 4007 and 4009: the session can't be resumed, so begin a new one
    if (code === 4007 || code === 4009) this.forget();
    this.later();
  }
  private forget(): void {
    this.session = null;
    this.ctx.waitUntil(this.ctx.storage.delete("session"));
  }

  private send(op: number, d: unknown): void {
    try {
      this.ws?.send(JSON.stringify({ op, d }));
    } catch {
      this.drop();
      this.later();
    }
  }
  private heartbeat(ms: number): void {
    if (this.beat !== null) clearTimeout(this.beat);
    this.beat = setTimeout(() => {
      if (!this.acked) {
        this.drop();
        void this.connect();
        return;
      }
      this.acked = false;
      this.send(1, this.session?.seq ?? null);
      this.heartbeat(this.beatMs);
    }, ms);
  }

  private hear(ws: Socket, text: string): void {
    if (this.ws !== ws) return;
    this.heardAt = Date.now();
    let m: { op: number; d?: unknown; s?: number | null; t?: string | null };
    try {
      m = JSON.parse(text);
    } catch {
      return;
    }
    if (m.op === 10) {
      this.beatMs = (m.d as { heartbeat_interval: number }).heartbeat_interval;
      this.heartbeat(this.beatMs * Math.random());
      const token = this.config!.token;
      if (this.session) this.send(6, { token, session_id: this.session.id, seq: this.session.seq });
      else this.send(2, { token, intents: INTENTS, properties: { os: "linux", browser: "onus", device: "onus" }, presence: { since: null, activities: [], status: "invisible", afk: false } });
    } else if (m.op === 11) this.acked = true;
    else if (m.op === 1) this.send(1, this.session?.seq ?? null);
    else if (m.op === 7) {
      this.drop();
      void this.connect();
    } else if (m.op === 9) {
      if (m.d !== true) this.forget();
      this.drop();
      this.later(1000 + Math.random() * 4000);
    } else if (m.op === 0) this.dispatch(m.t ?? "", m.d, m.s ?? 0);
  }

  private dispatch(type: string, d: unknown, seq: number): void {
    if (type === "READY") {
      const r = d as { session_id: string; resume_gateway_url: string };
      this.session = { id: r.session_id, url: r.resume_gateway_url, seq };
      this.up();
      // a new session replays nothing: read every room once for what happened in between
      this.ctx.waitUntil(this.catchUp());
    } else if (type === "RESUMED") {
      this.count.resumes++;
      this.up();
    }
    if (this.session) {
      this.session.seq = seq;
      this.ctx.waitUntil(this.ctx.storage.put("session", { ...this.session }));
    }
    const channel = (d as { channel_id?: string } | null)?.channel_id ?? "";
    const room = this.rooms.get(channel);
    if (!room) return;
    if (type === "MESSAGE_CREATE" || type === "MESSAGE_UPDATE") this.inOrder(room, () => this.store(room, channel, d as DiscordMessage));
    else if (type === "MESSAGE_DELETE") this.inOrder(room, () => this.remove(room, [(d as { id: string }).id]));
    else if (type === "MESSAGE_DELETE_BULK") this.inOrder(room, () => this.remove(room, (d as { ids: string[] }).ids));
  }
  private up(): void {
    this.ready = true;
    this.tries = 0;
    this.fatal = null;
  }
  private async catchUp(): Promise<void> {
    for (const room of this.rooms.values()) await syncRoom(room, this.keys, this.chat, fetch).catch(() => undefined);
  }

  /* ---------------------------------------------------------------- Discord to ONUS */

  /** One at a time per room, so an edit or a delete never overtakes the message it belongs to. */
  private inOrder(room: string, job: () => Promise<void>): void {
    const next = (this.lines.get(room) ?? Promise.resolve()).then(async () => {
      for (const wait of [0, 300, 1500]) {
        if (wait) await new Promise((r) => setTimeout(r, wait));
        try {
          await job();
          this.count.in++;
          return;
        } catch {
          /* try again, then leave it to the next 5-minute round */
        }
      }
    });
    this.lines.set(room, next);
    this.ctx.waitUntil(next);
  }

  private async store(room: string, channel: string, d: DiscordMessage): Promise<void> {
    const { db, discord, bot } = roomCalls(room, this.keys, this.chat, fetch);
    let msg = d;
    // an update can come without the author or the text (a link preview being added): read the whole message
    if (!msg.author || msg.content === undefined) {
      const res = await discord(`/channels/${channel}/messages/${d.id}`, { headers: bot });
      if (res.status === 404) return;
      msg = (await res.json()) as DiscordMessage;
    }
    const row = discordToIngest(msg, null);
    if (!row) return;
    const payload = JSON.stringify({ messages: [row] });
    await db("chat_bridge_ingest", "ingest", payload, { p_payload: payload });
  }

  private async remove(room: string, ids: string[]): Promise<void> {
    const { db } = roomCalls(room, this.keys, this.chat, fetch);
    const payload = JSON.stringify({ ids: ids.filter((i) => SNOWFLAKE.test(i)) });
    await db("chat_bridge_remove", "remove", payload, { p_payload: payload });
  }

  /* ---------------------------------------------------------------- ONUS to Discord */

  /** Send a room's waiting messages. Calls that arrive while one is running share the next run. */
  private push(room: string): Promise<number> {
    const now = this.sending.get(room);
    if (now) {
      now.again = true;
      return now.run;
    }
    const job = { again: false, run: Promise.resolve(0) };
    job.run = (async () => {
      let sent = 0;
      try {
        do {
          job.again = false;
          const calls = roomCalls(room, this.keys, this.chat, fetch);
          try {
            sent += await sendWaiting(calls);
          } catch {
            const wait = calls.pause.wait;
            if (wait !== undefined) setTimeout(() => void this.push(room), Math.min(60, wait) * 1000 + 50);
            break;
          }
        } while (job.again);
      } finally {
        this.sending.delete(room);
      }
      this.count.out += sent;
      return sent;
    })();
    this.sending.set(room, job);
    return job.run;
  }
}

/** The Worker itself has no pages: the object is reached through the CHAT_LIVE binding only. */
export default {
  fetch: () => new Response("Not found", { status: 404 }),
};
