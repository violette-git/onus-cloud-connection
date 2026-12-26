/**
 * App testers on Discord: ask, approve, download.
 *
 *   #app-testers      everyone reads it, nobody posts. One message with an "Ask to test" button.
 *   #tester-requests  only server admins and the bot see it. One message per request: Approve / Decline.
 *   #tester-lounge    only the Tester role sees it. The download button, and room to report bugs.
 *
 * Only someone with Administrator or Manage Server can approve. The download link is never in a message
 * others can see: the button answers only the person who pressed it, and only when they hold the role.
 * The pure builders are here with the three handlers; src/discord/routes.ts checks Discord's signature first.
 */
import { BRAND, SITE, SNOWFLAKE, norm, plain, rows, safe, seal, type ActionButton, type Embed, type PanelMessage } from "./panels";

export const TESTER_ROLE = "Tester";
export const ASK_CHANNEL = "app-testers";
export const REQUEST_CHANNEL = "tester-requests";
export const LOUNGE_CHANNEL = "tester-lounge";

const REPO = "violette-git/onus-cloud-connection";
/** Every tester gets this one until a newer build is marked for testers (its GitHub release is no longer a pre-release). */
export const FIRST_BUILD = { n: 60, url: buildUrl(60) };
function buildUrl(n: number) {
  return `https://github.com/${REPO}/releases/download/onus-android-test-${n}/onus-android-test-${n}.apk`;
}

/* ------------------------------------------------------------------ how testers install */

/**
 * Two ways in. "apk": the GitHub test build (build 60 or a newer one marked for testers), as since Dec 24.
 * "play": a closed Google Play test. The tester joins a Google Group with the Google account on their phone, then
 * installs from Google Play, which keeps the app up to date by itself. ONUS never asks for or keeps an email address.
 * Play is used only when the owner's switch (feature flag discord_testers_play) is on AND both links are set and
 * look right; anything else falls back to the APK, so a missing link can never leave testers with nothing.
 */
export type InstallWay = { kind: "apk" } | { kind: "play"; group: string; play: string };
export const APK_WAY: InstallWay = { kind: "apk" };
export const TESTERS_PLAY_FLAG = "discord_testers_play";

const GROUP_RE = /^https:\/\/groups\.google\.com\/g\/[a-z0-9][a-z0-9._-]{0,62}\/?$/i;
const PKG = "[a-z][a-z0-9_]*(?:\\.[a-z][a-z0-9_]*)+";
const PLAY_RE = new RegExp(`^https://play\\.google\\.com/(?:apps/testing/${PKG}|store/apps/details\\?id=${PKG})/?$`, "i");

/** The Play way when the switch is on and both links are good, else the APK way. */
export function pickWay(switchOn: boolean, group: unknown, play: unknown): InstallWay {
  const g = typeof group === "string" ? group.trim() : "";
  const p = typeof play === "string" ? play.trim() : "";
  return switchOn && GROUP_RE.test(g) && PLAY_RE.test(p) ? { kind: "play", group: g, play: p } : APK_WAY;
}

/** What "Get the app" answers, only to an approved tester (the caller checks the role). */
export function downloadAnswer(way: InstallWay, build: { n: number; url: string }): { content: string; components: ReturnType<typeof rows> } {
  if (way.kind === "play") {
    return {
      content: [
        "**ONUS for Android, test version on Google Play.** This is for testers, so please don't pass the links on.",
        "1. Press **Join the testers group** and join with the Google account on your phone.",
        "2. Then press **Get it on Google Play** and install. Google Play keeps it up to date by itself.",
        `Already have test build ${build.n}? Uninstall it first, then install from Google Play.`,
      ].join("\n"),
      components: rows([
        { type: 2, style: 5, label: "Join the testers group", url: way.group },
        { type: 2, style: 5, label: "Get it on Google Play", url: way.play },
      ]),
    };
  }
  return {
    content: `**ONUS for Android, test build ${build.n}.** This is for testers, so please don't pass the link on.`,
    components: rows([{ type: 2, style: 5, label: "Download", url: build.url }]),
  };
}

/* ------------------------------------------------------------------ messages */

export function buildAskPanel(site = SITE): PanelMessage {
  return seal(
    "app-testers",
    {
      content: "",
      embeds: [
        {
          title: "Test the ONUS app",
          color: BRAND,
          description: [
            "ONUS is now an app for your phone. Play the radio and every song, like and save them, talk about them, and see it all fill a fold or flip screen.",
            "",
            "**Android:** ready to test now.",
            "**iPhone:** on the way.",
            "",
            "Press the button and say which phone you have. Once you're approved, a tester channel opens up for you with the download link.",
          ].join("\n"),
          image: { url: `${site}/discord/app-testers-1.jpg` },
        },
      ],
      components: rows([{ type: 2, style: 1, label: "Ask to test", custom_id: "tester:ask" }]),
      allowed_mentions: { parse: [] },
    },
    "",
  );
}

