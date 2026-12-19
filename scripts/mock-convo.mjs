// Labeled demo data for ONUS song conversations (convo part). Local checks and the mock preview only.
// Called from mock-data.mjs with its helpers, so ids and people stay shared. Every text starts with "Demo".
//
// Demo story on "Demo song: Porch Light" (uuid 701): a comment tree with votes and reactions,
// a dislike on Night Bus Home, and Demo You's one heat sitting on Night Bus Home (given 3 hours ago,
// so the Porch Light page shows when it can move again).
export function mock_convo({ uuid, iso, songs, ME, P2, P3, P4, comments = [], songLikes = [] }) {
  const P4id = P4?.id ?? uuid(4);

  // Votes by people (Demo You's own are what the arrows show as pressed).
  const commentVotes = [
    { comment_id: uuid(1001), user_id: ME.id, value: 1 },
    { comment_id: uuid(1001), user_id: P3.id, value: 1 },
    { comment_id: uuid(1001), user_id: P4id, value: 1 },
    { comment_id: uuid(1004), user_id: P3.id, value: 1 },
    { comment_id: uuid(1006), user_id: ME.id, value: 1 },
    { comment_id: uuid(1008), user_id: ME.id, value: -1 },
    { comment_id: uuid(1008), user_id: P2.id, value: 1 },
    { comment_id: uuid(1009), user_id: P3.id, value: 1 },
    { comment_id: uuid(1011), user_id: ME.id, value: -1 },
  ].map((v) => ({ ...v, created_at: iso(30) }));

  // Demo scores: a few more votes than the rows above, so Best and Top differ.
  const extra = {
    [uuid(1001)]: { ups: 9, downs: 1 },
    [uuid(1002)]: { ups: 3, downs: 0 },
    [uuid(1007)]: { ups: 12, downs: 4 },
    [uuid(1008)]: { ups: 2, downs: 1 },
    [uuid(1010)]: { ups: 1, downs: 0 },
    [uuid(1011)]: { ups: 0, downs: 5 },
  };
  const commentScores = comments.map((c) => {
    const rows = commentVotes.filter((v) => v.comment_id === c.id);
    const base = { ups: rows.filter((v) => v.value === 1).length, downs: rows.filter((v) => v.value === -1).length };
    const e = extra[c.id];
    return { comment_id: c.id, ups: Math.max(base.ups, e?.ups ?? 0), downs: Math.max(base.downs, e?.downs ?? 0) };
  });

  // Demo You's own reactions (shown as pressed) plus the counts everyone sees.
  const reactions = [
    { target_type: "comment", target_id: uuid(1001), user_id: ME.id, emoji: "❤️" },
    { target_type: "song", target_id: uuid(701), user_id: ME.id, emoji: "🎧" },
    { target_type: "song", target_id: uuid(702), user_id: ME.id, emoji: "🤯" },
  ].map((r) => ({ ...r, created_at: iso(25) }));
  const reactionCounts = [
    { target_type: "comment", target_id: uuid(1001), emoji: "❤️", n: 3 },
    { target_type: "comment", target_id: uuid(1001), emoji: "🤯", n: 1 },
    { target_type: "comment", target_id: uuid(1005), emoji: "😂", n: 2 },
    { target_type: "comment", target_id: uuid(1009), emoji: "🎧", n: 1 },
    { target_type: "song", target_id: uuid(701), emoji: "🎧", n: 4 },
    { target_type: "song", target_id: uuid(701), emoji: "❤️", n: 2 },
    { target_type: "song", target_id: uuid(701), emoji: "👏", n: 1 },
    { target_type: "song", target_id: uuid(702), emoji: "🤯", n: 1 },
  ];

  const songDislikes = [{ song_id: uuid(702), user_id: P3.id, created_at: iso(200) }];
  const heatVotes = [
    { user_id: ME.id, song_id: uuid(702), given_at: iso(180) },
    { user_id: P2.id, song_id: uuid(701), given_at: iso(60 * 30) },
    { user_id: P3.id, song_id: uuid(701), given_at: iso(60 * 50) },
  ];

  const count = (rows, pred) => rows.filter(pred).length;
  const stats = songs.map((s) => ({
    song_id: s.id,
    like_count: count(songLikes, (l) => l.song_id === s.id),
    dislike_count: count(songDislikes, (d) => d.song_id === s.id),
    comment_count: count(comments, (c) => c.song_id === s.id),
    reaction_count: reactionCounts.filter((r) => r.target_type === "song" && r.target_id === s.id).reduce((n, r) => n + r.n, 0),
    heat_count: count(heatVotes, (h) => h.song_id === s.id),
  }));

  return {
    tables: {
      comment_votes: commentVotes,
      comment_scores: commentScores,
      reactions,
      reaction_counts: reactionCounts,
      song_dislikes: songDislikes,
      heat_votes: heatVotes,
      song_conversation_stats: stats,
    },
    rpcs: {
      // Writes succeed without changing the fixtures, like the rest of the mock.
      set_song_vote: (args) => Number(args?.p_value ?? 0),
      give_heat: () => new Date().toISOString(),
    },
    mockRoutes: [
      ["song-convo-tree", `/songs/${uuid(701)}`, "Demo reply: that is the best kind."],
      ["song-convo-sort", `/songs/${uuid(701)}`, "Best"],
      ["song-convo-votebar", `/songs/${uuid(701)}`, "Dislike"],
      ["song-convo-heat-elsewhere", `/songs/${uuid(701)}`, "Your heat is on"],
      ["song-convo-heat-here", `/songs/${uuid(702)}`, "Your heat"],
    ],
    liveRoutes: [],
    notifications: [],
  };
}
