// Turns the station's machine on when somebody needs it and off when nobody does, and tells it about the shows.
// `box` is the machine: { running, start(), stop(), fetch(path, init) }. `store` keeps the shows, so a machine that is replaced gets them back.
import { Say } from './gate.js';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export class Keeper {
  constructor({ box, store, setAlarm, token, log = console.log, idleMs = 5 * 60000, now = Date.now }) { Object.assign(this, { box, store, setAlarm, token, log, idleMs, now }); this.waking = null; }
  async ask(path, body) {
    const r = await this.box.fetch(path, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + this.token, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
    const a = await r.json().catch(() => ({})); if (!r.ok) throw new Say(r.status === 401 || r.status >= 500 ? 503 : r.status, r.status === 401 || r.status >= 500 ? 'The station is not ready. Try again in a moment.' : a.error || 'That did not work.'); return a;
  }
  /** On, answering, and knowing its shows. Many callers share one start. */
  wake() { return (this.waking ??= this.#wake().finally(() => { this.waking = null; })); }
  async #wake() {
    let fresh = false; if (!this.box.running) { await this.box.start(); fresh = true; }
    for (let i = 0; ; i++) { try { const h = await this.box.fetch('/health'); await h.arrayBuffer(); break; } catch (e) { if (!this.box.running) { await this.box.start(); fresh = true; } if (i >= 120) { this.log('the machine does not start: ' + e.message); throw new Say(503, 'The station did not start. Try again in a minute.'); } await wait(500); } }
    if (fresh || !this.told) { this.told = true; await this.tell(Object.values((await this.store.get('shows')) || {})); }
    await this.store.put('used', this.now()); await this.setAlarm(this.now() + 60000);
  }
  async tell(shows) { const done = (await this.store.get('done')) || {}; for (const s of shows) if (done[s.id] !== s.start_at && s.start_at + s.minutes * 60000 > this.now()) await this.ask('/api/shows', s).catch((e) => { if (!/already begun|is over/.test(e.message)) this.log('show ' + s.id + ': ' + e.message); }); }
  async keep(shows) { const all = (await this.store.get('shows')) || {}; for (const s of shows) all[s.id] = s; for (const [k, s] of Object.entries(all)) if (s.start_at + s.minutes * 60000 < this.now() - 3600000) delete all[k]; await this.store.put('shows', all); }
  async pass({ role, user, show, shows }) {
    if (role === 'guest' && ((await this.store.get('done')) || {})[show] === shows[0].start_at) throw new Say(409, 'This show is over.');
    await this.keep(shows); await this.wake(); await this.tell(shows); if (role === 'owner') await this.dropGone(shows);
    return this.ask('/api/keys', role === 'owner' ? { user, role } : { user, role, show });
  }
  /** Shows the owner cancelled or moved out of the list are taken off the machine too. The owner's pass carries the full list. */
  async dropGone(shows) { const ids = new Set(shows.map((s) => s.id)), all = (await this.store.get('shows')) || {}; for (const id of Object.keys(all)) if (!ids.has(id) && all[id].start_at + all[id].minutes * 60000 > this.now()) { await this.ask('/api/withdraw', { show: id }).catch(() => {}); delete all[id]; } await this.store.put('shows', all); }
  /** A show that ended or was stopped stays ended, also on a fresh machine. */
  async over(id, start) { const done = (await this.store.get('done')) || {}; if (start == null || done[id] === start) return; done[id] = start; for (const k of Object.keys(done)) if (done[k] < this.now() - 2 * 86400000) delete done[k]; await this.store.put('done', done); }
  async withdraw(id) { const all = (await this.store.get('shows')) || {}; await this.over(id, all[id]?.start_at); delete all[id]; await this.store.put('shows', all); if (!this.box.running) return { ok: false }; return this.ask('/api/withdraw', { show: id }).catch(() => ({ ok: false })); }
  async machine() { const over = (await this.store.get('done')) || {}; if (!this.box.running) return { on: false, over }; try { const r = await this.box.fetch('/health'); return { on: true, over, health: await r.json() }; } catch { return { on: true, over, health: null }; } }
  /** Once a minute while the machine is on. Off after five minutes with nobody connected, nothing on the air and all files handed over. */
  async tick() {
    if (!this.box.running) { // it went away by itself: bring it back if a show is on right now
      const on = Object.values((await this.store.get('shows')) || {}).some((s) => s.start_at < this.now() && s.start_at + s.minutes * 60000 > this.now()); if (on && (await this.store.get('live'))) { this.log('the machine went away during a show, starting it again'); this.told = false; await this.wake(); } return; }
    let h = null; try { h = await (await this.box.fetch('/health')).json(); } catch { /* counted as busy below, unless it stays that way */ }
    const busy = !h ? (this.dead = (this.dead || 0) + 1) < 3 : h.sockets > 0 || h.streaming || h.running || h.sink?.waiting > 0; if (h) { this.dead = 0; try { for (const s of (await this.ask('/api/shows')).shows) if (s.phase === 'over') await this.over(s.id, s.bookedAt); } catch { /* next minute */ } } await this.store.put('live', !!h?.streaming); if (busy) await this.store.put('used', this.now());
    if (this.now() - ((await this.store.get('used')) || 0) >= this.idleMs || this.dead >= 3) { this.log(this.dead >= 3 ? 'the machine does not answer, turning it off' : 'nobody needs the machine, turning it off'); this.dead = 0; this.told = false; await this.box.stop(); if (await this.store.get('live')) await this.setAlarm(this.now() + 15000); return; }
    await this.setAlarm(this.now() + 60000);
  }
}