export function buildLoungePanel(way: InstallWay = APK_WAY): PanelMessage {
  const steps =
    way.kind === "play"
      ? [
          "1. On your phone, press **Get the app** below.",
          "2. Join the testers group with the Google account on your phone, then install ONUS from Google Play.",
          "3. Open ONUS and sign in, or just press play. Google Play brings new versions by itself.",
        ]
      : [
          "1. On your phone, press **Get the app** below, then **Download**.",
          "2. Open the file. If Android asks, allow installs from the app you opened it with.",
          "3. Open ONUS and sign in, or just press play.",
          "",
          "Newer builds install right over this one, so press the button again when one is out.",
        ];
  return seal(
    "tester-lounge",
    {
      content: "",
      embeds: [
        {
          title: "Get the ONUS app for Android",
          color: BRAND,
          description: [
            ...steps,
            "",
            "**Found a problem?** Post it here with your phone's name and a screenshot. Fold, flip and Android Auto reports help the most.",
            "",
            "**iPhone testers:** the iPhone app is on the way. It will show up here.",
          ].join("\n"),
        },
      ],
      components: rows([{ type: 2, style: 1, label: "Get the app", custom_id: "tester:download" }]),
      allowed_mentions: { parse: [] },
    },
    "",
  );
}

/** The form the Ask button opens (answered with interaction type 9). */
export const ASK_FORM = {
  custom_id: "tester:form",
  title: "Test the ONUS app",
  components: [
    {
      type: 1,
      components: [
        { type: 4, custom_id: "phone", style: 1, label: "Which phone do you have?", placeholder: "Pixel 9, Galaxy Z Fold, iPhone 16", min_length: 2, max_length: 80, required: true },
      ],
    },
  ],
};

export type RequestState = "waiting" | "approved" | "declined" | "removed";
const MARK = /onus-tester:(\d{15,22}):(waiting|approved|declined|removed)/;

export function buildRequest(userId: string, name: string, phone: string, state: RequestState = "waiting", by = "", note = ""): { embeds: Embed[]; components: ReturnType<typeof rows> } {
  const head = { waiting: "Wants to test the app", approved: "Approved", declined: "Declined", removed: "Removed from testers" }[state];
  const lines = [`<@${userId}> (${safe(name, 60)})`, `**Phone:** ${safe(phone, 80)}`];
  if (by) lines.push(`**${state === "approved" ? "Approved" : state === "declined" ? "Declined" : "Removed"} by:** <@${by}>`);
  if (note) lines.push("", note);
  const btn = (style: 2 | 3 | 4, label: string, act: string): ActionButton => ({ type: 2, style, label, custom_id: `tester:${act}:${userId}` });
  const buttons = state === "waiting" ? [btn(3, "Approve", "yes"), btn(4, "Decline", "no")] : state === "approved" ? [btn(2, "Remove tester", "off")] : [btn(2, "Approve after all", "yes")];
  return { embeds: [{ title: head, color: BRAND, description: lines.join("\n"), footer: { text: `onus-tester:${userId}:${state}` } }], components: rows(buttons) };
}

interface Msg {
  id?: string;
  author?: { id?: string };
  embeds?: Array<{ description?: string; footer?: { text?: string } }>;
}
export function readRequest(m: Msg | null | undefined): { userId: string; state: RequestState } | null {
  const x = (m?.embeds?.[0]?.footer?.text ?? "").match(MARK);
  return x ? { userId: x[1]!, state: x[2] as RequestState } : null;
}

/** Administrator (1 << 3) or Manage Server (1 << 5), from the signed interaction. */
export function canApprove(permissions: unknown): boolean {
  if (typeof permissions !== "string" || !/^\d{1,30}$/.test(permissions)) return false;
  return (BigInt(permissions) & ((1n << 3n) | (1n << 5n))) !== 0n;
}

export function parseTester(customId: unknown): { act: "ask" | "form" | "download" } | { act: "yes" | "no" | "off"; userId: string } | null {
  if (typeof customId !== "string") return null;
  const plainAct = customId.match(/^tester:(ask|form|download)$/);
  if (plainAct) return { act: plainAct[1] as "ask" | "form" | "download" };
  const m = customId.match(/^tester:(yes|no|off):(\d{15,22})$/);
  return m ? { act: m[1] as "yes" | "no" | "off", userId: m[2]! } : null;
}

