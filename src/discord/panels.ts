/**
 * ONUS live Discord panels: the pure parts (no network). Used by the Pages worker routes in
 * src/discord/routes.ts and tested by `npm run test:discord-live`.
 *
 * A panel is ONE bot message that is edited in place: "Now playing on ONUS Radio" in #now-playing,
 * "Trending this week" in #trending and the role picker in #pick-your-roles. Each panel carries a fixed
 * marker in an embed footer (onus-panel:<kind>) plus a short hash of its content, so the worker can find
 * its own message again and skip the edit when nothing changed.
 *
 * Every message sends allowed_mentions {parse: []}, and every piece of ONUS text goes through `safe`
 * (markdown escaped, @everyone and @here neutralised, length capped).
 */
import { safe } from "../../discord-bot/src/index.js";

export { safe };

export const SITE = "https://onus.social";
export const GUILD_ID = "1584665726160212010";
export const INVITE_URL = "https://discord.gg/CVFN7fKTy3";
export const BRAND = 0x8b5cf6;
export const SNOWFLAKE = /^[0-9]{15,22}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const HANDLE = /^[A-Za-z0-9_]{1,40}$/;

/** Discord's limits for one message (https://discord.com/developers/docs/resources/message#embed-object-embed-limits). */
export const LIMITS = {
  content: 2000,
  embeds: 10,
  embedTotal: 6000,
  title: 256,
  description: 4096,
  fields: 25,
  fieldName: 256,
  fieldValue: 1024,
  footer: 2048,
  rows: 5,
  buttonsPerRow: 5,
  buttonLabel: 80,
  url: 512,
  customId: 100,
} as const;

export type PanelKind = "now-playing" | "trending" | "roles" | "app-testers" | "tester-lounge";
export const PANEL_CHANNEL: Record<PanelKind, string> = { "now-playing": "now-playing", trending: "trending", roles: "pick-your-roles", "app-testers": "app-testers", "tester-lounge": "tester-lounge" };

/** Only these roles can be picked with a button. Never Mod or Curator: those are given by people. */
export const SELF_ROLES = ["Artist", "Listener"] as const;
export type SelfRole = (typeof SELF_ROLES)[number];

/* ------------------------------------------------------------------ message shapes */

export interface Embed {
  title?: string;
  url?: string;
  description?: string;
  color?: number;
  fields?: Array<{ name: string; value: string; inline?: boolean }>;
  footer?: { text: string };
  image?: { url: string };
}
export interface LinkButton {
  type: 2;
  style: 5;
  label: string;
  url: string;
}
export interface ActionButton {
  type: 2;
  style: 1 | 2 | 3 | 4;
  label: string;
  custom_id: string;
}
export type Button = LinkButton | ActionButton;
export interface ActionRow {
  type: 1;
  components: Button[];
}
export interface PanelMessage {
  content: string;
  embeds: Embed[];
  components: ActionRow[];
  allowed_mentions: { parse: never[] };
}

/* ------------------------------------------------------------------ helpers */

const cut = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);
/** Plain text for places Discord shows without markdown (embed titles, button labels). */
export function plain(text: unknown, max: number): string {
  const t = String(text ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/@(everyone|here)/gi, "@\u200b$1")
    .replace(/\s+/g, " ")
    .trim();
  return cut(t, max);
}
const okUrl = (u: string) => /^https:\/\/[^\s<>]+$/.test(u) && u.length <= LIMITS.url;

function link(url: string, label: string): LinkButton | null {
  return okUrl(url) ? { type: 2, style: 5, label: plain(label, LIMITS.buttonLabel), url } : null;
}

/** Buttons into action rows: at most 5 to a row and 5 rows. */
export function rows(buttons: Array<Button | null>): ActionRow[] {
  const list = buttons.filter((b): b is Button => b !== null).slice(0, LIMITS.rows * LIMITS.buttonsPerRow);
  const out: ActionRow[] = [];
  for (let i = 0; i < list.length; i += LIMITS.buttonsPerRow) out.push({ type: 1, components: list.slice(i, i + LIMITS.buttonsPerRow) });
  return out;
}

/** 32-bit FNV-1a as 8 hex digits: enough to tell "this panel changed" apart. */
export function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

