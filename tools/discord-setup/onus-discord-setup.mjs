#!/usr/bin/env node
/*
 * ONUS Discord server setup.
 *
 * Runs on your own PC as your ONUS bot and builds out your existing ONUS server:
 * roles, categories, channels, rules, welcome posts, Community mode, onboarding,
 * the welcome screen, AutoMod filters and an invite link that never expires.
 *
 * It never deletes a channel, role, message or filter. Channels and roles that
 * already exist (matched by name) are kept and reused. Before it changes
 * anything it saves a copy of the server's current setup next to this file.
 *
 * The bot token is read from your clipboard or typed in hidden. It is never
 * written to disk or printed. Optional: with your yes it also hands the token
 * to Cloudflare (wrangler on this PC) for the onus.social chat link.
 *
 * Use:   node onus-discord-setup.mjs            build it
 *        node onus-discord-setup.mjs --plan     only show what it would do
 *        node onus-discord-setup.mjs --guild ID pick the server by id
 * Needs Node.js 18 or newer. No packages to install.
 */

import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import readline from "node:readline";

const API = process.env.ONUS_DISCORD_API || "https://discord.com/api/v10";
const ARGS = process.argv.slice(2);
const PLAN_ONLY = ARGS.includes("--plan");
const GUILD_ARG = ARGS.includes("--guild") ? ARGS[ARGS.indexOf("--guild") + 1] : null;
const NO_BROWSER = ARGS.includes("--no-browser") || process.env.ONUS_NO_BROWSER === "1";
const ASSUME_NO = ARGS.includes("--no-chat-link");
const HERE = dirname(fileURLToPath(import.meta.url));
const IS_WIN = process.platform === "win32";

/* ---------- permissions (Discord bit flags) ---------- */
const P = {
  KICK: 1n << 1n, BAN: 1n << 2n, ADMIN: 1n << 3n, MANAGE_CHANNELS: 1n << 4n, MANAGE_GUILD: 1n << 5n,
  ADD_REACTIONS: 1n << 6n, VIEW_AUDIT_LOG: 1n << 7n, VIEW: 1n << 10n, SEND: 1n << 11n,
  MANAGE_MESSAGES: 1n << 13n, EMBED: 1n << 14n, ATTACH: 1n << 15n, HISTORY: 1n << 16n,
  MENTION_EVERYONE: 1n << 17n, CONNECT: 1n << 20n, SPEAK: 1n << 21n, MUTE: 1n << 22n,
  MOVE: 1n << 24n, MANAGE_NICKNAMES: 1n << 27n, MANAGE_ROLES: 1n << 28n, MANAGE_THREADS: 1n << 34n,
  PUBLIC_THREADS: 1n << 35n, PRIVATE_THREADS: 1n << 36n, SEND_IN_THREADS: 1n << 38n,
  MODERATE: 1n << 40n,
};
const NO_POSTING = P.SEND | P.PUBLIC_THREADS | P.PRIVATE_THREADS | P.SEND_IN_THREADS;
const MOD_PERMS = P.KICK | P.BAN | P.MANAGE_MESSAGES | P.MODERATE | P.MANAGE_THREADS | P.MANAGE_NICKNAMES |
  P.VIEW_AUDIT_LOG | P.MUTE | P.MOVE;

/* ---------- the layout ---------- */
const ROLES = [
  { key: "mod", name: "Mod", color: 0xe74c3c, hoist: true, mentionable: true, permissions: MOD_PERMS },
  { key: "curator", name: "Curator", color: 0xf1c40f, hoist: true, mentionable: true, permissions: 0n },
  { key: "artist", name: "Artist", color: 0x9b59b6, hoist: false, mentionable: false, permissions: 0n },
  { key: "listener", name: "Listener", color: 0x3498db, hoist: false, mentionable: false, permissions: 0n },
];

