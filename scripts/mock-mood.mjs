// Labeled demo data for mood radio, smooth blends and the year. Local checks only.
export const moodDemo = { history: true };
/** Every demo song has a file, a made-up sound and beats at 120 a minute. */
export function feelsFor(ids, seconds = 60) {
  return Object.fromEntries(ids.map((id, i) => [id, [12000, 80, (i * 37) % 100, (i * 53) % 100, 0, 500, seconds * 1000 - 300, seconds * 1000 - 500]]));
}
export function mock_mood({ uuid, songs, ME, P2, P3 }) {
  const by = (id) => [ME, P2, P3].find((p) => p.id === id) ?? P2;
  const top = (id, minutes) => { const s = songs.find((x) => x.id === id); return { id, title: s.title, handle: by(s.owner_id).handle, cover_url: null, made_with: s.made_with, model_version: s.model_version, ai_level: s.ai_level, plays: 9, minutes }; };
  return {
    rpcs: {
      year_mine: ({ p_year }) => ({
        year: p_year, on_since: moodDemo.history ? `${p_year}-02-01T00:00:00Z` : null,
        heard: moodDemo.history ? { minutes: 4821, songs: 212, artists: 31, days: 143, since: `${p_year}-02-01`, months: [0, 210, 340, 500, 480, 390, 610, 455, 520, 430, 476, 410], best_day: { day: `${p_year}-07-04`, minutes: 187 }, channel: "ONUS Radio", top_songs: [top(uuid(702), 160), top(uuid(703), 121), top(uuid(701), 90)], top_artists: [{ handle: P2.handle, name: P2.display_name, avatar_url: null, minutes: 700 }, { handle: P3.handle, name: P3.display_name, avatar_url: null, minutes: 320 }] } : null,
        made: { songs: 6, likes: 41, followers: 12, comments: 33, top: { id: uuid(701), title: "Demo song: Porch Light", likes: 19 } },
      }),
    },
    mockRoutes: [["mood", "/mood", "Wake me up"], ["year", "/year", "What you made"]],
  };
}
