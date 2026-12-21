/**
 * Demo answers for the admin console, used only when the build sets VITE_ADMIN_DEMO=1
 * (admin.ts imports this file lazily inside an `if (ADMIN_DEMO)` branch, so normal builds drop it).
 * The data is scripts/mock-admin.mjs: every name and title starts with "Demo".
 */
import { ADMIN_RPCS, adminStreamNowRaw } from "../../../scripts/mock-admin.mjs";
import { parseStreamNow } from "./streamNow";

export async function demoRpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  // A short pause, so loading states and pending buttons look the way they do for real.
  await new Promise((r) => setTimeout(r, 120));
  if (name === "__stream_now") return parseStreamNow(adminStreamNowRaw());
  const fn = ADMIN_RPCS[name];
  if (!fn) throw new Error(`Demo data has no answer for ${name}.`);
  return structuredClone(fn(args));
}
