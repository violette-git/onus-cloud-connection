/**
 * Pure parts of signing in with Google, GitHub, Facebook, Discord or Apple. No runtime imports and no
 * window access, so the node test (socialAuthCore.test.mjs) loads this file directly.
 * src/lib/socialAuth.ts wires these to the browser and to Supabase.
 */

export const SOCIAL_PROVIDERS = [
  { id: "google", label: "Google" },
  { id: "github", label: "GitHub" },
  { id: "facebook", label: "Facebook" },
  { id: "discord", label: "Discord" },
  { id: "apple", label: "Apple" },
] as const;

export type SocialProvider = (typeof SOCIAL_PROVIDERS)[number]["id"];

export function isSocialProvider(v: unknown): v is SocialProvider {
  return SOCIAL_PROVIDERS.some((p) => p.id === v);
}

export function providerLabel(id: string | null | undefined): string {
  return SOCIAL_PROVIDERS.find((p) => p.id === id)?.label ?? "that service";
}

/** What Supabase's public /auth/v1/settings says is switched on, in our order. Anything unexpected reads as none. */
export function enabledProviders(settings: unknown): SocialProvider[] {
  const ext = (settings as { external?: Record<string, unknown> } | null)?.external;
  if (!ext || typeof ext !== "object") return [];
  return SOCIAL_PROVIDERS.filter((p) => ext[p.id] === true).map((p) => p.id);
}

/** The two addresses Supabase sends people back to. Both must be allowed there (Site URL or Redirect URLs). */
export const CALLBACK_PATH = "/auth/callback";
/** The app signs in through the phone's own browser; this page there hands the result to the app. */
export const APP_RETURN_PATH = "/auth/app";

/** The app adds "ONUS-Android" or "ONUS-iOS" to its user agent (capacitor.config.json on the app branch). */
export function isOnusApp(userAgent: string): boolean {
  return /\bONUS-(?:Android|iOS)\b/.test(userAgent);
}

/** An iPhone's or iPad's browser. A big or unfolded one says it is a Mac, but no Mac has a touch screen. */
export function isAppleTouch(userAgent: string, touchPoints: number): boolean {
  return /\b(?:iPhone|iPad|iPod)\b/.test(userAgent) || (/\bMacintosh\b/.test(userAgent) && touchPoints > 1);
}

const APP_ID = "com.spottventures.onus";
/** The only things passed from the browser page to the app. Everything else in the address is dropped. */
const PASS_ON = ["code", "sb_flow_id", "id_token", "state", "error", "error_code", "error_description"];