// access: "open" (everyone posts), "readonly" (everyone reads, mods post), "curators" (everyone reads,
// curators and mods post), "mods" (only mods see it)
const LAYOUT = [
  { key: "cat_start", name: "START HERE", channels: [
    { key: "welcome", name: "welcome", access: "readonly", aliases: ["welcome", "welcomes", "starthere", "start"], topic: "Start here: what ONUS is and the links you need." },
    { key: "rules", name: "rules", access: "readonly", aliases: ["rules", "serverrules", "rulesandinfo", "rulesinfo"], topic: "The server rules. Read them before you post." },
    { key: "announcements", name: "announcements", access: "readonly", aliases: ["announcements", "announcement", "news", "updates"], topic: "ONUS news: new features, radio shows and challenges." },
    { key: "introductions", name: "introductions", access: "open", aliases: ["introductions", "introduction", "intros", "introduceyourself"], topic: "Say hi: who you are, what you make and which tools you use." },
  ]},
  { key: "cat_radio", name: "ONUS RADIO", channels: [
    { key: "now_playing", name: "now-playing", access: "readonly", aliases: ["nowplaying", "radio", "onusradio"], topic: "ONUS Radio is live 24/7 at https://onus.social/radio" },
    { key: "radio_talk", name: "radio-talk", access: "open", aliases: ["radiotalk", "radiochat"], topic: "Talk about what's on ONUS Radio: 24/7, Heavy, Beats and Drift." },
    { key: "curator_picks", name: "curator-picks", access: "curators", aliases: ["curatorpicks", "picks"], topic: "Songs our curators picked. Curators post here, everyone listens." },
  ]},
  { key: "cat_community", name: "COMMUNITY", channels: [
    { key: "general", name: "general", access: "open", textOnly: true, aliases: ["general", "generalchat", "chat", "main"], topic: "General chat about AI music. Linked with the General room on onus.social/chat." },
    { key: "share", name: "share-your-songs", access: "open", aliases: ["shareyoursongs", "songs", "share", "showcase", "selfpromo", "promo"], topic: "Post your songs. Say which tool you used." },
    { key: "feedback", name: "feedback", access: "open", textOnly: true, aliases: ["feedback", "songfeedback", "feedbackonsongs", "critique"], topic: "Ask for honest feedback on a song. Linked with the Feedback room on onus.social/chat." },
    { key: "collabs", name: "collabs", access: "open", textOnly: true, aliases: ["collabs", "collab", "collaborations", "lookingforcollab"], topic: "Find someone to make a song with. Linked with the Collabs room on onus.social/chat." },
    { key: "challenges", name: "challenges", access: "open", aliases: ["challenges", "challenge", "contests"], topic: "ONUS song challenges: https://onus.social/challenges" },
    { key: "off_topic", name: "off-topic", access: "open", aliases: ["offtopic", "random", "lounge"], topic: "Anything that isn't music." },
  ]},
  { key: "cat_help", name: "HELP", channels: [
    { key: "help", name: "help", access: "open", aliases: ["help", "helpandquestions", "questions", "support"], topic: "Questions about ONUS, the radio or the tools." },
    { key: "suggestions", name: "suggestions", access: "open", aliases: ["suggestions", "ideas", "featurerequests"], topic: "Ideas for ONUS and this server." },
  ]},
  { key: "cat_voice", name: "VOICE", channels: [
    { key: "vc_listen", name: "Listening Lounge", type: 2, access: "open", aliases: ["listeninglounge"] },
    { key: "vc_studio", name: "Studio Hangout", type: 2, access: "open", aliases: ["studiohangout", "studio"] },
  ]},
  { key: "cat_mods", name: "MODS", access: "mods", channels: [
    { key: "mod_chat", name: "mod-chat", access: "mods", aliases: ["modchat", "mods", "moderators", "staff"], topic: "Mods only." },
    { key: "mod_log", name: "mod-log", access: "mods", aliases: ["modlog", "logs", "automodlog"], topic: "AutoMod alerts land here." },
  ]},
];

const LINKS = {
  site: "https://onus.social",
  radio: "https://onus.social/radio",
  collabs: "https://onus.social/collabs",
  find: "https://onus.social/find",
  challenges: "https://onus.social/challenges",
  curators: "https://onus.social/curators",
  chat: "https://onus.social/chat",
  help: "https://onus.social/help",
};

const MARK = { welcome: "**Welcome to ONUS**", rules: "**ONUS server rules**", radio: "**ONUS Radio**" };

function welcomeText(c, invite) {
  return [
    MARK.welcome,
    "ONUS is a home for AI musicians, whatever tool you make music with. Share songs, find collaborators, get honest feedback and listen to ONUS Radio.",
    "",
    "**Start here**",
    `- Read the rules in <#${c.rules}>`,
    `- Say hi in <#${c.introductions}>`,
    `- Post a song in <#${c.share}>`,
    `- Find a collab partner in <#${c.collabs}>`,
    `- Talk radio in <#${c.radio_talk}>`,
    "",
    "**Links**",
    `- ONUS: ${LINKS.site}`,
    `- ONUS Radio, live 24/7: ${LINKS.radio}`,
    `- Collabs board: ${LINKS.collabs}`,
    `- Song challenges: ${LINKS.challenges}`,
    `- Chat rooms on the site: ${LINKS.chat}`,
    invite ? `- Invite a friend: ${invite}` : null,
  ].filter((l) => l !== null).join("\n");
}

function rulesText(c) {
  return [
    MARK.rules,
    "1. Be kind. Critique the song, not the person. No harassment, hate speech or slurs.",
    "2. AI music from any tool is welcome. Say which tool you used when you share.",
    "3. Share only your own work. No songs, lyrics or art that belong to someone else.",
    "4. Keep feedback honest and useful: say what works and one thing to try.",
    `5. Promote your songs in <#${c.share}> only. No server invites and no advertising in DMs.`,
    "6. No buying, selling or paid services here.",
    "7. Keep it safe for work. No sexual content, gore or anything illegal.",
    "8. No scams, fake giveaways or shady links.",
    "9. Follow Discord's Terms of Service and Community Guidelines.",
    "",
    `Mods can remove posts and time out or ban anyone who breaks these rules. Questions? Ask in <#${c.help}>.`,
  ].join("\n");
}

function radioText(c) {
  return [
    MARK.radio,
    `Live 24/7 at ${LINKS.radio}`,
    "Channels: ONUS Radio 24/7, Heavy, Beats and Drift.",
    "Vote songs up or down on the radio page to shape what plays next.",
    `Talk about what's on in <#${c.radio_talk}>. Curators post their picks in <#${c.curator_picks}>.`,
  ].join("\n");
}

