// Labeled demo data for first plays, artist hours, song battles and release plans. Local checks only.
export const hoursDemo = { reset() { Object.assign(this, { mine: [], picked: null, waiting: null, empty: false, reminded: false }); }, mine: [], picked: null, waiting: null, empty: false, reminded: false };

export function mock_hours({ uuid, iso, songs, ME, P2, P3 }) {
  const people = new Map([ME, P2, P3].map((p) => [p.id, p]));
  const song = (id) => {
    const s = songs.find((x) => x.id === id);
    const p = people.get(s.owner_id) ?? P2;
    return { id: s.id, title: s.title, cover_url: null, made_with: s.made_with, model_version: s.model_version, ai_level: s.ai_level, owner_id: s.owner_id, handle: p.handle, display_name: p.display_name, duration_ms: 190000 };
  };
  const all = songs.filter((s) => people.has(s.owner_id)).map((s) => s.id);
  const mine = songs.filter((s) => s.owner_id === ME.id).map((s) => s.id);
  const theirs = songs.filter((s) => s.owner_id === P2.id).map((s) => s.id);
  const who = (p) => ({ handle: p.handle, display_name: p.display_name, avatar_url: null });
  // Whole hours from tomorrow 10 AM on.
  const start = new Date(); start.setDate(start.getDate() + 1); start.setHours(10, 0, 0, 0);
  const hour = (d, h) => { const x = new Date(start); x.setDate(x.getDate() + d); x.setHours(h); return x.toISOString(); };
  const hours = [0, 1, 2, 3].flatMap((d) => [10, 11, 12, 13, 15, 16, 17, 18, 19, 21, 22].map((h) => hour(d, h)));
  const row = (n, kind, at, artist, list, more = {}) => ({ id: uuid(n), kind, at, planned: false, mine: false, artist: artist && who(artist), count: list.length, songs: kind === "takeover" ? [] : list.map(song), reminded: false, ...more });
  const battle = (n, state, more = {}) => ({ id: uuid(n), at: state === "soon" ? hour(0, 20) : iso(state === "open" ? 60 * 3 : 60 * 40), ends_at: iso(state === "over" ? 60 * 16 : -60 * 21), state, mine: false, pick: null, songs: [song(theirs[0]), song(mine[0])], shares: null, winner: null, reminded: false, ...more });
  const PLAN = uuid(6401);
  const day = (n) => { const d = new Date(Date.now() + n * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const step = (n, key, label, due, done = null) => ({ id: uuid(6410 + n), key, label, due_on: day(due), done_at: done });
  return {
    tables: {
      release_plans: [{ id: PLAN, owner_id: ME.id, title: "Demo single: Porch Light", song_id: null, release_on: day(9), created_at: iso(600), steps: [
        step(1, "finish", "Finish the song and its cover", -3, iso(60 * 50)), step(2, "press", "Bring your press kit up to date", 0), step(3, null, "Demo step: call the drummer", 3),
        step(4, "first_play", "Book its first play on ONUS Radio", 7), step(5, "share", "Release day: share the song, the clip and the time of its first play", 9), step(6, "swap", "Get three reviews", 12)] }],
      release_steps: [],
    },
    rpcs: {
      radio_specials: () => hoursDemo.empty ? { now: null, next: [] } : ({
        now: row(6301, "takeover", iso(20), P2, all.slice(0, 14), { planned: true }),
        next: [row(6302, "first_play", hour(0, 12), P3, [theirs[1] ?? theirs[0]], { reminded: hoursDemo.reminded }), row(6303, "battle", hour(0, 20), null, [theirs[0], mine[0]])],
      }),
      radio_remind: ({ p_on }) => (hoursDemo.reminded = p_on),
      radio_booth: () => ({ hours, mine: hoursDemo.mine, fresh: hoursDemo.empty ? [] : mine.slice(0, 2).map(song), songs: hoursDemo.empty ? [] : mine.map(song), takeover_from: null, waiting: hoursDemo.waiting }),
      radio_pickable: ({ p_q }) => all.map(song).filter((s) => !p_q || `${s.title} ${s.handle}`.toLowerCase().includes(p_q.toLowerCase())),
      radio_book: ({ p_kind, p_songs, p_at }) => { const id = uuid(6304); hoursDemo.mine = [{ ...row(6304, p_kind, p_at, ME, p_songs), mine: true, songs: p_songs.map(song) }]; return id; },
      radio_unbook: () => { hoursDemo.mine = []; return null; },
      battle_list: () => hoursDemo.empty ? [] : [battle(6310, "soon"), battle(6311, "open", hoursDemo.picked ? { pick: hoursDemo.picked, shares: [58, 42] } : {}), battle(6312, "over", { songs: [song(theirs[1] ?? theirs[0]), song(mine[1])], shares: [36, 64], winner: mine[1] }), battle(6313, "over", { songs: [song(mine[0]), song(theirs[0])] })],
      battle_vote: ({ p_song }) => { hoursDemo.picked = p_song; return battle(6311, "open", { pick: p_song, shares: [58, 42] }); },
      battle_enter: ({ p_song }) => { hoursDemo.waiting = { id: uuid(6320), song: song(p_song) }; return null; },
      battle_leave: () => { hoursDemo.waiting = null; return null; },
      release_create: () => PLAN, release_move: () => null, release_step_add: () => uuid(6420),
    },
    mockRoutes: [["battles", "/battles", "Vote now"], ["radio-hours", "/radio-hours", "Which song?"], ["releases", "/releases", "Demo single: Porch Light"]],
    liveRoutes: [["battles", "/battles"]],
  };
}
