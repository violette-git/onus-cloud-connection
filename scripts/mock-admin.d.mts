// Types for scripts/mock-admin.mjs, so the demo build (src/lib/features/adminDemo.ts) type checks.
export const ADMIN_ALL_CAPS: string[];
export const ADMIN_FLAGS: Array<Record<string, unknown>>;
export const ADMIN_RPCS: Record<string, (args: Record<string, unknown>) => unknown>;
export const ADMIN_TABLES: Record<string, Array<Record<string, unknown>>>;
export const ADMIN_MOCK_ROUTES: Array<[string, string, string]>;
export const ADMIN_LIVE_ROUTES: Array<[string, string]>;
export function adminStreamNowRaw(): Record<string, unknown>;