/* ------------------------------------------------------------------ the newest tester build */

export function pickBuild(releases: unknown): { n: number; url: string } {
  let best = FIRST_BUILD;
  for (const r of Array.isArray(releases) ? releases : []) {
    const x = r as { tag_name?: unknown; prerelease?: unknown; draft?: unknown; assets?: Array<{ browser_download_url?: unknown }> };
    const m = typeof x?.tag_name === "string" ? x.tag_name.match(/^onus-android-test-(\d{1,6})$/) : null;
    if (!m || x.prerelease !== false || x.draft === true) continue;
    const n = Number(m[1]);
    if (n > best.n && (x.assets ?? []).some((a) => a?.browser_download_url === buildUrl(n))) best = { n, url: buildUrl(n) };
  }
  return best;
}

async function newestBuild(fetcher: typeof fetch): Promise<{ n: number; url: string }> {
  try {
    const res = await fetcher(`https://api.github.com/repos/${REPO}/releases?per_page=50`, {
      headers: { accept: "application/vnd.github+json", "user-agent": "onus-app-testers" },
      signal: AbortSignal.timeout(2000),
      // Cloudflare keeps the answer 10 minutes, so GitHub is asked rarely
      cf: { cacheTtl: 600, cacheEverything: true },
    } as RequestInit);
    return pickBuild(res.ok ? await res.json() : []);
  } catch {
    return FIRST_BUILD;
  }
}

/* ------------------------------------------------------------------ presses and the form */

export interface TesterInteraction {
  type?: number;
  application_id?: string;
  token?: string;
  guild_id?: string;
  data?: { custom_id?: string; components?: unknown[] };
  message?: Msg;
  member?: { user?: { id?: string; username?: string; global_name?: string | null }; roles?: string[]; permissions?: string };
}
export interface TesterDeps {
  api: (method: string, path: string, body?: unknown) => Promise<{ ok: boolean; status: number; data: unknown }>;
  guild: string;
  fetcher: typeof fetch;
  waitUntil: (p: Promise<unknown>) => void;
  roleId: (name: string) => Promise<string | null>;
  botId: () => Promise<string>;
  /** Fill in the answer Discord is showing as "thinking" (or the message whose button was pressed). */
  edit: (body: unknown) => Promise<void>;
  /** How testers install right now (APK or Google Play). Missing or failing: the APK. */
  install?: () => Promise<InstallWay>;
}

const NONE = { parse: [] as never[] };
const say = (content: string, components: unknown[] = []) => ({ type: 4, data: { content, components, flags: 64, allowed_mentions: NONE } });
const BUSY = "ONUS could not do that just now. Try again in a minute.";

function phoneFrom(components: unknown): string {
  for (const row of Array.isArray(components) ? components : []) {
    const r = row as { component?: unknown; components?: unknown[] };
    for (const c of [...(r?.components ?? []), r?.component]) {
      const f = c as { custom_id?: unknown; value?: unknown } | null | undefined;
      if (f?.custom_id === "phone" && typeof f.value === "string") return plain(f.value, 80);
    }
  }
  return "";
}

/** Answer one tester press or form. Returns what to send back to Discord at once. */
export async function testerInteraction(it: TesterInteraction, d: TesterDeps): Promise<unknown> {
  const what = parseTester(it.data?.custom_id);
  const me = it.member?.user?.id ?? "";
  if (!what || it.guild_id !== d.guild || !SNOWFLAKE.test(me)) return say("Tester sign-up only works in the ONUS server.");

  if (what.act === "ask") return { type: 9, data: ASK_FORM };

  if (what.act === "form") {
    const phone = phoneFrom(it.data?.components);
    if (!phone) return say("Say which phone you have, then send it again.");
    d.waitUntil(ask(it, me, phone, d));
    return { type: 5, data: { flags: 64 } };
  }

  if (what.act === "download") {
    const role = await d.roleId(TESTER_ROLE).catch(() => null);
    if (!role) return say(BUSY);
    if (!(it.member?.roles ?? []).includes(role)) return say(`The app is for approved testers. Ask to join in #${ASK_CHANNEL}.`);
    const [b, way] = await Promise.all([newestBuild(d.fetcher), d.install ? d.install().catch(() => APK_WAY) : Promise.resolve(APK_WAY)]);
    const a = downloadAnswer(way, b);
    return say(a.content, a.components);
  }

  if (!("userId" in what)) return say(BUSY);
  if (!canApprove(it.member?.permissions)) return say("Only a server admin can do that.");
  d.waitUntil(decide(it, what.act, what.userId, me, d));
  return { type: 6 };
}

