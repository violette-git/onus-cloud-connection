/**
 * Signing in with Google, GitHub, Facebook, Discord or Apple through Supabase, on the website and in the
 * phone app, and connecting those accounts to an ONUS account that already exists.
 *
 * Which buttons show comes from Supabase itself: a provider the owner has not switched on is not listed in
 * /auth/v1/settings, so its button is not drawn. No ONUS update is needed after a key goes in.
 *
 * The trip uses PKCE: Supabase sends back a one-time code that only works together with a secret this browser
 * (or the app) kept. It runs on its own small client, because the site's main client must keep handling email
 * links that people may open on another device.
 *
 * Google is different on ONUS's own addresses: it answers ONUS directly, so its page says onus.social and not the
 * Supabase project's address. Supabase then checks Google's signed answer, which only counts together with a
 * random number (the nonce) that this browser (or the app) kept.
 */
import { Capacitor, registerPlugin } from "@capacitor/core";
import { createClient, type SignInWithIdTokenCredentials, type SupabaseClient } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "./supabase";
import {
  APP_RETURN_PATH,
  CALLBACK_PATH,
  callbackPageFor,
  OWN_GOOGLE_ORIGINS,
  enabledProviders,
  googleSignInAddress,
  isOnusApp,
  isSocialProvider,
  readCallback,
  type CallbackResult,
  type LoginIdentity,
  type SocialProvider,
} from "./socialAuthCore";
import { safeNext } from "./safeNext";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

/** The browser test runs on localhost, so it names its own addresses. */
const googleOrigins: string[] = import.meta.env.VITE_OWN_GOOGLE_ORIGINS?.split(",") ?? OWN_GOOGLE_ORIGINS;

const PENDING_KEY = "onus:social-login";
const PENDING_MS = 15 * 60_000;

export function inOnusApp(): boolean {
  return typeof navigator !== "undefined" && isOnusApp(navigator.userAgent);
}

/* ---------------- which services are on ---------------- */

async function fetchEnabled(): Promise<SocialProvider[]> {
  const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`auth settings ${res.status}`);
  return enabledProviders(await res.json());
}

/** The services that are switched on. Empty while loading and when they can't be read: no dead buttons. */
export function useSocialProviders(): SocialProvider[] {
  const q = useQuery({ queryKey: ["social-providers"], queryFn: fetchEnabled, staleTime: 5 * 60_000, retry: 1 });
  return q.data ?? [];
}

/* ---------------- the trip ---------------- */

interface Pending {
  provider: SocialProvider;
  next: string;
  /** The ONUS user id the service is being connected to, or null for a plain sign-in. */
  linkTo: string | null;
  at: number;
  /** Only for Google straight from ONUS's address: what its answer must match. */
  state?: string;
  nonce?: string;
}

function savePending(p: Pending): void {
  window.localStorage.setItem(PENDING_KEY, JSON.stringify(p));
}

function readPending(): Pending | null {
  try {
    const p = JSON.parse(window.localStorage.getItem(PENDING_KEY) ?? "null") as Partial<Pending> | null;
    if (!p || !isSocialProvider(p.provider) || typeof p.at !== "number" || Date.now() - p.at > PENDING_MS) return null;
    return { provider: p.provider, next: safeNext(p.next), linkTo: typeof p.linkTo === "string" ? p.linkTo : null, at: p.at, state: p.state, nonce: p.nonce };
  } catch {
    return null;
  }
}

function clearPending(): void {
  try {
    window.localStorage.removeItem(PENDING_KEY);
  } catch {
    /* storage unavailable */
  }
}

let client: SupabaseClient | null = null;

