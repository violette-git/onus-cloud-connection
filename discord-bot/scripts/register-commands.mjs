// Registers the /onus slash command with Discord (run once, and again after changing commands.js).
//
//   DISCORD_APPLICATION_ID=... DISCORD_BOT_TOKEN=... node scripts/register-commands.mjs
//
// Both values are read from the environment only. Nothing is written to a file or printed.
import { COMMANDS } from "../src/commands.js";

const app = process.env.DISCORD_APPLICATION_ID ?? "";
const token = process.env.DISCORD_BOT_TOKEN ?? "";
if (!/^\d{15,22}$/.test(app)) {
  console.error("Set DISCORD_APPLICATION_ID first (the Application ID from the General Information page).");
  process.exit(1);
}
if (token.length < 50) {
  console.error("Set DISCORD_BOT_TOKEN first (the token from the Bot page).");
  process.exit(1);
}
const res = await fetch(`https://discord.com/api/v10/applications/${app}/commands`, {
  method: "PUT",
  headers: { authorization: `Bot ${token}`, "content-type": "application/json" },
  body: JSON.stringify(COMMANDS),
});
if (!res.ok) {
  const text = await res.text();
  console.error(`Discord answered ${res.status}. ${text.slice(0, 400)}`);
  process.exit(1);
}
const done = await res.json();
console.log(`Registered ${done.length} command(s): ${done.map((c) => "/" + c.name).join(", ")}. They can take a minute to show up in Discord.`);