/* ---------- small helpers ---------- */
const log = (...a) => console.log(...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
const report = { done: [], kept: [], skipped: [], failed: [] };
const did = (s) => { report.done.push(s); log("  + " + s); };
const kept = (s) => { report.kept.push(s); log("  = " + s); };
const skipped = (s) => { report.skipped.push(s); log("  - " + s); };
const failed = (s, e) => { const m = `${s}: ${e?.message || e}`; report.failed.push(m); log("  ! " + m); };

let TOKEN = "";

async function api(method, path, body, attempt = 0) {
  const res = await fetch(API + path, {
    method,
    headers: {
      authorization: `Bot ${TOKEN}`,
      "content-type": "application/json",
      "user-agent": "DiscordBot (https://onus.social, 1.0) onus-discord-setup",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 429 && attempt < 6) {
    let wait = 2;
    try { wait = (await res.json()).retry_after ?? wait; } catch {}
    await sleep(Math.ceil(wait * 1000) + 250);
    return api(method, path, body, attempt + 1);
  }
  if (res.status >= 500 && attempt < 3) { await sleep(1500); return api(method, path, body, attempt + 1); }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const detail = data && typeof data === "object" ? (data.message || "") + (data.errors ? " " + JSON.stringify(data.errors).slice(0, 300) : "") : String(data).slice(0, 200);
    const err = new Error(`Discord said ${res.status} ${detail}`.trim());
    err.status = res.status;
    err.code = data?.code;
    throw err;
  }
  return data;
}

/** A message with one image file (multipart), with the same retries as api(). */
async function postImage(channelId, bytes, filename, attempt = 0) {
  const form = new FormData();
  form.append("payload_json", JSON.stringify({ content: "", allowed_mentions: { parse: [] }, attachments: [{ id: 0, filename }] }));
  form.append("files[0]", new Blob([bytes], { type: "image/png" }), filename);
  const res = await fetch(`${API}/channels/${channelId}/messages`, {
    method: "POST",
    headers: { authorization: `Bot ${TOKEN}`, "user-agent": "DiscordBot (https://onus.social, 1.0) onus-discord-setup" },
    body: form,
  });
  if (res.status === 429 && attempt < 6) {
    let wait = 2;
    try { wait = (await res.json()).retry_after ?? wait; } catch {}
    await sleep(Math.ceil(wait * 1000) + 250);
    return postImage(channelId, bytes, filename, attempt + 1);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`Discord said ${res.status} ${data?.message || ""}`.trim());
  return data;
}

const BANNER_FILE = "onus-discord-banner.png";
const BANNER_URL = "https://raw.githubusercontent.com/violette-git/onus-cloud-connection/onus-v2/tools/discord-setup/onus-discord-banner.png";

/** The ONUS banner: next to this script if it is there, else from the ONUS repository. */
async function loadBanner() {
  try { return new Uint8Array(readFileSync(join(HERE, BANNER_FILE))); } catch {}
  if (process.env.ONUS_NO_BANNER_DOWNLOAD === "1") return null;
  try {
    const res = await fetch(BANNER_URL);
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    return bytes[0] === 0x89 && bytes[1] === 0x50 ? bytes : null;
  } catch { return null; }
}

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => rl.question(question, (a) => { rl.close(); resolve(a.trim()); }));
}

function askHidden(question) {
  if (!process.stdin.isTTY) return ask(question);
  return new Promise((resolve) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n") {
          stdin.setRawMode(false); stdin.pause(); stdin.removeListener("data", onData);
          process.stdout.write("\n");
          return resolve(value.trim());
        }
        if (ch === "\u0003") { process.stdout.write("\n"); process.exit(1); }
        if (ch === "\u007f" || ch === "\b") { value = value.slice(0, -1); continue; }
        value += ch;
      }
    };
    stdin.on("data", onData);
  });
}

function run(cmd, args, input) {
  return new Promise((resolve) => {
    let out = "";
    let child;
    try {
      child = spawn(cmd, args, { shell: IS_WIN, stdio: ["pipe", "pipe", "pipe"] });
    } catch (e) { return resolve({ code: -1, out: String(e) }); }
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("error", (e) => resolve({ code: -1, out: String(e) }));
    child.on("close", (code) => resolve({ code, out }));
    if (input !== undefined) child.stdin.write(input);
    child.stdin.end();
  });
}

async function readClipboard() {
  if (IS_WIN) return (await run("powershell", ["-NoProfile", "-Command", "Get-Clipboard"])).out.trim();
  if (process.platform === "darwin") return (await run("pbpaste", [])).out.trim();
  return "";
}

async function writeClipboard(text) {
  if (IS_WIN) return (await run("powershell", ["-NoProfile", "-Command", "$input | Set-Clipboard"], text)).code === 0;
  if (process.platform === "darwin") return (await run("pbcopy", [], text)).code === 0;
  return false;
}

