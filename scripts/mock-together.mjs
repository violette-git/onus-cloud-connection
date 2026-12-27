// Labeled demo data for parties, crews, city scenes, mentors and invites. Local checks only.
export const togetherDemo = { reset() { Object.assign(this, { said: null, crew: null, mentor: null, city: null, none: false, startIn: -30_000, t0: null, askedMentor: null }); }, said: null, crew: null, mentor: null, city: null, none: false, startIn: -30_000 };
export function mock_together({ uuid, iso, songs, ME, P2, P3, radioTracks }) {
  const who = (p) => ({ id: p.id, handle: p.handle, display_name: p.display_name, avatar_url: null });
  const by = (id) => [ME, P2, P3].find((p) => p.id === id) ?? P2;
  const song = (id, charting = true) => { const s = songs.find((x) => x.id === id); return { id: s.id, title: s.title, cover_url: null, made_with: s.made_with, model_version: s.model_version, ai_level: s.ai_level, owner_id: s.owner_id, handle: by(s.owner_id).handle, display_name: by(s.owner_id).display_name, duration_ms: 184000, charting }; };
  const S = [uuid(702), uuid(701), uuid(703)];
  const id = uuid(6601);
  const start = () => (togetherDemo.t0 ??= Date.now()) + togetherDemo.startIn;
  const list = () => { let at = 0; return S.map((x, i) => { const d = radioTracks[i].duration_ms; const row = { ...song(x), at_ms: at, duration_ms: d, audio_key: radioTracks[i].audio_key }; at += d + 1500; return row; }); };
  const card = (n, more) => ({ id: uuid(6600 + n), title: "Demo party: first listen", host: who(P2), starts_at: new Date(start()).toISOString(), ends_at: new Date(start() + 540000).toISOString(), songs: 3, cover: song(S[0]), here: 3, coming: false, ...more });
  const said = () => (togetherDemo.said ??= [
    { id: 1, key: uuid(6611), body: "Demo words: this one is my favorite.", at: iso(2), who: who(P2) },
    { id: 2, key: uuid(6612), body: "Demo words: the voice comes in so softly.", at: iso(1), who: who(P3) },
  ]);
  const crew = () => (togetherDemo.crew ??= { id: uuid(6621), name: "Demo crew: Night Shift", about: "Demo words: slow songs made after midnight.", mine: true, state: "in", people: [{ ...who(ME), state: "in", starter: true }, { ...who(P2), state: "in", starter: false }, { ...who(P3), state: "asked", starter: false }], chart: S.map((s, i) => song(s, i < 2)) });
  const asked = { id: uuid(6622), name: "Demo crew: Porch Lights", about: null, mine: false, state: "asked", people: [{ ...who(P2), state: "in", starter: true }], chart: [song(S[0])] };
  const mentor = () => (togetherDemo.mentor ??= { may: true, offer: null, asks: [{ id: uuid(6631), topic: "mixing", note: "Demo words: how do I keep the voice clear when the drums come in?", state: "asked", at: iso(50), to_me: true, who: who(P3) }] });
  const scene = { key: "demo-city-al", city: "Demo City", region: "AL" };
  return {
    rpcs: {
      party_list: () => (togetherDemo.none ? [] : [card(1, {}), card(2, { title: "Demo party: Sunday slow songs", host: who(P3), starts_at: new Date(Date.now() + 26 * 3600e3).toISOString(), ends_at: new Date(Date.now() + 27 * 3600e3).toISOString(), here: 0 })]),
      party_look: ({ p_after }) => ({ ...card(1, {}), now_ms: Date.now(), start_ms: start(), end_ms: start() + 540000, mine: false, chat_open: true, list: list(), people: [who(P2), who(P3), who(ME)], chat: said().filter((m) => m.id > (p_after ?? 0)), gone: [] }),
      party_create: () => id,
      party_coming: ({ p_on }) => p_on,
      party_say: ({ p_body }) => { const n = said().length + 1; said().push({ id: n, key: uuid(6610 + n), body: p_body, at: iso(0), who: who(ME) }); return n; },
      party_hush: () => null, party_end: () => null, together_report: () => null,
      crew_list: () => (togetherDemo.none ? [] : [crew(), asked]),
      crew_get: ({ p_crew }) => (p_crew === asked.id ? asked : crew()),
      crew_make: () => uuid(6621), crew_ask: () => null, crew_answer: ({ p_yes }) => { asked.state = p_yes ? "in" : null; return null; },
      crew_leave: ({ p_who }) => { crew().people = crew().people.filter((p) => p.id !== p_who); return null; }, crew_end: () => null,
      city_list: () => (togetherDemo.none ? [] : [{ ...scene, artists: 3, top: song(S[0]) }]),
      city_get: ({ p_key }) => (p_key === scene.key ? { ...scene, open: true, mine: false, count: 3, artists: [who(ME), who(P2), who(P3)], chart: S.map((s) => song(s)) } : p_key === "small-town-al" ? { key: p_key, city: "Small Town", region: "AL", open: false, mine: true, count: null, artists: [], chart: [] } : null),
      city_mine: () => togetherDemo.city, city_set: ({ p_city, p_region }) => { togetherDemo.city = p_city ? { key: "small-town-al", city: p_city, region: p_region } : null; return "small-town-al"; },
      mentor_list: ({ p_topic }) => (togetherDemo.none ? [] : [{ ...who(P2), topics: ["mixing", "lyrics"], line: "Demo words: ask me how to leave room for the voice.", room: 2, song: song(S[0]), asked: togetherDemo.askedMentor ?? null }, { ...who(P3), topics: ["covers"], line: null, room: 0, song: null, asked: null }].filter((m) => !p_topic || m.topics.includes(p_topic))),
      mentor_mine: () => mentor(),
      mentor_ask: () => { togetherDemo.askedMentor = "asked"; return null; },
      mentor_offer: ({ p_topics, p_line, p_room, p_open }) => { mentor().offer = { topics: p_topics, line: p_line, room: p_room, open: p_open }; return null; },
      mentor_answer: ({ p_id, p_yes }) => { mentor().asks = mentor().asks.flatMap((a) => (a.id !== p_id ? [a] : p_yes ? [{ ...a, state: "on" }] : [])); return null; },
      mentor_done: ({ p_id }) => { mentor().asks = mentor().asks.filter((a) => a.id !== p_id); return null; },
      invite_chain: () => (togetherDemo.none ? [] : [{ ...who(P2), by: ME.id, step: 1, since: iso(900), songs: 2, song: song(S[0]) }, { ...who(P3), by: P2.id, step: 2, since: iso(500), songs: 0, song: null }]),
      invite_from: () => null, invite_forget: () => null, invite_claim: ({ p_handle }) => { togetherDemo.claimed = p_handle; return true; },
    },
    // A party itself loads after the page is up, so the browser check looks at it, not this list.
    mockRoutes: [["parties", "/parties", "Coming up"], ["crews", "/crews", "Demo crew: Night Shift"], ["crew", `/crews/${uuid(6621)}`, "Who's in"], ["scenes", "/scenes", "Demo City"], ["scene", "/scenes/demo-city-al", "The artists"], ["mentors", "/mentors", "Help someone"], ["invite", "/invite", "Your link"]],
  };
}
