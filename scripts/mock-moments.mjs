// Labeled demo data for lyric cards and moment comments. Local checks and the mock preview only.
// Three comments on Porch Light (uuid 701) point at a second of the song, and so does the one buried by votes.
// Porch Light (Demo You's own) and Night Bus Home (someone else's) have lyrics.
export function mock_moments({ uuid, comments }) {
  const at = { [uuid(1001)]: 12000, [uuid(1008)]: 41000, [uuid(1010)]: 95000, [uuid(1011)]: 50000 };
  for (const c of comments) c.at_ms = at[c.id] ?? null;
  const lyrics = [
    "[Verse 1]\nDemo porch light hums all night\nMoths write their names on it\nI count the cars that are not yours\nLeave it on\n\n[Chorus]\nDemo keys in my left shoe\nThe kettle knows my walk\nYou said ten minutes, that was June, and I have been standing here with two cups and one coat ever since then\nThe neighbors learned the tune by heart, they hum it over the fence and nobody asks me who it was for\n(leave it on)\n\n[Outro]\nLeave it on",
    "[Verse 1]\nDemo night bus smells of rain and oranges\nThe driver hums the wrong song right\n\n[Chorus]\nTake the long way\nTake the long way home",
  ];
  return {
    tables: { song_lyrics: [701, 702].map((n, i) => ({ song_id: uuid(n), lyrics: lyrics[i] })) },
    mockRoutes: [
      ["song-lyric-card", `/songs/${uuid(702)}`, "Make a lyric card"],
      ["song-moment-chip", `/songs/${uuid(701)}`, "1:35"],
      ["song-moment-sort", `/songs/${uuid(701)}`, "By moment"],
    ],
  };
}
