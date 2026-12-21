// Labeled demo data for "getting heard": weekly challenges, the curator queue, badges, the home winners
// strip and TikTok / Vimeo videos. Local checks and the mock preview only. Every text starts with "Demo".
// Called from mock-data.mjs with its helpers, so ids and people stay shared.
//
// The demo user (Demo You) is a radio admin here (radio_is_admin answers true), so /challenges shows the
// admin drafts and /challenges/:id the judge tools. Demo You is also a curator, and won a closed challenge.
export function mock_growth({ uuid, iso, mini, byId, songs, videos, ME, P2, P3, P4 }) {
  const song = (id) => {
    const s = songs.find((x) => x.id === id);
    return s ? { ...s, owner: mini(byId(s.owner_id)) } : null;
  };
  const ahead = (mins) => iso(-mins);
  const C_OPEN = uuid(3101);
  const C_CLOSED = uuid(3102);
  const C_DRAFT = uuid(3103);

  const challengeRows = [
    {
      id: C_OPEN, title: "Demo challenge: a first dance song", brief: "Demo brief. A slow, warm song for a first dance at a small wedding. Soul or indie, under four minutes, with a chorus people can sway to.",
      from_request_id: uuid(102), starts_at: iso(60 * 24 * 2), ends_at: ahead(60 * 24 * 5), status: "open", created_by: P2.id, created_at: iso(60 * 24 * 3), closed_at: null,
      request: { id: uuid(102), title: "Demo request: first dance song", requester_id: P3.id },
    },
    {
      id: C_CLOSED, title: "Demo challenge: a road trip singalong", brief: "Demo brief for a finished challenge: windows down, a chorus for the whole car.",
      from_request_id: null, starts_at: iso(60 * 24 * 12), ends_at: iso(60 * 24 * 5), status: "closed", created_by: P2.id, created_at: iso(60 * 24 * 13), closed_at: iso(60 * 24 * 3),
      request: null,
    },
    {
      id: C_DRAFT, title: "Demo challenge: draft for next week", brief: "Demo brief for a draft only admins see.",
      from_request_id: null, starts_at: ahead(60 * 24 * 6), ends_at: ahead(60 * 24 * 13), status: "draft", created_by: ME.id, created_at: iso(30), closed_at: null,
      request: null,
    },
  ];

  const entry = (n, challenge, person, songId, extra = {}) => ({
    id: uuid(3200 + n), challenge_id: challenge, entrant_id: person.id, song_id: songId, note: null, created_at: iso(60 * (10 + n)),
    shortlisted_at: null, winner_rank: null, entrant: mini(person), song: song(songId), ...extra,
  });
  const entryRows = [
    entry(1, C_OPEN, P2, uuid(703), { note: "Demo entry note: I slowed the chorus down so it is easy to sway to.", shortlisted_at: iso(60) }),
    entry(2, C_OPEN, P4, uuid(705), { note: null }),
    entry(3, C_CLOSED, ME, uuid(701), { winner_rank: 1, shortlisted_at: iso(60 * 24 * 4), note: "Demo entry note: written for the drive home." }),
    entry(4, C_CLOSED, P2, uuid(702), { winner_rank: 2, shortlisted_at: iso(60 * 24 * 4) }),
    entry(5, C_CLOSED, P3, uuid(704), {}),
  ];

  const curatorRows = [
    { user_id: ME.id, note: "Demo note: slow soul and anything with a real bridge.", genres: ["Soul", "Lo-fi"], created_at: iso(60 * 24 * 6), profile: mini(ME) },
    { user_id: P2.id, note: "Demo note: house and late night electronic.", genres: ["House"], created_at: iso(60 * 24 * 9), profile: mini(P2) },
  ];
  // Demo You sent Porch Light (picked by Demo Creator); Demo Creator sent Night Bus Home (waiting for Demo You).
  const queueRows = [
    { id: uuid(3301), song_id: uuid(701), sender_id: ME.id, note: "Demo send note: my favorite of the year.", created_at: iso(60 * 30), withdrawn_at: null },
    { id: uuid(3302), song_id: uuid(702), sender_id: P2.id, note: "Demo send note: best on headphones.", created_at: iso(60 * 5), withdrawn_at: null },
  ];
  const pickRows = [
    { queue_id: uuid(3301), curator_id: P2.id, song_id: uuid(701), verdict: "pick", note: "Demo pick note: that last chorus.", created_at: iso(60 * 20), curator: mini(P2) },
  ];

  const badgeRows = [
    { profile_id: ME.id, kind: "challenge_winner", label: "Challenge winner", challenge_id: C_CLOSED, challenge_title: challengeRows[1].title, rank: 1, song_id: uuid(701), awarded_at: iso(60 * 24 * 3) },
    { profile_id: P2.id, kind: "challenge_winner", label: "2nd place", challenge_id: C_CLOSED, challenge_title: challengeRows[1].title, rank: 2, song_id: uuid(702), awarded_at: iso(60 * 24 * 3) },
    ...curatorRows.map((c) => ({ profile_id: c.user_id, kind: "curator", label: "Curator", challenge_id: null, challenge_title: null, rank: null, song_id: null, awarded_at: c.created_at })),
  ];
  const homeRows = entryRows
    .filter((e) => e.challenge_id === C_CLOSED && e.winner_rank)
    .map((e) => ({ kind: "challenge_winner", challenge_id: C_CLOSED, challenge_title: challengeRows[1].title, rank: e.winner_rank, song_id: e.song_id, profile_id: e.entrant_id, featured_at: iso(60 * 24 * 3) }));

  // Videos: the YouTube visualizer gets the new columns, plus a TikTok video for Porch Light and a Vimeo one for Night Bus Home.
  const yt = videos.find((v) => v.id === uuid(1201));
  if (yt) Object.assign(yt, { provider: "youtube", external_id: null, song_id: null, made_with: "none", ai_level: "no_ai" });
  if (!videos.some((v) => v.id === uuid(1202))) {
    videos.push(
      { id: uuid(1202), owner_id: ME.id, title: "Demo video: TikTok cut of Porch Light", provider: "tiktok", youtube_id: null, external_id: "6718335390845095173", song_id: uuid(701), made_with: "flow", ai_level: "ai_generated", created_at: iso(60 * 8) },
      { id: uuid(1203), owner_id: P2.id, title: "Demo video: Vimeo visualizer for Night Bus Home", provider: "vimeo", youtube_id: null, external_id: "76979871", song_id: uuid(702), made_with: "runway", ai_level: "ai_core", created_at: iso(60 * 12) },
    );
  }

  const rpcs = {
    radio_is_admin: () => true,
    challenge_can_judge: () => true,
    challenge_enter: (args) => ({ ...entry(9, args.p_challenge, ME, args.p_song), note: args.p_note ?? null }),
    challenge_withdraw: () => null,
    challenge_shortlist: (args) => entryRows.find((e) => e.id === args.p_entry) ?? null,
    challenge_pick_winners: (args) => challengeRows.find((c) => c.id === args.p_challenge) ?? null,
    challenge_set_status: (args) => challengeRows.find((c) => c.id === args.p_challenge) ?? null,
    challenge_save: () => challengeRows[2],
    challenge_from_top_request: () => challengeRows[2],
    song_radio_ready: (args) => args.p_song !== uuid(704),
    curator_sends_left: () => 2,
    curator_send: (args) => ({ id: uuid(3309), song_id: args.p_song, sender_id: ME.id, note: args.p_note ?? null, created_at: iso(0), withdrawn_at: null }),
    curator_withdraw: () => null,
    curator_verdict: (args) => ({ queue_id: args.p_item, curator_id: ME.id, song_id: uuid(702), verdict: args.p_verdict, note: args.p_note ?? null, created_at: iso(0) }),
    curator_queue_next: () =>
      queueRows
        .filter((q) => q.sender_id !== ME.id && !q.withdrawn_at && !pickRows.some((p) => p.queue_id === q.id && p.curator_id === ME.id))
        .map((q) => ({ ...q, pick_count: pickRows.filter((p) => p.queue_id === q.id && p.verdict === "pick").length })),
  };

  const tables = {
    challenges: challengeRows,
    challenge_entries: entryRows,
    curators: curatorRows,
    curator_queue: queueRows.map((q) => {
      const s = songs.find((x) => x.id === q.song_id);
      return { ...q, song: s ? { id: s.id, title: s.title, cover_url: null } : null, picks: pickRows.filter((p) => p.queue_id === q.id) };
    }),
    curator_picks: pickRows,
    profile_badges: badgeRows,
    home_features: homeRows,
  };

  // Curator Picks radio channel, empty for now (enabled in the demo so /radio?ch=picks shows its empty state).
  const radioChannel = { id: "picks", name: "Curator Picks", tagline: "Demo tagline: songs ONUS curators picked, and challenge winners.", genres: [], live: false, sort: 40, track_count: 0, blocks: [], block_now: null, block_next: null };

  const missing = "11111111-2222-4333-8444-555555555555";
  return {
    tables,
    rpcs,
    radioChannel,
    mockRoutes: [
      ["challenges", "/challenges", "Demo challenge: a first dance song"],
      ["challenges-prize", "/challenges", "No money or credits change hands"],
      ["challenges-admin", "/challenges", "Draft from top request"],
      ["challenges-admin-draft", "/challenges", "Demo challenge: draft for next week"],
      ["challenge-open", `/challenges/${C_OPEN}`, "Enter this challenge"],
      ["challenge-open-entries", `/challenges/${C_OPEN}`, "Demo entry note: I slowed the chorus down"],
      ["challenge-open-judge", `/challenges/${C_OPEN}`, "On shortlist"],
      ["challenge-open-central", `/challenges/${C_OPEN}`, "Central"],
      ["challenge-closed", `/challenges/${C_CLOSED}`, "2nd place"],
      ["challenge-closed-mine", `/challenges/${C_CLOSED}`, "You entered"],
      ["challenge-missing", `/challenges/${missing}`, "Challenge not found"],
      ["curators", "/curators", "Demo song: Night Bus Home"],
      ["curators-queue-note", "/curators", "Demo send note: best on headphones."],
      ["curators-sends", "/curators", "2 of 3 sends left this week"],
      ["curators-sends-pick", "/curators", "Demo pick note: that last chorus."],
      ["song-curators-owner", `/songs/${uuid(701)}`, "With the curators"],
      ["song-picked-by", `/songs/${uuid(701)}`, "Picked by"],
      ["song-tiktok-video", `/songs/${uuid(701)}`, "Demo video: TikTok cut of Porch Light"],
      ["song-video-credits", `/songs/${uuid(701)}`, "Made with Flow (Google)"],
      ["song-vimeo-video", `/songs/${uuid(702)}`, "Demo video: Vimeo visualizer for Night Bus Home"],
      ["profile-badges", `/u/${ME.handle}`, "Challenge winner"],
      ["profile-badges-curator", `/u/${P2.handle}`, "Curator"],
      ["profile-videos-providers", `/u/${ME.handle}?tab=videos`, "Demo video: TikTok cut of Porch Light"],
      ["home-winners", "/", "Challenge winners"],
      ["requests-challenge", "/requests", "This week's challenge"],
      ["request-challenge-banner", `/requests/${uuid(102)}`, "This request is a weekly challenge"],
      ["radio-picks-empty", "/radio?ch=picks", "First picks coming soon"],
      ["radio-picks-card", "/radio", "Curator Picks"],
    ],
    liveRoutes: [
      ["challenges", "/challenges"],
      ["challenge", `/challenges/${missing}`],
      ["curators", "/curators"],
    ],
  };
}
