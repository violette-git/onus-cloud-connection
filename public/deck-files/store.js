/* What the pages show, filled from ONUS (bookings, song list, sign-in) and from the live line when it is open.
 * The station decides everything about the air. This file only passes on presses and draws what comes back. */
const SHIFT = 23500; // how long after the guest speaks listeners hear it, until the station says the real number
const S = {
  view: 'you', page: 'deck', gate: null, skew: 0, shift: SHIFT, ready: false, songs: [], list: [], shows: [], recs: [], recsWhy: 'Loading...', notes: [], keys: { m: ['mic', 'toggle'], l: ['listen'], 1: ['go', 'deck'], 2: ['go', 'mic'], 3: ['go', 'shows'] },
  line: null, lineState: 'closed', st: null, ear: 'off', onNow: 'songs', sendOn: null, air: 'windows', chat: [],
  mic: Object.assign({ mode: 'talkover', gain: 0, gate: -50, duck: -12, device: '', open: false, openedAt: null, talkback: false }, JSON.parse(localStorage.getItem('onus-deck-mic') || '{}'), { open: false, talkback: false }),
  now() { return Date.now() + this.skew; }, sb: null, show: ShowClock.make({ guest: '', title: '', startAt: Date.now() + 864e5 }),
  left() { return Math.max(0, ShowClock.endsAt(this.show) - this.now() - this.shift); }, until() { return this.show.startAt - this.now() - this.shift; },
  async rpc(name, args) { const r = await this.sb.rpc(name, args); if (r.error) throw new Error(['42501', 'P0001'].includes(r.error.code) ? r.error.message : r.error.code === 'PGRST202' ? 'Guest shows aren\'t switched on yet.' : 'ONUS did not answer. Try again.'); return r.data; },
  /* The live server. Always as the signed-in person. */
  async live(path, body, method) {
    const { data } = await this.sb.auth.getSession(), t = data.session?.access_token; if (!t) throw Object.assign(new Error('Your sign-in ran out. Sign in again.'), { final: true });
    let r; try { r = await fetch(LIVE + path, { method: method || (body ? 'POST' : 'GET'), headers: { authorization: 'Bearer ' + t, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }); } catch { throw new Error('The live server does not answer. Try again in a moment.'); }
    const a = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(a.error || 'That did not work.'), { final: [401, 403, 409].includes(r.status) }); return a;
  },
  /* What a guest who may play ONUS songs can pick from. */
  async loadSongs() { if (this.show.music !== 'onus' || this.songs.length) return; try { this.songs = (await this.rpc('live_song_list', { p_show: this.show.id })).map((t) => ({ ...t, url: '/radio/audio/' + t.key.replace(/^radio\//, '') })); UI.draw(); } catch { /* the mixer still works */ } },
  lineOpen() { return this.lineState === 'open'; }, tell(m) { return !!this.line && this.lineOpen() && this.line.tell(m); },
  notify(text, level) { UI.toast(text, level === 'info' ? '' : level); },
  toShow(r) { return ShowClock.make({ id: r.id, title: r.title, guest: r.guest_name, account: r.handle ? '@' + r.handle : '', kind: r.kind, minutes: r.minutes, music: r.music, permission: r.permission, replay: r.replay, startAt: r.start_ms, openMin: r.open_min, autoStart: r.auto_start, notes: r.note ? r.note.split('\n') : null, agreed: r.agreed, status: r.status }); },
  over: {},
  async loadShows() { const n = this.now(), rows = await this.rpc('live_show_list'); try { Object.assign(this.over, (await this.live('/machine')).over); } catch { /* the bookings still show */ } this.shows = rows.map((r) => this.toShow(r)).filter((s) => s.status === 'booked' && ShowClock.endsAt(s) > n && this.over[s.id] !== s.startAt).sort((a, b) => a.startAt - b.startAt); this.pick(); UI.draw(); },
  /* The show the desk is about: the one the station has, else the next one booked. */
  pick() {
    const last = this.lineOpen() && this.st?.last; if (last && this.over[last.id] !== last.bookedAt) { this.over[last.id] = last.bookedAt; this.shows = this.shows.filter((s) => s.id !== last.id || s.startAt !== last.bookedAt); }
    let live = this.lineOpen() && this.st?.show; if (last && (!live || live.phase === 'booked') && this.now() - last.endedAt < 18e5) live = last; const row = live && this.shows.find((s) => s.id === live.id);
    if (live) this.show = { ...(row || this.show), ...live, notes: row ? row.notes : this.show.notes };
    else if (this.show.phase !== 'over' || !this.show.id) { const s = this.shows[0]; this.show = s ? { ...s, phase: this.now() > s.startAt - s.openMin * 60000 ? 'door' : 'booked' } : ShowClock.make({ guest: '', title: '', startAt: this.now() + 864e5 }); }
  },
  async loadList() {
    const a = Date.now(), r = await this.sb.rpc('radio_channel_now', { p_channel: 'onus' }), b = Date.now(); if (r.error || !r.data?.items) return;
    if (!this.lineOpen()) this.skew = Math.round(r.data.server_now_ms - (a + b) / 2);
    this.list = r.data.items.map((i) => ({ id: i.kind + i.id, kind: i.kind, title: i.kind === 'host' ? i.host?.name || 'Host' : i.track.title, artist: i.kind === 'host' ? 'Talking between songs' : i.track.handle || '', at: i.starts_ms, end: i.ends_ms, url: i.kind === 'host' ? `/radio/host-break?ch=onus&item=${encodeURIComponent(i.track.id)}&at=${i.ends_ms}&part=line` : '/radio/audio/' + (i.track.content_type === 'audio/wav' && i.track.car_audio_key || i.track.audio_key).replace(/^radio\//, '') }));
  },
  cur() { const n = this.now(); return this.list.find((i) => i.at <= n && i.end > n) || { title: 'ONUS Radio', artist: 'Loading the song list', at: n, end: n + 1000, none: true }; }, next() { const n = this.now(); return this.list.filter((i) => i.at > n); },
  text(k) {
    const n = this.now(), s = this.show, c = this.cur(); if (k === 'remain') return '-' + len(c.end - n); if (k === 'elapsed') return len(n - c.at); if (k === 'clock') return clock(n, true); if (k === 'listeners') return this.st?.listeners != null ? this.st.listeners + ' listening' : '';
    if (k === 'showleft') return s.phase === 'live' || s.phase === 'ending' ? len(this.left()) : s.phase === 'over' ? '0:00' : len(Math.max(0, this.until())); if (k === 'micfor') return this.mic.open ? len(Date.now() - this.mic.openedAt) : '0:00';
  },
  tick() {
    this.ready = true; const c = this.cur(); if (this.curId !== c.id) { this.curId = c.id; if ($('dialog').hidden) UI.draw(); }
    if (this.view === 'you' && !this.gate && this.lineState === 'closed' && this.show.id && this.show.phase === 'door' && !this.stayOff) this.openLine(); // somebody can come in now, so be there
  },
  /* One look at the station's state, ten times a second. The page is drawn again only when something other than a number moved. */
  took(m) {
    this.st = m; this.skew = m.now_ms - Date.now(); this.onNow = m.air === 'guest' ? 'guest' : m.on_air?.title === 'Live on the mic' || m.mic.open && m.air !== 'songs' ? 'mic' : 'songs';
    if (m.mic.open !== this.mic.open) { this.mic.open = m.mic.open; this.mic.openedAt = Date.now(); } this.mic.talkback = m.mic.talkback; const was = this.show.phase; this.pick(); const s = this.show;
    const sig = [s.id, s.source, s.phase, s.holding, s.connected, s.checked, s.minutes, s.dumps, m.mic.open, m.mic.mode, m.mic.hold, m.mic.talkback, this.onNow, m.streaming, m.forced, m.covering, this.mic.device].join('|'); if (sig !== this.sig) { this.sig = sig; if (was !== 'over' && s.phase === 'over') setTimeout(() => this.loadRecs(), 15000); this.later(); }
  },
  later() { if (this.due) return; this.due = setTimeout(() => { this.due = null; if ($('dialog').hidden && !(document.activeElement && document.activeElement.type === 'range')) UI.draw(); else this.later(); }, 60); },
  async openLine() {
    if (this.opening || this.lineOpen()) return; this.opening = true; this.stayOff = false; this.lineWhy = ''; try {
      if (!this.line) this.line = new ONUS.LiveLine({ url: LIVE.replace(/^http/, 'ws') + '/ws', role: 'owner', bitrate: 128000, getKey: async () => (await this.live('/pass', { role: 'owner' })).key,
        onState: (s, why) => { const was = this.lineState; this.lineState = s === 'open' ? 'open' : s === 'connecting' || s === 'waiting' ? 'connecting' : s === 'mic_lost' ? was : 'closed'; if (s === 'mic_lost') { this.captured = false; if (this.mic.open) this.tell({ t: 'mic', open: false }); this.notify('Your mic was unplugged.', 'warn'); } if (s === 'refused') this.lineWhy = why; if (s === 'open') { this.sendMic({}); if (this.ear !== 'off') this.tell({ t: 'listen', to: this.ear }); } if (this.lineState !== 'open') { this.st = null; this.mic.open = false; this.mic.talkback = false; this.onNow = 'songs'; } if (was !== this.lineState) UI.draw(); },
        onMessage: (m) => { if (m.t === 'welcome') { this.shift = m.to_air_ms; for (const l of m.log || []) void l; } if (m.t === 'state') this.took(m); if (m.t === 'notice') this.notify(m.text, m.level); if (m.t === 'warn') this.notify(`${m.minutes} ${m.minutes === 1 ? 'minute' : 'minutes'} left for ${this.show.guest}.`, 'warn'); if (m.t === 'chat') { showsSt().chat.push({ at: m.at, who: m.from === 'station' ? 'you' : 'guest', text: m.text }); if (m.from !== 'station' && this.page !== 'shows') this.notify(m.from + ' wrote: ' + m.text, 'info'); this.later(); } if (m.t === 'done' && !m.ok) this.notify(m.text, 'warn'); } });
      await this.line.open(); await ONUS.until(() => this.lineOpen() || this.lineWhy, 60000);
    } catch (e) { this.lineWhy = e.message; } finally { this.opening = false; } if (!this.lineOpen()) { UI.toast(this.lineWhy || 'The live line did not open. Try again.', 'warn'); this.stayOff = true; } UI.draw(); return this.lineOpen();
  },
  closeLine() { this.stayOff = true; this.line?.close(); this.line = null; this.captured = false; this.lineState = 'closed'; this.st = null; this.ear = 'off'; this.mic.open = false; this.mic.talkback = false; this.onNow = 'songs'; UI.draw(); },
  sendMic(o) { const m = this.mic; return this.tell({ t: 'mic', mode: m.mode, gainDb: m.gain, gateDb: m.gate, duckDb: m.duck, ...o }); },
  saveMic() { const { mode, gain, gate, duck, device } = this.mic; localStorage.setItem('onus-deck-mic', JSON.stringify({ mode, gain, gate, duck, device })); },
  /* The mic is only asked for when it is first needed. */
  async needMic() { if (!(await this.openLine() ?? this.lineOpen()) && !this.lineOpen()) return false; if (this.captured) return true; try { await this.line.capture({ deviceId: this.mic.device || undefined, music: false }); this.captured = true; this.mics = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && d.deviceId !== 'default' && d.deviceId !== 'communications'); UI.draw(); return true; } catch (e) { UI.toast(e.name === 'NotAllowedError' ? 'Your browser is blocking the mic. Press the lock beside the address and allow it.' : 'No mic was found. Plug one in and try again.', 'warn'); return false; } },
  async loadRecs() { try { this.recs = (await this.live('/recordings')).recordings.filter((r) => r.show).map((r) => ({ id: r.id, title: r.show.title || r.show.guest, guest: r.show.guest, at: r.started_ms, len: r.length_ms, finished: r.finished, items: r.items || [], link: r.link })); this.recsWhy = ''; } catch (e) { this.recsWhy = 'Recordings can\'t be read right now. ' + e.message; } if ($('dialog').hidden) UI.draw(); },
  lineLook() { const l = this.st?.guest_line, bad = l && this.lastLine ? (l.lost + l.late) - (this.lastLine.lost + this.lastLine.late) : 0; if (l && (!this.lastAt || Date.now() - this.lastAt > 10000)) { this.lastLine = { ...l }; this.lastAt = Date.now(); this.lastBad = bad; } const b = this.lastBad || 0; return b > 25 ? [1, 'Weak', 'Pieces of sound are going missing.'] : b > 3 ? [2, 'A bit shaky', 'A few small gaps, already filled in.'] : [4, 'Strong', 'Nothing has gone missing.']; },
  warnings() {
    const w = []; if (this.sendOn === false) w.push('Live streaming is switched off, so listeners hear the song list and not a guest or your mic. You can still test everything.'); if (this.sendOn && this.air !== 'online') w.push(`${this.air === 'windows' ? 'The Windows deck' : 'The song list'} holds the air, so a guest here would not be heard.`);
    return w.map((t) => `<p class="mic-warn">${t} ${this.page === 'deck' ? '' : btn('Change it on Deck', 'go', 'deck', 's')}</p>`).join('');
  },
};
const Sound = { levels() { const l = S.st?.levels, on = l && S.st.streaming, p = on ? l.program : -90; if (S.view === 'guest' && guestWay() === 'app') return { guest: (guestSt().appDb ?? -96) + 6 }; if (S.view === 'guest') return { guest: S.line?.live || S.captured ? (S.line.level ?? -90) + 6 : -90 }; return { l: p, r: p, music: on ? l.songs : -90, mic: l ? Math.max(l.mic, -90) : -90, guest: l ? l.guest + 6 : -90 }; } };

/* Listening. With the line open you hear the station itself (or just the guest). Without it, the song list from the same second as everyone. */
const songEar = { on: false, a: null, id: null, go(on) { this.on = on; if (!on) { this.a?.pause(); this.a = null; this.id = null; return; } this.follow(); }, follow() { if (!this.on) return; const c = S.cur(); if (c.none || c.id === this.id) return; this.id = c.id; this.a?.pause(); const a = this.a = new Audio(c.url); a.onloadedmetadata = () => { a.currentTime = Math.max(0, (S.now() - c.at) / 1000); }; a.play().catch(() => {}); } };
setInterval(() => songEar.follow(), 500);
A.ear = (to) => { if (S.lineOpen()) { songEar.go(false); S.ear = S.ear === to ? 'off' : to; S.tell({ t: 'listen', to: S.ear }); S.line.wakeUp(); } else if (to === 'air') { S.ear = S.ear === 'air' ? 'off' : 'air'; songEar.go(S.ear === 'air'); } UI.draw(); };
A.listen = () => A.ear('air');
A.line = async (v) => { if (v === 'off') return S.show.phase === 'live' || S.mic.open ? UI.ask({ title: 'Close the live line?', html: `<p>${S.show.phase === 'live' ? esc(S.show.guest) + ' stays on the air. You just stop seeing and hearing them here.' : 'Your mic closes.'}</p>`, ok: 'Close it', onOk() { S.closeLine(); } }) : S.closeLine(); songEar.go(false); S.ear = 'off'; UI.draw(); await S.openLine(); };
A.mic = async (v) => {
  if (v !== 'toggle') { S.mic.mode = v; S.saveMic(); S.sendMic({}); return UI.draw(); }
  if (S.mic.open) { S.sendMic({ open: false }); return; } if (!(await S.needMic())) return; S.line.wakeUp(); S.sendMic({ open: true });
};
A.talk = async (on) => { if (on === S.mic.talkback) return; if (on && !(await S.needMic())) return; S.line?.wakeUp(); S.tell({ t: 'talkback', on }); };
A.showcmd = (v) => {
  const s = S.show, id = s.id, ex = async (n) => { try { await S.rpc('live_show_save', { p: { id, handle: s.account.replace('@', ''), guest_name: s.guest, title: s.title, kind: s.kind, music: s.music, permission: s.permission || '', minutes: Math.max(5, s.minutes + n), start_ms: s.bookedAt || s.startAt, open_min: s.openMin, auto_start: s.autoStart, replay: s.replay, note: (s.notes || []).join('\n') } }); S.tell({ t: 'extend', show: id, minutes: n }); } catch (e) { UI.toast(e.message, 'warn'); } };
  if (v === 'stop') return UI.ask({ title: `Stop ${esc(s.guest)}?`, html: '<p>Listeners go back to the song list in under a second. Their key stops working and they can\'t come back on their own.</p>', ok: 'Stop the guest', okClass: 'live', onOk() { S.tell({ t: 'stop', show: id }) || S.live('/withdraw', { show: id }).catch((e) => UI.toast(e.message, 'warn')); } });
  if (v === '+15') return ex(15); if (v === '-15') return ex(-15); if (v === 'dump') return void S.tell({ t: 'dump' });
  if (v === 'approve') { const go = () => { S.tell({ t: 'approve', show: id, early: true }); }; return S.until() > 60000 ? UI.ask({ title: `Put ${esc(s.guest)} on now?`, html: `<p>That is ${len(S.until())} before the planned start. They still get their full ${s.minutes} minutes.</p>`, ok: 'Put them on', okClass: 'go', onOk: go }) : go(); }
};
A.panic = () => UI.ask({ title: 'Panic: everything off the air?', html: '<p>Closes your mic, stops any guest and brings the song list back right away.</p>', ok: 'Do it now', okClass: 'live', onOk() { if (!S.tell({ t: 'panic' })) { const s = S.show; if (s.id) S.live('/withdraw', { show: s.id }).catch(() => {}); S.rpc('live_air_set', { p_source: 'songs' }).then(() => { S.air = 'songs'; UI.draw(); }, (e) => UI.toast(e.message, 'warn')); } } });
A.air = (v) => { if (v === S.air) return; const n = { songs: 'the song list', online: 'this online deck', windows: 'the Windows deck' }; UI.ask({ title: `Give the air to ${n[v]}?`, html: `<p>${v === 'windows' ? 'Your PC has to be on with a steady connection. If it drops, the song list takes over.' : v === 'songs' ? 'Nobody can be heard live until you switch back.' : 'The song list plays as always, and guests and your mic come in over it. The Windows deck is not heard until you switch back.'}</p>`, ok: 'Give it the air', async onOk() { S.air = await S.rpc('live_air_set', { p_source: v }); } }); };
A.sendlive = (on) => { const back = () => UI.draw(); UI.ask({ title: on ? 'Send listeners to live shows?' : 'Switch live streaming off?', html: `<p>${on ? `From now on listeners hear ${S.air === 'online' ? 'your guests and your mic whenever somebody is live here' : 'the Windows deck whenever it is running'}. The rest of the time they hear the song list, like now.` : 'Listeners go back to the song list within about 15 seconds, also in the middle of a show.'}</p>`, ok: on ? 'Switch it on' : 'Switch it off', okClass: on ? 'main' : 'live', async onOk() { await S.rpc('radio_set_stream', { p_on: on }); S.sendOn = on; } }); back(); };
