// Labeled demo data for ONUS Guess (the blind listening game). Local checks and the mock preview only.
// Every text starts with "Demo". Called from mock-data.mjs with its helpers, so ids and people stay shared.
export function mock_guess({ uuid, ME, P2, P3 }) {
  const song = (id, title, owner, level, tool = "suno", model = null) => ({
    id: uuid(id),
    title,
    made_with: tool,
    model_version: model,
    ai_level: level,
    handle: owner.handle,
    display_name: owner.display_name,
  });
  const truthOf = { ai_generated: "ai", ai_core: "ai_human", ai_production: "human_ai", no_ai: "human" };
  const rank = { ai: 0, ai_human: 1, human_ai: 2, human: 3 };
  const songs = {
    [uuid(4201)]: song(702, "Demo song: Night Bus Home", P2, "ai_generated", "suno", "v5.5"),
    [uuid(4202)]: song(703, "Demo song: Paper Boats", P2, "no_ai", "other"),
    [uuid(4203)]: song(704, "Demo song with a deliberately long title to test how rows truncate on phones", P3, "ai_core", "suno", "v5"),
    [uuid(4204)]: song(705, "Demo song: backed birthday song", P2, "ai_production", "other"),
    [uuid(4205)]: song(708, "Demo song: Eleven Orchard", P3, "ai_generated", "eleven_music"),
  };
  const items = [
    { id: uuid(4201), mode: "daily", slot: 1, clip_ms: 30000, guess: "ai", confidence: 3, truth: "ai", points: 100, song: songs[uuid(4201)] },
    { id: uuid(4202), mode: "daily", slot: 2, clip_ms: 20000, guess: "ai", confidence: 2, truth: "human", points: -25, song: songs[uuid(4202)] },
    { id: uuid(4203), mode: "daily", slot: 3, clip_ms: 30000, guess: null, confidence: null, truth: null, points: null, song: null },
    { id: uuid(4204), mode: "daily", slot: 4, clip_ms: 25000, guess: null, confidence: null, truth: null, points: null, song: null },
    { id: uuid(4205), mode: "daily", slot: 5, clip_ms: 30000, guess: null, confidence: null, truth: null, points: null, song: null },
  ];
  const points = (g, t, c) => (g === t ? [50, 75, 100][c - 1] : Math.abs(rank[g] - rank[t]) === 1 ? [20, 10, 0][c - 1] : [0, -25, -50][c - 1]);
  return {
    rpcs: {
      game_daily: () => ({ day: "2026-12-22", items, pool: 42 }),
      game_next: () => ({ item: { id: uuid(4299), mode: "endless", slot: 1, clip_ms: 30000, guess: null, confidence: null, truth: null, points: null, song: null } }),
      game_guess: (args) => {
        const it = items.find((i) => i.id === args.p_item);
        if (!it) return null;
        if (!it.guess) {
          const s = songs[it.id];
          it.guess = args.p_guess;
          it.confidence = args.p_confidence;
          it.truth = truthOf[s.ai_level];
          it.points = points(it.guess, it.truth, it.confidence);
          it.song = s;
        }
        return { ...it, song_guesses: 12, song_fooled: 7 };
      },
      game_me: () => ({
        streak: 4,
        best_streak: 9,
        played: 61,
        right: 38,
        points: 3240,
        by_confidence: [
          { confidence: 1, n: 14, right: 6 },
          { confidence: 2, n: 30, right: 19 },
          { confidence: 3, n: 17, right: 13 },
        ],
      }),
      game_leaderboard: () => [
        { handle: P3.handle, display_name: P3.display_name, points: 1840, played: 25 },
        { handle: ME.handle, display_name: ME.display_name, points: 1215, played: 20 },
        { handle: P2.handle, display_name: P2.display_name, points: 640, played: 10 },
      ],
      game_song_stats: (args) => (args.p_song === uuid(702) ? { guesses: 23, fooled: 9, said_ai: 14, said_ai_human: 4, said_human_ai: 2, said_human: 3 } : { guesses: 2, fooled: 1, said_ai: 1, said_ai_human: 0, said_human_ai: 0, said_human: 1 }),
      song_game_status: (args) =>
        args.p_song === uuid(701)
          ? { in_game: true, has_label: true, has_file: true, opt_out: false, hook_start_ms: 62000, hook_len_ms: 30000, duration_ms: 184000 }
          : { in_game: false, has_label: false, has_file: true, opt_out: false, hook_start_ms: null, hook_len_ms: null, duration_ms: 151000 },
      song_game_set: (args) => ({ in_game: !args.p_opt_out, hook_start_ms: args.p_hook_start_ms, hook_len_ms: args.p_hook_len_ms, game_opt_out: args.p_opt_out }),
      admin_game_overview: () => ({
        pool: 42,
        labelled_with_file_missing_label: 88,
        players_7d: 17,
        guesses_7d: 402,
        flags: [
          { song_id: uuid(703), title: "Demo song: Paper Boats", handle: P2.handle, ai_level: "no_ai", guesses: 19, confident_wrong: 9, said_ai: 14, said_ai_human: 2, said_human_ai: 1, said_human: 2, doubt: 0.74 },
        ],
      }),
    },
    routes: [
      ["guess", "/guess", "How was it made?"],
      ["guess-progress", "/guess", "Clip 3 of 5"],
      ["song-new-human", "/songs/new?tool=human", "Human-made songs follow the same rules"],
      ["explore-new-human", "/explore?tab=new&made=human", "Demo song: Porch Session Take Two"],
      ["song-detail-human-link", `/songs/${uuid(709)}`, "The player loads from SoundCloud"],
      ["song-detail-human-tag", `/songs/${uuid(709)}`, "Made by people"],
      ["song-detail-guess-hook", `/songs/${uuid(701)}`, "Your clip in"],
      ["song-detail-fool-rate", `/songs/${uuid(702)}`, "Fooled 39% of 23 listeners"],
      ["admin-game", "/admin/game", "Players disagree with the artist"],
      ["play-guess", "/play", "ONUS Guess"],
    ],
    liveRoutes: [["guess", "/guess"]],
  };
}
