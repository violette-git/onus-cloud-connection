/* Small helpers every page uses. A page is: PAGES.name = { title, icon, draw(){ return html }, live(){}, }.
 * Clicks: data-a="action" data-v="value" runs A.action(value, element). Inputs: data-in="action" runs A.action(value, element) on change
 * (data-oninput instead of data-in runs on every keystroke). Text from data goes through esc(). */
const PAGES = {}, A = {};
const hashOf = (p) => p === 'settings' ? 'deck-settings' : p; // claude.ai keeps #settings for itself
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const $ = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, '0');
const clock = (ms, sec) => { const d = new Date(ms), h = d.getHours(); return (h % 12 || 12) + ':' + pad(d.getMinutes()) + (sec ? ':' + pad(d.getSeconds()) : '') + (h < 12 ? ' AM' : ' PM'); };
const len = (ms) => { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600); return (h ? h + ':' + pad(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + pad(s % 60); };
const dayName = (ms) => { const d = new Date(ms), t = new Date(S.now()); const n = Math.round((new Date(d).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }); };
const ICONS = { deck: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="11.5" r="2"/><circle cx="15.5" cy="11.5" r="2"/><path d="M7 19l1.5-3h7L17 19"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>', shows: '<rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4M9.500 15l2 2 3.500-4"/>', library: '<path d="M4 6h10M4 11h10M4 16h6"/><circle cx="16" cy="17" r="2.500"/><path d="M18.500 17V8l2.500 1"/>', uploads: '<path d="M12 15V4M7.500 8.500L12 4l4.500 4.500M4 15v4h16v-4"/>', schedule: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>', storage: '<path d="M7 18a4.500 4.500 0 0 1 .5-9 5.500 5.500 0 0 1 10.500 1.500A3.800 3.800 0 0 1 17.500 18z"/>', hosts: '<circle cx="9" cy="9" r="3.500"/><path d="M3 20c.5-3.500 2.700-5.500 6-5.500s5.500 2 6 5.500M16 6a5 5 0 0 1 0 6M18.500 4a8.500 8.500 0 0 1 0 10"/>', rules: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', log: '<path d="M6 3.500h9l4 4v13H6zM9 11h7M9 15h7"/>', settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100"/>', map: '<path d="M4 12.500l4.500 4.500L20 6"/>', more: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  play: '<path d="M7 4l13 8-13 8z"/>', pause: '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>', stop: '<path d="M5 5h14v14H5z"/>', skip: '<path d="M4 4l10 8-10 8zM16 4h3.500v16H16z"/>', ear: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.500 8.500a5 5 0 0 1 0 7"/>', eject: '<path d="M12 4l8 10H4zM4 17h16v3H4z"/>', talk: '<path d="M4 5h16v11H9l-5 4z"/>', phone: '<rect x="7" y="2.500" width="10" height="19" rx="2"/><path d="M11 18.500h2"/>', x: '<path d="M5 5l14 14M19 5L5 19"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>', plus: '<path d="M12 5v14M5 12h14"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="1.500"/><path d="M16 8V4H4v12h4"/>', check: '<path d="M4 12.500l5 5L20 6.500"/>' };
const FILLED = 'play pause stop skip eject';
const icon = (n, cls) => `<svg class="i ${FILLED.includes(n) ? 'fill' : ''} ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const btn = (text, a, v, cls, extra) => `<button type="button" class="btn ${cls || ''}" data-a="${a}" data-v="${esc(v)}" ${extra || ''}>${text}</button>`;
const seg = (a, items, on) => `<div class="seg" role="group">${items.map(([v, t]) => `<button type="button" data-a="${a}" data-v="${esc(v)}" aria-pressed="${v === on}">${t}</button>`).join('')}</div>`;
const lvl = (name, label) => `<div class="lvl" data-lv="${name}" role="img" aria-label="${esc(label || name)} level"><i></i></div>`;
const head = (title, text, end) => `<div class="head"><h1>${title}</h1>${text ? `<p>${text}</p>` : ''}${end ? `<div class="end">${end}</div>` : ''}</div>`;

const UI = {
  nav: ['deck', 'mic', 'shows'], bar: ['deck', 'mic', 'shows'],
  /* Redraw the page. Keeps scroll, focus and the caret, so an action can call it freely. */
  draw() {
    const f = document.activeElement, id = f && f.id, sel = f && 'selectionStart' in f ? f.selectionStart : null, keep = [...document.querySelectorAll('[data-keep]')].map((e) => [e.dataset.keep, e.scrollLeft, e.scrollTop]);
    const guest = S.view === 'guest';
    $('app').innerHTML = S.gate ? S.gate() : guest ? PAGES.guest.draw() : this.shell();
    if (id && $(id)) { $(id).focus({ preventScroll: true }); try { if (sel != null) $(id).setSelectionRange(sel, sel); } catch { /* not a text box */ } }
    for (const [k, l, t] of keep) { const e = document.querySelector(`[data-keep="${k}"]`); if (e) { e.scrollLeft = l; e.scrollTop = t; } }
    this.live();
  },
  shell() {
    const p = PAGES[S.page] || PAGES.deck, dot = (n) => (n === 'shows' && S.show.phase === 'live') || (n === 'mic' && S.mic.open) ? '<i class="dot live"></i>' : n === 'shows' && S.show.phase === 'green' ? '<i class="dot warn"></i>' : '';
    const b = (n) => `<button type="button" data-a="go" data-v="${n}" ${S.page === n ? 'aria-current="page"' : ''}>${icon(PAGES[n] ? PAGES[n].icon || n : n)}<span>${PAGES[n] ? PAGES[n].title : 'More'}</span>${dot(n)}</button>`;
    return `<div class="shell"><nav class="rail" aria-label="Deck pages"><div class="brand"><img src="/deck-files/mark.png" alt="ONUS"><span><b>ONUS</b><span>Tape Deck</span></span></div>${this.nav.filter((n) => PAGES[n]).map(b).join('')}<div class="who">Only you can open this desk.<br><a href="/admin/radio">Songs, hosts and rules</a></div></nav><main id="main">${S.page === 'more' ? this.more() : PAGES.shows.strip ? PAGES.shows.strip() + p.draw() : p.draw()}</main><nav class="tabbar" aria-label="Deck pages">${this.bar.map(b).join('')}</nav></div>`;
  },
  more() { return head('More') + `<div class="grid">${this.nav.filter((n) => PAGES[n] && !this.bar.includes(n)).map((n) => btn(icon(PAGES[n].icon || n) + PAGES[n].title, 'go', n)).join('')}</div>`; },
  /* Runs 10 times a second: moves meters and any element with data-t="name", and calls the page's own live(). */
  live() {
    const lv = Sound.levels();
    for (const e of document.querySelectorAll('.lvl[data-lv]')) { const db = lv[e.dataset.lv] ?? -90; e.firstElementChild.style.clipPath = `inset(0 ${100 - Math.max(0, Math.min(1, (db + 60) / 60)) * 100}% 0 0)`; }
    for (const e of document.querySelectorAll('[data-t]')) { const v = S.text(e.dataset.t); if (v != null && e.textContent !== v) e.textContent = v; }
    const p = S.view === 'guest' ? PAGES.guest : PAGES[S.page]; if (p && p.live) p.live(lv);
  },
  toast(text, level) { const d = document.createElement('div'); d.textContent = text; d.className = level || ''; $('toasts').append(d); while ($('toasts').children.length > 3) $('toasts').firstChild.remove(); setTimeout(() => d.remove(), 6500); },
  /* UI.ask({ title, html, ok, okClass, onOk }) : one dialog at a time. onOk may return false to keep it open. */
  ask(o) { const d = $('dialog'), was = document.activeElement; d.hidden = false; d.innerHTML = `<form class="box" role="dialog" aria-modal="true" aria-labelledby="dt"><h2 id="dt">${o.title}</h2><div class="stack">${o.html || ''}</div><div class="acts"><button type="button" class="btn" value="no">${o.no || 'Cancel'}</button>${o.ok ? `<button class="btn ${o.okClass || 'main'}">${o.ok}</button>` : ''}</div></form>`;
    const close = () => { d.hidden = true; d.innerHTML = ''; if (was && was.isConnected) was.focus(); }; this.close = close;
    d.querySelector('form').onsubmit = (e) => { e.preventDefault(); const b = d.querySelector('.acts button:last-child'), r = o.onOk && o.onOk(d); if (r === false) return; if (r && r.then) { b.disabled = true; r.then((v) => { if (v === false) { b.disabled = false; return; } close(); UI.draw(); }, (x) => { b.disabled = false; const p = d.querySelector('.shows-err') || d.querySelector('.stack').appendChild(Object.assign(document.createElement('p'), { className: 'shows-err' })); p.setAttribute('role', 'alert'); p.textContent = x.message; }); return; } close(); UI.draw(); }; d.querySelector('[value=no]').onclick = close; (d.querySelector('input,select,textarea') || d.querySelector('.acts button:last-child')).focus(); },
  boot() {
    const run = (e, k) => { const t = e.target.closest(`[data-${k}]`); if (!t) return; const f = A[t.dataset[k]]; if (f) f(k === 'a' ? t.dataset.v : t.type === 'checkbox' ? t.checked : t.value, t, e); };
    document.addEventListener('click', (e) => { run(e, 'a'); if (e.target.id === 'dialog') this.close(); }); document.addEventListener('change', (e) => run(e, 'in')); document.addEventListener('input', (e) => run(e, 'oninput'));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('dialog').hidden) return this.close(); if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey || !$('dialog').hidden || S.view !== 'you') return; const a = S.keys[e.key.toLowerCase()]; if (a) { e.preventDefault(); A[a[0]](a[1]); } });
    addEventListener('hashchange', () => { const h = location.hash.slice(1); if (S.view === 'you' && this.nav.includes(h)) { S.page = h; this.draw(); scrollTo(0, 0); } });
    const h = location.hash.slice(1); if (S.view === 'you' && this.nav.includes(h)) S.page = h;
    this.draw(); setInterval(() => { S.tick(); this.live(); }, 100);
  },
};
A.go = (v) => { S.page = v; S.view = 'you'; try { history.replaceState(null, '', '#' + hashOf(v)); } catch { /* the frame may refuse */ } UI.draw(); scrollTo(0, 0); };
A.copy = (v) => { (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(() => UI.toast('Copied.'), () => UI.toast('Your browser would not copy. Select the text instead.', 'warn')); };
