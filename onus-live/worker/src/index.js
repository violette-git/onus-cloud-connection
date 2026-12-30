// onus-live: the online Tape Deck's front door (gate.js) and the machine that mixes a live show (../station), kept by one Durable Object.
import { DurableObject } from 'cloudflare:workers';
import { handle } from './gate.js'; import { Keeper } from './keeper.js'; import { Ingest } from './ingest.js';

export default {
  async fetch(req, env, ctx) {
    const st = env.STATION.getByName('onus'), call = async (m, ...a) => { const r = await st.call(m, ...a); if (r.error) throw Object.assign(new Error(r.error), { code: r.code }); return r.ok; };
    return handle(req, { ORIGINS: env.ORIGINS, SUPABASE_URL: env.SUPABASE_URL, SUPABASE_KEY: env.SUPABASE_KEY, STATION_TOKEN: env.STATION_TOKEN, BUCKET: env.BUCKET, waitUntil: (p) => ctx.waitUntil(p) },
      { fetch: (r) => st.fetch(r), pass: (o) => call('pass', o), withdraw: (id) => call('withdraw', id), feed: (o) => call('feed', o), machine: () => call('machine') });
  },
};

export class Station extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); const c = ctx.container;
    const box = { get running() { return c.running; },
      start: async () => { c.start({ image: c.images.station, instance: env.INSTANCE || 'basic', enableInternet: true, env: { STATION_ADMIN_TOKEN: env.STATION_TOKEN, STATION_ORIGINS: env.ORIGINS, STATION_TRUST_PROXY: '1', SINK_URL: env.PUBLIC_URL + '/internal', ONUS_SUPABASE_URL: env.SUPABASE_URL, ONUS_PUBLISHABLE_KEY: env.SUPABASE_KEY, ONUS_SITE: env.SITE } }); this.watch(); await c.setInactivityTimeout(15 * 60000); },
      stop: async () => { c.signal(15); }, // the station closes its files first, then the machine ends by itself
      fetch: (path, init) => c.getTcpPort(8080).fetch('http://station' + path, init) };
    this.keeper = new Keeper({ box, store: ctx.storage, setAlarm: (t) => ctx.storage.setAlarm(t), token: env.STATION_TOKEN, ingest: env.STREAM_TOKEN && env.STREAM_ACCOUNT ? new Ingest({ account: env.STREAM_ACCOUNT, token: env.STREAM_TOKEN, api: env.STREAM_API || undefined }) : null });
    if (c.running) { this.watch(); ctx.blockConcurrencyWhile(() => c.setInactivityTimeout(15 * 60000)); this.keeper.told = true; }
  }
  watch() { this.ctx.container.monitor().then(() => console.log('the machine is off'), (e) => { console.error('the machine stopped: ' + e.message); this.ctx.storage.setAlarm(Date.now() + 1000); }); }
  async call(m, ...a) { try { return { ok: await this.keeper[m](...a) }; } catch (e) { if (!Number.isInteger(e.code)) console.error(e.stack || e.message); return { error: Number.isInteger(e.code) ? e.message : 'The station is not ready. Try again in a moment.', code: Number.isInteger(e.code) ? e.code : 503 }; } }
  async fetch(req) { if (!this.ctx.container.running) return new Response('The station is off.', { status: 503 }); return this.ctx.container.getTcpPort(8080).fetch('http://station/live', req); }
  alarm() { return this.keeper.tick(); }
}