type Channels = Array<{ id: string; name: string; type: number }>;
async function channel(d: TesterDeps, name: string): Promise<string | null> {
  const r = await d.api("GET", `/guilds/${d.guild}/channels`);
  const list = r.ok && Array.isArray(r.data) ? (r.data as Channels) : [];
  return list.find((c) => c.type === 0 && norm(c.name) === norm(name) && SNOWFLAKE.test(c.id))?.id ?? null;
}

async function ask(it: TesterInteraction, me: string, phone: string, d: TesterDeps): Promise<void> {
  const tell = (content: string) => d.edit({ content, allowed_mentions: NONE });
  try {
    const role = await d.roleId(TESTER_ROLE);
    if (role && (it.member?.roles ?? []).includes(role)) return await tell(`You're already a tester. The download is in #${LOUNGE_CHANNEL}.`);
    const ch = await channel(d, REQUEST_CHANNEL);
    if (!role || !ch) return await tell("Tester sign-up isn't open yet. Try again later.");
    const recent = await d.api("GET", `/channels/${ch}/messages?limit=100`);
    const bot = await d.botId();
    if (!recent.ok) return await tell(BUSY);
    // newest first: the last word on this person
    const last = ((Array.isArray(recent.data) ? recent.data : []) as Msg[]).filter((m) => m.author?.id === bot).map(readRequest).find((r) => r?.userId === me);
    if (last?.state === "waiting") return await tell("Your request is already in. You'll be pinged here once you're approved.");
    if (last?.state === "declined" || last?.state === "removed") return await tell("Your request was already looked at. Ask a mod if you think that's a mistake.");
    const g = await d.api("GET", `/guilds/${d.guild}`);
    const owner = (g.data as { owner_id?: string } | null)?.owner_id ?? "";
    const ping = g.ok && SNOWFLAKE.test(owner);
    const u = it.member?.user;
    const made = await d.api("POST", `/channels/${ch}/messages`, {
      content: ping ? `<@${owner}> new tester request` : "New tester request",
      ...buildRequest(me, u?.global_name || u?.username || "someone", phone),
      allowed_mentions: ping ? { users: [owner] } : NONE,
    });
    await tell(made.ok ? "Your request is in. You'll be pinged here once you're approved." : BUSY);
  } catch {
    await tell(BUSY).catch(() => undefined);
  }
}

async function decide(it: TesterInteraction, act: "yes" | "no" | "off", userId: string, by: string, d: TesterDeps): Promise<void> {
  // the request's own words, so an edit keeps the name and phone the person gave
  const text = it.message?.embeds?.[0]?.description ?? "";
  const name = text.match(/^<@\d+> \((.*)\)$/m)?.[1] ?? "someone";
  const phone = text.match(/^\*\*Phone:\*\* (.*)$/m)?.[1] ?? "not said";
  const was = readRequest(it.message);
  const show = (state: RequestState, who = "", note = "") => {
    const m = buildRequest(userId, "x", "x", state, who, note);
    // name and phone were made safe when the request was posted: put them back as they were
    m.embeds[0]!.description = m.embeds[0]!.description!.replace(/^(<@\d+>) \(x\)$/m, (_a, id: string) => `${id} (${name})`).replace(/^\*\*Phone:\*\* x$/m, () => `**Phone:** ${phone}`);
    return d.edit({ content: "", ...m, allowed_mentions: NONE });
  };
  try {
    if (!was || was.userId !== userId) return;
    if (act === "no") return await show("declined", by);
    const role = await d.roleId(TESTER_ROLE);
    if (!role) return await show(was.state, "", `The ${TESTER_ROLE} role is missing. Press Set up on ${SITE}/admin/discord.`);
    const r = await d.api(act === "yes" ? "PUT" : "DELETE", `/guilds/${d.guild}/members/${userId}/roles/${role}`);
    if (!r.ok) return await show(was.state, "", r.status === 404 ? "They are not in the server any more." : `Discord refused the role (${r.status}). Try again in a minute.`);
    await show(act === "yes" ? "approved" : "removed", by);
    if (act === "yes") {
      const lounge = await channel(d, LOUNGE_CHANNEL);
      if (lounge) await d.api("POST", `/channels/${lounge}/messages`, { content: `<@${userId}> you're in. Press **Get the app** in the pinned message to get ONUS.`, allowed_mentions: { users: [userId] } });
    }
  } catch {
    await show(was?.state ?? "waiting", "", BUSY).catch(() => undefined);
  }
}
