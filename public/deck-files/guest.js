/* The guest's own page: what an invited person sees on their PC or phone. It never decides anything about the air, it follows S.show. */
const guestSteps = ['Invitation', 'Agree', 'Sound check', 'Green room', 'On air', 'Finished'];
const guestModes = { voice: ['Just my voice', 'We clean up echo and room noise for you.'], music: ['My mixer, instrument or DJ software', 'Untouched, stereo, high quality. Plug your voice mic into the mixer too.'] };
const guestSt = () => S.guestState || (S.guestState = { agree: {}, name: '', mode: null, mic: '', mics: null, ears: 'phones', checks: null, busy: false, muted: false, q: '', set: null, line: [], seen: null });
const guestRoom = () => { const p = S.show.phase; return p === 'over' ? 6 : p === 'live' || p === 'ending' ? 5 : p === 'green' ? 4 : 1; };
const guestMode = () => guestSt().mode || (S.show.kind === 'talk' || (guestTalks() && S.show.music === 'onus') ? 'voice' : 'music');
const guestTalks = () => S.show.kind === 'dj' || S.show.kind === 'takeover';
const guestMuted = () => guestSt().muted;
const guestLast = () => { const l = S.left(); return l <= 60000 ? 1 : l <= 300000 ? 5 : l <= 600000 && S.show.minutes > 10 ? 10 : 0; };
const guestSongs = () => S.songs;

const guestTop = (step, room) => {
  const s = S.show, off = s.holding || !s.connected, lamp = room === 5 ? (off ? ['Off air', ''] : s.phase === 'ending' ? ['Fading out', 'on'] : ['On air', 'on']) : room === 4 ? ['Not on air yet', ''] : room === 6 ? ['Finished', ''] : ['Not on air', ''];
  return `<header class="guest-top"><div class="brand"><img src="/deck-files/mark.png" alt="ONUS"><span><b>ONUS</b><span>Guest booth</span></span></div><div class="guest-title"><b>${esc(s.title)}</b><span class="mute">${esc(s.guest)}</span></div><span class="lamp ${lamp[1]}">${lamp[0]}</span></header>
  <nav class="guest-steps" aria-label="Steps" data-keep="gsteps">${guestSteps.map((t, i) => `<button type="button" data-a="gueststep" data-v="${i + 1}" ${step === i + 1 ? 'aria-current="step"' : ''}><span class="num">${i + 1}</span>${t}</button>`).join('')}</nav>
  ${step < room && room > 4 ? `<div class="guest-look"><span>${room === 5 ? 'You\'re looking back at an earlier step. The show is running.' : 'You\'re looking back. This show is over.'}</span>${btn(room === 5 ? 'Back to the show' : 'Back to the end', 'gueststep', room, 'main')}</div>` : ''}`;
};