function openInBrowser(url) {
  if (NO_BROWSER) return;
  if (IS_WIN) spawn("rundll32", ["url.dll,FileProtocolHandler", url], { stdio: "ignore", detached: true }).on("error", () => {}).unref();
  else if (process.platform === "darwin") spawn("open", [url], { stdio: "ignore", detached: true }).unref();
  else spawn("xdg-open", [url], { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}

const looksLikeToken = (s) => /^[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{20,}$/.test(s);

function permsOf(member, roles, guild) {
  if (guild.owner_id === member.user?.id) return P.ADMIN;
  let p = 0n;
  for (const r of roles) if (r.id === guild.id || member.roles.includes(r.id)) p |= BigInt(r.permissions);
  return p;
}

function snowflakeish(i) {
  // A unique id for new onboarding prompts and options (Discord asks for one).
  return String(((BigInt(Date.now()) - 1420070400000n) << 22n) + BigInt(i));
}

/* ---------- main ---------- */
async function main() {
  log("");
  log("ONUS Discord setup" + (PLAN_ONLY ? " (plan only, nothing changes)" : ""));
  log("");

  /* 1. token */
  TOKEN = (process.env.DISCORD_BOT_TOKEN || "").trim();
  let fromClipboard = false;
  if (!TOKEN) {
    const clip = await readClipboard().catch(() => "");
    if (looksLikeToken(clip)) {
      const a = await ask("Found a bot token on your clipboard. Use it? Press Enter for yes, or type n: ");
      if (!/^n/i.test(a)) { TOKEN = clip; fromClipboard = true; }
    }
  }
  if (!TOKEN) TOKEN = await askHidden("Paste your ONUS bot token (it stays hidden), then press Enter: ");
  if (TOKEN.startsWith("Bot ")) TOKEN = TOKEN.slice(4).trim();
  if (fromClipboard) await writeClipboard("ONUS setup is running").catch(() => {});

  let me, app;
  try {
    me = await api("GET", "/users/@me");
    app = await api("GET", "/applications/@me");
  } catch (e) {
    log("");
    log("That token did not work (" + e.message + ").");
    log("In the Discord Developer Portal open your ONUS app, click Bot, click Reset Token, copy it and run this again.");
    process.exit(1);
  }
  log(`Signed in as the bot ${me.username} (app ${app.name}).`);
  const inviteUrl = `https://discord.com/oauth2/authorize?client_id=${app.id}&scope=bot%20applications.commands&permissions=8`;

  /* 2. find the server, with the bot as Administrator */
  let guildId = GUILD_ARG;
  for (let round = 0; ; round++) {
    const guilds = await api("GET", "/users/@me/guilds");
    if (!guildId) {
      if (guilds.length === 1) guildId = guilds[0].id;
      else if (guilds.length > 1) {
        const onus = guilds.filter((g) => /onus/i.test(g.name));
        if (onus.length === 1) guildId = onus[0].id;
        else {
          guilds.forEach((g, i) => log(`  ${i + 1}. ${g.name}`));
          const pick = Number(await ask("Which server is the ONUS server? Type its number: "));
          guildId = guilds[pick - 1]?.id;
        }
      }
    }
    let isAdmin = false;
    if (guildId && guilds.some((g) => g.id === guildId)) {
      const [guild, roles, member] = await Promise.all([
        api("GET", `/guilds/${guildId}`), api("GET", `/guilds/${guildId}/roles`), api("GET", `/guilds/${guildId}/members/${me.id}`),
      ]);
      isAdmin = (permsOf(member, roles, guild) & P.ADMIN) !== 0n;
      if (isAdmin) break;
    }
    if (round === 0) {
      log("");
      log("The bot needs to be in your ONUS server as Administrator.");
      log("A Discord page is opening. Pick your ONUS server, click Continue, then Authorize.");
      log("If no page opens, open this link yourself:");
      log("  " + inviteUrl);
      openInBrowser(inviteUrl);
      log("Waiting for you to finish (up to 10 minutes)...");
    }
    if (round > 120) { log("Gave up waiting. Run this again once the bot is in the server as Administrator."); process.exit(1); }
    await sleep(5000);
  }

  /* 3. read the current server and save a copy */
  let guild = await api("GET", `/guilds/${guildId}`);
  let roles = await api("GET", `/guilds/${guildId}/roles`);
  let channels = await api("GET", `/guilds/${guildId}/channels`);
  const automod = await api("GET", `/guilds/${guildId}/auto-moderation/rules`).catch(() => []);
  const invites = await api("GET", `/guilds/${guildId}/invites`).catch(() => []);
  log(`Server: ${guild.name} (${channels.length} channels, ${roles.length} roles).`);
  const backupFile = join(HERE, `onus-discord-backup-${guildId}-${Date.now()}.json`);
  try {
    writeFileSync(backupFile, JSON.stringify({ saved_at: new Date().toISOString(), guild, roles, channels, automod, invites }, null, 2));
    log("Saved a copy of the current setup: " + backupFile);
  } catch (e) { log("Could not save a backup copy (" + e.message + "). Going on."); }

  if (PLAN_ONLY) log("\nPlan (nothing is changed):");

  /* 4. roles */
  log("\nRoles");
  const roleId = {};
  for (const r of ROLES) {
    const existing = roles.find((x) => norm(x.name) === norm(r.name) || (r.key === "mod" && ["moderator", "moderators", "mods"].includes(norm(x.name))));
    if (existing) { roleId[r.key] = existing.id; kept(`role ${existing.name} (kept as it is)`); continue; }
    if (PLAN_ONLY) { did(`would add role ${r.name}`); roleId[r.key] = "new-" + r.key; continue; }
    try {
      const made = await api("POST", `/guilds/${guildId}/roles`, { name: r.name, color: r.color, hoist: r.hoist, mentionable: r.mentionable, permissions: String(r.permissions) });
      roleId[r.key] = made.id;
      did(`role ${r.name}`);
    } catch (e) { failed(`role ${r.name}`, e); }
  }

  const everyone = guildId;
  function overwritesFor(access) {
    const o = [];
    const add = (id, type, allow, deny) => id && !String(id).startsWith("new-") && o.push({ id, type, allow: String(allow), deny: String(deny) });
    if (access === "readonly") {
      add(everyone, 0, P.VIEW | P.HISTORY | P.ADD_REACTIONS, NO_POSTING);
      add(roleId.mod, 0, P.SEND | P.SEND_IN_THREADS, 0n);
    } else if (access === "curators") {
      add(everyone, 0, P.VIEW | P.HISTORY | P.ADD_REACTIONS, NO_POSTING);
      add(roleId.curator, 0, P.SEND | P.SEND_IN_THREADS | P.EMBED | P.ATTACH, 0n);
      add(roleId.mod, 0, P.SEND | P.SEND_IN_THREADS, 0n);
    } else if (access === "mods") {
      add(everyone, 0, 0n, P.VIEW);
      add(roleId.mod, 0, P.VIEW | P.SEND | P.HISTORY, 0n);
    }
    return o;
  }

  /* 5. categories and channels */
  log("\nCategories and channels");
  const ch = {};
  const used = new Set();
  const typeOk = (x, spec, type) => !used.has(x.id) &&
    (type === 2 ? x.type === 2 || x.type === 13 : type === 4 ? x.type === 4 : spec.textOnly ? x.type === 0 : [0, 5, 15].includes(x.type));
  // Exact name first, then the other names a channel like it often has.
  const findExisting = (spec, type) =>
    channels.find((x) => typeOk(x, spec, type) && norm(x.name) === norm(spec.name)) ||
    channels.find((x) => typeOk(x, spec, type) && (spec.aliases || []).includes(norm(x.name)));

  const catOrder = [];
  for (const cat of LAYOUT) {
    let catCh = findExisting({ name: cat.name, aliases: [] }, 4);
    if (catCh) { used.add(catCh.id); kept(`category ${catCh.name}`); }
    else if (PLAN_ONLY) { did(`would add category ${cat.name}`); catCh = { id: "new-" + cat.key }; }
    else {
      try {
        catCh = await api("POST", `/guilds/${guildId}/channels`, { name: cat.name, type: 4, permission_overwrites: overwritesFor(cat.access) });
        did(`category ${cat.name}`);
      } catch (e) { failed(`category ${cat.name}`, e); }
    }
    if (catCh) { ch[cat.key] = catCh.id; catOrder.push(catCh.id); }

    for (const spec of cat.channels) {
      const type = spec.type ?? 0;
      const existing = findExisting(spec, type);
      if (existing) {
        used.add(existing.id);
        ch[spec.key] = existing.id;
        const patch = {};
        if (catCh && !String(catCh.id).startsWith("new-") && existing.parent_id !== catCh.id) patch.parent_id = catCh.id;
        if (type === 0 && spec.topic && !existing.topic) patch.topic = spec.topic;
        if (spec.access !== "open") {
          // Add the posting limits on top of what is there, never removing anything.
          // On a channel that already exists, never change who can see it unless it is a mods-only channel.
          const want = overwritesFor(spec.access).map((w) => (w.id === everyone && spec.access !== "mods" ? { ...w, allow: "0" } : w));
          const merged = [...(existing.permission_overwrites || [])].map((x) => ({ ...x }));
          for (const w of want) {
            const cur = merged.find((m) => m.id === w.id);
            if (cur) {
              cur.allow = String((BigInt(cur.allow) | BigInt(w.allow)) & ~BigInt(w.deny));
              cur.deny = String((BigInt(cur.deny) | BigInt(w.deny)) & ~BigInt(w.allow));
            } else merged.push(w);
          }
          if (JSON.stringify(merged) !== JSON.stringify(existing.permission_overwrites || [])) patch.permission_overwrites = merged;
        }
        if (!Object.keys(patch).length) { kept(`#${existing.name}`); continue; }
        if (PLAN_ONLY) { did(`would update #${existing.name} (${Object.keys(patch).join(", ")})`); continue; }
        try {
          await api("PATCH", `/channels/${existing.id}`, patch);
          did(`kept #${existing.name}, updated ${Object.keys(patch).map((k) => ({ parent_id: "its category", topic: "its topic", permission_overwrites: "who can post" })[k]).join(", ")}`);
        } catch (e) { failed(`update #${existing.name}`, e); }
        continue;
      }
      if (PLAN_ONLY) { did(`would add ${type === 2 ? "voice channel " : "#"}${spec.name}`); ch[spec.key] = "new-" + spec.key; continue; }
      try {
        const body = { name: spec.name, type, permission_overwrites: overwritesFor(spec.access) };
        if (catCh && !String(catCh.id).startsWith("new-")) body.parent_id = catCh.id;
        if (type === 0 && spec.topic) body.topic = spec.topic;
        const made = await api("POST", `/guilds/${guildId}/channels`, body);
        ch[spec.key] = made.id;
        did(`${type === 2 ? "voice channel " : "#"}${spec.name}`);
      } catch (e) { failed(`channel ${spec.name}`, e); }
    }
  }

  // Put the ONUS categories first, in order. Everything else keeps its order after them.
  if (!PLAN_ONLY) {
    try {
      channels = await api("GET", `/guilds/${guildId}/channels`);
      const others = channels.filter((x) => x.type === 4 && !catOrder.includes(x.id)).sort((a, b) => a.position - b.position);
      const order = [...catOrder.filter((id) => !String(id).startsWith("new-")), ...others.map((x) => x.id)];
      await api("PATCH", `/guilds/${guildId}/channels`, order.map((id, i) => ({ id, position: i })));
      did("ordered the categories");
    } catch (e) { failed("order the categories", e); }
  }

  /* 6. server settings and Community mode */
  log("\nServer settings and Community mode");
  const isCommunity = (guild.features || []).includes("COMMUNITY");
  const settings = {
    verification_level: Math.max(guild.verification_level || 0, 1),
    explicit_content_filter: 2,
    default_message_notifications: 1,
  };
  if (!isCommunity) {
    settings.features = [...new Set([...(guild.features || []), "COMMUNITY"])];
    settings.rules_channel_id = ch.rules;
    settings.public_updates_channel_id = ch.mod_chat;
  } else {
    if (!guild.rules_channel_id) settings.rules_channel_id = ch.rules;
    if (!guild.public_updates_channel_id) settings.public_updates_channel_id = ch.mod_chat;
  }
  if (!guild.description) settings.description = "A home for AI musicians: share songs, find collabs, get feedback and listen to ONUS Radio.";
  if (!guild.system_channel_id && ch.introductions) settings.system_channel_id = ch.introductions;
  if (PLAN_ONLY) did(isCommunity ? "would update server settings (Community mode is already on)" : "would turn on Community mode, email-verified members only, media scan for everyone, mentions-only notifications");
  else {
    try {
      guild = await api("PATCH", `/guilds/${guildId}`, settings);
      did(isCommunity ? "server settings (Community mode was already on)" : "Community mode on, with #rules as the rules channel");
    } catch (e) {
      failed("turn on Community mode", e);
      // Still apply the safety settings without Community.
      try {
        const { features, rules_channel_id, public_updates_channel_id, ...rest } = settings;
        guild = await api("PATCH", `/guilds/${guildId}`, rest);
        did("safety settings (verified email, media scan, mentions-only notifications)");
      } catch (e2) { failed("server safety settings", e2); }
    }
  }
  const communityOn = PLAN_ONLY ? true : (guild.features || []).includes("COMMUNITY");

  // Make #announcements an Announcement channel (followable), only possible with Community on.
  if (communityOn && !PLAN_ONLY && ch.announcements) {
    try {
      const a = await api("GET", `/channels/${ch.announcements}`);
      if (a.type === 0) { await api("PATCH", `/channels/${ch.announcements}`, { type: 5 }); did("#announcements is now an Announcement channel"); }
    } catch (e) { failed("make #announcements an Announcement channel", e); }
  }

  /* 7. invite that never expires */
  log("\nInvite link");
  let inviteLink = null;
  const lasting = (invites || []).find((i) => i.max_age === 0 && i.max_uses === 0 && !i.temporary);
  if (lasting) { inviteLink = `https://discord.gg/${lasting.code}`; kept(`invite ${inviteLink}`); }
  else if (guild.vanity_url_code) { inviteLink = `https://discord.gg/${guild.vanity_url_code}`; kept(`custom invite ${inviteLink}`); }
  else if (PLAN_ONLY) did("would make an invite link that never expires, into #welcome");
  else {
    try {
      const inv = await api("POST", `/channels/${ch.welcome}/invites`, { max_age: 0, max_uses: 0, temporary: false, unique: false });
      inviteLink = `https://discord.gg/${inv.code}`;
      did(`invite ${inviteLink}`);
    } catch (e) { failed("make the invite link", e); }
  }

  /* 8. posts: welcome, rules, radio (edits its own earlier post on a re-run) */
  log("\nPosts");
  async function upsertPost(channelKey, marker, content, pin) {
    const id = ch[channelKey];
    if (!id) return;
    if (PLAN_ONLY) { did(`would post in #${channelKey.replace("_", "-")}`); return; }
    try {
      const recent = await api("GET", `/channels/${id}/messages?limit=50`);
      const mine = recent.find((m) => m.author?.id === me.id && (m.content || "").startsWith(marker));
      let msg;
      if (mine) { msg = await api("PATCH", `/channels/${id}/messages/${mine.id}`, { content, allowed_mentions: { parse: [] } }); did(`updated the post in #${channelKey.replace("_", "-")}`); }
      else { msg = await api("POST", `/channels/${id}/messages`, { content, allowed_mentions: { parse: [] } }); did(`posted in #${channelKey.replace("_", "-")}`); }
      if (pin && !msg.pinned) { await api("PUT", `/channels/${id}/pins/${msg.id}`); did(`pinned it in #${channelKey.replace("_", "-")}`); }
    } catch (e) { failed(`post in #${channelKey}`, e); }
  }
  await upsertPost("rules", MARK.rules, rulesText(ch), true);
  const banner = await loadBanner();
  if (!banner) {
    skipped("banner image not found, so #welcome has no banner on top");
    await upsertPost("welcome", MARK.welcome, welcomeText(ch, inviteLink), true);
  } else if (PLAN_ONLY) did("would put the ONUS banner at the top of #welcome");
  else {
    // The banner goes right above the welcome post. Discord can't insert a message above another,
    // so when the banner isn't already there, the bot's own welcome post is posted again under it.
    try {
      const id = ch.welcome;
      const recent = await api("GET", `/channels/${id}/messages?limit=50`);
      const mine = recent.filter((m) => m.author?.id === me.id);
      const oldBanner = mine.find((m) => (m.attachments || []).some((a) => a.filename === BANNER_FILE));
      const oldWelcome = mine.find((m) => (m.content || "").startsWith(MARK.welcome));
      if (oldBanner && oldWelcome && BigInt(oldBanner.id) < BigInt(oldWelcome.id)) {
        kept("banner at the top of #welcome");
        await upsertPost("welcome", MARK.welcome, welcomeText(ch, inviteLink), true);
      } else {
        for (const m of [oldBanner, oldWelcome]) if (m) await api("DELETE", `/channels/${id}/messages/${m.id}`);
        await postImage(id, banner, BANNER_FILE);
        did("posted the ONUS banner at the top of #welcome");
        await upsertPost("welcome", MARK.welcome, welcomeText(ch, inviteLink), true);
      }
    } catch (e) { failed("banner at the top of #welcome", e); }
  }

  // The server banner (Boost level 2) and the invite background (Boost level 1) use the same image.
  if (banner) {
    const uri = "data:image/png;base64," + Buffer.from(banner).toString("base64");
    const feats = guild.features || [];
    for (const [feature, field, label, level] of [["BANNER", "banner", "server banner", 2], ["INVITE_SPLASH", "splash", "invite background", 1]]) {
      if (!feats.includes(feature)) { skipped(`${label}: Discord allows it from Boost level ${level}; run this again once the server has it`); continue; }
      if (PLAN_ONLY) { did(`would set the ${label}`); continue; }
      try { await api("PATCH", `/guilds/${guildId}`, { [field]: uri }); did(`${label} set to the ONUS banner`); }
      catch (e) { failed(label, e); }
    }
  }
  await upsertPost("now_playing", MARK.radio, radioText(ch), true);

  /* 9. welcome screen and onboarding (Community only) */
  log("\nWelcome screen and onboarding");
  if (!communityOn) skipped("welcome screen and onboarding need Community mode, which did not turn on");
  else if (PLAN_ONLY) { did("would set the welcome screen"); did("would set onboarding: one question that gives Artist or Listener"); }
  else {
    try {
      await api("PATCH", `/guilds/${guildId}/welcome-screen`, {
        enabled: true,
        description: "A home for AI musicians. Share songs, find collabs and listen to ONUS Radio.",
        welcome_channels: [
          { channel_id: ch.rules, description: "Read the rules first", emoji_name: "📜" },
          { channel_id: ch.introductions, description: "Say hi and tell us what you make", emoji_name: "👋" },
          { channel_id: ch.share, description: "Post your songs", emoji_name: "🎵" },
          { channel_id: ch.collabs, description: "Find someone to make a song with", emoji_name: "🤝" },
          { channel_id: ch.radio_talk, description: "Talk about ONUS Radio", emoji_name: "📻" },
        ].filter((w) => w.channel_id),
      });
      did("welcome screen");
    } catch (e) { failed("welcome screen", e); }

    const current = await api("GET", `/guilds/${guildId}/onboarding`).catch(() => null);
    if (current?.enabled && current.prompts?.length) kept("onboarding (you already have questions set up)");
    else {
      let n = 0;
      const opt = (title, description, emoji, role_ids, channel_ids) => ({
        id: snowflakeish(++n), title, description, emoji_name: emoji,
        role_ids: role_ids.filter(Boolean), channel_ids: channel_ids.filter(Boolean),
      });
      const defaults = ["welcome", "rules", "announcements", "introductions", "now_playing", "radio_talk", "general", "share", "feedback", "collabs", "challenges", "help"]
        .map((k) => ch[k]).filter(Boolean);
      try {
        await api("PUT", `/guilds/${guildId}/onboarding`, {
          enabled: true,
          mode: 0,
          default_channel_ids: defaults,
          prompts: [{
            id: snowflakeish(++n), type: 0, title: "What brings you to ONUS?", single_select: false, required: false, in_onboarding: true,
            options: [
              opt("I make AI music", "Get the Artist role", "🎹", [roleId.artist], [ch.share, ch.feedback]),
              opt("I'm here to listen", "Get the Listener role", "🎧", [roleId.listener], [ch.radio_talk, ch.now_playing]),
              opt("I want to collab", "Find people to make songs with", "🤝", [roleId.artist], [ch.collabs]),
              opt("I want feedback on my songs", "Honest notes from other artists", "📝", [roleId.artist], [ch.feedback]),
            ],
          }],
        });
        did("onboarding: new members pick Artist or Listener when they join");
      } catch (e) {
        // Onboarding can refuse while other parts are missing; leave it to the server's settings.
        failed("onboarding (you can set it later in Server Settings, Onboarding)", e);
      }
    }
  }

  /* 10. AutoMod */
  log("\nAutoMod filters");
  const alert = ch.mod_log && !String(ch.mod_log).startsWith("new-") ? [{ type: 2, metadata: { channel_id: ch.mod_log } }] : [];
  const exempt = [roleId.mod].filter((x) => x && !String(x).startsWith("new-"));
  const wantRules = [
    { name: "ONUS: slurs and sexual content", event_type: 1, trigger_type: 4, trigger_metadata: { presets: [2, 3], allow_list: [] },
      actions: [{ type: 1, metadata: { custom_message: "That message was blocked by the ONUS rules (slurs or sexual content)." } }, ...alert] },
    { name: "ONUS: spam", event_type: 1, trigger_type: 3, trigger_metadata: {}, actions: [{ type: 1, metadata: {} }, ...alert] },
    { name: "ONUS: mass mentions", event_type: 1, trigger_type: 5, trigger_metadata: { mention_total_limit: 5, mention_raid_protection_enabled: true },
      actions: [{ type: 1, metadata: { custom_message: "Too many mentions in one message." } }, ...alert] },
    { name: "ONUS: invites, scams and link floods", event_type: 1, trigger_type: 1,
      trigger_metadata: {
        keyword_filter: ["*free nitro*", "*nitro giveaway*", "*steam gift*", "*claim your prize*", "*airdrop*"],
        regex_patterns: ["discord(app)?\\.(gg|io|me|com/invite)/\\S+", "(?s)(https?://.*){4,}"],
        allow_list: [],
      },
      actions: [{ type: 1, metadata: { custom_message: "Server invites, giveaway scams and walls of links are blocked here." } }, ...alert] },
  ];
  for (const r of wantRules) {
    const same = automod.find((x) => x.name === r.name) || ([3, 4, 5].includes(r.trigger_type) && automod.find((x) => x.trigger_type === r.trigger_type));
    if (same) { kept(`AutoMod "${same.name}" (kept as it is)`); continue; }
    if (PLAN_ONLY) { did(`would add AutoMod "${r.name}"`); continue; }
    try {
      await api("POST", `/guilds/${guildId}/auto-moderation/rules`, { ...r, enabled: true, exempt_roles: exempt, exempt_channels: [] });
      did(`AutoMod "${r.name}"`);
    } catch (e) { failed(`AutoMod "${r.name}"`, e); }
  }

  /* 11. optional: the onus.social chat link */
  let chatLink = "not asked";
  if (!PLAN_ONLY && !ASSUME_NO) {
    log("");
    log("Optional: link #general, #collabs and #feedback with the chat rooms on onus.social.");
    log("This turns on Message Content for the bot and gives the token to Cloudflare (your onus Pages project) with wrangler.");
    const a = await ask("Do that now? Type y for yes, or press Enter to skip: ");
    if (/^y/i.test(a)) {
      chatLink = "partly";
      try {
        const flags = BigInt(app.flags || 0) | (1n << 19n);
        await api("PATCH", "/applications/@me", { flags: Number(flags) });
        did("turned on Message Content for the bot");
      } catch (e) { failed("turn on Message Content (Developer Portal, Bot, Message Content Intent)", e); }
      log("  Saving the token in Cloudflare with wrangler. If a browser asks you to sign in to Cloudflare, click Allow.");
      const w = await run("npx", ["--yes", "wrangler@4", "pages", "secret", "put", "DISCORD_BOT_TOKEN", "--project-name", "onus"], TOKEN + "\n");
      if (w.code === 0) { did("saved DISCORD_BOT_TOKEN in Cloudflare (onus, production)"); chatLink = "token saved"; }
      else failed("save the token in Cloudflare", (w.out || "").split("\n").filter(Boolean).slice(-3).join(" ").replaceAll(TOKEN, "[token]"));
    } else chatLink = "skipped";
  }

  /* 12. result */
  const summary = [
    "ONUS Discord setup result",
    `server: ${guild.name} (${guildId})`,
    `invite: ${inviteLink || "none"}`,
    `general: ${ch.general || "-"}`,
    `collabs: ${ch.collabs || "-"}`,
    `feedback: ${ch.feedback || "-"}`,
    `community: ${communityOn ? "on" : "off"}`,
    `chat link: ${chatLink}`,
    `done: ${report.done.length}, kept: ${report.kept.length}, problems: ${report.failed.length}`,
    ...report.failed.map((f) => "problem: " + f),
    ...report.skipped.map((f) => "note: " + f),
  ].join("\n").replaceAll(TOKEN, "[token]");
  TOKEN = "";

  log("");
  log("==============================");
  log(summary);
  log("==============================");
  try { writeFileSync(join(HERE, "onus-discord-result.txt"), summary + "\n"); } catch {}
  if (!PLAN_ONLY && (await writeClipboard(summary).catch(() => false))) {
    log("");
    log("The result above is on your clipboard. Paste it to Claude so it can link the chat rooms and add the invite to onus.social.");
  }
  log("");
  log("Done. Your bot token was not saved anywhere on this PC" + (chatLink === "token saved" ? " (only in Cloudflare, as you chose)." : "."));
}

main().catch((e) => {
  console.error("\nSetup stopped: " + String(e?.message || e).replaceAll(TOKEN || "\u0000", "[token]"));
  process.exit(1);
});
