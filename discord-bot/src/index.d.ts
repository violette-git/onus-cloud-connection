/** Types for index.js, so the ONUS Pages worker (src/discord/) can reuse the bot's logic. */
export const ROLES: string[];
export interface BotEnv {
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  ONUS_SITE?: string;
  DISCORD_PUBLIC_KEY?: string;
}
export interface BotMessage {
  content: string;
  embeds: unknown[];
  allowed_mentions: { parse: never[] };
}
export function hexToBytes(hex: string): Uint8Array | null;
export function verifyDiscord(publicKeyHex: string | undefined | null, signatureHex: string, timestamp: string, body: string): Promise<boolean>;
export function safe(text: unknown, max?: number): string;
export function cleanQuery(text: unknown, max?: number): string;
export function findLink(env: BotEnv, role?: string, genre?: string): string;
export function onAirNow(now: unknown): { title: string; handle: string | null; playing: boolean } | null;
export function route(interaction: unknown, env: BotEnv): { now?: BotMessage; later?: () => Promise<BotMessage> };
declare const bot: { fetch(request: Request, env: BotEnv, ctx: { waitUntil(p: Promise<unknown>): void }): Promise<Response> };
export default bot;