export const marker = (kind: PanelKind) => `onus-panel:${kind}`;
const MARK_RE = /onus-panel:(now-playing|trending|roles|app-testers|tester-lounge)(?: v=([0-9a-f]{8}))?/;

/**
 * Seal a panel: clamp everything to Discord's limits, then put the marker and the content hash in the
 * last embed's footer. The hash covers everything except the hash itself.
 */
export function seal(kind: PanelKind, msg: PanelMessage, footerText: string): PanelMessage {
  const embeds = msg.embeds.slice(0, LIMITS.embeds).map((e) => clampEmbed(e));
  if (!embeds.length) embeds.push({ color: BRAND });
  const base = `${plain(footerText, 200)}${footerText ? " · " : ""}${marker(kind)}`;
  const last = embeds.length - 1;
  embeds[last] = { ...embeds[last], footer: { text: base } };
  const out: PanelMessage = { content: cut(msg.content, LIMITS.content), embeds, components: msg.components.slice(0, LIMITS.rows), allowed_mentions: { parse: [] } };
  fitTotal(out);
  const v = hash(JSON.stringify(out));
  out.embeds[last] = { ...out.embeds[last], footer: { text: `${base} v=${v}` } };
  return out;
}

function clampEmbed(e: Embed): Embed {
  const out: Embed = { ...e };
  if (out.title !== undefined) out.title = cut(out.title, LIMITS.title);
  if (out.url !== undefined && !okUrl(out.url)) delete out.url;
  if (out.image && !okUrl(out.image.url)) delete out.image;
  if (out.description !== undefined) out.description = cut(out.description, LIMITS.description);
  if (out.fields) out.fields = out.fields.slice(0, LIMITS.fields).map((f) => ({ ...f, name: cut(f.name, LIMITS.fieldName) || "\u200b", value: cut(f.value, LIMITS.fieldValue) || "\u200b" }));
  return out;
}

/** Characters Discord counts toward the 6000 total of a message's embeds. */
export function embedChars(embeds: Embed[]): number {
  let n = 0;
  for (const e of embeds) {
    n += (e.title ?? "").length + (e.description ?? "").length + (e.footer?.text ?? "").length;
    for (const f of e.fields ?? []) n += f.name.length + f.value.length;
  }
  return n;
}

/** Drop embeds from the end (keeping the first) until the total fits, leaving room for the footer hash. */
function fitTotal(msg: PanelMessage) {
  const room = LIMITS.embedTotal - 16;
  while (embedChars(msg.embeds) > room && msg.embeds.length > 1) {
    const footer = msg.embeds[msg.embeds.length - 1]?.footer;
    msg.embeds.pop();
    const last = msg.embeds.length - 1;
    msg.embeds[last] = { ...msg.embeds[last], footer };
  }
  const first = msg.embeds[0];
  if (first && embedChars(msg.embeds) > room && first.description) {
    const over = embedChars(msg.embeds) - room;
    first.description = cut(first.description, Math.max(1, first.description.length - over));
  }
}

/** Which panel a Discord message is, and its content hash, from its embed footers. */
export function readMarker(msg: { embeds?: Array<{ footer?: { text?: string } }> } | null | undefined): { kind: PanelKind; v: string | null } | null {
  for (const e of msg?.embeds ?? []) {
    const m = (e?.footer?.text ?? "").match(MARK_RE);
    if (m) return { kind: m[1] as PanelKind, v: m[2] ?? null };
  }
  return null;
}
export const panelHash = (msg: PanelMessage): string | null => readMarker(msg)?.v ?? null;

interface FoundMessage {
  id: string;
  author?: { id?: string };
  content?: string;
  embeds?: Array<{ footer?: { text?: string } }>;
  components?: Array<{ components?: Array<{ label?: string }> }>;
  pinned?: boolean;
}
const labels = (m: { components?: Array<{ components?: Array<{ label?: string }> }> } | null | undefined) =>
  (m?.components ?? []).flatMap((r) => (r?.components ?? []).map((b) => b?.label ?? "")).join("|");
