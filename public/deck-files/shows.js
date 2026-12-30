/* Shows: the band above every owner page, the desk for the guest who is here now, bookings, invites and replays. */
const showsKinds = { talk: ['Talk', 'A guest and a mic. An interview, a call in, a reading.'], dj: ['DJ set', 'They mix songs for listeners and can talk over them.'], concert: ['Concert', 'A live performance from their room or a stage.'], takeover: ['Takeover', 'They host the whole station until their time is up.'] };
const showsMusic = { onus: ['ONUS songs only', 'Any song on ONUS whose maker allows radio play. The safest pick.'], own: ['Their own songs', 'Only music they wrote and recorded themselves. No covers.'], none: ['Talk only, no music', 'Voices only, not even quiet music in the background.'], written: ['I have permission in writing', 'Someone else\'s music, and you hold a letter or email from the owner that says yes. Keep it, in case anyone asks.'] };
const showsNotes = { talk: ['Say hello and who you are in the first minute.', 'Leave a short gap between answers.', 'Wrap up when you see 1 minute left.'], dj: ['Open with a song, then say hello.', 'Say the station name about every 20 minutes.', 'Keep your last song under 4 minutes.'], concert: ['Play a few bars the moment you go on.', 'Tell people the name of each song.', 'Finish your last song when you see 1 minute left.'], takeover: ['Greet listeners and say you have the station tonight.', 'Line up three songs ahead so there is never a gap.', 'Hand back to the song list with a goodbye.'] };
const showsSt = () => S.showsState || (S.showsState = {
  text: '', gtext: '', play: null, chat: [],
});
const showsDay = (ms) => dayName(ms).replace(/^To/, 'to').replace(/^(?=[A-Z])/, 'on ');
const showsOnAir = (s) => s.phase === 'live' || s.phase === 'ending';
const showsWhen = (ms) => new Date(ms).toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
const showsUrl = (s) => location.origin + '/live/' + s.id;
const showsHandle = (s) => s.account || '';
const showsMins = (m) => m < 60 || m === 90 || m % 30 ? m + ' minutes' : m === 60 ? '1 hour' : m / 60 + ' hours';
const showsWhy = (s) => ({ stopped: s.startedAt ? 'You stopped it.' : 'You cancelled it before it started.', time: 'Their time ran out and the song list faded in.', finished: 'They finished early and the song list faded in.', dropped: 'They lost their connection and did not come back.', no_show: 'They never arrived. The song list played on.' })[s.why] || 'It ended.';
const showsRecs = () => S.recs;
const showsSay = (who, text) => { const st = showsSt(); text = text.trim(); if (!text) return; if (!S.tell({ t: 'chat', text, show: S.show.id })) return UI.toast('Not sent. The line is down right now.', 'warn'); if (who === 'you') st.text = ''; else { st.gtext = ''; st.chat.push({ at: S.now(), who, text }); } UI.draw(); };
/* Same messages on both sides. side = 'you' (the desk) or 'guest'. */
const showsChat = (side) => {
  const st = showsSt(), name = (w) => w === side ? 'You' : w === 'you' ? 'The station' : S.show.guest;
  return `<div class="shows-chat"><ol class="shows-msgs" data-keep="chat-${side}" tabindex="0" aria-label="Messages">${st.chat.slice(-30).reverse().map((m) => `<li><b>${esc(name(m.who))}</b> ${esc(m.text)} <span class="mute small">${clock(m.at)}</span></li>`).join('')}</ol>
  <form class="shows-send" data-side="${side}"><label class="sr" for="chat-${side}">Message ${side === 'you' ? esc(S.show.guest) : 'the station'}</label><input id="chat-${side}" autocomplete="off" maxlength="200" data-oninput="showstype" data-side="${side}" value="${esc(side === 'you' ? st.text : st.gtext)}" placeholder="Write to ${side === 'you' ? esc(S.show.guest) : 'the station'}"><button class="btn">Send</button></form></div>`;
};
document.addEventListener('submit', (e) => { const f = e.target.closest('.shows-send'); if (f) { e.preventDefault(); showsSay(f.dataset.side, f.querySelector('input').value); } });
A.showstype = (v, el) => { showsSt()[el.dataset.side === 'you' ? 'text' : 'gtext'] = v; };

