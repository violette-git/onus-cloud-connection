// Labeled demo data for Sealed Song and backing a request (ideas 6 and 7).
// Local checks only (screenshots --mock and ssr-check). Every name and title starts with "Demo".
// Called from mock-data.mjs with its helpers, so ids and people stay shared.
// Backing fixtures hold no tokens and no money: backers promise to stream or share.

export function ideasGifts({ uuid, iso, mini, byId, ME, P2, P3 }) {
  const ahead = (days) => new Date(Date.now() + days * 86400000).toISOString();

  /* ---------- 6. Sealed Song ---------- */
  // Tokens are 32 to 64 url-safe characters, like the real ones.
  const T_OPEN = "demoOpenToken0000000000000000000000000000001";
  const T_LOCKED = "demoLockedToken00000000000000000000000000002";
  const T_REACTED = "demoReactedToken0000000000000000000000000003";
  const seals = [
    { id: uuid(2001), token: T_REACTED, recipient_name: "Demo Sister", title: "Demo sealed song: Porch Light for June", lyric_line: "Demo lyric: the porch light stays on for you", message: "Demo message: happy birthday. I made this one just for you.", unlock_at: iso(60 * 24 * 3), opened_at: iso(60 * 24 * 2), mins: 60 * 24 * 10, n: 2901 },
    { id: uuid(2002), token: T_LOCKED, recipient_name: "Demo Nephew", title: "Demo sealed song: For your eighteenth", lyric_line: null, message: "Demo message: open this on your birthday.", unlock_at: ahead(365 * 5), opened_at: null, mins: 60 * 24, n: 2902 },
    { id: uuid(2003), token: T_OPEN, recipient_name: "Demo Friend", title: "Demo sealed song: Night Bus Home", lyric_line: "Demo lyric: we sang the whole way home", message: "Demo message: for every late ride.", unlock_at: null, opened_at: null, mins: 60, n: 2903 },
  ].map((s) => ({
    id: s.id,
    creator_id: ME.id,
    request_id: null,
    recipient_name: s.recipient_name,
    token: s.token,
    title: s.title,
    lyric_line: s.lyric_line,
    suno_url: `https://suno.com/song/${uuid(s.n)}`,
    message: s.message,
    unlock_at: s.unlock_at,
    opened_at: s.opened_at,
    created_at: iso(s.mins),
    updated_at: iso(s.mins),
  }));
  const sealReactions = [
    { seal_id: uuid(2001), creator_id: ME.id, reaction: "\u{1F979} Demo: cried at the bridge", from_name: "Demo Sister", song_title: seals[0].title, show_on_profile: true, created_at: iso(60 * 24), updated_at: iso(60 * 24) },
  ];

  /** What open_seal() returns for a token and a stage. */
  const openSeal = ({ p_token, p_stage } = {}) => {
    const s = seals.find((x) => x.token === p_token);
    if (!s) return [];
    const me = byId(s.creator_id);
    const base = { unlock_at: s.unlock_at, recipient_name: s.recipient_name, creator_handle: me.handle, creator_display_name: me.display_name };
    if (s.unlock_at && new Date(s.unlock_at).getTime() > Date.now()) {
      return [{ ...base, locked: true, stage: 0, title: null, message: null, lyric_line: null, suno_url: null, reaction: null }];
    }
    const stage = Math.min(Math.max(Number(p_stage) || 1, 1), 3);
    const reaction = sealReactions.find((r) => r.seal_id === s.id)?.reaction ?? null;
    return [
      {
        ...base,
        locked: false,
        stage,
        title: s.title,
        message: s.message,
        lyric_line: stage >= 2 ? s.lyric_line : null,
        suno_url: stage >= 3 ? s.suno_url : null,
        reaction,
      },
    ];
  };

  /* ---------- 7. Backing a request (no tokens, no money) ---------- */
  const pots = [
    { request_id: uuid(101), goal_backers: 5, deadline: null, closed_at: null, status: "open" },
    { request_id: uuid(102), goal_backers: null, deadline: ahead(10), closed_at: null, status: "open" },
    { request_id: uuid(103), goal_backers: 20, deadline: null, closed_at: null, status: "open" },
    { request_id: uuid(104), goal_backers: 2, deadline: null, closed_at: iso(12), status: "delivered" },
  ];
  const pledgeRows = [
    { n: 2101, request_id: uuid(101), user: P2, will_stream: true, will_share: true, memory: "Demo memory: she sang in the car every summer." },
    { n: 2102, request_id: uuid(101), user: P3, will_stream: true, will_share: false, memory: "Demo memory: her dog Biscuit howls at the radio." },
    { n: 2103, request_id: uuid(101), user: ME, will_stream: false, will_share: true, memory: null },
    { n: 2104, request_id: uuid(102), user: P2, will_stream: true, will_share: false, memory: "Demo memory: they met at a karaoke night." },
    { n: 2105, request_id: uuid(103), user: ME, will_stream: true, will_share: true, memory: "Demo memory: the launch party ran out of chairs." },
    { n: 2106, request_id: uuid(104), user: P3, will_stream: true, will_share: false, memory: "Demo memory: lo-fi on rainy Sundays." },
    { n: 2107, request_id: uuid(104), user: ME, will_stream: true, will_share: true, memory: null },
  ];
  // The tokens column still exists in the database but is always null.
  const pledges = pledgeRows.map((p, i) => ({
    id: uuid(p.n),
    request_id: p.request_id,
    user_id: p.user.id,
    tokens: null,
    will_stream: p.will_stream,
    will_share: p.will_share,
    memory: p.memory,
    created_at: iso(60 * (10 - i)),
    updated_at: iso(60 * (10 - i)),
    user: mini(byId(p.user.id)),
  }));
  const of = (id) => pledges.filter((p) => p.request_id === id);
  const requestPots = pots.map((p) => ({
    request_id: p.request_id,
    goal_backers: p.goal_backers,
    goal_tokens: null,
    deadline: p.deadline,
    closed_at: p.closed_at,
    created_at: iso(60 * 24),
  }));
  const potProgress = requestPots.map((p) => {
    const status = pots.find((x) => x.request_id === p.request_id).status;
    const backers = of(p.request_id);
    return {
      request_id: p.request_id,
      goal_backers: p.goal_backers,
      deadline: p.deadline,
      backer_count: backers.length,
      stream_count: backers.filter((b) => b.will_stream).length,
      share_count: backers.filter((b) => b.will_share).length,
      percent_of_goal: p.goal_backers ? Math.round((1000 * backers.length) / p.goal_backers) / 10 : null,
      is_open: p.closed_at === null && (p.deadline === null || new Date(p.deadline).getTime() > Date.now()) && ["open", "in_progress"].includes(status),
      closed_at: p.closed_at,
      created_at: p.created_at,
    };
  });
  // Delivered request 104 (artist P2, 2 backers): 10 points plus 2 per backer.
  const reputationPoints = [{ user_id: P2.id, request_id: uuid(104), points: 10 + 2 * of(uuid(104)).length, reason: "filled_request", created_at: iso(12) }];
  const profilePoints = [{ user_id: P2.id, points: reputationPoints.reduce((n, r) => n + r.points, 0), requests_filled: reputationPoints.length }];
  const contributors = pledges
    .filter((p) => p.request_id === uuid(104))
    .map((p) => {
      const pr = byId(p.user_id);
      return { request_id: p.request_id, user_id: p.user_id, handle: pr.handle, display_name: pr.display_name, avatar_url: pr.avatar_url, created_at: iso(12) };
    });

  const tables = {
    seals,
    seal_reactions: sealReactions,
    request_pots: requestPots,
    request_pot_progress: potProgress,
    pledges,
    request_contributors: contributors,
    reputation_points: reputationPoints,
    profile_points: profilePoints,
  };

  const rpcs = {
    open_seal: openSeal,
    react_to_seal: () => null,
    rotate_seal_link: () => "demoRotatedToken000000000000000000000000000004",
  };

  const notifications = [
    { id: uuid(2201), actor_id: null, kind: "seal_reaction", seal_id: uuid(2001), request_id: null, mins: 35 },
    { id: uuid(2202), actor_id: P2.id, kind: "pledge_added", seal_id: null, request_id: uuid(101), mins: 45 },
  ].map(({ mins, ...n }) => ({
    user_id: ME.id,
    song_id: null,
    post_id: null,
    topic_id: null,
    collab_id: null,
    ...n,
    read_at: null,
    created_at: iso(mins),
    actor: n.actor_id ? mini(byId(n.actor_id)) : null,
  }));

  const missing = "11111111-2222-4333-8444-555555555555";
  const missingToken = "demoMissingToken000000000000000000000000000009";
  const mockRoutes = [
    ["seals", "/seals", "Demo: cried at the bridge"],
    ["seals-locked-row", "/seals", "Demo Nephew"],
    ["seals-new", "/seals/new", "Seal a song as a gift"],
    ["seals-new-from-song", `/seals/new?song=${uuid(701)}`, "From your song Demo song: Porch Light."],
    ["seal-edit", `/seals/${uuid(2002)}/edit`, "Edit the sealed song for Demo Nephew"],
    ["seal-edit-missing", `/seals/${missing}/edit`, "Sealed song not found"],
    ["sealed-open", `/sealed/${T_OPEN}`, "Demo You made you a song."],
    ["sealed-locked", `/sealed/${T_LOCKED}`, "This song opens on"],
    ["sealed-missing", `/sealed/${missingToken}`, "This link does not work"],
    ["sealed-short", "/sealed/abc", "This link does not work"],
    ["profile-own-reactions", `/u/${ME.handle}`, "From people who got a sealed song"],
    ["song-detail-seal", `/songs/${uuid(701)}`, "Seal this song"],
    ["requests-chip-in-badge", "/requests", "People can back this request by promising to stream or share it."],
    ["request-chip-in-requester", `/requests/${uuid(101)}`, "3 of 5 backers"],
    ["request-chip-in-memories", `/requests/${uuid(101)}`, "Demo memory: her dog Biscuit howls at the radio."],
    ["request-chip-in-pledge", `/requests/${uuid(102)}`, "Backing a request shows the artist people want this song."],
    ["request-chip-in-mine", `/requests/${uuid(103)}`, "You back this request"],
    ["request-made-with", `/requests/${uuid(104)}`, "Made with"],
    ["request-points", `/requests/${uuid(104)}`, "earned 14 points for filling this request"],
    ["profile-points", `/u/${P2.handle}`, "14 points · 1 request filled"],
    ["song-made-with", `/songs/${uuid(705)}`, "Everyone who backed this request"],
    ["notifications-gifts-seal", "/notifications", "you sealed a song for sent a reaction to"],
    ["notifications-gifts-pledge", "/notifications", "backed your request"],
    ["help-gifts", "/help", "Unwrap"],
    ["make-gifts", "/make", "Sealed songs"],
  ];
  const liveRoutes = [
    ["seals", "/seals"],
    ["seals-new", "/seals/new"],
    ["seal-edit", `/seals/${missing}/edit`],
    ["sealed", `/sealed/${missingToken}`],
  ];

  return { tables, rpcs, notifications, mockRoutes, liveRoutes };
}