/** Supabase answers in the query, Google in the # part. The app gets both as a query, the only part it opens. */
function passOn(search: string, hash = ""): string {
  const from = [new URLSearchParams(search), new URLSearchParams(hash.replace(/^#/, ""))];
  const to = new URLSearchParams();
  for (const key of PASS_ON) {
    const v = from[0].get(key) || from[1].get(key);
    // A signed answer from Google is long, and cutting it would spoil it.
    if (v) to.set(key, v.slice(0, key === "id_token" ? 4000 : 600));
  }
  return to.toString();
}

/**
 * Opens the ONUS app on its callback page. The intent names the app's package, so no other app that
 * claims onus:// gets it. The answer is also useless without the secret kept inside the app.
 */
export function appReturnIntent(search: string, hash = ""): string {
  const q = passOn(search, hash);
  return `intent://open${CALLBACK_PATH}${q ? `?${q}` : ""}#Intent;scheme=onus;package=${APP_ID};end`;
}

/** The same on an iPhone. There the sign-in window that the app itself opened catches this address, no other app does. */
export function appReturnLink(search: string, hash = ""): string {
  const q = passOn(search, hash);
  return `onus://open${CALLBACK_PATH}${q ? `?${q}` : ""}`;
}

/** The page inside the iPhone app that finishes the sign-in, from the address its sign-in window ended on. */
export function callbackPageFor(link: string): string {
  const prefix = `onus://open${CALLBACK_PATH}`;
  const q = link === prefix || link.startsWith(`${prefix}?`) ? passOn(link.slice(prefix.length).replace(/#.*$/s, "")) : "";
  return `${CALLBACK_PATH}?${q || "error=server_error"}`;
}

/* ---------------- Google, straight from ONUS's own address ---------------- */

/** Public by design: Google shows it in the address of its sign-in page. The secret beside it is only in Supabase. */
export const GOOGLE_CLIENT_ID = "415672109602-rlhf60hqj93cj2v40gcpgaisi28i2626.apps.googleusercontent.com";

/**
 * Google's page names the address it sends people back to. Through Supabase that is the project's own long
 * address, so on these addresses Google answers ONUS itself, and its page says onus.social.
 * Each one's return pages must be listed on the Google client. Anywhere else Google still goes through Supabase.
 */
export const OWN_GOOGLE_ORIGINS = ["https://onus.social", "https://www.onus.social", "https://app.onus.social"];

/** Google's sign-in page. It answers with a signed note about the person (an id token) that carries the nonce. */
export function googleSignInAddress(o: { returnTo: string; state: string; hashedNonce: string }): string {
  const q = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: o.returnTo,
    response_type: "id_token",
    scope: "openid email profile",
    state: o.state,
    nonce: o.hashedNonce,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

export interface CallbackResult {
  code: string | null;
  flowId: string | null;
  /** Google's signed answer when it came straight to ONUS, and the state that must match this trip's. */
  idToken: string | null;
  state: string | null;
  error: { code: string; text: string } | null;
}

/** Reads the address Supabase or Google sent the person back to. Errors can be in the query, the # part or both. */
export function readCallback(search: string, hash = ""): CallbackResult {
  const q = new URLSearchParams(search);
  const h = new URLSearchParams(hash.replace(/^#/, ""));
  const get = (k: string) => q.get(k) || h.get(k) || "";
  const err = get("error_code") || get("error");
  return {
    code: err ? null : q.get("code") || null,
    flowId: q.get("sb_flow_id") || null,
    idToken: err ? null : get("id_token") || null,
    state: get("state") || null,
    error: err ? { code: err, text: get("error_description") } : null,
  };
}

/** A plain sentence for what went wrong at the service or on the way back. */
export function socialErrorText(err: { code: string; text: string }, provider: string | null, linking: boolean): string {
  const name = providerLabel(provider);
  const all = `${err.code} ${err.text}`.toLowerCase();
  if (/identity_already_exists|already linked/.test(all))
    return `That ${name} account already signs in to a different ONUS account, so it can't be connected here too.`;
  if (/manual_linking_disabled|manual linking/.test(all)) return "Connecting accounts isn't switched on yet. You can still sign in the way you do now.";
  if (/access_denied|user_cancel|cancel/.test(all) && !/signup|sign up|banned/.test(all))
    return linking ? `${name} wasn't connected. You left before it finished.` : `You left ${name} before the sign-in finished. Nothing changed.`;
  if (/banned/.test(all)) return "This account can't sign in right now.";
  if (/signup_disabled|signups? not allowed/.test(all)) return "New sign-ups are paused for now. If you already have an account, sign in the way you did before.";
  if (/error getting user email|email_address_not_provided|provider_email_needs_verification|unverified email/.test(all))
    return `${name} didn't share a confirmed email address, and ONUS needs one. Check your email in ${name}, or sign up with an email here.`;
  if (/provider is not enabled|provider_disabled|validation_failed/.test(all)) return `Signing in with ${name} isn't switched on right now.`;
  if (/flow_state|bad_oauth|nonce|id_token|id token|code verifier|code_verifier|otp_expired|invalid.*(state|flow)|pkce/.test(all))
    return "That sign-in took too long or was already used. Please try again.";
  return `${name} sign-in didn't finish. Please try again.`;
}

/**
 * The database gives a new social account the handle user_ plus the first 8 characters of its id
 * (public.handle_new_user). While it still has that handle, the person never picked one.
 */
export function hasStarterHandle(userId: string, handle: string | null | undefined): boolean {
  return Boolean(handle) && handle!.toLowerCase() === `user_${userId.replace(/-/g, "").slice(0, 8)}`.toLowerCase();
}

/** Only an account made in the last hour may be undone from the welcome page. */
export function isFreshAccount(createdAt: string | null | undefined, now: number): boolean {
  const t = Date.parse(createdAt ?? "");
  return Number.isFinite(t) && now - t >= -60_000 && now - t < 60 * 60_000;
}

export interface LoginIdentity {
  provider: string;
  identity_id: string;
  email?: string | null;
}

/** A sign-in method can go only when another one stays, so nobody locks themselves out. */
export function canDisconnect(identities: LoginIdentity[], provider: string): boolean {
  return identities.length > 1 && identities.some((i) => i.provider === provider);
}
