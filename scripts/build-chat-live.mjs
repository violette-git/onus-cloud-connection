// Bundles the always-on chat listener (src/chat/live.ts) into chat-live/dist/worker.js.
//   node scripts/build-chat-live.mjs [outFile]
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "rolldown";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const file = resolve(process.argv[2] ?? join(root, "chat-live/dist/worker.js"));
mkdirSync(dirname(file), { recursive: true });
await build({ input: join(root, "src/chat/live.ts"), platform: "browser", logLevel: "warn", output: { file, format: "esm", codeSplitting: false } });
console.log(file);
