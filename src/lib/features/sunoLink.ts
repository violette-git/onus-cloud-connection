/** The one short link lookup this page uses, so every box shares its answers (rules and tests: new/sunoLink.ts). */
import { supabase } from "../supabase";
import { makeLookup, settle, type SettledLink } from "./new/sunoLink";

export const sunoLookup = makeLookup({
  fetch: (input, init) => fetch(input, init),
  token: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null,
  online: () => typeof navigator === "undefined" || navigator.onLine !== false,
});

/** For a form's submit: the full Suno link for what was pasted. See settle(). */
export const settleSunoLink = (text: string, waiting?: (on: boolean) => void): Promise<SettledLink> => settle(sunoLookup, text, waiting);
