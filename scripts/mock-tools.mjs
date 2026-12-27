// Labeled demo data for albums, press kits (/u/x/press), two versions (/versions) and an artist's numbers (/stats). Local checks only.
export const toolsDemo = {
  kitLive: true,
  reset() {
    Object.assign(this, { kitLive: true, kit: null, tests: null, noSongs: false });
  },
  kit: null,
  tests: null,
  noSongs: false,
};

export function mock_tools({ uuid, iso, songs, ME, P2 }) {
  const song = (id) => {
    const s = songs.find((x) => x.id === uuid(id));
    return { id: s.id, title: s.title, cover_url: null, made_with: s.made_with, model_version: s.model_version, ai_level: s.ai_level, suno_url: s.suno_url, suno_song_id: s.suno_song_id, source_url: s.source_url, genres: s.genres, owner_id: s.owner_id };
  };
  const mineIds = songs.filter((s) => s.owner_id === ME.id).map((s) => s.id);
  const people = { [ME.handle.toLowerCase()]: ME, [P2.handle.toLowerCase()]: P2 };
  const kitOf = (who) => {
    const own = who === ME;
    const k = own ? toolsDemo.kit : null;
    return {
      mine: own, live: own ? (k ? k.live : toolsDemo.kitLive) : true,
      one_line: k ? k.one_line || null : "Demo line: slow funk made after midnight.", about: k ? k.about || null : "Demo text: Demo You writes songs on a porch.\n\nThe demo songs here are made up.", contact: k ? k.contact || null : "demo@example.com",
      profile: { id: who.id, handle: who.handle, display_name: who.display_name, bio: "Demo bio.", avatar_url: null, banner_url: null, genres: ["Soul", "Funk"], links: ["https://example.com/demo"], location: "Demo City", created_at: iso(60 * 24 * 40) },
      songs_total: own ? mineIds.length : 4, aired: 24, founding: own ? 7 : null, awards: [{ label: "Challenge winner", title: "Demo challenge: rain" }],
      songs: (k?.songs?.length ? k.songs : own ? mineIds.slice(0, 3) : [uuid(702)]).map((id) => song(Number(id.slice(-12)))), picked: k?.songs ?? [],
    };
  };
  const T1 = uuid(6101), T2 = uuid(6102);
  const file = (n) => ({ key: `radio/demo-${n}.mp3`, duration_ms: 184000 });
  const all = () => (toolsDemo.tests ??= {
    [T1]: { id: T1, mine: false, open: true, closes_at: iso(-60 * 24 * 9), artist: { handle: P2.handle, display_name: P2.display_name }, pick: null, a: 702, b: 704, votes: { a: 7, b: 3 }, why: {} },
    [T2]: { id: T2, mine: true, open: true, closes_at: iso(-60 * 24 * 4), artist: { handle: ME.handle, display_name: ME.display_name }, pick: null, a: 701, b: 703, votes: { a: 12, b: 5 }, why: { "a:voice": 8, "a:beat": 3, "b:energy": 4 } },
  });
  const show = (t) => {
    if (!t) return null;
    const seen = t.mine || t.pick || !t.open;
    const side = (s) => ({ side: s, file: file(s), song: seen ? song(t[s]) : null });
    return { id: t.id, mine: t.mine, open: t.open, closes_at: t.closes_at, artist: t.artist, sides: t.mine ? [side("a"), side("b")] : [side("b"), side("a")], pick: t.pick, votes: t.mine ? t.votes.a + t.votes.b : null, result: seen ? t.votes : null, why: t.mine ? t.why : null };
  };
  const stats = ({ p_days = 30 }) => {
    const days = Number(p_days);
    const by_day = Array.from({ length: days }, (_, i) => ({ d: iso(60 * 24 * (days - 1 - i)).slice(0, 10), n: i % 7 === 3 ? -1 : i % 5 === 0 ? 0 : 6 + ((i * 13) % 31) }));
    const rows = mineIds.slice(0, 3).map((id, i) => ({ id, title: songs.find((s) => s.id === id).title, cover_url: null, plays: [212, 41, -1][i], radio: [18, -1, 0][i], aired: [9, 3, 0][i], likes: [14, 2, 1][i], comments: [6, 0, 0][i], kept: [3, 1, 0][i] }));
    return { days, plays: by_day.reduce((a, x) => a + Math.max(0, x.n), 0), radio: 21, aired: 12, likes: 17, comments: 6, kept: 4, followers: 3, where: { onus: 219, sites: -1, other: 38 }, by_day, songs: toolsDemo.noSongs ? [] : rows, songs_total: toolsDemo.noSongs ? 0 : mineIds.length };
  };
  const ALBUM = uuid(1111);
  return {
    playlists: [{ id: ALBUM, owner_id: ME.id, title: "Demo album: porch nights", description: "Demo liner notes. Written on the steps, one take each.", created_at: iso(60 * 24 * 3), kind: "album", released_on: iso(60 * 24 * 2).slice(0, 10), cover_song_id: null }],
    playlistSongs: mineIds.slice(0, 3).map((id, i) => ({ playlist_id: ALBUM, song_id: id, position: i + 1 })),
    rpcs: {
      my_stats: stats,
      press_kit: ({ p_handle }) => { const who = people[String(p_handle).toLowerCase()]; return who ? kitOf(who) : null; },
      press_kit_save: (a) => { toolsDemo.kit = { live: a.p_live, one_line: a.p_one_line, about: a.p_about, contact: a.p_contact, songs: a.p_songs }; return null; },
      version_list: () => ({
        open: Object.values(all()).filter((t) => !t.mine && t.open).map((t) => ({ id: t.id, ...t.artist, closes_at: t.closes_at, picked: Boolean(t.pick) })),
        mine: Object.values(all()).filter((t) => t.mine).map((t) => ({ id: t.id, open: t.open, closes_at: t.closes_at, a: song(t.a).title, b: song(t.b).title, votes: t.votes.a + t.votes.b })),
        can: mineIds.map((id) => ({ id, title: songs.find((s) => s.id === id).title })),
      }),
      version_get: ({ p_id }) => show(all()[p_id]),
      version_vote: ({ p_id, p_pick }) => { const t = all()[p_id]; t.pick = p_pick; t.votes = { ...t.votes, [p_pick]: t.votes[p_pick] + 1 }; return show(t); },
      version_start: ({ p_a, p_b }) => { const id = uuid(6103); all()[id] = { ...all()[T2], id, a: Number(p_a.slice(-12)), b: Number(p_b.slice(-12)), votes: { a: 0, b: 0 }, why: {} }; return id; },
      version_close: ({ p_id }) => { all()[p_id].open = false; return show(all()[p_id]); },
    },
    mockRoutes: [
      ["album", `/playlists/${ALBUM}`, "Demo album: porch nights"],
      ["press-kit", `/u/${ME.handle}/press`, "Demo line: slow funk"],
      ["press-kit-other", `/u/${P2.handle}/press`, "Start here"],
      ["stats", "/stats", "Your numbers"],
      ["versions", "/versions", "Waiting for your ear"],
      ["version-pick", `/versions/${T1}`, "Your pick"],
      ["version-mine", `/versions/${T2}`, "A clear winner"],
    ],
    liveRoutes: [["versions", "/versions"], ["version", `/versions/${T1}`], ["press-kit", "/u/nobody/press"]],
  };
}
