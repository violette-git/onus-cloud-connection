// Labeled demo data for ONUS usage counts, site errors and feature flags (tracking helper of the
// admin console). Local checks and the mock preview only. Called from mock-data.mjs.
//
// rpc track_events answers how many rows it kept (the real one rate limits per browser id),
// rpc log_client_error answers nothing, and feature_flags has the four seeded switches, all on.
export function mock_track() {
  const feature_flags = [
    { key: "hosts", enabled: true, label: "AI radio hosts", description: "Demo: off skips host breaks on the radio." },
    { key: "discord_link", enabled: true, label: "Discord link", description: "Demo: off hides Discord mentions." },
    { key: "signups", enabled: true, label: "New sign-ups", description: "Demo: off hides the sign-up form." },
    { key: "song_files", enabled: true, label: "Song file uploads", description: "Demo: off pauses Add song files." },
  ];
  const track_events = (args = {}) => (Array.isArray(args.p_events) ? Math.min(args.p_events.length, 25) : 0);
  const log_client_error = () => null;
  return {
    tables: { feature_flags },
    rpcs: { track_events, log_client_error },
    mockRoutes: [
      ["privacy-counts", "/privacy", "What ONUS counts"],
      ["settings-usage-counts", "/settings", "Share anonymous usage counts"],
      ["auth-signup-open", "/auth?mode=signup", "Create your account"],
    ],
    liveRoutes: [],
  };
}
