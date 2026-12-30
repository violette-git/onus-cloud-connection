// Labeled demo data for ONUS song conversations (trending part). Local checks and the mock preview only.
// Called from mock-data.mjs with its helpers, so ids and people stay shared. Every text starts with "Demo".
//
// rpc hot_songs answers with demo rows shaped like the real one (numeric score as a string, the way
// PostgREST sends it). Only demo song ids from mock-data.mjs, so the list joins to "Demo song: ..." rows.
export function mock_trending({ uuid, songs }) {
  const known = new Set(songs.map((s) => s.id));
  // Demo ranking: Night Bus Home has two heat votes, Paper Boats one, Porch Light only likes and comments.
  const demoHot = [
    { song_id: uuid(702), score: "61.842", like_count: 9, dislike_count: 1, comment_count: 4, heat_count: 2 },
    { song_id: uuid(703), score: "31.207", like_count: 3, dislike_count: 0, comment_count: 2, heat_count: 1 },
    { song_id: uuid(701), score: "8.5", like_count: 5, dislike_count: 0, comment_count: 2, heat_count: 0 },
    { song_id: uuid(704), score: "2.25", like_count: 2, dislike_count: 1, comment_count: 1, heat_count: 0 },
    { song_id: uuid(705), score: "0.75", like_count: 1, dislike_count: 0, comment_count: 0, heat_count: 0 },
  ].filter((r) => known.has(r.song_id));

  // Past the first five, every other demo song by turns ranks or fills the list (LONG_CHART=1 ranks them all).
  const WHY = [["finish", 12], ["heat", 1], ["comment", 2], ["playlist", 4], ["again", 13], ["like", 1], [null, null]].map(([why, why_n]) => ({ why, why_n }));
  const long = typeof process !== "undefined" && process.env?.LONG_CHART === "1";
  const rest = songs.map((s) => s.id).filter((id) => !demoHot.some((h) => h.song_id === id));
  const ranked = long ? [...demoHot, ...rest.map((song_id, i) => ({ song_id, score: String((0.7 / (i + 2)).toFixed(3)), like_count: 1, dislike_count: 0, comment_count: 0, heat_count: 0 }))] : demoHot;
  const chart = ranked.map((r, i) => ({ ...r, play_count: Math.max(0, 14 - 3 * i), finish_count: Math.max(0, 6 - 2 * i), was: [2, 1, 0, 4, 9][i] ?? (i % 4 === 3 ? 0 : Math.max(1, i + 1 + ((i * 7) % 5) - 2)), ...WHY[i % WHY.length] }));

  const hot_songs = (args = {}) => chart.slice(0, Math.max(1, Math.min(Number(args.p_limit ?? 20) || 20, 100)));
  const chart_next = (args = {}) => rest.filter(() => !long).slice(0, Number(args.p_limit ?? 20)).map((song_id) => ({ song_id }));
  const note_signal = () => null;
  // Demo charts: a few ranked songs each, songs to fill the ones that have them, and one chart with nothing in it.
  const row = (song_id, i, ranked, score) => ({ song_id, ranked, score, like_count: Math.max(0, 6 - i), dislike_count: 0, comment_count: Math.max(0, 3 - i), heat_count: 0, play_count: Math.max(0, 9 - i) });
  const charts = (args = {}) => {
    const kind = String(args.p_kind ?? "");
    const all = songs.map((s) => s.id);
    const n = { rising: 6, genre: 5, new_artists: 3, gems: 4, all_time: 40, month: 12, week: 20, following: 3 }[kind] ?? 0;
    const from = all.length > 80 ? kind.length * 3 : 0;
    const ids = [...all.slice(from), ...all.slice(0, from)];
    const top = ids.slice(0, args.p_key === "human" ? 0 : n).map((id, i) => row(id, i, true, kind === "gems" || kind === "week" ? null : String((12 / (i + 1)).toFixed(3))));
    const fill = { genre: 8, new_artists: 4, following: 6, second_look: 12 }[kind] ?? 0;
    return kind === "all_time" && !long ? [] : [...top, ...ids.slice(n, n + fill).map((id, i) => row(id, i + 6, false, null))].slice(0, Number(args.p_limit ?? 100));
  };
  const charts_menu = () => ({
    channels: [["heavy", "Heavy"], ["rush", "Rush"], ["beats", "Beats"], ["drift", "Drift"], ["indie", "Indie"], ["country", "Backroads"], ["human", "Human"]].map(([id, name]) => ({ id, name })),
    months: ["2026-12", "2026-11"],
    weeks: ["2026-12-27", "2026-12-20"],
  });

  return {
    tables: {},
    rpcs: { hot_songs, chart_next, note_signal, charts, charts_menu },
    mockRoutes: [
      ["explore-trending-hot", "/explore", "How trending works"],
      ["home-trending-now", "/", "Trending now"],
      ["home-second-look", "/", "Second look"],
    ],
    liveRoutes: [],
    notifications: [],
  };
}
