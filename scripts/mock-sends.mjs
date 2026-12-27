// Labeled demo data for songs sent in messages and tags in comments. Local checks and the mock preview only.
export function mock_sends({ uuid, iso, songs, profiles, ME, P2, P3, P4, comments, messages }) {
  const person = (p) => ({ id: p.id, handle: p.handle });
  const by = (n) => comments.find((c) => c.id === uuid(n));
  for (const c of comments) c.tags = [];
  // Five levels deep, so an alert has something to open.
  by(1006).body += " @demo_creator, you hear it too?";
  by(1006).tags = [{ handle: "demo_creator", user: person(P2) }];
  // Tagged under an older handle: it still leads to Demo You.
  by(1003).body += " @old_demo_name, hear this one.";
  by(1003).tags = [{ handle: "old_demo_name", user: person(ME) }];

  const song = (n) => songs.find((s) => s.id === uuid(n));
  for (const m of messages) Object.assign(m, { song_id: null, has_song: false });
  messages.push(
    { id: uuid(604), sender_id: P2.id, recipient_id: ME.id, body: "Demo words: the second verse is you on a Monday.", song_id: uuid(702), has_song: true, created_at: iso(55), read_at: iso(54) },
    { id: uuid(606), sender_id: P2.id, recipient_id: ME.id, body: "Demo words: and this one.", song_id: null, has_song: true, created_at: iso(50), read_at: iso(49) },
    { id: uuid(605), sender_id: ME.id, recipient_id: P2.id, body: "", song_id: song(703).id, has_song: true, created_at: iso(40), read_at: null },
  );
  const notice = (n, actor, more) => ({ id: uuid(n), user_id: ME.id, actor_id: actor.id, kind: "tag", song_id: null, post_id: null, topic_id: null, request_id: null, collab_id: null, read_at: null, ...more });
  const friends = [
    { ...P2, friend: true, sent: false },
    { ...P3, friend: true, sent: true },
    { ...P4, friend: false, sent: false },
    ...["Ada Quill", "Bram", "Cleo Marsh", "Demo friend with a very long name that has to be cut"].map((display_name, i) => ({ id: uuid(6700 + i), handle: `demo_friend_${i + 1}`, display_name, avatar_url: null, friend: true, sent: false })),
  ];
  return {
    notifications: [notice(1530, P3, { post_id: uuid(801), comment_id: uuid(1003), created_at: iso(29) }), notice(1531, P2, { song_id: uuid(701), comment_id: uuid(1006), created_at: iso(79) })],
    tables: { social_prefs: [] },
    rpcs: {
      song_friends: () => friends,
      // Demo Newcomer turned songs off after the list was drawn.
      send_song: ({ p_to = [] }) => ({ sent: p_to.filter((x) => x !== P4.id), refused: p_to.filter((x) => x === P4.id).map((id) => ({ id, why: "This person isn't taking songs right now." })) }),
      tag_people: ({ p_q = "" }) => profiles.filter((p) => p.id !== ME.id && (p.handle.startsWith(p_q.toLowerCase()) || p.display_name.toLowerCase().split(" ").some((w) => w.startsWith(p_q.toLowerCase())))).map(({ id, handle, display_name, avatar_url }) => ({ id, handle, display_name, avatar_url })),
    },
    mockRoutes: [
      ["inbox-thread-song", `/inbox/${P2.handle}`, "Demo song: Night Bus Home"],
      ["inbox-thread-song-gone", `/inbox/${P2.handle}`, "This song isn't on ONUS right now."],
      ["song-send", `/songs/${uuid(702)}`, "Send to a friend"],
      ["song-comment-tag", `/songs/${uuid(701)}`, "@demo_creator"],
      ["post-comment-tag", `/posts/${uuid(801)}`, "Remove my tag"],
      ["notifications-tag", "/notifications", "tagged you in a comment on"],
      ["settings-songs-and-tags", "/settings", "Who can tag you in comments"],
    ],
  };
}