/**
 * Is this message our panel even though its footer marker is gone? That happens when a message loses its embeds
 * (Discord shows it as the heading and buttons only). It is still ours when the bot wrote it and its text is the
 * panel's own heading, or (for a panel with no heading) its buttons are the panel's buttons.
 */
function looksLike(m: FoundMessage, like: PanelMessage): boolean {
  if (readMarker(m)) return false;
  if (like.content) return (m.content ?? "") === like.content;
  const want = labels(like);
  return want.length > 0 && !(m.content ?? "") && labels(m) === want;
}
/**
 * The bot's own message for a panel among recent messages and pins, or null: first one carrying the panel's marker,
 * then (when `like` is given) one that lost its embeds but still has the panel's heading or buttons.
 */
export function findPanel(lists: unknown[][], botId: string, kind: PanelKind, like?: PanelMessage): FoundMessage | null {
  const mine = (raw: unknown): FoundMessage | null => {
    const m = raw as FoundMessage;
    return m && SNOWFLAKE.test(m.id ?? "") && m.author?.id === botId ? m : null;
  };
  for (const list of lists) {
    for (const raw of list) {
      const m = mine(raw);
      if (m && readMarker(m)?.kind === kind) return m;
    }
  }
  if (!like) return null;
  for (const list of lists) {
    for (const raw of list) {
      const m = mine(raw);
      if (m && looksLike(m, like)) return m;
    }
  }
  return null;
}

/** Discord's pins list: the older array, or the newer {items: [{message}]} shape. */
export function readPins(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  const items = (data as { items?: unknown } | null)?.items;
  if (Array.isArray(items)) return items.map((i) => (i as { message?: unknown })?.message ?? i);
  return [];
}

/* ------------------------------------------------------------------ now playing */

export interface NowSong {
  song_id: string | null;
  title: string;
  handle: string | null;
  playing: boolean;
}
export interface NowChannel {
  id: string;
  name: string;
  block: string | null;
  song: NowSong | null;
}

/** The song on air now (or next) from radio_channel_now()'s answer, with its song id. */
export function pickOnAir(now: unknown): NowSong | null {
  const n = now as { server_now_ms?: unknown; items?: unknown } | null;
  const t = Number(n?.server_now_ms ?? Date.now());
  const items = Array.isArray(n?.items) ? (n.items as Array<Record<string, unknown>>) : [];
  const songs = items.filter((i) => i?.kind === "song" && Number(i.ends_ms) > t);
  const cur = songs[0];
  if (!cur) return null;
  const tr = (cur.track ?? {}) as { song_id?: unknown; title?: unknown; handle?: unknown };
  return {
    song_id: typeof tr.song_id === "string" && UUID.test(tr.song_id) ? tr.song_id : null,
    title: typeof tr.title === "string" && tr.title.trim() ? tr.title : "A song",
    handle: typeof tr.handle === "string" && HANDLE.test(tr.handle) ? tr.handle : null,
    playing: Number(cur.starts_ms) <= t,
  };
}

/**
 * One song as "**Title** by @handle · [Open](song page)". Discord does not undo backslash escapes inside the
 * words of a [text](link), so titles like "remix [live]" showed stray backslashes when the title itself was
 * the link. The title and handle now stay outside any link (escapes work there) and the link has fixed words.
 */
const songLine = (site: string, s: NowSong) => {
  const title = safe(s.title, 100) || "A song";
  const by = s.handle ? ` by @${safe(s.handle, 40)}` : "";
  const open = s.song_id ? ` · [Open](${site}/songs/${s.song_id})` : "";
  return `**${title}**${by}${open}`;
};

/** The button that opens the ONUS Radio player inside Discord (the Activity). Answered with LAUNCH_ACTIVITY. */
export const ACTIVITY_BUTTON_ID = "activity:open";
export const ACTIVITY_BUTTON_LABEL = "Open player in Discord";

export interface NowPlayingOptions {
  /** DISCORD_ACTIVITY=1: show the "Open player in Discord" button first. Off, the panel is exactly as before. */
  activity?: boolean;
}

