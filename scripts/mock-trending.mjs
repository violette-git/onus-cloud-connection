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

  const hot_songs = (args = {}) => {
    const limit = Math.max(1, Math.min(Number(args.p_limit ?? 20) || 20, 100));
    return demoHot.slice(0, limit);
  };

  return {
    tables: {},
    rpcs: { hot_songs },
    mockRoutes: [
      ["explore-trending-hot", "/explore", "How trending works"],
      ["home-trending-now", "/", "Trending now"],
    ],
    liveRoutes: [],
    notifications: [],
  };
}