/* Talkback: a short press keeps it on until the next press, a long press talks only while held. */
let showsHold = null, showsSkip = false;
document.addEventListener('pointerdown', (e) => { const k = e.target.closest('.shows-talk'); showsSkip = false; if (!k) return; showsHold = { at: Date.now(), was: S.mic.talkback }; A.talk(true); k.setAttribute('aria-pressed', 'true'); });
for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, () => { if (!showsHold) return; const h = showsHold; showsHold = null; showsSkip = true; A.talk(Date.now() - h.at > 450 ? false : !h.was); setTimeout(() => UI.draw(), 0); });
A.showstalk = () => { if (showsSkip) { showsSkip = false; return; } A.talk(!S.mic.talkback); UI.draw(); };

A.showsless = () => S.left() < 16 * 60000 ? UI.toast('Only ' + len(S.left()) + ' left. Press Stop if you want to end it now.', 'warn') : A.showcmd('-15');
A.showsrun = (id) => { const s = S.shows.find((x) => x.id === id); if (s) showsInvite(s); };

/* Where "now" sits on the show's bar, 0 to 100, one stretch per part. */
const showsParts = (s) => { const end = ShowClock.endsAt(s), last = Math.max(s.startAt, end - 10 * 60000); return [['Green room', s.startAt - s.openMin * 60000], ['On air', s.startAt], [`Last ${Math.min(10, s.minutes)} min`, last], ['Song list', end]]; };
const showsCols = [20, 40, 24, 16];
const showsAt = (s, now) => { const p = showsParts(s).map((x) => x[1]); p.push(p[3] + 10 * 60000); let x = 0; for (let i = 0; i < 4; i++) { if (now < p[i]) return x; if (now < p[i + 1]) return x + showsCols[i] * (now - p[i]) / (p[i + 1] - p[i]); x += showsCols[i]; } return 100; };
const showsLine = (s) => {
  const parts = showsParts(s), warn = s.warn.filter((m) => m < s.minutes), now = s.phase === 'over' ? s.endedAt : S.now(), on = showsOnAir(s);
  return `<div class="shows-line"><div class="shows-track" role="img" aria-label="Green room opens ${clock(parts[0][1])}, show starts ${clock(parts[1][1])}, ends ${clock(parts[3][1])}">${parts.map((p, i) => `<i style="width:${showsCols[i]}%" class="p${i}"></i>`).join('')}${warn.map((m) => `<u style="left:${showsAt(s, ShowClock.endsAt(s) - m * 60000)}%"></u>`).join('')}<em id="showsnow" class="${on ? 'on' : ''}" style="left:${showsAt(s, now)}%"></em></div>
  <div class="shows-marks">${parts.map((p, i) => `<span style="width:${showsCols[i]}%"><b>${p[0]}</b><span class="num">${clock(p[1])}</span></span>`).join('')}</div>
  <p class="small mute">The guest sees a warning at ${warn.length > 1 ? warn.slice(0, -1).join(', ') + ' and ' + warn.at(-1) : warn[0]} ${warn.at(-1) === 1 && warn.length < 2 ? 'minute' : 'minutes'} left. At the end they fade out over ${s.fadeSec} seconds while the song list comes up.</p></div>`;
};
const showsBars = (n) => `<span class="shows-bars" aria-hidden="true">${[1, 2, 3, 4].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;

const showsNow = () => {
  const s = S.show, g = esc(s.guest), air = showsOnAir(s), here = s.phase === 'green' || air;
  if (!s.id) return ''; if (s.phase === 'over') { const next = S.shows.filter((x) => x.id !== s.id && x.phase !== 'over').sort((a, b) => a.startAt - b.startAt)[0];
    return `<section class="panel"><div class="row"><h2>${esc(s.title)} is over</h2><span class="tag">${g}</span></div><p>${showsWhy(s)} Their key no longer works, so they can't come back on their own.</p>${s.startedAt ? `<p class="mute">On air for ${len(s.endedAt - s.startedAt)}.${s.replay ? ' The recording is below.' : ''}</p>` : ''}${next ? `<p style="margin-top:12px"><b>Next guest:</b> ${esc(next.guest)}, ${dayName(next.startAt)} at ${clock(next.startAt)}.</p>` : ''}</section>`; }
  if (!here) return `<section class="panel"><div class="row"><h2>${esc(s.title)}</h2><span class="tag">${s.phase === 'door' ? 'Green room open' : 'Booked'}</span></div><p>${g} ${s.phase === 'door' ? 'can come in now, but isn\'t here yet.' : `can come in from ${clock(s.startAt - s.openMin * 60000)}.`} The show starts ${showsDay(s.startAt)} at ${clock(s.startAt)}. If they never arrive, the song list keeps playing.</p>${showsLine(s)}<div class="row" style="margin-top:14px">${btn('Show the invite', 'showsrun', s.id)}${btn('Edit', 'showsedit', s.id)}${btn('Cancel show', 'showscancel', s.id, 'bad')}</div></section>`;
  const conn = !s.connected ? [0, s.lostAt ? `Gone since ${clock(s.lostAt)}` : 'Gone for now', 'Trying to reconnect by itself.'] : s.holding === 'silent' ? [4, 'Connected, but silent', 'The line is fine. No sound is coming in.'] : S.lineLook();
  const state = s.phase === 'ending' ? 'Fading out' : s.holding ? 'Songs are covering' : air ? 'On air' : 'In the green room';
  return `<section class="panel shows-desk"><div class="row"><h2>${esc(s.title)}</h2><span class="mute">${g}, ${showsKinds[s.kind][0].replace(/^(Talk|Con|Take)/, (x) => x.toLowerCase())}</span><span class="end tag ${air && !s.holding ? 'live' : s.holding ? 'warn' : ''}">${state}</span></div>
  ${showsLine(s)}
  <div class="shows-two"><div class="stack">
    <div><p class="row"><b>Sound from ${g}</b><span class="mute small">${air ? (s.holding ? 'You hear this, listeners don\'t' : 'Listeners hear this') : 'Only you hear this'}</span></p><div class="shows-lvl">${lvl('guest', 'Sound from the guest')}</div></div>
    <dl class="shows-facts"><dt>Connection</dt><dd>${showsBars(conn[0])}<b>${conn[1]}.</b> ${conn[2]}</dd><dt>Sends from</dt><dd>${s.source === 'app' ? '<b>Their streaming app</b>, with a server address and key.' : 'Their browser.'}</dd><dt>Sound check</dt><dd>${s.checked ? '<b>Passed.</b> Good level, steady line.' : '<b>Not passed yet.</b> They can\'t go on until it is.'}</dd><dt>Music</dt><dd>${showsMusic[s.music][0]}</dd><dt>Recording</dt><dd>${air ? '<b>Recording.</b> ' : 'Starts when they go on air. '}Only you can play it.${s.replay ? '' : ' They were told there is no replay.'}</dd><dt>Key</dt><dd>${s.connected ? `Works for this show only, stops at ${clock(ShowClock.endsAt(s))}.` : 'Not in use. They get a fresh one when they come back.'} <button type="button" class="shows-link" data-a="showskey">Take the key away</button></dd></dl>
  </div><div class="stack">
    <button type="button" class="key dark shows-talk" data-a="showstalk" aria-pressed="${!!S.mic.talkback}">${icon('talk')}<span>${S.mic.talkback ? `Talking to ${g}` : `Talk to ${g}`}</span></button>
    <p class="small ${S.mic.talkback && S.mic.open ? '' : 'mute'}">${S.mic.talkback && S.mic.open ? `Careful: your mic is also open on air, so listeners hear you too. ${btn('Close my mic', 'mic', 'toggle', 's')}` : `Only ${g} hears you. Hold it to talk, or press once to keep it on.`}</p>
    ${showsChat('you')}
  </div></div>
  <div class="row shows-end">${air ? `${s.phase === 'live' ? `${btn('+15 min', 'showcmd', '+15')}${btn('-15 min', 'showsless', '')}${s.holding ? '' : btn(`Drop last ${s.delaySec} seconds`, 'showcmd', 'dump', '', 'title="Listeners are behind the guest. This throws away what they haven\'t heard yet."')}` : ''}${btn(`Stop ${g}`, 'showcmd', 'stop', 'live')}` : `${s.checked && s.connected ? btn(S.until() > 60000 ? 'Put them on early' : 'Put them on now', 'showcmd', 'approve', 'go') : ''}${btn('+15 min', 'showcmd', '+15')}${btn('-15 min', 'showsshort', '')}${btn('Edit', 'showsedit', s.id)}${btn('Cancel show', 'showscancel', s.id, 'bad')}`}<span class="end">${btn(icon('ear') + (S.ear === 'guest' ? `Stop listening to ${g}` : `Listen to ${g}`), 'ear', 'guest', '', `aria-pressed="${S.ear === 'guest'}"`)}</span></div>
  <div class="grid shows-ifs"><div><h3>If they drop off</h3><p class="mute">After ${s.dropSec} seconds the song list covers for them. ${s.silenceSec} seconds of silence does the same. They come back on by themselves when the sound returns. Gone for ${s.giveUpMin} minutes and the show closes.</p></div><div><h3>If they say something bad</h3><p class="mute">Listeners hear everything ${s.delaySec} seconds late. "Drop last ${s.delaySec} seconds" throws that part away before anyone hears it.${s.dumps ? ` Used ${s.dumps === 1 ? 'once' : s.dumps + ' times'} in this show.` : ''}</p></div><div><h3>How it starts</h3><p class="mute">${air ? `Went on at ${clock(s.startedAt)}.` : s.autoStart ? `By itself at ${clock(s.startAt)}, because the sound check ${s.checked ? 'passed' : 'has to pass first'}.` : `When you press "Put them on now". Planned for ${clock(s.startAt)}.`}</p></div></div></section>`;
};
A.showsshort = () => S.show.minutes < 20 ? UI.toast('This show is already down to ' + S.show.minutes + ' minutes.', 'warn') : A.showcmd('-15');
A.showskey = () => showsOnAir(S.show) ? A.showcmd('stop') : A.showscancel(S.show.id);