/** Keeps only the PKCE secret in the browser's storage; a session on this client stays in memory. */
function tripClient(): SupabaseClient {
  if (client) return client;
  const memory = new Map<string, string>();
  const lasting = (k: string) => k.includes("code-verifier");
  client = createClient(url, key, {
    auth: {
      flowType: "pkce",
      storageKey: "onus-social",
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storage: {
        getItem: (k) => (lasting(k) ? window.localStorage.getItem(k) : (memory.get(k) ?? null)),
        setItem: (k, v) => (lasting(k) ? window.localStorage.setItem(k, v) : void memory.set(k, v)),
        removeItem: (k) => (lasting(k) ? window.localStorage.removeItem(k) : void memory.delete(k)),
      },
    },
  });
  return client;
}

function returnAddress(): string {
  return `${window.location.origin}${inOnusApp() ? APP_RETURN_PATH : CALLBACK_PATH}`;
}

/**
 * Leaves for the service's own sign-in page. In the app this address is outside ONUS, so Android opens it in
 * the phone's browser (Google refuses to sign anyone in inside an app's own window). An iPhone has a sign-in window
 * for this, which hands the answer straight back.
 */
async function leaveFor(address: string | null | undefined): Promise<void> {
  if (!address) throw new Error("ONUS could not open that sign-in page. Please try again.");
  window.location.assign(Capacitor.getPlatform() === "ios" && Capacitor.isPluginAvailable("OnusSignIn") ? await iphoneSignIn(address) : address);
}

const OnusSignIn = registerPlugin<{ open(options: { url: string }): Promise<{ url: string }> }>("OnusSignIn");

/** Opens the iPhone's sign-in window and gives the page to go to when it closes. Closing it early reads as leaving. */
async function iphoneSignIn(address: string): Promise<string> {
  try {
    return callbackPageFor((await OnusSignIn.open({ url: address })).url);
  } catch (err) {
    return `${CALLBACK_PATH}?error=${(err as { code?: string } | null)?.code === "CANCELLED" ? "access_denied" : "server_error"}`;
  }
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Google straight from ONUS's own address. False anywhere Google does not know the way back to. */
async function leaveForOwnGoogle(trip: Pick<Pending, "provider" | "next" | "linkTo">): Promise<boolean> {
  if (trip.provider !== "google" || !googleOrigins.includes(window.location.origin)) return false;
  const state = hex(crypto.getRandomValues(new Uint8Array(16)));
  const nonce = hex(crypto.getRandomValues(new Uint8Array(32)));
  const hashedNonce = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nonce))));
  savePending({ ...trip, at: Date.now(), state, nonce });
  await leaveFor(googleSignInAddress({ returnTo: returnAddress(), state, hashedNonce }));
  return true;
}

export async function startSocialSignIn(provider: SocialProvider, next: string): Promise<void> {
  if (await leaveForOwnGoogle({ provider, next: safeNext(next), linkTo: null })) return;
  savePending({ provider, next: safeNext(next), linkTo: null, at: Date.now() });
  const { data, error } = await tripClient().auth.signInWithOAuth({ provider, options: { redirectTo: returnAddress(), skipBrowserRedirect: true } });
  if (error) {
    clearPending();
    throw error;
  }
  await leaveFor(data.url);
}

