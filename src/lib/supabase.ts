import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

const REQUEST_TIMEOUT_MS = 15000;

/** fetch with a timeout, so a blocked or slow network shows an error state instead of spinning forever. */
const fetchWithTimeout: typeof fetch = (input, init) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const outer = init?.signal;
  if (outer) {
    if (outer.aborted) controller.abort();
    else outer.addEventListener("abort", () => controller.abort(), { once: true });
  }
  return fetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
};

export const supabase = createClient(url, key, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
  global: { fetch: fetchWithTimeout },
  // supabase-js retries a failed read 3 times with backoff (1s, 2s, 4s). The server-render check
  // (scripts/ssr-check.mjs, loaded through Vite with import.meta.env.SSR) blocks the network on purpose,
  // so there every read would wait 7 seconds before failing. Turn the retries off only there.
  db: { retry: !import.meta.env.SSR },
});