const showsList = () => {
  const up = S.shows.filter((s) => s.phase !== 'over').sort((a, b) => a.startAt - b.startAt), days = []; for (const s of up) { const d = dayName(s.startAt); if (!days.length || days.at(-1)[0] !== d) days.push([d, []]); days.at(-1)[1].push(s); }
  return `<section class="panel"><div class="row"><h2>Booked</h2><span class="mute">${up.length} ${up.length === 1 ? 'show' : 'shows'}</span></div>${days.length ? days.map(([d, l]) => `<h3 class="shows-day">${d}</h3>${l.map((s) => { const now = s.id === S.show.id && s.phase !== 'booked' && s.phase !== 'door', air = now && showsOnAir(s); return `<article class="shows-row"><span class="num shows-time">${clock(s.startAt)}<span class="mute small">to ${clock(ShowClock.endsAt(s))}</span></span><div class="shows-what"><b>${esc(s.title)}</b><span class="mute">${esc(s.guest)}, ${showsHandle(s)}</span><span class="row shows-tags"><span class="tag">${showsKinds[s.kind][0]}</span><span class="tag">${s.minutes} min</span><span class="tag">${showsMusic[s.music][0].replace('I have permission in writing', 'Written permission')}</span><span class="tag ${s.agreed ? 'ok' : ''}">${s.agreed ? 'Agreed to the rules' : 'Hasn\'t agreed yet'}</span>${now ? `<span class="tag ${air ? 'live' : 'warn'}">${air ? 'On air' : 'In the green room'}</span>` : ''}</span></div><div class="row shows-acts"><button type="button" class="btn s" data-a="copy" data-v="${esc(showsUrl(s))}">${icon('copy')}Copy link</button>${btn('Invite', 'showsrun', s.id, 's')}${air ? '' : btn('Edit', 'showsedit', s.id, 's') + btn('Cancel', 'showscancel', s.id, 's')}</div></article>`; }).join('')}`).join('') : `<div class="empty">No shows booked. Press "Book a show" and we'll make the invite for you.</div>`}</section>`;
};
const showsReplays = () => {
  const st = showsSt();
  return `<section class="panel"><div class="row"><h2>Recordings</h2><span class="mute">Only you can play these</span></div>${showsRecs().map((r) => { const on = st.play === r.id; return `<article class="shows-row"><span class="shows-time">${new Date(r.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}<span class="mute small num">${len(r.len)}</span></span><div class="shows-what"><b>${esc(r.title)}</b><span class="mute">${esc(r.guest)}</span>${r.finished ? '' : '<span class="row shows-tags"><span class="tag warn">Still being saved</span></span>'}${on ? `<div id="showsaudio"></div>` : ''}</div><div class="row shows-acts">${btn(icon(on ? 'pause' : 'play') + (on ? 'Close' : 'Listen'), 'showsplay', r.id, 's')}<a class="btn s" href="${esc(r.link)}&save">Save the file</a>${btn('What played', 'showsreclist', r.id, 's')}${btn('Delete', 'showsrecdel', r.id, 's')}</div></article>`; }).join('') || `<div class="empty">${S.recsWhy || 'Nothing recorded yet. Every live show is recorded here by itself.'}</div>`}</section>`;
};
let showsPlayer = null;
A.showsplay = (id) => { const st = showsSt(); st.play = st.play === id ? null : id; showsPlayer?.pause(); showsPlayer = null; if (st.play) { showsPlayer = new Audio(S.recs.find((r) => r.id === id).link); showsPlayer.controls = true; showsPlayer.play().catch(() => {}); } UI.draw(); };
A.showsreclist = (id) => { const r = S.recs.find((x) => x.id === id), t = r.items.map((i) => `${len(i.at_ms)}  ${i.title}${i.artist ? ', ' + i.artist : ''}`).join('\n'); UI.ask({ title: 'What played in ' + esc(r.title), no: 'Close', html: `<label class="sr" for="showsr-text">List</label><textarea id="showsr-text" readonly rows="9">${esc(t)}</textarea>${btn(icon('copy') + 'Copy', 'copy', t)}` }); };
A.showsrecdel = (id) => { const st = showsSt(), r = S.recs.find((x) => x.id === id); UI.ask({ title: `Delete ${esc(r.title)}?`, html: '<p>The recording and its list go away for good. This can\'t be undone.</p>', ok: 'Delete it', okClass: 'bad', async onOk() { await S.live('/recordings/' + id, null, 'DELETE'); if (st.play === id) A.showsplay(id); S.recs = S.recs.filter((x) => x.id !== id); UI.toast('Deleted.'); } }); };
A.showscancel = (id) => { const s = S.shows.find((x) => x.id === id) || S.show; UI.ask({ title: `Cancel ${esc(s.title)}?`, html: `<p>${esc(s.guest)}'s link stops working${s.phase === 'green' ? ' and they are sent out of the green room' : ''}. The song list plays through that time.</p>`, no: 'Keep it', ok: 'Cancel the show', okClass: 'bad', async onOk() { await S.rpc('live_show_cancel', { p_id: id }); if (S.lineOpen()) S.tell({ t: 'stop', show: id }); else S.live('/withdraw', { show: id }).catch(() => {}); await S.loadShows(); UI.toast('Cancelled ' + s.title + '.'); } }); };

const showsInviteText = (s) => `You're booked on ONUS Radio: "${s.title}", ${showsWhen(s.startAt)}, for ${showsMins(s.minutes)}. Open ${showsUrl(s)} up to ${s.openMin} minutes early and sign in to ONUS as ${showsHandle(s)}. We'll check your sound together, then you're on.`;
const showsInvite = (s) => UI.ask({ title: `Invite ${esc(s.guest)}`, no: 'Done', html: `<label class="field"><span>Their link</span><input id="showsi-link" readonly value="${esc(showsUrl(s))}"><small>The link alone doesn't let anyone in. They also have to sign in to ONUS as ${esc(showsHandle(s))}.</small></label>${btn(icon('copy') + 'Copy link', 'copy', showsUrl(s))}<label class="field"><span>Ready to send</span><textarea id="showsi-text" readonly rows="6">${esc(showsInviteText(s))}</textarea></label>${btn(icon('copy') + 'Copy message', 'copy', showsInviteText(s), 'main')}` });

const showsRadio = (name, items, on, cls) => `<div class="shows-radios ${cls || ''}">${Object.entries(items).map(([v, [t, d]]) => `<label><input type="radio" name="${name}" value="${v}" ${v === on ? 'checked' : ''} ${name === 'showsf-music' ? 'data-in="showsform"' : ''}><span><b>${t}</b>${d ? `<small>${d}</small>` : ''}</span></label>`).join('')}</div>`;
const showsForm = (s) => {
  const d = new Date(s ? s.startAt : new Date(S.now()).setHours(20, 0, 0, 0) + 864e5), set = [30, 45, 60, 90, 120], m = s ? s.minutes : 90, v = (x) => esc(s ? x : ''), hold = s && s.id === S.show.id && s.phase === 'green';
  UI.ask({ title: s ? `Edit ${esc(s.title)}` : 'Book a show', ok: s ? 'Save changes' : 'Book it and make the invite', html: `
  <div class="shows-f2"><label class="field"><span>Guest name</span><input id="showsf-guest" required maxlength="40" value="${v(s && s.guest)}" autocomplete="off"></label><label class="field"><span>Their ONUS account</span><input id="showsf-acc" required maxlength="30" value="${v(s && showsHandle(s))}" placeholder="@name" autocomplete="off"></label></div><p class="small mute" style="margin-top:4px">Only this account can use the invite.</p>
  <label class="field"><span>Show title</span><input id="showsf-title" required maxlength="60" value="${v(s && s.title)}" autocomplete="off"></label>
  <fieldset><legend>What kind of show</legend>${showsRadio('showsf-kind', showsKinds, s ? s.kind : 'dj', 'two')}</fieldset>
  <div class="shows-f2"><label class="field"><span>Date</span><input id="showsf-date" type="date" required value="${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}"></label><label class="field"><span>Start time</span><input id="showsf-time" type="time" required value="${pad(d.getHours())}:${pad(d.getMinutes())}"></label></div>
  <div class="shows-f2"><label class="field"><span>Length</span><select id="showsf-len" data-in="showsform">${set.map((x) => `<option value="${x}" ${x === m ? 'selected' : ''}>${showsMins(x)}</option>`).join('')}<option value="custom" ${set.includes(m) ? '' : 'selected'}>Pick my own</option></select></label><label class="field" id="showsf-cwrap" ${set.includes(m) ? 'hidden' : ''}><span>Minutes, 5 to 240</span><input id="showsf-custom" type="number" min="5" max="240" value="${m}"></label></div>
  <fieldset><legend>What music they may play</legend>${showsRadio('showsf-music', showsMusic, s ? s.music : 'onus')}</fieldset>
  <label class="field" id="showsf-pwrap" ${s && s.music === 'written' ? '' : 'hidden'}><span>Who gave permission, and for what</span><input id="showsf-perm" maxlength="160" value="${v(s && s.permission || '')}"></label>
  <fieldset><legend>Who puts them on</legend>${showsRadio('showsf-auto', { auto: ['It starts by itself', 'At the start time, once their sound check has passed.'], me: ['It waits for me', 'They stay in the green room until you press the button.'] }, s && !s.autoStart ? 'me' : 'auto')}</fieldset>
  <label class="field"><span>Green room opens</span><select id="showsf-open">${[15, 30, 45, 60].map((x) => `<option value="${x}" ${x === (s ? s.openMin : 30) ? 'selected' : ''}>${x} minutes before</option>`).join('')}</select></label>
  <label class="field"><span>Notes for the guest</span><textarea id="showsf-notes" rows="3" placeholder="One per line. Leave empty for our usual three.">${v(s && s.notes ? s.notes.join('\n') : '')}</textarea></label>
  <label class="row"><input type="checkbox" class="switch" id="showsf-replay" ${s && s.replay ? 'checked' : ''}><span><b>Tell them there may be a replay</b><br><span class="small mute">Every show is recorded for you either way. With this off, they are told nobody else will hear it again.</span></span></label>
  <p id="showsf-err" class="shows-err" role="alert"></p>`,
    onOk(d) {
      const g = (x) => d.querySelector('#showsf-' + x).value.trim(), r = (x) => d.querySelector(`[name=showsf-${x}]:checked`).value, bad = (t) => { d.querySelector('#showsf-err').textContent = t; return false; };
      const minutes = g('len') === 'custom' ? Math.round(+g('custom')) : +g('len'), startAt = new Date(g('date') + 'T' + g('time')).getTime(), guest = g('guest'), title = g('title'), music = r('music');
      if (!guest || !title) return bad('Give the guest and the show a name.'); if (!g('acc').replace('@', '')) return bad('Add their ONUS account, so only they can use the invite.'); if (!(minutes >= 5 && minutes <= 240)) return bad('Pick a length from 5 to 240 minutes.');
      const same = s && Math.abs(startAt - s.startAt) < 60000; if (!startAt || (!same && startAt < S.now())) return bad('That time has already passed. Pick a later one.');
      if (music === 'written' && !g('perm')) return bad('Write down who gave permission, and for what.');
      if (s) { const cur = S.show.id === s.id ? S.show : s; if (cur.phase === 'over' || showsOnAir(cur)) return bad('That show has already started, so it can\'t be changed here. Use +15 min or Stop.'); }
      bad(''); return S.rpc('live_show_save', { p: { ...(s ? { id: s.id } : {}), handle: g('acc').replace(/^@/, ''), guest_name: guest, title, kind: r('kind'), music, permission: music === 'written' ? g('perm') : '', minutes, start_ms: same ? s.startAt : startAt, open_min: +g('open'), auto_start: r('auto') === 'auto', replay: d.querySelector('#showsf-replay').checked, note: g('notes') } })
        .then(async (row) => { await S.loadShows(); if (S.lineOpen()) S.live('/pass', { role: 'owner' }).catch(() => {}); if (s) UI.toast('Saved.' + (row.agreed ? '' : ' ' + guest + ' has to agree to the rules again.')); else setTimeout(() => showsInvite(S.shows.find((x) => x.id === row.id)), 0); });
    } });
};
A.showsform = () => { const q = (x) => document.querySelector(x); q('#showsf-cwrap').hidden = q('#showsf-len').value !== 'custom'; q('#showsf-pwrap').hidden = q('[name=showsf-music]:checked').value !== 'written'; };
A.showsbook = () => showsForm(null);
A.showsedit = (id) => showsForm(S.shows.find((x) => x.id === id));

PAGES.shows = {
  title: 'Shows',
  strip() {
    const s = S.show, g = esc(s.guest); if (!s.id) return '';
    if (showsOnAir(s)) {
      const why = s.holding ? `${s.holding === 'dropped' ? 'Dropped off' : 'Went silent'}. Songs are covering.` : s.phase === 'ending' ? 'Fading out, songs coming up' : !s.connected ? 'Connection lost, waiting a moment' : esc(s.title);
      return `<section class="nowshow" aria-label="Show on air"><p class="shows-who"><b>${g}</b><span>${why}</span></p><span class="big" data-t="showleft" title="Time left"></span><span class="extra">left, ends ${clock(ShowClock.endsAt(s))}</span><div class="end">${s.phase === 'live' && !s.holding ? btn(`Drop last ${s.delaySec} seconds`, 'showcmd', 'dump', 'extra', 'title="Listeners are 10 seconds behind the guest. This throws away what they haven\'t heard yet."') : ''}${s.phase === 'live' ? btn('+15 min', 'showcmd', '+15', 'shows-opt') : ''}${btn('Stop', 'showcmd', 'stop')}</div></section>`;
    }
    if (s.phase === 'green' && S.until() < 30 * 60000) return `<section class="nowshow wait" aria-label="Guest waiting"><p class="shows-who"><b>${g} ${!s.connected ? 'lost connection in the green room' : 'is in the green room' + (s.checked ? ', sound checked' : '')}.</b><span>${s.autoStart ? 'Starts in' : 'Starts when you say. Planned in'} <span class="num" data-t="showleft"></span>${s.checked ? '' : '. Sound check still to do'}</span></p><div class="end">${s.checked && s.connected ? btn('Put them on now', 'showcmd', 'approve', 'shows-put') : S.page === 'shows' ? '' : btn('Open Shows', 'go', 'shows')}</div></section>`;
    return '';
  },
  draw() { return S.warnings() + head('Shows', 'Give someone the station for a set time. They need your invite and their own ONUS sign in, and they lose the air the moment their time is up.', btn(icon('plus') + 'Book a show', 'showsbook', '', 'main')) + showsNow() + showsList() + showsReplays(); },
  live() {
    const n = $('showsnow'); if (n && S.show.phase !== 'over') n.style.left = showsAt(S.show, S.now()) + '%';
    const a = $('showsaudio'); if (a && showsPlayer && !a.firstChild) a.append(showsPlayer);
  },
};
