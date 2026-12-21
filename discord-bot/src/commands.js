/** The ONUS slash command (/onus with four subcommands), as Discord's API takes it. */
import { ROLES } from "./index.js";

const SUB = 1;
const STRING = 3;
const role = { type: STRING, name: "role", description: "What they need, like Vocals or Cover art", required: false, choices: ROLES.map((r) => ({ name: r, value: r })) };
const genre = { type: STRING, name: "genre", description: "A genre, like R&B or Bayou soul", required: false, max_length: 40 };

export const COMMANDS = [
  {
    name: "onus",
    description: "ONUS, the home for AI musicians",
    type: 1,
    // Works in servers and in DMs with the bot.
    contexts: [0, 1, 2],
    integration_types: [0, 1],
    options: [
      { type: SUB, name: "lookingfor", description: "Latest open collab posts on ONUS", options: [role, genre] },
      { type: SUB, name: "find", description: "Search ONUS artists by role and genre", options: [role, genre] },
      { type: SUB, name: "radio", description: "What is on ONUS Radio right now" },
      { type: SUB, name: "song", description: "Find an ONUS song by title", options: [{ type: STRING, name: "title", description: "Part of the song title", required: true, max_length: 60 }] },
    ],
  },
];