/** Connects a service to the account that is signed in now. */
export async function startSocialConnect(provider: SocialProvider): Promise<void> {
  const { data: now, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  if (!now.session) throw new Error("Sign in again to connect an account.");
  if (await leaveForOwnGoogle({ provider, next: "/settings", linkTo: now.session.user.id })) return;
  const trip = tripClient();
  const { error: setError } = await trip.auth.setSession({ access_token: now.session.access_token, refresh_token: now.session.refresh_token });
  if (setError) throw setError;
  savePending({ provider, next: "/settings", linkTo: now.session.user.id, at: Date.now() });
  const { data, error } = await trip.auth.linkIdentity({ provider, options: { redirectTo: returnAddress(), skipBrowserRedirect: true } });
  if (error) {
    clearPending();
    throw error;
  }
  await leaveFor(data.url);
}

export type SocialFinish =
  | { ok: true; provider: SocialProvider; next: string; linked: boolean; userId: string; createdAt: string }
  | { ok: false; provider: SocialProvider | null; next: string; linking: boolean; error: { code: string; text: string } };

let finishing: { key: string; result: Promise<SocialFinish> } | null = null;

/** Finishes the trip once per address, even when React runs the page's effect twice. */
export function finishSocial(search: string, hash: string): Promise<SocialFinish> {
  const k = `${search}${hash}`;
  if (finishing?.key !== k) finishing = { key: k, result: finish(readCallback(search, hash)) };
  return finishing.result;
}

/** Hands Google's signed answer to Supabase, which checks Google's signature and the nonce before it lets anyone in. */
async function checkGoogleAnswer(token: string, state: string | null, trip: Pending) {
  const none = { session: null, user: null };
  if (trip.provider !== "google" || !trip.nonce || !trip.state || state !== trip.state) return { data: none, error: { code: "bad_oauth_state", message: "" } };
  const answer: SignInWithIdTokenCredentials = { provider: "google", token, nonce: trip.nonce };
  if (!trip.linkTo) return tripClient().auth.signInWithIdToken(answer);
  // Connecting: only for the person who asked, in case someone else signed in meanwhile.
  const { data: now } = await supabase.auth.getSession();
  if (!now.session || now.session.user.id !== trip.linkTo) return { data: none, error: { code: "flow_state_not_found", message: "" } };
  const set = await tripClient().auth.setSession({ access_token: now.session.access_token, refresh_token: now.session.refresh_token });
  if (set.error) return { data: none, error: set.error };
  return tripClient().auth.linkIdentity(answer);
}

async function finish(back: CallbackResult): Promise<SocialFinish> {
  const pending = readPending();
  clearPending();
  const linking = Boolean(pending?.linkTo);
  const fail = (code: string, text: string): SocialFinish => ({
    ok: false,
    provider: pending?.provider ?? null,
    next: pending?.next ?? "/",
    linking,
    error: { code, text },
  });
  if (back.error) return fail(back.error.code, back.error.text);
  // No trip was started here (an old link, or someone else's address): never sign anyone in from it.
  if (!pending || !(back.code || back.idToken)) return fail("flow_state_not_found", "");
  try {
    const { data, error } = back.idToken
      ? await checkGoogleAnswer(back.idToken, back.state, pending)
      : await tripClient().auth.exchangeCodeForSession(back.code!, back.flowId ? { flowId: back.flowId } : undefined);
    if (error || !data.session) return fail(error?.code ?? "bad_oauth_callback", error?.message ?? "");
    if (pending.linkTo && data.session.user.id !== pending.linkTo) return fail("identity_already_exists", "");
    const set = await supabase.auth.setSession({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
    if (set.error) return fail(set.error.code ?? "session", set.error.message);
    const user = data.session.user;
    return { ok: true, provider: pending.provider, next: pending.next, linked: linking, userId: user.id, createdAt: user.created_at };
  } catch (err) {
    return fail("network", err instanceof Error ? err.message : "");
  }
}

/* ---------------- sign-in methods on the account ---------------- */

export async function fetchIdentities(): Promise<LoginIdentity[]> {
  const { data, error } = await supabase.auth.getUserIdentities();
  if (error) throw error;
  return (data?.identities ?? []).map((i) => ({
    provider: i.provider,
    identity_id: i.identity_id,
    email: typeof i.identity_data?.email === "string" ? i.identity_data.email : null,
  }));
}

export async function disconnectSocial(provider: SocialProvider): Promise<void> {
  const { data, error } = await supabase.auth.getUserIdentities();
  if (error) throw error;
  const all = data?.identities ?? [];
  const mine = all.find((i) => i.provider === provider);
  if (!mine) return;
  if (all.length < 2) throw new Error("This is your only way to sign in. Add a password or another account first.");
  const res = await supabase.auth.unlinkIdentity(mine);
  if (res.error) throw res.error;
}