/** The "Now playing on ONUS Radio" panel: one embed per channel (up to 9), Listen and Add your song buttons. */
export function buildNowPlaying(channels: NowChannel[], site = SITE, opts: NowPlayingOptions = {}): PanelMessage {
  const list = channels.filter((c) => c && SLUG.test(c.id)).slice(0, 9);
  const embeds: Embed[] = list.map((c) => {
    const radio = `${site}/radio?ch=${encodeURIComponent(c.id)}`;
    const show = c.block ? `\nShow: ${safe(c.block, 60)}` : "";
    const what = c.song ? `${c.song.playing ? "Now" : "Up next"}: ${songLine(site, c.song)}` : "Nothing on air right now.";
    return { title: plain(c.name || c.id, 80), url: radio, color: BRAND, description: `${what}${show}` };
  });
  if (!embeds.length) embeds.push({ title: "ONUS Radio", url: `${site}/radio`, color: BRAND, description: "The radio is quiet right now. Check back soon." });
  const buttons: Array<Button | null> = [
    ...list.map((c) => link(`${site}/radio?ch=${encodeURIComponent(c.id)}`, list.length > 1 ? `Listen: ${plain(c.name || c.id, 60)}` : "Listen")),
    link(`${site}/songs/new`, "Add your song"),
  ];
  if (!list.length) buttons.unshift(link(`${site}/radio`, "Listen"));
  // A component button (not a link): the interactions route answers it with type 12, LAUNCH_ACTIVITY.
  if (opts.activity) buttons.unshift({ type: 2, style: 1, label: ACTIVITY_BUTTON_LABEL, custom_id: ACTIVITY_BUTTON_ID });
  return seal("now-playing", { content: "**Now playing on ONUS Radio**", embeds, components: rows(buttons), allowed_mentions: { parse: [] } }, "Updates every few minutes");
}

/* ------------------------------------------------------------------ trending */

export interface TrendingRow {
  song_id: string;
  title: string;
  handle: string | null;
}

/** The "Trending this week" panel: Top 10 with rank, title, artist and link, plus See all. */
export function buildTrending(songs: TrendingRow[], site = SITE): PanelMessage {
  const top = songs.filter((s) => s && UUID.test(s.song_id)).slice(0, 10);
  const lines = top.map((s, i) => `**${i + 1}.** ${songLine(site, { song_id: s.song_id, title: s.title, handle: s.handle, playing: true })}`);
  const description = lines.length ? lines.join("\n") : "Nothing is trending yet this week. Likes, comments and heat on onus.social move songs up here.";
  return seal(
    "trending",
    {
      content: "**Trending this week on ONUS**",
      embeds: [{ title: "Trending this week", url: `${site}/explore`, color: BRAND, description }],
      components: rows([link(`${site}/explore`, "See all"), link(`${site}/songs/new`, "Add your song")]),
      allowed_mentions: { parse: [] },
    },
    "Updates every few minutes",
  );
}

/* ------------------------------------------------------------------ role picker */

export function buildRolePicker(site = SITE): PanelMessage {
  const buttons: ActionButton[] = SELF_ROLES.map((r) => ({ type: 2, style: 2, label: r, custom_id: `role:${r}` }));
  return seal(
    "roles",
    {
      content: "",
      embeds: [
        {
          title: "Pick your roles",
          color: BRAND,
          description: [
            "Press a button to add the role. Press it again to take it off.",
            "",
            "**Artist**: you make songs with AI music tools.",
            "**Listener**: you are here for the music.",
            "",
            `Your ONUS profile lives at ${site}.`,
          ].join("\n"),
        },
      ],
      components: rows(buttons),
      allowed_mentions: { parse: [] },
    },
    "",
  );
}

/** The role a button asks for, only from the allow list: `role:Artist` gives "Artist", anything else null. */
export function parseRoleButton(customId: unknown): SelfRole | null {
  if (typeof customId !== "string") return null;
  const m = customId.match(/^role:([A-Za-z]{1,32})$/);
  if (!m) return null;
  return (SELF_ROLES as readonly string[]).includes(m[1] ?? "") ? (m[1] as SelfRole) : null;
}

/* ------------------------------------------------------------------ secrets */

/** Same-time compare of two strings (the tick secret). */
export function sameSecret(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/** Channel names compared the way the setup script does: lower case, letters and digits only. */
export const norm = (s: unknown) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
