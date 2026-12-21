// Labeled demo data for finding collaborators: looking-for posts, collab profile fields, /find,
// saved searches, collab rooms with takes, and song credits. Local checks and the mock preview only.
// Called from mock-data.mjs with its helpers, so ids and people stay shared. Every text starts with "Demo".
export function mock_collab({ uuid, iso, mini, byId, songs, profiles, collabs, ME, P2, P3 }) {
  // Collab profile fields on the demo people (mutates the shared demo rows before the tables are built).
  const extras = {
    [ME.id]: { roles: ["producer", "lyricist"], instruments: ["Piano"], influences: ["Demo influence: Sade"], available_now: true, daw: "Demo DAW", ai_tools: ["suno"], maker_label: "hybrid", voice_type: null, voice_range: null, last_active_at: iso(5) },
    [P2.id]: {
      roles: ["vocalist", "human_singer_for_ai_track"],
      instruments: ["Guitar", "Bass"],
      influences: ["Demo influence: Erykah Badu", "Demo influence: D'Angelo"],
      available_now: true,
      daw: "Demo DAW",
      ai_tools: ["suno", "eleven_music"],
      maker_label: "human",
      voice_type: "Alto",
      voice_range: "E3 to A5",
      last_active_at: iso(60 * 3),
      location: "Demo City",
    },
    [P3.id]: { roles: ["mixer"], instruments: [], influences: [], available_now: false, daw: null, ai_tools: ["treblo"], maker_label: "ai", voice_type: null, voice_range: null, last_active_at: iso(60 * 24 * 4) },
  };
  for (const p of profiles) Object.assign(p, { roles: [], instruments: [], influences: [], available_now: false, daw: null, ai_tools: [], maker_label: null, voice_type: null, voice_range: null, last_active_at: null }, extras[p.id] ?? {});

  // Looking-for posts (the two older demo posts keep roles {} like posts made before the new columns).
  for (const c of collabs) Object.assign(c, { roles_wanted: [], remote_ok: true, city: null, scope: null, credit: null, tools: [], song_id: null, created_at: c.created_at ?? iso(60 * 6) });
  collabs.push(
    {
      id: uuid(403),
      author_id: ME.id,
      title: "Demo collab: alto vocal for a bayou soul ballad",
      description: "Demo description. The demo is done, it needs a warm human vocal on the chorus.",
      looking_for: [],
      genres: ["Soul", "Lo-fi"],
      suno_url: null,
      status: "open",
      roles_wanted: ["vocalist", "human_singer_for_ai_track"],
      remote_ok: true,
      city: null,
      scope: "one_song",
      credit: "credit_only",
      tools: ["suno"],
      song_id: uuid(701),
      created_at: iso(30),
    },
    {
      id: uuid(404),
      author_id: P2.id,
      title: "Demo collab: starting a live band in Demo City",
      description: "Demo description. Looking for a drummer and a mixer for an ongoing band.",
      looking_for: [],
      genres: ["Rock"],
      suno_url: null,
      status: "open",
      roles_wanted: ["player", "mixer", "band_member"],
      remote_ok: false,
      city: "Demo City",
      scope: "ongoing_band",
      credit: "skill_swap",
      tools: [],
      song_id: null,
      created_at: iso(90),
    },
  );

  const song = (id) => {
    const s = songs.find((x) => x.id === id);
    return s ? { id: s.id, title: s.title } : null;
  };
  const rooms = [
    {
      id: uuid(4101),
      owner_id: ME.id,
      title: "Demo room: Porch Light needs a real vocal",
      brief: "Demo brief. The song is in D minor at 72 BPM. I need a warm lead on the chorus and a harmony if you hear one.",
      song_id: uuid(701),
      collab_post_id: uuid(403),
      forked_from: null,
      allow_forks: true,
      status: "open",
      created_at: iso(60 * 20),
      updated_at: iso(20),
    },
    {
      id: uuid(4102),
      owner_id: P2.id,
      title: "Demo room: Night Bus Home remix kit",
      brief: "Demo brief. Add a bass line or a new drum part. Forks welcome.",
      song_id: uuid(702),
      collab_post_id: null,
      forked_from: null,
      allow_forks: true,
      status: "open",
      created_at: iso(60 * 30),
      updated_at: iso(60 * 2),
    },
  ].map((r) => ({ ...r, owner: mini(byId(r.owner_id)), song: song(r.song_id) }));

  const takes = [
    { id: uuid(4201), room_id: uuid(4101), author_id: P2.id, role: "vocalist", note: "Demo note: a lead vocal on both choruses, dry.", link_url: null, r2_key: `collab/${"a".repeat(32)}.mp3`, content_type: "audio/mpeg", byte_size: 960000, duration_ms: 61000, status: "accepted", decided_at: iso(25), created_at: iso(60 * 5) },
    { id: uuid(4202), room_id: uuid(4101), author_id: P3.id, role: "mixer", note: "Demo note: a rough mix with the vocal up front.", link_url: "https://example.com/demo-mix", r2_key: null, content_type: null, byte_size: null, duration_ms: null, status: "pending", decided_at: null, created_at: iso(40) },
    { id: uuid(4203), room_id: uuid(4102), author_id: ME.id, role: "producer", note: "Demo note: a new bass line.", link_url: "https://example.com/demo-bass", r2_key: null, content_type: null, byte_size: null, duration_ms: null, status: "pending", decided_at: null, created_at: iso(60) },
  ].map((t) => ({ ...t, author: mini(byId(t.author_id)) }));

  const credits = [
    { id: uuid(4301), song_id: uuid(701), person_id: P2.id, role: "vocalist", from_room: uuid(4101), from_take: uuid(4201), created_at: iso(25) },
  ].map((c) => ({ ...c, person: mini(byId(c.person_id)), song: song(c.song_id) }));

  const saved = [
    { id: uuid(4401), owner_id: ME.id, name: "Demo search: Vocalist, Soul", filters: { role: "vocalist", genre: "Soul" }, alerts: true, created_at: iso(60 * 24) },
    { id: uuid(4402), owner_id: ME.id, name: "Demo search: Available now", filters: { available: true }, alerts: false, created_at: iso(60 * 48) },
  ];

  const blank = { song_id: null, post_id: null, topic_id: null, request_id: null, collab_id: null, room_id: null };
  const notifications = [
    { id: uuid(4501), user_id: ME.id, actor_id: P2.id, kind: "collab_match", ...blank, collab_id: uuid(404), read_at: null, created_at: iso(88) },
    { id: uuid(4502), user_id: ME.id, actor_id: P3.id, kind: "take_added", ...blank, room_id: uuid(4101), read_at: null, created_at: iso(40) },
    { id: uuid(4503), user_id: ME.id, actor_id: P2.id, kind: "take_accepted", ...blank, room_id: uuid(4102), read_at: iso(60), created_at: iso(61) },
  ].map((n) => ({ ...n, actor: mini(byId(n.actor_id)) }));

  const artistRow = (p) => ({
    id: p.id,
    handle: p.handle,
    display_name: p.display_name,
    avatar_url: p.avatar_url,
    bio: p.bio,
    genres: p.genres,
    roles: p.roles ?? [],
    ai_tools: p.ai_tools ?? [],
    maker_label: p.maker_label ?? null,
    available_now: Boolean(p.available_now),
    location: p.location ?? null,
    last_active_at: p.last_active_at ?? null,
    song_count: songs.filter((s) => s.owner_id === p.id).length,
    has_audio: songs.some((s) => s.owner_id === p.id),
  });

  return {
    tables: {
      collab_rooms: rooms,
      collab_takes: takes,
      song_credits: credits,
      saved_searches: saved,
      blocks: [],
      collab_broadcasts: [],
    },
    rpcs: {
      artist_search: (a = {}) =>
        profiles
          .filter((p) => (!a.p_role || (p.roles ?? []).includes(a.p_role)) && (!a.p_available || p.available_now))
          .map(artistRow)
          .sort((x, y) => String(y.last_active_at ?? "").localeCompare(String(x.last_active_at ?? ""))),
      collab_broadcast_preview: () => ({ matches: 1, already_sent: false, left_today: 3, needs_roles: false, open: true }),
      touch_last_active: () => null,
    },
    notifications,
    mockRoutes: [
      ["collabs-looking-for", "/collabs", "Demo collab: alto vocal for a bayou soul ballad"],
      ["collabs-role-filter", "/collabs?role=mixer", "Demo collab: starting a live band in Demo City"],
      ["collab-looking-for-author", `/collabs/${uuid(403)}`, "Ask all matches"],
      ["collab-looking-for-other", `/collabs/${uuid(404)}`, "Skill swap"],
      ["collab-edit", `/collabs/${uuid(403)}/edit`, "Edit your collab"],
      ["find", "/find", "Demo Creator"],
      ["find-saved", "/find", "Demo search: Vocalist, Soul"],
      ["find-filtered", "/find?role=vocalist&available=1", "Available now"],
      ["rooms", "/rooms", "Demo room: Porch Light needs a real vocal"],
      ["rooms-new", "/rooms/new", "Open a room"],
      ["room-detail", `/rooms/${uuid(4101)}`, "Waiting for you"],
      ["room-detail-credits", `/rooms/${uuid(4101)}`, "Demo note: a lead vocal on both choruses"],
      ["room-detail-other", `/rooms/${uuid(4102)}`, "Fork this room"],
      ["room-missing", `/rooms/11111111-2222-4333-8444-555555555555`, "Room not found"],
      ["settings-collab", "/settings", "Collaborating"],
      ["profile-collab-strip", `/u/${P2.handle}`, "E3 to A5"],
      ["profile-credits", `/u/${P2.handle}?tab=credits`, "Demo song: Porch Light"],
      ["song-credits", `/songs/${uuid(701)}`, "From a room"],
      ["notifications-collab", "/notifications", "matches your saved search"],
      ["notifications-take", "/notifications", "added a take to your room"],
    ],
    liveRoutes: [
      ["find", "/find"],
      ["rooms", "/rooms"],
      ["rooms-new", "/rooms/new"],
      ["room-detail", `/rooms/11111111-2222-4333-8444-555555555555`],
      ["collab-edit", `/collabs/11111111-2222-4333-8444-555555555555/edit`],
    ],
  };
}
