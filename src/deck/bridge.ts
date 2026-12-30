/**
 * The online Tape Deck (/deck/) and the guest booth (/live/<show>). Plain pages in public/deck-files, kept apart
 * from the app so a live show never shares a page with the rest of the site. This file gives them the site's own
 * sign-in (same storage, same locks as every other tab) and the live line, then starts them.
 */
import { supabase } from "../lib/supabase";
import { LiveLine } from "./live.js";

const until = async (fn: () => unknown, ms: number) => {
  const t = Date.now();
  while (!fn() && Date.now() - t < ms) await new Promise((r) => setTimeout(r, 50));
};
Object.assign(window, { LIVE: ((import.meta.env.VITE_ONUS_LIVE_URL as string | undefined) || "https://live.onus.social").replace(/\/+$/, ""), ONUS: { LiveLine, until } });
(window as unknown as { onusDeckStart: (sb: typeof supabase) => void }).onusDeckStart(supabase);