const guestInvite = () => {
  const s = S.show, cap = { talk: 'talk on', dj: 'play a set on', concert: 'play live on', takeover: 'take over' }[s.kind];
  return `<div class="guest-mid"><p class="guest-lead">You're invited to ${cap} ONUS Radio</p><h1 class="guest-h">${esc(s.title)}</h1>
  <dl class="guest-facts"><dt>When</dt><dd>${showsWhen(s.startAt)}</dd><dt>How long</dt><dd>${showsMins(s.minutes)}, then the station takes over by itself</dd><dt>Music</dt><dd>${{ onus: 'Any song on ONUS that is cleared for radio', own: 'Songs you wrote and recorded yourself', none: 'None, this one is talk only', written: 'The music agreed in writing with the station' }[s.music]}</dd><dt>Come early</dt><dd>The green room opens at ${clock(s.startAt - s.openMin * 60000)}, for a sound check</dd><dt>Recording</dt><dd>${s.replay ? 'It is recorded, and the station may play it again.' : 'The station keeps a recording for itself. Nobody else will hear it again.'}</dd></dl>
  ${btn(s.agreed ? 'Go to the sound check' : 'Next', 'guestnext', '', 'main guest-big')}<p class="mute">You're signed in as ${esc(showsHandle(s))}. This link works for your account only, so it's no use to anyone you forward it to.</p>
  <h2>What you need</h2><ul class="guest-list"><li>A computer or phone with a steady connection. A cable beats Wi-Fi.</li><li>Headphones. Without them, listeners hear an echo.</li><li>${s.kind === 'talk' ? 'A microphone. The one in your headphones is fine.' : 'Your mixer, or your music software and an audio cable or USB lead.'}</li></ul></div>`;
};
const guestBoxes = () => { const s = S.show; return [['age', 'I am 18 or older, and so is everyone who will be on with me.'], ['live', `This goes out live and is recorded. The station can stop the show at any time.`], ['music', { onus: 'I will only play songs from ONUS that are cleared for radio.', own: 'I will only play music I wrote and recorded, with nobody else\'s work in it.', none: 'I will not play any music, not even in the background.', written: 'I will only play the music that was agreed in writing.' }[s.music]], ['keep', `I keep what I make. ONUS may air it${s.replay ? ', play it again and share clips from it' : ''} and keep a copy. I can ask for it to be removed.`]]; };
const guestAgree = () => { const st = guestSt();
  return `<div class="guest-mid"><h1 class="guest-h">Before you go on</h1><p class="guest-lead">Four things to say yes to. Nothing else is hidden in here.</p><div class="guest-boxes">${guestBoxes().map(([k, t]) => `<label class="tick"><input type="checkbox" id="guest-${k}" data-k="${k}" data-in="guesttick" ${st.agree[k] ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>
  <label class="field"><span>Type your full name</span><input id="guest-name" autocomplete="off" maxlength="80" data-oninput="guestname" value="${esc(st.name)}"></label><p id="guest-err" class="shows-err" role="alert">${st.err || ''}</p>${btn('I agree, take me to the sound check', 'guestagree', '', 'main guest-big')}</div>`; };

const guestTests = () => [['We hear sound', 'Say something, or play a song'], ['Not too loud', 'Give us your loudest moment'], ['Stereo', 'Listening to left and right'], ['The station hears you', 'Sending it over your internet']];
const guestDoor = () => S.now() >= S.show.startAt - S.show.openMin * 60000;
const guestCheck = (room) => {
  const st = guestSt(), mode = guestMode(), v = mode === 'voice', c = st.checks || [], bad = c.findIndex((x) => !x[0]), done = c.length === 4 && bad < 0, busy = st.busy;
  return `<div class="guest-mid wide"><h1 class="guest-h">Sound check</h1><p class="guest-lead">About ten seconds. Listeners can't hear any of this.</p><div class="guest-two"><div class="stack">
    <label class="field"><span>Where your sound comes in</span><select id="guest-mic" data-in="guestmic"><option value="">The one my computer uses</option>${(st.mics || []).map((d) => `<option value="${esc(d.deviceId)}" ${d.deviceId === st.mic ? 'selected' : ''}>${esc(d.label || 'Microphone')}</option>`).join('')}</select><small>${st.mics ? 'Pick your mixer or mic.' : 'Your browser asks to use your microphone when you start. Press Allow, then the list fills in.'}</small></label>
    <fieldset class="guest-field"><legend>What are you sending</legend><div class="shows-radios">${Object.entries(guestModes).map(([k, [n, d]]) => `<label><input type="radio" name="guest-mode" id="guest-m-${k}" value="${k}" data-in="guestmode" ${k === mode ? 'checked' : ''}><span><b>${n}</b><small>${d}</small></span></label>`).join('')}</div></fieldset>
    <fieldset class="guest-field"><legend>How are you listening</legend>${seg('guestears', [['phones', 'Headphones'], ['speakers', 'Speakers']], st.ears)}${st.ears === 'speakers' ? '<p class="mic-warn" style="margin-top:10px">Speakers feed the radio back into your mic. Please use headphones.</p>' : ''}</fieldset>
  </div><div class="stack"><div><p class="row" style="margin-bottom:8px"><b>What we hear from you</b><span class="mute small">Aim for just below the pink line</span></p>${lvl('guest', 'Your sound')}</div>
    <ol class="guest-checks">${guestTests().map(([n, doing], i) => { const k = c[i], on = busy && c.length === i; return `<li class="${k ? (k[0] ? 'ok' : 'bad') : on ? 'on' : ''}"><span class="guest-ic">${k ? icon(k[0] ? 'check' : 'x') : i + 1}</span><span><b>${n}</b><span class="mute">${k ? esc(k[1]) : on ? doing + '...' : ''}</span></span></li>`; }).join('')}</ol>
    <p role="status" class="guest-say">${st.say ? esc(st.say) : done ? '<b>You passed.</b> You\'re ready to go on.' : bad >= 0 ? 'One thing to fix, then try again.' : busy ? 'Keep making sound...' : S.show.checked ? 'You already passed. Run it again if you changed anything.' : ''}</p>
    <div class="row">${busy ? '' : btn(done || bad >= 0 ? 'Check again' : 'Start the check', 'guestcheck', '', done ? '' : 'main guest-big')}${!busy && (S.show.checked || !guestDoor()) ? btn(room === 5 ? 'Back to the show' : 'Go to the green room', 'gueststep', room === 5 ? 5 : 4, S.show.checked ? 'go guest-big' : '') : ''}</div></div></div></div>`;
};
const guestTalkback = () => `<div class="guest-tb ${S.mic.talkback ? 'on' : ''}" role="status">${icon('talk')}<span>${S.mic.talkback ? '<b>The station is talking to you.</b> Only you can hear it.' : 'The owner can talk to you here. Listeners can\'t hear it.'}</span></div>`;
const guestGreen = (room) => {
  const s = S.show, nx = S.next().find((q) => q.kind === 'song'), cur = S.cur();
  if (room < 4 || (s.phase === 'green' && S.lineState === 'closed')) return `<div class="guest-mid"><h1 class="guest-h">The green room ${guestDoor() ? 'is open' : 'isn\'t open yet'}</h1><p class="guest-lead">${guestDoor() ? 'Come in when you\'re ready.' : `It opens ${showsDay(s.startAt)} at ${clock(s.startAt - s.openMin * 60000)}. Your show starts at ${clock(s.startAt)}.`}</p>${guestDoor() ? btn('Come in', 'guestjoin', '', 'main guest-big') : btn('See your invitation', 'gueststep', 1, 'main guest-big')}</div>`;
  return `<div class="guest-hero"><p id="guest-count">${s.autoStart ? 'You\'re on in' : 'Planned to start in'}</p><div class="big guest-time" data-t="showleft"></div><p class="guest-sub">${!s.connected ? `Your connection dropped. We keep trying, and you can too. ${btn('Come back in', 'guestjoin', '', 'main')}` : !s.checked ? `Your sound check isn't finished, so you can't go on yet. ${btn('Finish the sound check', 'gueststep', 3, 'main')}` : s.autoStart ? `Starts by itself. You don't have to press anything. Listeners hear you about ${Math.round(S.shift / 1000)} seconds after you speak, so your countdown ends a little before ${clock(s.startAt)}.` : 'The station puts you on by hand. Stay close.'}</p></div>
  <div class="guest-two"><div class="stack"><div class="panel"><h2>What listeners hear now</h2><p class="row"><span><b>${esc(cur.title)}</b> <span class="mute">${esc(cur.artist)}</span></span><span class="end num" data-t="remain"></span></p>${nx ? `<p class="mute">Then ${esc(nx.title)}, ${esc(nx.artist)}</p>` : ''}</div>
    <div class="panel"><div class="row"><h2>Your sound</h2><span class="end tag ${s.checked ? 'ok' : 'warn'}">${s.checked ? 'Sound check passed' : 'Not checked'}</span></div>${lvl('guest', 'Your sound')}<div class="row" style="margin-top:12px"><span class="mute">Listeners can't hear this yet.</span><span class="end">${btn('Test my sound again', 'gueststep', 3)}</span></div></div>
    <div class="panel"><h2>Notes for your show</h2><ol class="guest-num">${(s.notes || showsNotes[s.kind]).map((x) => `<li>${esc(x)}</li>`).join('')}</ol></div></div>
  <div class="stack"><div class="panel">${guestTalkback()}<h2 style="margin:16px 0 10px">Messages with the station</h2>${showsChat('guest')}</div><div class="panel"><h2>While you wait</h2><ul class="guest-list"><li>Keep this page open and your computer plugged in.</li><li>Silence your phone and anything that pings.</li><li>Your slot is ${showsMins(s.minutes)}. The clock turns big and tells you when 10, 5 and 1 minutes are left.</li><li>If your internet drops, songs cover for you. Stay here and you go back on by yourself.</li></ul></div></div></div>`;
};
const guestOff = () => {
  const s = S.show, drop = s.holding !== 'silent', talk = s.kind === 'talk';
  return `<div class="guest-hero off"><p>${drop ? 'Reconnecting' : 'We can\'t hear anything from you'}</p><h1 class="guest-off">You're off air, songs are covering</h1><p class="guest-sub">${drop ? `Nobody hears a gap. We keep your place until ${clock(Math.min((s.lostAt || S.now()) + s.giveUpMin * 60000, ShowClock.endsAt(s)))}, and you go back on by yourself.` : 'Nobody hears a gap. You go back on by yourself as soon as there is sound.'} <span class="num"><span data-t="showleft"></span></span> left in your show.</p>${drop ? '<div class="guest-dots" aria-hidden="true"><i></i><i></i><i></i></div>' : lvl('guest', 'Your sound')}
  <div class="guest-try"><h2>Try this, in order</h2><ol class="guest-num">${(drop ? ['Stay on this page. It keeps trying by itself.', 'Move closer to your router, or plug in a cable.', 'Still nothing? Switch to your phone\'s hotspot.', 'Last try: refresh this page. Your place is kept.'] : [guestMuted() || talk ? 'Check that you aren\'t muted, here or on the mic itself.' : 'Check the main volume on your mixer.', 'Check that the cable to this computer is all the way in.', 'Play a song or say a few words. That is enough to bring you back.']).map((x) => `<li>${x}</li>`).join('')}</ol>${btn(drop ? 'Try now' : guestMuted() ? 'Unmute me' : 'It\'s fixed, listen again', 'guestback', '', 'go guest-big')}</div></div>
  <div class="guest-two"><div class="panel">${guestTalkback()}</div><div class="panel"><h2>Messages with the station</h2>${showsChat('guest')}</div></div>`;
};
const guestAir = (room) => {
  const s = S.show, st = guestSt(), end = s.phase === 'ending', w = guestLast(), mut = guestMuted(), talk = s.kind === 'talk', pick = guestTalks() && s.music === 'onus';
  if (room < 5) return guestGreen(room);
  if (s.holding) return guestOff();
  const say = !s.connected ? '<b>Reconnecting</b> Your connection dropped. Stay on this page.' : end ? '<b>Fading you out</b> Thank you.' : w === 1 ? '<b>Last minute</b> Say goodbye.' : w ? `<b>${w} minutes left</b> ${w === 5 ? 'Time for your last song or thought.' : 'Start thinking about your ending.'}` : `You're on until ${clock(ShowClock.endsAt(s))}`;
  const lib = st.q.trim() ? guestSongs().filter((x) => (x.title + ' ' + x.artist).toLowerCase().includes(st.q.trim().toLowerCase())) : guestSongs();
  const row = (x, acts) => `<li><span class="guest-song"><b>${esc(x.title)}</b><span class="mute">${esc(x.artist)}, ${len(x.len)}${x.len > S.left() ? ', longer than your time left' : ''}</span></span><span class="row">${acts}</span></li>`;
  return `<div class="guest-hero onair ${w || end || !s.connected ? 'soon' : ''}"><p class="guest-lampline">${end ? 'Fading out' : 'On air'}</p><div class="big guest-time" data-t="showleft"></div><p class="guest-warn" role="status">${say}</p></div>
  <div class="guest-two"><div class="stack"><div class="panel"><div class="row"><h2>Your sound</h2><span class="end tag ${mut ? 'warn' : ''}">${mut ? 'Mic muted' : 'Listeners hear you'}</span></div>${lvl('guest', 'Your sound')}
      <button type="button" class="key dark guest-mute" data-a="guestmute" aria-pressed="${mut}">${icon(mut ? 'x' : 'mic')}<span>${mut ? 'Unmute me' : 'Mute me'}</span></button><p class="small mute">${talk ? `Muting is silence to listeners. After ${s.silenceSec} seconds of it, songs cover for you.` : pick ? 'This mutes your mic only. Songs you play from here go on.' : `This mutes everything you send. After ${s.silenceSec} seconds of silence, songs cover for you.`}</p></div>
    <div class="panel">${guestTalkback()}<div style="margin-top:14px">${showsChat('guest')}</div></div></div>
  <div class="stack">${pick ? `<div class="panel"><h2>Your songs</h2>${st.set ? `<div class="guest-now"><p class="row"><span class="guest-song"><b>${esc(st.set.song.title)}</b><span class="mute">${esc(st.set.song.artist)}</span></span><span class="num" id="guest-left"></span>${btn(icon('stop') + 'Stop', 'gueststop', '', 's')}</p><div class="bar live"><i id="guest-prog"></i></div></div>` : '<p class="mute">Nothing playing from here right now.</p>'}
      ${st.line.length ? `<h3 style="margin-top:14px">Next up</h3><ol class="guest-songs">${st.line.map((id, i) => row(S.songs.find((x) => x.id === id), btn('Play', 'guestplay', id, 's') + btn('Remove', 'guestdel', i, 's'))).join('')}</ol>` : ''}
      <label class="field" style="margin-top:14px"><span>Find a song on ONUS</span><input id="guest-find" type="search" autocomplete="off" data-oninput="guestfind" value="${esc(st.q)}" placeholder="Song, artist or style"></label>
      <ol class="guest-songs guest-lib" data-keep="glib" tabindex="0" aria-label="Songs">${lib.map((x) => row(x, btn('Play', 'guestplay', x.id, 's') + btn('Add next', 'guestadd', x.id, 's'))).join('') || '<li class="mute">No song matches that.</li>'}</ol></div>` : `<div class="panel"><h2>Notes for your show</h2><ol class="guest-num">${(s.notes || showsNotes[s.kind]).map((x) => `<li>${esc(x)}</li>`).join('')}</ol></div>`}
    <div class="panel"><h2>When your time is up</h2><p>In the last ${s.fadeSec} seconds you fade out and the station's songs come up by themselves. You don't have to press anything.</p>${end ? '' : `<div style="margin-top:14px">${btn('Finish early', 'guestfinish')}</div>`}</div></div></div>`;
};
const guestDone = () => {
  const s = S.show, ran = s.startedAt ? s.endedAt - s.startedAt : 0, kind = s.why === 'stopped' ? ['The station has ended your show', ran ? 'You\'re off the air and songs are playing. If you think this was a mistake, get in touch with the station.' : 'It was cancelled before it started. Nothing you did went out.'] : s.why === 'no_show' ? ['We missed you', 'Your time passed and nobody was in the green room. The station played songs. Ask for a new time.'] : s.why === 'dropped' ? ['We lost you', 'Your connection didn\'t come back in time, so the station closed the show. Everything up to the drop went out fine.'] : ['That\'s a wrap. Thank you', 'You\'re off the air and songs are playing.'];
  return `<div class="guest-mid"><h1 class="guest-h">${kind[0]}</h1><p class="guest-lead">${kind[1]}</p>${ran > 0 ? `<div class="guest-ran"><span class="big">${len(ran)}</span><span class="mute">on air</span></div>` : ''}<p>The station has the recording. Ask them if you want a copy. Your key stopped working when the show ended, so you need a new invite to come back.</p>${ran > 0 ? '' : `<p style="margin-top:14px">${btn('Look again', 'guestagain')}</p>`}</div>`;
};

A.gueststep = (v) => { const n = +v, room = guestRoom(); if (n > room && !(room === 1 && n < 5)) return UI.toast(n === 6 ? 'This comes up by itself when the show ends.' : 'This opens by itself when the show starts.'); if (n > 2 && n < 6 && !S.show.agreed) return UI.toast('Agree to the show rules first.', 'warn'); S.guestStep = n === room ? null : n; UI.draw(); scrollTo(0, 0); };
A.guestnext = () => A.gueststep(S.show.agreed ? 3 : 2);
A.guesttick = (v, el) => { const st = guestSt(); st.agree[el.dataset.k] = v; st.err = ''; UI.draw(); };
A.guestname = (v) => { guestSt().name = v; };
A.guestagree = async () => { const st = guestSt(), miss = guestBoxes().filter(([k]) => !st.agree[k]).length; st.err = miss ? `Tick ${miss === 4 ? 'all four boxes' : miss === 1 ? 'the last box' : 'the other ' + miss + ' boxes'} first.` : st.name.trim().split(/\s+/).length < 2 ? 'Type your first and last name.' : ''; if (!st.err) try { await S.rpc('live_show_agree', { p_id: S.show.id, p_name: st.name, p_version: guestRules }); S.show.agreed = true; S.loadSongs(); S.guestStep = 3; scrollTo(0, 0); } catch (e) { st.err = esc(e.message); } UI.draw(); };
const guestRules = '2026-12-27'; // change this when the wording of guestBoxes changes, so we know what each person agreed to

/* The line to the station. The page never says "I'm on air": it shows what the station says. */
S.guestLine = async () => {
  if (S.lineOpen() || S.lineState === 'connecting') return; const st = guestSt();
  S.line ??= new ONUS.LiveLine({ url: LIVE.replace(/^http/, 'ws') + '/ws', role: 'guest', show: S.show.id, getKey: async () => (await S.live('/pass', { role: 'guest', show: S.show.id })).key,
    onState: (s, why) => { if (s === 'mic_lost') { S.captured = false; return UI.toast('Your mic or mixer was unplugged. Plug it back in, then run the sound check.', 'warn'); } S.lineState = s === 'open' ? 'open' : s === 'connecting' || s === 'waiting' ? 'connecting' : 'closed'; if (S.lineState !== 'open') { if (S.show.phase === 'live' || S.show.phase === 'green') { S.show.connected = false; S.show.lostAt ??= S.now(); if (S.show.phase === 'live') S.show.holding ??= 'dropped'; } if (s === 'refused') { if (/over|cancelled/.test(why)) S.show.phase = 'over'; else UI.toast(why, 'warn'); } } UI.draw(); },
    onMessage: (m) => {
      if (m.t === 'welcome') { S.shift = m.to_air_ms; S.skew = m.now_ms - Date.now(); S.show.delaySec = Math.round(m.delay_ms / 1000); if (st.muted) S.line.mute(true); }
      if (m.t === 'joined' || m.t === 'state') { const x = m.show || m, s = S.show, n = S.now(), was = [s.phase, s.holding, s.checked, s.minutes, S.mic.talkback, s.connected].join(); if (s.phase !== 'live' && x.phase === 'live') { s.startedAt = Date.now(); guestAwake(); } s.minutes = x.minutes; if (x.starts_in_ms > 0) s.startAt = Math.round((n + S.shift + x.starts_in_ms) / 1000) * 1000; else if (x.phase === 'live' && x.left_ms > 0) s.startAt = Math.round((n + S.shift + x.left_ms) / 1000) * 1000 - x.minutes * 60000; Object.assign(s, { phase: x.phase, holding: x.holding, checked: x.checked, connected: true }); if (!x.holding) s.lostAt = null; S.mic.talkback = x.talkback; if (was !== [s.phase, s.holding, s.checked, s.minutes, S.mic.talkback, s.connected].join()) S.later(); }
      if (m.t === 'talkback') { S.mic.talkback = m.on; S.later(); } if (m.t === 'chat') { showsSt().chat.push({ at: m.at, who: 'you', text: m.text }); S.later(); } if (m.t === 'check') S.gotCheck?.(m);
      if (m.t === 'bye' && ['time', 'finished', 'stopped', 'dropped', 'no_show'].includes(m.why)) { Object.assign(S.show, { phase: 'over', why: m.why, endedAt: Date.now() }); guestSong(null); setTimeout(() => S.line?.close(), 500); UI.draw(); } if (m.t === 'bye' && m.why === 'replaced') UI.ask({ title: 'Open somewhere else', no: 'Close', html: '<p>You opened your show on another page or device, so this one let go. Use that one, or press the button to come back here.</p>', ok: 'Use this one', onOk() { S.guestLine(); } });
    } });
  await S.line.open();
};
const guestAwake = async () => { try { S.wake = await navigator.wakeLock?.request('screen'); } catch { /* the phone may say no */ } }; document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.view === 'guest' && ['green', 'live'].includes(S.show.phase)) guestAwake(); });
addEventListener('beforeunload', (e) => { if (S.view === 'guest' && ['live', 'ending'].includes(S.show.phase)) e.preventDefault(); });
const guestCapture = async () => { const st = guestSt(); await S.guestLineReady(); await S.line.capture({ deviceId: st.mic || undefined, music: guestMode() === 'music' }); S.captured = true; st.mics = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && !['default', 'communications'].includes(d.deviceId)); };
/* Before the door opens the page can already listen to the mic, just not send it. */
S.guestLineReady = async () => { if (guestDoor() && S.show.agreed) { await S.guestLine(); await ONUS.until(() => S.lineOpen() || S.lineState === 'closed', 45000); } else S.line ??= new ONUS.LiveLine({}); };
A.guestmic = async (v) => { const st = guestSt(); st.mic = v; st.checks = null; if (S.captured) await guestCapture().catch(() => UI.toast('That one can\'t be opened. Pick another.', 'warn')); UI.draw(); };
A.guestmode = async (v) => { const st = guestSt(); st.mode = v; st.checks = null; if (S.captured) await guestCapture().catch(() => {}); UI.draw(); }; A.guestears = (v) => { guestSt().ears = v; UI.draw(); };
A.guestcheck = async () => {
  const st = guestSt(); if (st.busy) return; st.busy = true; st.checks = []; st.say = ''; UI.draw(); const add = (ok, t) => { st.checks.push([ok, t]); UI.draw(); return ok; };
  try {
    if (S.line && !S.line.url && guestDoor()) { S.line.close(); S.line = null; S.captured = false; } await guestCapture(); S.line.wakeUp(); UI.draw();
    let lv = -120, hot = 0, seen = 0, side = -120; const watch = async (ms) => { const t = Date.now(); while (Date.now() - t < ms) { lv = Math.max(lv, S.line.level ?? -120); seen++; if ((S.line.peak ?? -120) > -.1) hot++; side = Math.max(side, S.line.side ?? -120); await new Promise((r) => setTimeout(r, 40)); } };
    await watch(2500); if (!add(lv > -45, lv > -45 ? 'Loud and clear.' : 'We hear nothing. Is the right input picked, and is it turned up?')) return; await watch(2000); const v = guestMode() === 'voice', loud = !v && hot / seen > .1; if (!add(!loud, loud ? 'Too loud, it breaks up. Turn it down a little.' : v ? 'Your browser keeps your voice at a steady level.' : 'Good level, with room to spare.')) return; await watch(500);
    add(true, guestMode() === 'voice' ? 'Voice only, so one channel is right.' : side > lv - 45 ? 'Left and right are both there.' : 'Left and right are the same. Fine for one instrument. For a mix, check your cable or mixer output.');
    if (!guestDoor()) { st.say = `So far so good. The last part opens with the green room at ${clock(S.show.startAt - S.show.openMin * 60000)}.`; return; }
    if (!S.lineOpen()) { add(false, 'We could not reach the station. Check your internet and try again.'); return; } const m = await new Promise((ok) => { S.gotCheck = ok; S.line.tell({ t: 'check' }); setTimeout(() => ok({ ok: false, text: 'The station did not answer. Try again.' }), 8000); }); add(m.ok, m.text);
  } catch (e) { st.checks = []; st.say = e.name === 'NotAllowedError' ? 'Your browser is blocking the microphone. Press the lock beside the address, allow the microphone, and try again.' : e.name === 'NotFoundError' ? 'No microphone or mixer was found. Plug it in and try again.' : e.message || 'That did not work. Try again.'; } finally { st.busy = false; S.gotCheck = null; UI.draw(); }
};
A.guestjoin = async () => { if (!S.captured) { S.guestStep = 3; UI.draw(); return A.guestcheck(); } if (S.line) { clearTimeout(S.line.timer); S.line.tries = 0; } await S.guestLine(); if (!S.lineOpen()) S.line?.dial?.(); };
A.guestback = () => { if (guestMuted()) return A.guestmute(); if (S.lineOpen()) UI.toast('Listening. You go back on the moment we hear you.'); else A.guestjoin(); };
A.guestmute = () => { const st = guestSt(); st.muted = !st.muted; S.line?.mute(st.muted); UI.draw(); };
A.guestfind = (v) => { guestSt().q = v; UI.draw(); };
/* A song from ONUS, played by this page into the show and into the guest's own headphones. */
const guestSong = (x) => { const st = guestSt(); if (st.el) { st.el.onended = null; st.el.pause(); st.node?.disconnect(); st.el = st.node = null; } st.set = null; if (!x) return; const a = st.el = new Audio(x.url); a.crossOrigin = 'anonymous'; const n = st.node = S.line.ctx.createMediaElementSource(a); n.connect(S.line.input()); n.connect(S.line.ctx.destination); st.set = { song: x, at: S.now() }; a.onended = () => { guestSong(S.songs.find((y) => y.id === st.line[0]) || null); st.line.shift(); UI.draw(); }; a.onerror = () => { if (st.el !== a) return; UI.toast(x.title + ' would not load.', 'warn'); a.onended(); }; a.play().catch(() => {}); };
A.guestplay = (id) => { const st = guestSt(), i = st.line.indexOf(id); if (i >= 0) st.line.splice(i, 1); guestSong(S.songs.find((x) => x.id === id)); UI.draw(); };
A.guestadd = (id) => { const st = guestSt(); if (!st.set) return A.guestplay(id); st.line.push(id); UI.draw(); };
A.guestdel = (i) => { guestSt().line.splice(+i, 1); UI.draw(); }; A.gueststop = () => { guestSong(null); UI.draw(); };
A.guestfinish = () => UI.ask({ title: 'Finish now?', html: `<p>You have ${len(S.left())} left. You fade out over ${S.show.fadeSec} seconds and the station's songs come up. You can't go back on after this.</p>`, no: 'Keep going', ok: 'Finish my show', okClass: 'live', onOk() { S.tell({ t: 'leave', done: true }); } });
A.guestagain = () => location.reload();

