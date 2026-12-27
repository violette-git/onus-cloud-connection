// Labeled demo data for "While you were away", "Your days" and the listening history. Local checks and the mock preview
// only. The functions keep the rules of the migration, so a look can turn the history on, listen, and delete it.
export const listeningDemo = {
  /** How many songs aired while they were gone. */
  aired: 23,
  /** Days so far, and the days with a guess. */
  days: 10,
  guessDays: 6,
  today: true,
  /** On since (ISO time), or null. */
  on: null,
  /** [{ song, channel, seconds, plays, day }] */
  rows: [],
  /** Everything history_add was asked to keep, as sent. */
  sent: [],
  /** Refuses the next call of this name with a message, once: { history_set: "..." } */
  refuse: {},
  reset(more = {}) {
    Object.assign(this, { aired: 23, days: 10, guessDays: 6, today: true, on: null, rows: [], sent: [], refuse: {}, ...more });
  },
};
const MARKS = [3, 7, 14, 30, 50, 75, 100, 150, 200, 300, 365, 500, 730, 1000];
const day = (back) => new Date(Date.now() - back * 86_400_000).toISOString().slice(0, 10);

export function mock_listening({ uuid, songs, people }) {
  const d = listeningDemo;
  const song = (id) => songs.find((s) => s.id === id);
  const who = (s) => people.find((p) => p.id === s.owner_id);
  const tags = (s) => ({ title: s.title, cover_url: null, made_with: s.made_with, model_version: s.model_version, ai_level: s.ai_level });
  const said = (name) => {
    const message = d.refuse[name];
    delete d.refuse[name];
    return message ? { __error: { code: "P0001", message } } : null;
  };
  const kept = (n, minutes, plays, channel, back) => ({ song: uuid(n), channel, seconds: minutes * 60, plays, day: day(back) });
  /** A month of listening, for a summary with something in it. */
  d.month = () => [kept(702, 96, 24, "", 1), kept(701, 61, 17, "beats", 2), kept(704, 44, 11, "onus", 2), kept(703, 31, 9, "drift", 5), kept(709, 18, 5, "", 9), kept(706, 12, 3, "onus", 12)];
  const sum = (list, of) => list.reduce((n, x) => n + of(x), 0);
  const stations = { onus: "ONUS Radio", beats: "ONUS Beats", drift: "ONUS Drift", heavy: "ONUS Heavy" };
  const group = (key) => [...new Set(d.rows.map((r) => r[key]).filter(Boolean))].map((k) => [k, d.rows.filter((r) => r[key] === k)]).sort((a, b) => sum(b[1], (r) => r.seconds) - sum(a[1], (r) => r.seconds));

  return {
    rpcs: {
      radio_missed: (args) => {
        const since = Math.max(Date.parse(args.p_since), Date.now() - 48 * 3_600_000);
        const list = [702, 703, 704, 701, 709, 706].map((n) => song(uuid(n))).slice(0, Math.min(d.aired, args.p_limit ?? 6));
        const gap = (Date.now() - since) / (list.length + 1);
        return {
          since: new Date(since).toISOString(),
          aired: d.aired,
          songs: list.map((s, i) => ({ song_id: s.id, handle: who(s).handle, display_name: who(s).display_name, ...tags(s), at: new Date(since + gap * (i + 1)).toISOString(), likes: 9 - i })),
        };
      },
      my_days: () => ({
        total: d.days,
        guess_days: d.guessDays,
        today: d.today,
        month: Math.min(d.days, 9),
        week: [6, 5, 4, 3, 2, 1, 0].map((back) => ({ day: day(back), on: back === 0 ? d.today : back !== 2 && back !== 5 && d.days > back })),
        next: MARKS.find((m) => m > d.days) ?? null,
      }),
      history_set: (args) => {
        const no = said("history_set");
        if (no) return no;
        d.on = args.p_on ? (d.on ?? new Date().toISOString()) : null;
        return args.p_on === true;
      },
      history_add: (args) => {
        const no = said("history_add");
        if (no) return no;
        d.sent.push(...(args.p_heard ?? []));
        if (!d.on) return 0;
        const ok = (args.p_heard ?? []).filter((h) => song(h.song) && h.seconds >= 10 && h.at >= Date.parse(d.on));
        for (const h of ok) {
          const same = d.rows.find((r) => r.song === h.song && r.channel === h.channel && r.day === day(0));
          if (same) Object.assign(same, { seconds: same.seconds + h.seconds, plays: same.plays + 1 });
          else d.rows.push({ song: h.song, channel: h.channel, seconds: h.seconds, plays: 1, day: day(0) });
        }
        return ok.length;
      },
      history_clear: () => {
        const no = said("history_clear");
        if (no) return no;
        d.rows = [];
        return null;
      },
      history_mine: () => ({
        on_since: d.on,
        kept: d.rows.length > 0,
        minutes: Math.floor(sum(d.rows, (r) => r.seconds) / 60),
        songs: group("song").length,
        days: new Set(d.rows.map((r) => r.day)).size,
        top_songs: group("song").slice(0, 5).map(([id, rows]) => ({ song_id: id, handle: who(song(id)).handle, ...tags(song(id)), plays: sum(rows, (r) => r.plays), minutes: Math.floor(sum(rows, (r) => r.seconds) / 60) })),
        top_channels: group("channel").slice(0, 3).map(([id, rows]) => ({ id, name: stations[id] ?? id, minutes: Math.floor(sum(rows, (r) => r.seconds) / 60) })),
      }),
    },
    mockRoutes: [
      ["home-days", "/", "4 days to 14"],
      ["profile-days", `/u/${people[0].handle}`, "Your days"],
      ["settings-history", "/settings", "Keep my listening history"],
      ["privacy-history", "/privacy", "Your listening history, if you want one"],
      ["play-guess-days", "/play", "every day you play adds up"],
    ],
  };
}
