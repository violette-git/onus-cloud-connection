// Labeled demo data for Family Tree, Prompt Recipes and Prompt Relay (ideas 1, 2 and 8).
// Local checks only (screenshots --mock and ssr-check). Every title starts with "Demo".
// Called from mock-data.mjs with its helpers, so ids and people stay shared.

export function ideasB({ uuid, iso, mini, byId, songs, ME, P2, P3 }) {
  const song = (id) => {
    const s = songs.find((x) => x.id === id);
    return s ? { ...s, owner: mini(byId(s.owner_id)) } : null;
  };
  const S1 = uuid(701); // mine
  const S2 = uuid(702); // demo_creator
  const S4 = uuid(704); // demo_listener

  /* ---------- 1. Family Tree ---------- */
  const links = [
    { id: uuid(3001), child_song_id: S2, parent_song_id: S1, parent_suno_url: null, kind: "remix", status: "pending", created_by: P2.id, note: "Demo note: I built the remix around your chorus.", mins: 30 },
    { id: uuid(3002), child_song_id: S1, parent_song_id: null, parent_suno_url: `https://suno.com/song/${uuid(3999)}`, kind: "inspired_by", status: "confirmed", created_by: ME.id, note: null, mins: 600 },
    { id: uuid(3003), child_song_id: S4, parent_song_id: S1, parent_suno_url: null, kind: "cover", status: "confirmed", created_by: P3.id, note: null, mins: 900 },
  ].map((l) => ({
    id: l.id,
    child_song_id: l.child_song_id,
    parent_song_id: l.parent_song_id,
    parent_suno_url: l.parent_suno_url,
    kind: l.kind,
    request_id: null,
    collab_id: null,
    note: l.note,
    status: l.status,
    created_by: l.created_by,
    created_at: iso(l.mins),
    decided_at: l.status === "pending" ? null : iso(l.mins - 5),
    creator: mini(byId(l.created_by)),
    child: song(l.child_song_id),
    parent: l.parent_song_id ? song(l.parent_song_id) : null,
  }));
  const edge = (l, generation) => ({
    link_id: l.id,
    child_song_id: l.child_song_id,
    parent_song_id: l.parent_song_id,
    parent_suno_url: l.parent_suno_url,
    kind: l.kind,
    status: l.status,
    generation,
  });

  /* ---------- 2. Prompt Recipes ---------- */
  const R1 = uuid(3101);
  const R2 = uuid(3102);
  const R3 = uuid(3103);
  const recipesRaw = [
    {
      id: R1,
      author_id: ME.id,
      title: "Demo recipe: Porch light soul",
      style_prompt: "Demo style: warm tape soul, brushed drums, upright bass, close vocal, slow",
      structure_tags: ["[Intro]", "[Verse]", "[Chorus]", "[Bridge: whispered]", "[Outro]"],
      notes: "Demo notes: the third take kept the best harmony.",
      source_song_id: S1,
      share_lyrics: false,
      lyrics: null,
      parent_recipe_id: null,
      mins: 60 * 20,
    },
    {
      id: R2,
      author_id: P2.id,
      title: "Demo recipe: Night bus fork",
      style_prompt: "Demo style: warm tape soul, four on the floor, bright keys, close vocal",
      structure_tags: ["[Intro]", "[Verse]", "[Chorus]", "[Drop]", "[Outro]"],
      notes: "Demo notes: the third take kept the best harmony.",
      source_song_id: null,
      share_lyrics: false,
      lyrics: null,
      parent_recipe_id: R1,
      mins: 60 * 4,
    },
    {
      id: R3,
      author_id: P3.id,
      title: "Demo recipe: Paper lanterns",
      style_prompt: "Demo style: soft folk, fingerpicked guitar, airy vocal",
      structure_tags: [],
      notes: null,
      source_song_id: null,
      share_lyrics: true,
      lyrics: "Demo lyric line one\nDemo lyric line two",
      parent_recipe_id: null,
      mins: 60 * 2,
    },
  ];
  const recipes = recipesRaw.map(({ mins, ...r }) => ({ ...r, created_at: iso(mins), updated_at: iso(mins), author: mini(byId(r.author_id)) }));
  const recipeSongs = [{ recipe_id: R1, song_id: S2, added_by: P2.id, created_at: iso(60 * 3), song: song(S2) }];
  const recipeStats = recipes.map((r) => ({
    recipe_id: r.id,
    yield_count: recipeSongs.filter((x) => x.recipe_id === r.id).length,
    fork_count: recipes.filter((f) => f.parent_recipe_id === r.id).length,
  }));
  const norm = (tags) => [...new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))].sort();
  const forkDiffs = recipes
    .filter((c) => c.parent_recipe_id)
    .map((c) => {
      const p = recipes.find((x) => x.id === c.parent_recipe_id);
      const a = norm(c.structure_tags);
      const b = norm(p.structure_tags);
      return {
        fork_id: c.id,
        parent_id: p.id,
        fork_author_id: c.author_id,
        parent_author_id: p.author_id,
        parent_title: p.title,
        fork_title: c.title,
        parent_style_prompt: p.style_prompt,
        fork_style_prompt: c.style_prompt,
        style_changed: p.style_prompt !== c.style_prompt,
        parent_structure_tags: p.structure_tags,
        fork_structure_tags: c.structure_tags,
        tags_added: a.filter((t) => !b.includes(t)),
        tags_removed: b.filter((t) => !a.includes(t)),
        parent_notes: p.notes,
        fork_notes: c.notes,
        notes_changed: p.notes !== c.notes,
        forked_at: c.created_at,
      };
    });

  /* ---------- 8. Prompt Relay ---------- */
  const RL1 = uuid(3201); // my turn
  const RL2 = uuid(3202); // revealed
  const RL3 = uuid(3203); // finished, I make the song
  const RL4 = uuid(3204); // I started it and played, waiting on demo_listener
  const kinds6 = ["style_tag", "style_tag", "section_tag", "lyric_line", "lyric_line", "lyric_line"];
  const kinds4 = ["style_tag", "section_tag", "lyric_line", "lyric_line"];
  const relaysRaw = [
    { id: RL1, creator_id: P2.id, title: "Demo relay: midnight diner", piece_kinds: kinds6, status: "gathering", piece_count: 1, finisher_id: null, final_suno_url: null, mins: 90 },
    { id: RL2, creator_id: P2.id, title: "Demo relay: rooftop garden", piece_kinds: kinds4, status: "revealed", piece_count: 4, finisher_id: P3.id, final_suno_url: `https://suno.com/song/${uuid(3998)}`, mins: 60 * 40 },
    { id: RL3, creator_id: P3.id, title: "Demo relay: train window", piece_kinds: kinds4, status: "finished", piece_count: 3, finisher_id: ME.id, final_suno_url: null, mins: 60 * 10 },
    { id: RL4, creator_id: ME.id, title: "Demo relay: porch swing", piece_kinds: kinds4, status: "gathering", piece_count: 1, finisher_id: null, final_suno_url: null, mins: 50 },
  ];
  const relays = relaysRaw.map(({ mins, ...r }) => ({
    ...r,
    max_players: r.piece_kinds.length,
    created_at: iso(mins),
    finished_at: r.status === "gathering" ? null : iso(mins - 60),
    revealed_at: r.status === "revealed" ? iso(mins - 120) : null,
    creator: mini(byId(r.creator_id)),
  }));
  const seat = (relay_id, user, mins) => ({ relay_id, user_id: user.id, joined_at: iso(mins), user: mini(user) });
  const players = [
    seat(RL1, P2, 90),
    seat(RL1, ME, 80),
    seat(RL1, P3, 70),
    seat(RL2, P2, 60 * 40),
    seat(RL2, ME, 60 * 39),
    seat(RL2, P3, 60 * 38),
    seat(RL3, P3, 60 * 10),
    seat(RL3, P2, 60 * 9),
    seat(RL3, ME, 60 * 8),
    seat(RL4, ME, 50),
    seat(RL4, P3, 40),
  ];
  const piece = (relay_id, position, user, kind, text) => ({ relay_id, position, user_id: user.id, kind, text, created_at: iso(30 - position), user: mini(user) });
  const pieces = [
    piece(RL1, 1, P2, "style_tag", "Demo piece: dusty tape soul"),
    piece(RL2, 1, P2, "style_tag", "Demo piece: bright brass, hand claps"),
    piece(RL2, 2, ME, "section_tag", "[Chorus: everyone sings]"),
    piece(RL2, 3, P3, "lyric_line", "Demo piece: tomatoes ripen on the roof"),
    piece(RL2, 4, P3, "lyric_line", "Demo piece: we water them at dawn"),
    piece(RL3, 1, P3, "style_tag", "Demo piece: rainy lo-fi, soft piano"),
    piece(RL3, 2, P2, "section_tag", "[Verse]"),
    piece(RL3, 3, ME, "lyric_line", "Demo piece: fields blur into a song"),
    piece(RL4, 1, ME, "style_tag", "Demo piece: creaky folk, banjo"),
  ];

  const tables = {
    song_links: links,
    recipes,
    recipe_songs: recipeSongs,
    recipe_stats: recipeStats,
    recipe_fork_diffs: forkDiffs,
    relays,
    relay_players: players,
    relay_pieces: pieces,
  };

  // RPC answers cannot see their arguments in this mock, so they describe one fixture each.
  const rpcs = {
    song_family: () => [edge(links[1], -1), edge(links[0], 1), edge(links[2], 1)],
    relay_previous_piece: () => [
      { relay_status: "gathering", your_turn: true, your_position: 2, next_kind: "style_tag", prev_position: 1, prev_kind: "style_tag", prev_text: "Demo piece: dusty tape soul" },
    ],
  };

  const notifications = [
    { id: uuid(3301), user_id: ME.id, actor_id: P2.id, kind: "link_proposed", song_id: S2, mins: 25 },
    { id: uuid(3302), user_id: ME.id, actor_id: P2.id, kind: "recipe_forked", recipe_id: R2, mins: 60 * 4 },
    { id: uuid(3303), user_id: ME.id, actor_id: P2.id, kind: "relay_turn", relay_id: RL1, mins: 70 },
  ].map(({ mins, ...n }) => ({
    song_id: null,
    post_id: null,
    topic_id: null,
    request_id: null,
    collab_id: null,
    recipe_id: null,
    relay_id: null,
    ...n,
    read_at: null,
    created_at: iso(mins),
    actor: mini(byId(n.actor_id)),
  }));

  const missing = "11111111-2222-4333-8444-555555555555";
  const mockRoutes = [
    ["song-family", `/songs/${S1}/family`, "Demo song: Night Bus Home is a remix of this song"],
    ["song-family-add", `/songs/${S1}/family?add=1`, "Where is the parent song?"],
    ["song-family-other", `/songs/${S2}/family`, "Family tree"],
    ["song-detail-family", `/songs/${S1}`, "Name a parent song"],
    ["song-detail-recipe", `/songs/${S2}`, "Demo recipe: Porch light soul"],
    ["recipes", "/recipes", "Demo recipe: Paper lanterns"],
    ["recipes-used", "/recipes?sort=used", "Demo recipe: Porch light soul"],
    ["recipes-mine", "/recipes?sort=mine", "Demo recipe: Porch light soul"],
    ["recipes-search-none", "/recipes?q=zzzzqq", "No recipes match that search"],
    ["recipe-new", "/recipes/new", "Share a prompt recipe"],
    ["recipe-new-from-song", `/recipes/new?song=${S1}`, "The song this recipe made"],
    ["recipe-detail", `/recipes/${R1}`, "Demo recipe: Night bus fork"],
    ["recipe-detail-fork", `/recipes/${R2}`, "What changed from Demo recipe: Porch light soul"],
    ["recipe-detail-lyrics", `/recipes/${R3}`, "Demo lyric line one"],
    ["recipe-edit", `/recipes/${R1}?edit=1`, "Edit your recipe"],
    ["recipe-missing", `/recipes/${missing}`, "Recipe not found"],
    ["relays", "/relays", "Demo relay: midnight diner"],
    ["relays-finished", "/relays?status=finished", "Demo relay: train window"],
    ["relays-revealed", "/relays?status=revealed", "Demo relay: rooftop garden"],
    ["relay-new", "/relays/new", "Start a prompt relay"],
    ["relay-my-turn", `/relays/${RL1}`, "Your turn: piece 2"],
    ["relay-starter-waiting", `/relays/${RL4}`, "Your piece is in"],
    ["relay-finish", `/relays/${RL3}`, "Your turn: make the song"],
    ["relay-revealed", `/relays/${RL2}`, "Demo piece: tomatoes ripen on the roof"],
    ["relay-missing", `/relays/${missing}`, "Relay not found"],
    ["make", "/make", "Make songs with other people"],
    ["notifications-ideas-b", "/notifications", "Waiting for you"],
  ];
  const liveRoutes = [
    ["song-family", `/songs/${missing}/family`],
    ["recipes", "/recipes"],
    ["recipe-new", "/recipes/new"],
    ["recipe-detail", `/recipes/${missing}`],
    ["relays", "/relays"],
    ["relay-new", "/relays/new"],
    ["relay-detail", `/relays/${missing}`],
    ["make", "/make"],
  ];

  return { tables, rpcs, notifications, mockRoutes, liveRoutes };
}
