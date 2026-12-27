// Labeled demo data for review swaps (/swap) and the founding artist badge. Local checks and the mock preview only.
// The functions keep the same rules as the migration, so a look can put a song in line, review and be refused.
// swapDemo.reset("owes" | "even" | "new" | "empty" | "rest") picks where the demo person stands; MOCK_SWAP does it for node.
const FROM_ENV = typeof process !== "undefined" ? process.env?.MOCK_SWAP : undefined;

export const swapDemo = {
  state: FROM_ENV ?? "owes",
  /** True hands songs out "just now", so Send waits the full 45 seconds. */
  fresh: false,
  /** A message swap_send refuses with, once. */
  refuseOnce: null,
  foundingLeft: 93,
  reset(state = "owes") {
    Object.assign(this, { state, fresh: false, refuseOnce: null, foundingLeft: 93, desk: null });
  },
  desk: null,
};

export function mock_swap({ uuid, iso, songs, ME, P2, P3 }) {
  const song = (id) => {
    const s = songs.find((x) => x.id === uuid(id));
    return { id: s.id, title: s.title, cover_url: null, made_with: s.made_with, model_version: s.model_version, ai_level: s.ai_level, suno_url: s.suno_url, suno_song_id: s.suno_song_id, source_url: s.source_url, genres: s.genres, owner_id: s.owner_id };
  };
  const review = (n, who, mins, works, change, at_ms, helpful = false) => ({ id: uuid(n), works, change, at_ms, sent_at: iso(mins), helpful, handle: who.handle, display_name: who.display_name, avatar_url: null });
  const P4 = { handle: "demo_newcomer", display_name: "Demo Newcomer" };
  const inHand = () => [
    review(4511, P2, 60 * 4, "Demo review: the verse sits right in the pocket, and the vocal is close and warm.", "Demo review: the last chorus comes back too soon. Give it four more bars to breathe.", 83000, true),
    review(4512, P3, 95, "Demo review: I hummed the hook after one listen. That low harmony is the best part.", "Demo review: the intro is long for a song this short. I would start on the first line.", null),
  ];
  const third = () => review(4513, P4, 30, "Demo review: the porch sounds under the bridge made me look up from my work.", "Demo review: the bass covers the kick around the second verse. Turn one of them down.", 121000);
  const entry = (n, id, reviews, closed) => ({ id: uuid(n), song: song(id), ask: "Demo question: does the second chorus come too late?", wanted: 3, created_at: iso(60 * 26), closed_at: closed ? iso(25) : null, reviews });

  const desk = () => {
    if (swapDemo.desk) return swapDemo.desk;
    const st = swapDemo.state;
    const sent = st === "new" ? [] : st === "owes" ? [entry(4501, 701, inHand(), false)] : [entry(4501, 701, [...inHand(), third()], true)];
    return (swapDemo.desk = { given: st === "new" ? 0 : st === "owes" ? 1 : 3, sent, line: st === "empty" || st === "rest" ? [] : [[4521, 702, "Demo question: is the drop worth the wait?"], [4522, 709, null], [4523, 704, "Demo question: which line should go?"]], held: null, next: 4530 });
  };
  const owed = (d) => Math.max(0, 3 * d.sent.length - d.given);
  const mine = () => {
    const d = desk();
    return {
      given: d.given,
      owed: owed(d),
      waiting: d.line.length,
      songs: d.sent,
      can_add: songs.filter((s) => s.owner_id === ME.id && !d.sent.some((w) => w.song.id === s.id && !w.closed_at)).map((s) => ({ id: s.id, title: s.title })),
    };
  };
  const refuse = (message) => ({ __error: { code: "P0001", message } });

  return {
    rpcs: {
      founding_left: () => swapDemo.foundingLeft,
      swap_mine: () => mine(),
      swap_add: (args) => {
        const d = desk();
        const left = owed(d);
        if (left > 0) return refuse(`Give ${left} more ${left === 1 ? "review" : "reviews"} first, then your next song goes in line`);
        const own = songs.find((s) => s.id === args.p_song && s.owner_id === ME.id);
        if (!own) return refuse("You can only send your own songs");
        if (d.sent.some((w) => w.song.id === own.id && !w.closed_at)) return refuse("This song is already in line");
        const n = Number(own.id.slice(-12));
        d.sent = [{ ...entry(d.next++, n, [], false), ask: args.p_ask ?? null, created_at: new Date().toISOString() }, ...d.sent];
        return mine();
      },
      swap_close: (args) => {
        const w = desk().sent.find((x) => x.id === args.p_swap && !x.closed_at);
        if (!w) return refuse("This song is not in line");
        w.closed_at = new Date().toISOString();
        return mine();
      },
      swap_next: (args) => {
        const d = desk();
        if (swapDemo.state === "rest") return { rest: true };
        const skip = args.p_skip ?? [];
        const pick = d.line.find(([n]) => !skip.includes(uuid(n)));
        if (!pick) return null;
        const id = uuid(pick[0]);
        if (d.held?.id !== id) d.held = { id, at: Date.now() - (swapDemo.fresh ? 0 : 60000) };
        return { id, ask: pick[2], song: song(pick[1]), claimed_at: new Date(d.held.at).toISOString() };
      },
      swap_send: (args) => {
        const d = desk();
        if (swapDemo.refuseOnce) {
          const why = swapDemo.refuseOnce;
          swapDemo.refuseOnce = null;
          return refuse(why);
        }
        if (d.held?.id !== args.p_swap) return refuse("This song is no longer in line. Take the next one");
        if (Date.now() - d.held.at < 45000) return refuse("Listen a little longer first");
        if ([args.p_works, args.p_change].some((t) => (t ?? "").trim().length < 40)) return refuse("Write at least 40 characters in both boxes");
        d.line = d.line.filter(([n]) => uuid(n) !== args.p_swap);
        d.held = null;
        d.given += 1;
        return mine();
      },
      swap_helpful: (args) => {
        for (const w of desk().sent) for (const r of w.reviews) if (r.id === args.p_review) r.helpful = args.p_on;
        return args.p_on;
      },
      swap_report: (args) => {
        for (const w of desk().sent) {
          if (!w.reviews.some((r) => r.id === args.p_review)) continue;
          w.reviews = w.reviews.filter((r) => r.id !== args.p_review);
          w.closed_at = null;
        }
        return mine();
      },
    },
    badges: [
      { profile_id: ME.id, kind: "founding_artist", label: "Founding artist", challenge_id: null, challenge_title: null, rank: 7, song_id: null, awarded_at: iso(60 * 24 * 30) },
      { profile_id: P3.id, kind: "founding_artist", label: "Founding artist", challenge_id: null, challenge_title: null, rank: 100, song_id: null, awarded_at: iso(60 * 24 * 9) },
    ],
    notifications: [
      { id: uuid(4541), user_id: ME.id, actor_id: P3.id, kind: "swap_review", song_id: uuid(701), post_id: null, topic_id: null, request_id: null, collab_id: null, read_at: iso(80), created_at: iso(95) },
      { id: uuid(4542), user_id: ME.id, actor_id: P2.id, kind: "swap_thanks", song_id: uuid(703), post_id: null, topic_id: null, request_id: null, collab_id: null, read_at: iso(100), created_at: iso(130) },
    ],
    mockRoutes: [
      ["swap", "/swap", "Give 2 more reviews and your next song can go in line."],
      ["swap-reviews", "/swap", "Demo review: I hummed the hook after one listen."],
      ["swap-owed-button", "/swap", "Give 2 reviews first"],
      ["swap-asked", `/swap?song=${uuid(701)}`, "is already in line"],
      ["swap-notification", "/notifications", "reviewed your song"],
      ["swap-thanks", "/notifications", "found your review helpful"],
      ["swap-song-owner", `/songs/${uuid(701)}`, "Get three reviews"],
      ["swap-make", "/make", "Review swap"],
      ["profile-badge-founding", `/u/${ME.handle}`, "No. 7"],
      ["profile-badge-founding-share", `/u/${ME.handle}`, "Share my badge"],
      ["profile-badge-founding-other", `/u/${P3.handle}`, "No. 100"],
    ],
    liveRoutes: [["swap", "/swap"]],
  };
}
