// Labeled demo data for dedications and voice messages. Local checks only.
export const shoutsDemo = { reset() { Object.assign(this, { mine: null, waiting: null }); }, mine: null, waiting: null };
export function mock_shouts({ uuid, iso, songs, ME, P2 }) {
  const song = (id) => { const s = songs.find((x) => x.id === id); return { id: s.id, title: s.title, cover_url: null, made_with: s.made_with, model_version: s.model_version, ai_level: s.ai_level, owner_id: s.owner_id, handle: s.owner_id === ME.id ? ME.handle : P2.handle, display_name: null, duration_ms: 190000 }; };
  const key = `calls/${"ab".repeat(16)}.wav`;
  const row = (n, kind, more) => ({ id: uuid(n), kind, to: "Sam", note: "Demo words: happy birthday from all of us.", status: "waiting", created_at: iso(40), song: song(uuid(702)), audio: kind === "call" ? key : null, at: null, ...more });
  const mine = () => (shoutsDemo.mine ??= [row(6501, "call", { note: null }), row(6502, "dedication", { status: "approved", at: iso(60 * 20), to: "Mom" })]);
  const waiting = () => (shoutsDemo.waiting ??= [row(6503, "dedication", { from: P2.handle }), row(6504, "call", { from: P2.handle, note: null }), row(6505, "dedication", { from: P2.handle, status: "approved", to: null })]);
  return {
    drop: (id) => { shoutsDemo.mine = mine().filter((s) => s.id !== id); return null; },
    now: { id: uuid(6503), kind: "dedication", from: P2.handle, to: "Sam", note: "Demo words: happy birthday from all of us." },
    rpcs: {
      radio_shouts_mine: mine,
      radio_shouts_waiting: waiting,
      radio_dedicate: ({ p_song, p_to, p_note }) => { mine().unshift(row(6506, "dedication", { song: song(p_song), to: p_to, note: p_note, created_at: iso(0) })); return uuid(6506); },
      radio_shout_decide: ({ p_id, p_yes }) => { for (const s of waiting()) if (s.id === p_id) s.status = p_yes ? "approved" : "declined"; return null; },
      radio_shout_report: () => null,
    },
    mockRoutes: [["shoutouts", "/shoutouts", "Which song?"]],
  };
}
