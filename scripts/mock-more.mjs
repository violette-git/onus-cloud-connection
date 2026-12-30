// Labeled demo data for the fuller feed, reposts, shared playlists and groups. Local checks and the mock preview only.
export function mock_more({ uuid, iso, songs, profiles, ME, P2, P3, P4, posts, playlists, playlistSongs, notifications, songStats, postStats }) {
  const face = (p) => ({ id: p.id, handle: p.handle, display_name: p.display_name, avatar_url: p.avatar_url ?? null });
  const byId = (id) => profiles.find((p) => p.id === id);
  const song = (n) => ({ ...songs.find((s) => s.id === uuid(n)) });
  const long = { id: uuid(6803), handle: "demo_friend_4", display_name: "Demo friend with a very long name that has to be cut", avatar_url: null };
  const ada = { id: uuid(6700), handle: "demo_friend_1", display_name: "Ada Quill", avatar_url: null };
  const withOwner = (n) => {
    const s = song(n);
    return { ...s, owner: face(byId(s.owner_id)) };
  };
  const feedSong = (n) => ({ song: withOwner(n), stats: songStats.find((x) => x.song_id === uuid(n)) ?? null, liked: n === 702 });

  // A repost of someone else's song, by a person Demo You follows.
  posts.push({ id: uuid(804), author_id: P2.id, body: "Demo words: the second verse is why.", song_id: uuid(703), created_at: iso(12), edited_at: null, is_repost: true });
  // A playlist of Demo Creator that Demo You builds too, and one with an open invite.
  playlists.push(
    { id: uuid(1105), owner_id: P2.id, title: "Demo playlist: songs for the drive", description: "Demo words for a playlist two people build.", created_at: iso(60 * 5) },
    { id: uuid(1106), owner_id: P2.id, title: "Demo playlist: kitchen floor", description: null, created_at: iso(60 * 3) },
  );
  playlistSongs.push(
    { playlist_id: uuid(1105), song_id: uuid(702), position: 1, added_by: P2.id },
    { playlist_id: uuid(1105), song_id: uuid(701), position: 2, added_by: ME.id },
    { playlist_id: uuid(1106), song_id: uuid(703), position: 1, added_by: P2.id },
  );
  const people = [
    { playlist_id: uuid(1101), state: "in", user: face(P2) },
    { playlist_id: uuid(1101), state: "asked", user: long },
    { playlist_id: uuid(1105), state: "in", user: face(ME) },
    { playlist_id: uuid(1105), state: "in", user: ada },
    { playlist_id: uuid(1106), state: "asked", user: face(ME) },
  ];
  const peopleOf = (id) => people.filter((x) => x.playlist_id === id).map(({ state, user }) => ({ state, user }));
  const notice = (n, actor, kind, more) => ({ id: uuid(n), user_id: ME.id, actor_id: actor.id, kind, song_id: null, post_id: null, topic_id: null, request_id: null, collab_id: null, read_at: null, ...more });
  notifications.push(
    notice(1540, P2, "playlist_ask", { playlist_id: uuid(1106), created_at: iso(3) }),
    notice(1541, P2, "group_in", { group_id: uuid(9101), created_at: iso(35) }),
    notice(1542, P3, "repost", { song_id: uuid(701), created_at: iso(37) }),
    notice(1543, P2, "playlist_song", { playlist_id: uuid(1101), song_id: uuid(704), created_at: iso(38) }),
  );

  const at = (p) => Date.parse(p);
  const feed = () => {
    const mine = [ME.id, P2.id];
    const items = posts
      .filter((p) => mine.includes(p.author_id))
      .map((p) => ({ kind: p.is_repost ? "repost" : "post", key: p.id, at: p.created_at, n: 1, actor: face(byId(p.author_id)), post: p, song: p.song_id ? { ...feedSong(702), song: { ...songs.find((s) => s.id === p.song_id), owner: face(byId(songs.find((s) => s.id === p.song_id).owner_id)) } } : null, stats: postStats.find((x) => x.post_id === p.id) ?? null, liked: p.id === uuid(801) }));
    items.push(
      { kind: "songs", key: "songs-1", at: iso(25), n: 14, actor: face(P2), songs: [feedSong(702), feedSong(703), feedSong(704)] },
      { kind: "likes", key: "likes-1", at: iso(90), n: 2, actor: face(P2), songs: [feedSong(701), feedSong(704)] },
      { kind: "playlist", key: "playlist-1", at: iso(60 * 3), n: 1, actor: face(P2), playlist: { ...playlists.find((p) => p.id === uuid(1106)), kind: "playlist", cover_song_id: null }, songs: [feedSong(703)] },
    );
    return { items: items.sort((a, b) => at(b.at) - at(a.at)), next: null };
  };

  const msg = (n, sender, body, mins, more = {}) => ({ id: uuid(n), what: "say", sender: sender && face(sender), about: null, body, hidden: false, has_song: false, song: null, created_at: iso(mins), ...more });
  const talk = [
    msg(9201, P2, "", 60 * 27, { what: "in", about: face(ME) }),
    msg(9202, P2, "Demo words: who wants to hear the new one first?", 60 * 26),
    msg(9203, ada, "Me. Demo words that go on for a little while, so there is a message here that takes more than one line on a phone.", 48),
    msg(9204, P2, "Demo words: here it is.", 45, { has_song: true, song: withOwner(702) }),
    msg(9205, P2, "", 44, { hidden: true }),
    msg(9206, ME, "Demo words: that bridge though", 41),
    msg(9207, P2, "Demo crew", 40, { what: "name" }),
    msg(9208, long, "Demo words: adding it to the drive playlist", 9),
  ];
  const quiet = [msg(9301, ada, "", 60 * 30, { what: "in", about: face(ME) }), msg(9302, ada, "Demo words from a group with no name", 60 * 29)];
  const groups = [
    { id: uuid(9101), name: "Demo crew", owner_id: ME.id, quiet: false, people: [face(ME), face(P2), ada, long], messages: talk, unread: 1 },
    { id: uuid(9102), name: null, owner_id: ada.id, quiet: true, people: [ada, face(ME), face(P3)], messages: quiet, unread: 2 },
  ];
  const friends = [face(P2), face(P3), ada, { id: uuid(6701), handle: "demo_friend_2", display_name: "Bram", avatar_url: null }, { id: uuid(6702), handle: "demo_friend_3", display_name: "Cleo Marsh", avatar_url: null }, long];
  const refused = { __error: { code: "P0001", message: "You're not in this group" } };
  return {
    peopleOf,
    adder: (x) => (x.added_by ? face(byId(x.added_by)) : null),
    tables: { push_prefs: [], my_onus: [] },
    rpcs: {
      home_feed_items: feed,
      repost_look: ({ p_song }) => ({ count: p_song === uuid(703) ? 3 : 0, mine: null }),
      my_playlists: () =>
        playlists
          .filter((p) => p.owner_id === ME.id || people.some((x) => x.playlist_id === p.id && x.user.id === ME.id))
          .map((p) => ({ kind: "playlist", ...p, state: p.owner_id === ME.id ? "mine" : people.find((x) => x.playlist_id === p.id && x.user.id === ME.id).state, people: peopleOf(p.id).filter((x) => x.state === "in").length, owner_handle: byId(p.owner_id).handle, owner_name: byId(p.owner_id).display_name })),
      playlist_friends: ({ p_playlist }) => friends.map((f) => ({ ...f, state: peopleOf(p_playlist).find((x) => x.user.id === f.id)?.state ?? null })),
      // Bram turned invites off after the list was drawn.
      playlist_ask: ({ p_who = [] }) => ({ asked: p_who.filter((x) => x !== uuid(6701)), refused: p_who.filter((x) => x === uuid(6701)).map((id) => ({ id, why: "This person isn't joining playlists right now." })) }),
      playlist_answer: () => null,
      playlist_leave: () => null,
      group_list: () => groups.map(({ messages, people: who, ...g }) => ({ ...g, at: messages.at(-1).created_at, count: who.length, people: who.filter((p) => p.id !== ME.id), last: messages.at(-1) })),
      group_look: ({ p_group, p_after }) => {
        const g = groups.find((x) => x.id === p_group);
        if (!g) return refused;
        return { group: { id: g.id, name: g.name, owner_id: g.owner_id, quiet: g.quiet, blocked: false }, people: g.people, messages: g.messages.filter((m) => !p_after || at(m.created_at) > at(p_after) - 5000) };
      },
      group_friends: ({ p_group }) => friends.map((f) => ({ ...f, state: groups.find((g) => g.id === p_group)?.people.some((p) => p.id === f.id) ? "in" : null })),
      group_start: ({ p_who = [] }) => ({ id: uuid(9101), added: p_who, refused: [] }),
      group_add: ({ p_who = [] }) => ({ id: uuid(9101), added: p_who, refused: [] }),
      group_say: () => uuid(9299),
      messages_waiting: () => 2,
      // Nobody is invited to the Android test here (scripts/looks/test-invite.mjs answers this itself).
      my_test_invite: () => null,
      // The counts, and what a look sets to arrive next (scripts/looks/alerts.mjs answers this itself).
      whats_waiting: () => ({ at: new Date().toISOString(), messages: 2, notes: notifications.filter((n) => !n.read_at).length, from: ["Demo Listener", "Demo crew"], kinds: [...new Set(notifications.filter((n) => !n.read_at).map((n) => n.kind))], news: [] }),
    },
    mockRoutes: [
      ["home-feed-repost", "/", "Demo words: the second verse is why."],
      ["home-feed-songs", "/", "added 14 songs"],
      ["home-feed-likes", "/", "liked 2 songs"],
      ["home-feed-playlist", "/", "Demo playlist: kitchen floor"],
      ["song-repost", `/songs/${uuid(702)}`, "Repost"],
      ["post-repost", `/posts/${uuid(804)}`, "Demo words: the second verse is why."],
      ["playlist-together", `/playlists/${uuid(1105)}`, "Built with"],
      ["playlist-invite", `/playlists/${uuid(1106)}`, "wants you to build this playlist together."],
      ["playlist-own-people", `/playlists/${uuid(1101)}`, "Build it with friends"],
      ["inbox-groups", "/inbox", "Demo crew"],
      ["group", `/inbox/g/${uuid(9101)}`, "Demo words: that bridge though"],
      ["group-not-in", `/inbox/g/${uuid(9999)}`, "You're not in this group"],
      ["notifications-more", "/notifications", "wants you to build a playlist together:"],
      ["settings-other-people", "/settings", "Who can add you to groups and playlists"],
    ],
    talk,
  };
}