PAGES.guest = {
  title: 'Guest',
  draw() {
    const st = guestSt(), room = guestRoom(); if (st.seen !== room) { if (st.seen != null && !(room === 4 && S.guestStep === 3)) S.guestStep = null;  st.seen = room; } st.w = guestLast();
    const step = S.guestStep || room;
    const body = [guestInvite, guestAgree, guestCheck, guestGreen, guestAir, guestDone][step - 1](room);
    return `<div class="guest">${guestTop(step, room)}<main class="guest-main">${body}</main></div>`;
  },
  live() {
    const st = guestSt(), c = $('guest-count'), s = S.show; if (c && S.until() <= 0 && c.textContent !== 'Stand by') c.textContent = 'Stand by';
    const on = document.querySelector('.guest-steps [aria-current]'); if (on && st.shown !== on.dataset.v) { st.shown = on.dataset.v; on.parentNode.scrollLeft = on.offsetLeft - on.parentNode.offsetLeft - 90; }
    if (st.set && st.el) { const t = st.el.currentTime * 1000, l = st.set.song.len, p = $('guest-prog'), x = $('guest-left'); if (p) p.style.width = t / l * 100 + '%'; if (x && x.textContent !== '-' + len(l - t)) x.textContent = '-' + len(l - t); }
    if (s.phase === 'live' && st.w !== guestLast()) UI.draw();
  },
};
