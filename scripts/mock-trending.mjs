// Labeled demo data for ONUS song conversations (trending part). Local checks and the mock preview only.
// Called from mock-data.mjs with its helpers, so ids and people stay shared. Every text starts with "Demo".
export function mock_trending({ uuid, iso, mini, byId, songs, ME, P2, P3 }) {
  return { tables: {}, rpcs: {}, mockRoutes: [], liveRoutes: [], notifications: [] };
}
