/* Who is here, and which of the two pages they get. */
const gate = (title, text, acts) => () => `<main class="guest"><div class="guest-mid" style="padding:12vh 20px"><div class="brand" style="margin-bottom:28px"><img src="/deck-files/mark.png" alt="ONUS" width="46"></div><h1 class="guest-h">${title}</h1><p class="guest-lead">${text}</p><div class="row">${acts || ''}</div></div></main>`;
window.onusDeckStart = async (sb) => {
  S.sb = sb; const show = (/^\/live\/([a-z0-9]{12})\/?$/.exec(location.pathname) || [])[1], guest = location.pathname.startsWith('/live'); if (guest) S.view = 'guest';
  const link = (href, t, cls) => `<a class="btn ${cls || ''}" href="${href}">${t}</a>`, here = location.pathname.replace(/\/$/, ''), begin = () => { UI.boot(); };
  document.addEventListener('pointerdown', () => S.line?.wakeUp()); if (guest) document.title = 'ONUS guest booth';
  const { data } = await sb.auth.getSession(), me = data.session?.user;
  if (guest && !show) { S.gate = gate('This link isn\'t complete', 'Ask the station to send it again.'); return begin(); }
  if (!me) { S.gate = guest ? gate('You\'re invited to ONUS Radio', 'Sign in with the ONUS account the station invited, and your show opens here.', link('/auth?next=' + encodeURIComponent(here), 'Sign in to ONUS', 'main guest-big')) : gate('The Tape Deck is locked', 'Only the station owner can open it.', link('/auth?next=' + encodeURIComponent(here), 'Sign in', 'main guest-big')); return begin(); }
  try {
    if (guest) {
      const r = await S.rpc('live_show_get', { p_id: show }); S.skew = r.server_now_ms - Date.now(); S.show = S.toShow(r); if (r.status !== 'booked') { S.gate = gate('This show was cancelled', 'Ask the station for a new time.'); return begin(); }
      if (ShowClock.endsAt(S.show) < S.now()) Object.assign(S.show, { phase: 'over', why: 'time' }); await S.loadList(); setInterval(() => S.loadList(), 60000);
      if (S.show.agreed && guestDoor()) S.guestStep = 3;
      if (S.show.music === 'onus') sb.from('radio_tracks').select('id, duration_ms, content_type, r2_key, song:songs(title), by:profiles(handle)').eq('status', 'active').limit(1000).then((q) => { S.songs = (q.data || []).map((t) => ({ id: t.id, title: t.song?.title || 'Untitled', artist: t.by?.handle || '', len: t.duration_ms, url: '/radio/audio/' + t.r2_key.replace(/^radio\//, '') })).sort((a, b) => a.title.localeCompare(b.title)); UI.draw(); });
      return begin();
    }
    if ((await S.rpc('radio_is_admin')) !== true) { S.gate = gate('The Tape Deck is locked', 'This account isn\'t the station owner\'s. If you were invited to a show, open the link the station sent you.', link('/', 'Go to ONUS')); return begin(); }
    const set = await sb.from('radio_settings').select('*').eq('id', 1).maybeSingle(); if (set.data) { S.sendOn = set.data.stream_enabled; S.air = set.data.air_source || 'windows'; }
    begin(); await S.loadList(); UI.draw(); setInterval(() => S.loadList(), 20000); await S.loadShows(); setInterval(() => { if ($('dialog').hidden) S.loadShows().catch(() => {}); }, 60000); S.loadRecs();
  } catch (e) { S.gate = gate('That didn\'t open', esc(e.message), btn('Try again', 'reload', '', 'main') + (guest ? link('/auth?next=' + encodeURIComponent(here), 'Use another account') : '')); if (!S.ready) begin(); else UI.draw(); }
};
A.reload = () => location.reload();
