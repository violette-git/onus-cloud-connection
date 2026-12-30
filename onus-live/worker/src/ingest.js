// The address and key a guest pastes into their own streaming app. Cloudflare Stream takes the show in and the station fetches only the sound.
// One address per show, made when the guest asks for it and taken away when the show is over. Nothing is recorded here.
export class Ingest {
  constructor({ account, token, api = 'https://api.cloudflare.com/client/v4', fetch: f = (...a) => fetch(...a) }) { Object.assign(this, { account, token, api, f }); }
  async ask(method, path, body) {
    const r = await this.f(`${this.api}/accounts/${this.account}/stream/live_inputs${path}`, { method, headers: { authorization: 'Bearer ' + this.token, 'content-type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(10000) });
    if (method === 'DELETE' && (r.ok || r.status === 404)) return null; const a = await r.json().catch(() => ({})); if (!r.ok || !a.result) throw new Error(`stream address: ${r.status} ${a.errors?.[0]?.code ?? ''}`); return a.result; // the answer holds the key, so it is never logged
  }
  async create(name) { const a = await this.ask('POST', '', { meta: { name }, recording: { mode: 'off' } }), p = a.rtmpsPlayback; if (!a.rtmps?.streamKey || !p?.streamKey) throw new Error('stream address: no key in the answer'); return { uid: a.uid, server: a.rtmps.url, key: a.rtmps.streamKey, pull: p.url.replace(/\/?$/, '/') + p.streamKey }; }
  remove(uid) { return this.ask('DELETE', '/' + encodeURIComponent(uid)); }
}
