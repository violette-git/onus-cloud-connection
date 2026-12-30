/* Mic: your voice, what the music does under it, and the private line to your guest. */
const micModes = [['talkover', 'Talk over', 'Music dips under your voice'], ['break', 'Break', 'Music stops after this song'], ['cutin', 'Cut in', 'Music stops now']];
const micDb = (v) => (v > 0 ? '+' : '') + v + '\u00a0dB';
const micFader = (k, label, min, max, hint) => `<div class="mic-fader"><div class="row"><label for="mic-${k}">${label}</label><output class="mono end" id="mic-${k}-o" for="mic-${k}">${micDb(S.mic[k])}</output></div><input type="range" id="mic-${k}" min="${min}" max="${max}" step="1" value="${S.mic[k]}" data-k="${k}" data-oninput="miclevel" data-in="micleveldone" aria-describedby="mic-${k}-h"><small class="mute" id="mic-${k}-h">${hint}</small></div>`;
let micHolding = false, micBig = false;
PAGES.mic = {
  title: 'Mic',
  draw() {
    const m = S.mic, c = S.cur(), n = S.now(), mode = micModes.find((x) => x[0] === m.mode), s = S.show, guest = s.connected && s.phase !== 'over', hold = S.st?.mic.hold; if (micBig) return this.big();
    return S.warnings() + head('Mic', `Listeners hear you about ${Math.round((S.shift - 1200) / 1000)} seconds later.`, btn('Big clock', 'micbig', '1')) + `
    <section class="chassis mic-desk" aria-label="Live desk"><div class="mic-top">
        <div class="mic-well"><button type="button" id="mic-air" class="mic-air ${m.open ? 'on' : ''}" data-a="mic" data-v="toggle" aria-pressed="${m.open}">${icon('mic')}<b>${m.open ? 'On air' : S.opening ? 'Opening' : 'Open mic'}</b><span class="mono" data-t="micfor"></span></button>
          <p>${m.open ? `<b>${mode[1]}.</b> ${micHolding ? 'Let go to close.' : 'Press again to close.'}` : `Your mic is closed. Set to <b>${mode[1].toLowerCase()}</b>.`}</p>
          <button type="button" id="mic-hold" class="btn mic-hold ${micHolding ? 'live' : ''}">${micHolding ? 'You\'re on. Let go to stop' : 'Hold to talk'}</button></div>
        <div class="mic-now"><div class="row mic-song"><div><h2>${esc(c.title)}</h2><p class="mute">${esc(c.artist)}</p></div><div class="end mic-count"><span class="big" data-t="remain"></span><span class="mute small">to the next one</span></div></div>
          <div class="mic-tl" role="img" aria-label="Song position"><i class="done" id="mic-done"></i><i class="needle" id="mic-head"></i></div>
          <div class="mic-modes" role="group" aria-label="What the music does when you talk">${micModes.map(([v, a, b]) => `<button type="button" data-a="mic" data-v="${v}" aria-pressed="${m.mode === v}"><b>${a}</b><span>${b}</span></button>`).join('')}</div>
          <div class="row mic-state">${S.onNow === 'guest' ? `<span class="tag live">${esc(s.guest)} is on air under you</span>` : hold === 'break-wait' ? '<span class="tag warn">Music stops when this song ends</span>' : hold ? '<span class="tag warn">Music is waiting. It comes back when you close the mic</span>' : '<span class="tag">Music is playing</span>'}</div></div></div>
      <div class="mic-strips"><div class="mic-strip"><div class="row"><h3>Mic</h3><span class="mono small mute end" data-db="mic"></span></div>${lvl('mic', 'Mic')}${micFader('gain', 'Gain', -12, 20, 'How loud your voice is')}${micFader('gate', 'Mute below', -80, -20, 'Quieter than this and the mic stays silent')}</div>
        <div class="mic-strip"><div class="row"><h3>Music</h3><span class="mono small mute end" data-db="music"></span></div>${lvl('music', 'Music')}${micFader('duck', 'Music level under your voice', -30, 0, 'Used in talk over')}</div>
        <div class="mic-strip"><div class="row"><h3>Going out</h3><span class="mono small mute end" data-db="l"></span></div>${lvl('l', 'Going out')}<label class="field" style="margin-top:14px"><span>Which mic</span><select id="mic-dev" data-in="micdev"><option value="">The one my computer uses</option>${(S.mics || []).map((d) => `<option value="${esc(d.deviceId)}" ${d.deviceId === m.device ? 'selected' : ''}>${esc(d.label || 'Microphone')}</option>`).join('')}</select><small>${S.mics ? 'Changes right away, also on air.' : 'The list fills in the first time you open the mic.'}</small></label></div></div></section>
    <div class="mic-two"><section class="panel stack"><h2>Talk to your guest</h2><p class="mute">${guest ? `${esc(s.guest)} is ${s.phase === 'live' ? 'on air' : 'in the green room'}. Only ${esc(s.guest)} hears you on this, never listeners.` : 'Nobody is in the green room yet. This wakes up when your guest arrives.'}</p><div class="row"><button type="button" class="btn ${m.talkback ? 'main' : ''}" data-a="showstalk" aria-pressed="${m.talkback}" ${guest ? '' : 'disabled'}>${icon('talk')}${m.talkback ? 'Stop talking to your guest' : 'Talk to guest'}</button>${guest ? btn(icon('ear') + (S.ear === 'guest' ? 'Stop listening' : 'Listen to them'), 'ear', 'guest') + `<span class="mic-gl">${lvl('guest', 'Guest')}</span>` : ''}</div>${m.talkback && m.open ? '<p class="mic-warn">Your mic is open too. While you talk to your guest, it is kept off the air.</p>' : ''}</section>
      <section class="panel stack"><h2>On deck</h2><ol class="mic-next">${S.next().slice(0, 4).map((q) => `<li><span class="num">${clock(q.at)}</span><span><b>${esc(q.title)}</b><span class="mute small">${q.kind === 'host' ? 'Talks before the next song' : esc(q.artist)}</span></span><span class="num mute">${len(q.end - q.at)}</span></li>`).join('')}</ol><p class="small mute">On a phone, keep the screen on while you talk. The mic goes to sleep if the phone locks.</p></section></div>`;
  },
  big() {
    const guest = S.show.phase === 'live', live = S.onNow !== 'songs', q = S.next().find((x) => x.kind === 'song');
    return `<div class="mic-big" role="dialog" aria-label="Big clock"><div class="row"><span class="lamp ${live ? 'on' : ''}">${S.onNow === 'guest' ? 'Guest on air' : live ? 'Mic on air' : 'Songs on air'}</span><button type="button" class="btn end" id="mic-bigx" data-a="micbig" data-v="">${icon('x')}Close</button></div>
      <div class="mid"><h1 class="sr">Big clock</h1><p class="big hms"><span id="mic-hms"></span><small id="mic-ampm"></small></p><p class="mute">${guest ? 'Left for ' + esc(S.show.guest) : 'Left in ' + esc(S.cur().title)}</p><p class="big left" data-t="${guest ? 'showleft' : 'remain'}"></p><div class="bar ${live ? 'live' : ''}"><i id="mic-bigbar"></i></div></div>
      <div class="row foot"><p>${q ? '<span class="mute">Next</span> <b>' + esc(q.title) + '</b> ' + esc(q.artist) : ''}</p><button type="button" id="mic-bigair" class="btn end ${S.mic.open ? 'live' : 'main'}" data-a="mic" data-v="toggle">${icon('mic')}${S.mic.open ? 'Close mic' : 'Open mic'} <span class="mono" data-t="micfor"></span></button></div></div>`;
  },
  live(lv) {
    for (const e of document.querySelectorAll('[data-db]')) { const v = lv[e.dataset.db]; e.textContent = v > -60 ? v.toFixed(0) + ' dB' : 'silent'; }
    const c = S.cur(), f = Math.max(0, Math.min(1, (S.now() - c.at) / (c.end - c.at))) * 100, b = $('mic-bigbar'); if ($('mic-done')) { $('mic-done').style.width = f + '%'; $('mic-head').style.left = f + '%'; }
    if (b) { b.style.width = (S.show.phase === 'live' ? 100 - S.left() / (S.show.minutes * 600) : f) + '%'; $('mic-hms').textContent = clock(S.now(), true).replace(/ .M/, ''); $('mic-ampm').textContent = clock(S.now()).slice(-2); }
  },
};
const micHoldOn = async () => { if (S.mic.open || micHolding) return; micHolding = true; UI.draw(); if (!(await S.needMic())) { micHolding = false; return UI.draw(); } if (micHolding) S.sendMic({ open: true }); };
const micHoldOff = () => { if (!micHolding) return; micHolding = false; S.sendMic({ open: false }); UI.draw(); };
document.addEventListener('pointerdown', (e) => { if (e.target.closest('#mic-hold')) micHoldOn(); }); for (const k of ['pointerup', 'pointercancel']) document.addEventListener(k, micHoldOff); addEventListener('blur', micHoldOff);
document.addEventListener('contextmenu', (e) => { if (e.target.closest('#mic-hold')) e.preventDefault(); });
document.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && e.target.id === 'mic-hold') { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) micHoldOn(); } if (e.key === 'Escape' && micBig && $('dialog').hidden) A.micbig(''); }, true);
document.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') micHoldOff(); }, true);
A.micbig = (v) => { micBig = !!v; UI.draw(); const b = $(v ? 'mic-bigx' : 'mic-air'); if (b) b.focus({ preventScroll: true }); };
A.miclevel = (v, el) => { S.mic[el.dataset.k] = +v; $(el.id + '-o').textContent = micDb(+v); S.sendMic({}); }; A.micleveldone = () => { S.saveMic(); S.sendMic({}); };
A.micdev = async (v) => { S.mic.device = v; S.saveMic(); if (S.captured) { S.captured = false; await S.needMic(); } };
