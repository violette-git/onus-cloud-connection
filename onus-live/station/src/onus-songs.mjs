// The ONUS song list, as every listener's player gets it. One call every 20 seconds, kept in memory; if ONUS does not
// answer, the list we have goes on (it reaches about 20 minutes ahead) and the station's safety file covers the rest.
export function readList(data, sentAt, gotAt, site, channel) {
  if (!data || !Array.isArray(data.items)) throw new Error('ONUS sent a song list this station does not understand.');
  const skew = Number(data.server_now_ms) - (sentAt + gotAt) / 2, fix = (ms) => Math.round(ms - skew); // onto this computer's clock
  return data.items.filter((i) => i?.track && i.ends_ms > i.starts_ms).map((i) => {
    const k = i.track, key = k.content_type === 'audio/wav' && k.car_audio_key ? k.car_audio_key : k.audio_key, host = i.kind === 'host';
    return { id: `${i.kind}-${i.id}`, song_id: host ? '' : k.song_id, title: host ? (i.host?.name || 'ONUS Radio') : k.title, artist: host ? '' : k.handle || '', starts_ms: fix(i.starts_ms), ends_ms: fix(i.ends_ms),
      url: host ? `${site}/radio/host-break?ch=${encodeURIComponent(channel)}&item=${encodeURIComponent(k.id)}&at=${Math.round(i.ends_ms)}&part=line` : `${site}/radio/audio/${key.replace(/^radio\//, '')}` };
  });
}
export function onusSchedule({ supabaseUrl, publishableKey, site = 'https://onus.social', channel = 'onus', everyMs = 20000, log = () => {}, fetch: f = fetch }) {
  let items = [], failed = 0, timer = null;
  async function poll() {
    const sent = Date.now();
    try {
      const r = await f(`${supabaseUrl}/rest/v1/rpc/radio_channel_now`, { method: 'POST', headers: { apikey: publishableKey, 'content-type': 'application/json' }, body: JSON.stringify({ p_channel: channel }), signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error('answer ' + r.status); const fresh = readList(await r.json(), sent, Date.now(), site, channel), now = Date.now();
      // keep what is on right now as we first saw it: a clock estimate that moves by a few ms must not restart the song
      const known = new Map(items.map((i) => [i.id, i])); items = fresh.map((i) => { const o = known.get(i.id); return o && Math.abs(o.starts_ms - i.starts_ms) < 250 ? { ...i, starts_ms: o.starts_ms, ends_ms: Math.abs(o.ends_ms - i.ends_ms) < 250 ? o.ends_ms : i.ends_ms } : i; });
      const past = [...known.values()].filter((i) => i.ends_ms > now - 60000 && i.ends_ms <= fresh[0]?.starts_ms + 250 && !fresh.some((x) => x.id === i.id)); items = [...past, ...items]; if (failed) log('info', 'ONUS answers again.'); failed = 0;
    } catch (e) { if (++failed === 3) log('warn', 'ONUS does not answer, playing on with the list we have: ' + e.message); }
  }
  const schedule = (from, to) => items.filter((i) => i.ends_ms > from && i.starts_ms < to).sort((a, b) => a.starts_ms - b.starts_ms);
  schedule.start = async () => { await poll(); timer = setInterval(poll, everyMs); }; schedule.stop = () => clearInterval(timer); schedule.poll = poll; return schedule;
}
