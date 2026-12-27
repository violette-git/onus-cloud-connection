// Labeled demo data for the player on other websites. Local checks and the mock preview only. Demo Creator has said
// yes to other websites; Demo You has not until the switch is turned on (site_player_set changes these rows).
export const HOSTILE_SONG = 799;

export function mock_embed({ uuid, ME, P2, songs, radioTracks, radioChannelNow }) {
  const allowed = [
    { user_id: P2.id, site_player: true, site_player_at: "2026-12-20T12:00:00Z" },
    { user_id: ME.id, site_player: false, site_player_at: null },
  ];
  const keys = [{ id: uuid(9890), name: "Demo app: radio light", hint: "x2qd", created_at: "2026-12-20T12:00:00Z", last_used_on: "2026-12-26", calls_today: 96, daily_cap: 1000, off_at: null, off_by: null, reason: null }];
  const yes = (owner) => allowed.some((a) => a.user_id === owner && a.site_player);
  const fileOf = (songId) => radioTracks.find((t) => t.song_id === songId);
  const ownerOf = (songId) => songs.find((s) => s.id === songId)?.owner_id;
  const people = [ME, P2];
  const embedSong = ({ p_song }) => {
    if (p_song === uuid(HOSTILE_SONG))
      return { id: p_song, title: 'Demo <img src=x onerror="window.hacked=1"> & "quotes"', handle: P2.handle, artist: P2.display_name, made_with: "suno", model_version: "v5.5", ai_level: "ai_core", explicit: false, plays: true, key: radioTracks[0].audio_key, duration_ms: 184000 };
    const s = songs.find((x) => x.id === p_song);
    if (!s) return null;
    const file = fileOf(s.id);
    const plays = Boolean(file) && yes(s.owner_id);
    const p = people.find((x) => x.id === s.owner_id) ?? { handle: "demo_listener", display_name: "Demo Listener" };
    return { id: s.id, title: s.title, handle: p.handle, artist: p.display_name, made_with: s.made_with ?? "suno", model_version: s.model_version ?? null, ai_level: s.ai_level ?? null,
      explicit: Boolean(plays && file.explicit), plays, key: plays ? file.audio_key : null, duration_ms: plays ? file.duration_ms : null };
  };
  return {
    rpcs: {
      embed_song: embedSong,
      embed_radio: (args) => {
        const now = radioChannelNow(args.p_channel);
        return { ...now, items: now.items.map((i) => {
          if (yes(ownerOf(i.track.song_id))) return { ...i, plays: true };
          const { audio_key: _key, car_audio_key: _car, ...track } = i.track;
          return { ...i, track, plays: false };
        }) };
      },
      site_player_set: (args) => {
        allowed[1].site_player = args.p_on === true;
        allowed[1].site_player_at = args.p_on ? new Date().toISOString() : null;
        return allowed[1].site_player;
      },
      /* the public API: the switch in Settings and the keys on the developers page */
      public_api_set: (args) => (allowed[1].public_api = args.p_on === true),
      api_keys_mine: () => ({ open: true, per_key_daily: 1000, per_key_minute: 60, max_keys: 2, keys }),
      api_key_create: (args) => {
        const id = uuid(9900 + keys.length);
        keys.unshift({ id, name: args.p_name, hint: "demo", created_at: new Date().toISOString(), last_used_on: null, calls_today: 0, daily_cap: 1000, off_at: null, off_by: null, reason: null });
        return { id, name: args.p_name, hint: "demo", key: `onus_${"demo".repeat(10)}` };
      },
      api_key_revoke: (args) => {
        const k = keys.find((x) => x.id === args.p_id);
        if (k) Object.assign(k, { off_at: new Date().toISOString(), off_by: "owner" });
        return null;
      },
    },
    tables: { artist_permissions: allowed },
    routes: [
      ["settings-site-player", "/settings", "Let my songs play on other websites"],
      ["settings-public-api", "/settings", "Let other apps look up my songs"],
      ["song-embed-other", `/songs/${uuid(702)}`, "Put this on a website"],
      ["song-embed-own", `/songs/${uuid(701)}`, "Put this on a website"],
      ["radio-embed", "/radio", "Put this on a website"],
      ["terms-site-player", "/terms", "on other websites"],
    ],
  };
}
