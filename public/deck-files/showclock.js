/* The rules of one guest show, with no clock, sound or screen of its own, so the station, the tests and this
 * page all run the same file. step(show, event, now) answers { show, fx }: the new show and what to do about it.
 * The station is the only one that may call it for real; a guest's page only sends 'join', 'check', 'leave'.
 *
 * phase: booked > door > green > live > ending > over
 *   door    the guest may come in (openMin before the start)
 *   green   the guest is in the green room; checked = the sound check passed
 *   live    the guest's slot is running; holding = the song list is covering for a drop or silence
 *   ending  fading the guest out, song list coming up under it
 */
(function (root) {
  const MIN = 60000;
  const DEFAULTS = { minutes: 90, openMin: 30, warn: [10, 5, 1], fadeSec: 8, dropSec: 6, silenceSec: 10, silenceDb: -50, giveUpMin: 10, delaySec: 10, autoStart: true };
  function make(o) {
    return Object.assign({ phase: 'booked', checked: false, approved: false, connected: false, holding: null, lostAt: null, quietAt: null, warned: [], startedAt: null, endedAt: null, fadeAt: null, why: null, key: null, dumps: 0 }, DEFAULTS, o);
  }
  const endsAt = (s) => s.startAt + s.minutes * MIN;
  const left = (s, now) => Math.max(0, endsAt(s) - now);
  function step(prev, ev, now) {
    const s = Object.assign({}, prev, { warned: prev.warned.slice() }), fx = [];
    const say = (text, level) => fx.push({ do: 'notice', text, level: level || 'info' });
    const air = (to, fadeMs) => fx.push({ do: 'air', to, fadeMs });
    const over = (why, text, level) => {
      if (s.phase === 'over') return;
      s.phase = 'over'; s.why = why; s.endedAt = now; s.holding = null; s.key = null;
      fx.push({ do: 'withdraw_key' }, { do: 'finish_recording' }); say(text, level);
    };
    const hold = (why, text) => { if (s.holding) return; s.holding = why; air('songs', why === 'dropped' ? 300 : 2500); say(text, 'warn'); };
    const back = (text) => { if (!s.holding) return; s.holding = null; s.lostAt = s.quietAt = null; air('guest', 1500); say(text); };
    const goLive = () => { s.phase = 'live'; s.startedAt = now; s.quietAt = null; fx.push({ do: 'start_recording' }); air('guest', 2500); say(s.guest + ' is on air.'); };
    const t = ev.type;
    if (s.phase === 'over') return { show: s, fx };

    if (t === 'stop') { const was = s.phase; over('stopped', was === 'live' || was === 'ending' ? 'You stopped ' + s.guest + '. The song list is on.' : 'You cancelled ' + s.guest + '\'s show.', 'warn'); if (was === 'live' || was === 'ending') fx.unshift({ do: 'air', to: 'songs', fadeMs: ev.hard ? 0 : 800 }); return { show: s, fx }; }
    if (t === 'join') {
      if (s.phase === 'booked') { fx.push({ do: 'refuse', text: 'The door opens ' + s.openMin + ' minutes before the show.' }); return { show: s, fx }; }
      s.connected = true; s.lostAt = null;
      if (s.phase === 'door') { s.phase = 'green'; fx.push({ do: 'issue_key' }); say(s.guest + ' is in the green room.'); }
      else fx.push({ do: 'issue_key' }); // every connection gets its own key, and the old one stops working
      if (s.phase === 'live' && s.holding === 'dropped') back(s.guest + ' is back on air.');
      return { show: s, fx };
    }
    if (t === 'check') { s.checked = !!ev.ok; if (s.phase === 'green' && ev.ok) say(s.guest + ' passed the sound check.'); }
    if (t === 'approve' && s.phase === 'green') { s.approved = true; if (!s.checked) { fx.push({ do: 'refuse', text: 'The sound check comes first.' }); s.approved = false; } else { if (ev.early && now < s.startAt) s.startAt = now; if (now >= s.startAt) goLive(); } }
    if (t === 'extend' && (s.phase === 'live' || s.phase === 'green')) { s.minutes = Math.max(5, s.minutes + ev.minutes); s.warned = s.warned.filter((m) => left(s, now) <= m * MIN); say((ev.minutes > 0 ? 'Added ' : 'Took off ') + Math.abs(ev.minutes) + ' minutes.'); }
    if (t === 'dump' && s.phase === 'live') { s.dumps++; fx.push({ do: 'dump', seconds: s.delaySec }); say('Dropped the last ' + s.delaySec + ' seconds before listeners heard them.', 'warn'); }
    if (t === 'leave') {
      s.connected = false;
      if (s.phase === 'live' && ev.done) { s.phase = 'ending'; s.fadeAt = now; s.why = 'finished'; air('songs', s.fadeSec * 1000); }
      else if (s.phase === 'live' && s.lostAt == null) s.lostAt = now;
    }

    // from here on, time and sound decide (runs on every event, 'tick' included)
    if (s.phase === 'booked' && now >= s.startAt - s.openMin * MIN) { s.phase = 'door'; say('The green room is open for ' + s.guest + '.'); }
    if (s.phase === 'door' || s.phase === 'green') {
      if (s.phase === 'green' && s.checked && now >= s.startAt && (s.autoStart || s.approved) && s.connected) goLive();
      else if (now >= s.startAt + s.giveUpMin * MIN && !(s.phase === 'green' && s.connected)) over('no_show', s.guest + ' never arrived. The song list played on.', 'warn');
      else if (now >= endsAt(s)) over('time', s.guest + '\'s time is up.');
    }
    if (s.phase === 'live') {
      if (!s.connected) { if (s.lostAt == null) s.lostAt = now; if (now - s.lostAt >= s.dropSec * 1000) hold('dropped', s.guest + ' dropped off. The song list is covering.'); }
      else if (typeof ev.db === 'number') {
        if (ev.db < s.silenceDb) { if (s.quietAt == null) s.quietAt = now; if (now - s.quietAt >= s.silenceSec * 1000) hold('silent', s.guest + ' went silent. The song list is covering.'); }
        else { s.quietAt = null; if (s.holding === 'silent') back('Sound is back from ' + s.guest + '.'); }
      }
      if (s.holding === 'dropped' && now - s.lostAt >= s.giveUpMin * MIN) over('dropped', s.guest + ' did not come back. The show is closed.', 'warn');
      const l = left(s, now);
      for (const m of s.warn) if (l <= m * MIN && l > 0 && !s.warned.includes(m) && m < s.minutes) { s.warned.push(m); fx.push({ do: 'warn', minutes: m }); }
      if (s.phase === 'live' && l <= s.fadeSec * 1000) { s.phase = 'ending'; s.fadeAt = now; s.why = 'time'; if (!s.holding) air('songs', s.fadeSec * 1000); }
    }
    if (s.phase === 'ending' && now >= s.fadeAt + s.fadeSec * 1000) over(s.why, s.guest + '\'s show is over. The song list is on.');
    return { show: s, fx };
  }
  const api = { MIN, DEFAULTS, make, step, endsAt, left };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ShowClock = api;
})(typeof self !== 'undefined' ? self : this);
