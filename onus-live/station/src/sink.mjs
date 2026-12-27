// Where the stream's files go. The files are always made in a local folder first; a sink copies them on.
import { createHash, createHmac } from 'node:crypto';
import path from 'node:path';

const TYPES = { '.m3u8': 'application/vnd.apple.mpegurl', '.ts': 'video/mp2t', '.aac': 'audio/aac', '.json': 'application/json', '.mp3': 'audio/mpeg' };
export const typeFor = (k) => TYPES[path.extname(k)] || 'application/octet-stream';
/** Same caching rules as the Windows deck: pieces never change, playlists change every few seconds. */
export function cacheFor(k) {
  if (/\.(ts|aac)$/.test(k)) return 'public, max-age=31536000, immutable';
  if (k.endsWith('.m3u8')) return 'public, max-age=1';
  if (/(heartbeat|now)\.json$/.test(k)) return 'public, max-age=4';
  return 'no-store';
}
/** The files are already in the folder, so there is nothing more to do. */
export class FolderSink { local = true; status() { return { kind: 'folder', failures: 0, waiting: 0 }; } put() {} del() {} async idle() {} }

const sha = (b) => createHash('sha256').update(b).digest('hex');
const hmac = (k, s) => createHmac('sha256', k).update(s).digest();
const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

/** AWS signature v4 headers for one S3 or R2 request. */
export function signV4({ method, url, body = '', headers = {}, accessKeyId, secret, region = 'auto', now = new Date() }) {
  const u = new URL(url), date = now.toISOString().replace(/[-:]|\.\d{3}/g, ''), day = date.slice(0, 8), hash = sha(body);
  const h = { ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), String(v).trim()])), host: u.host, 'x-amz-content-sha256': hash, 'x-amz-date': date };
  const names = Object.keys(h).sort(), signed = names.join(';');
  const query = [...u.searchParams].map(([k, v]) => enc(k) + '=' + enc(v)).sort().join('&');
  const canon = [method, u.pathname, query, ...names.map((n) => n + ':' + h[n]), '', signed, hash].join('\n');
  const scope = `${day}/${region}/s3/aws4_request`, toSign = ['AWS4-HMAC-SHA256', date, scope, sha(canon)].join('\n');
  const key = hmac(hmac(hmac(hmac('AWS4' + secret, day), region), 's3'), 'aws4_request');
  delete h.host;
  return { ...h, authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signed}, Signature=${createHmac('sha256', key).update(toSign).digest('hex')}` };
}

/** Copies files to an S3 or R2 bucket, one after the other, so a playlist never names a piece that is not there yet. */
export class S3Sink {
  constructor({ endpoint, bucket, accessKeyId, secret, region = 'auto', prefix = '', timeoutMs = 8000, tries = 4, log = () => {}, fetch: f = fetch }) {
    if (!endpoint || !bucket || !accessKeyId || !secret) throw new Error('The bucket needs an endpoint, a name and keys.');
    Object.assign(this, { endpoint: endpoint.replace(/\/$/, ''), bucket, accessKeyId, secret, region, prefix, timeoutMs, tries, log, fetch: f });
    this.q = []; this.busy = null; this.failures = 0; this.lastOkAt = null; this.lastError = null; this.logAt = 0;
  }
  put(key, body) { // a playlist or JSON file still waiting is replaced by the newer one, at the back, after its pieces
    if (!/\.(ts|aac)$/.test(key)) this.q = this.q.filter((j) => j.key !== key || j.method !== 'PUT');
    this.q.push({ method: 'PUT', key, body: Buffer.from(body), at: Date.now() });
    if (this.q.length > 60) { const i = this.q.findIndex((j) => /\.(ts|aac)$/.test(j.key)); if (i >= 0) this.q.splice(i, 1); }
    this.run();
  }
  del(key) { this.q.push({ method: 'DELETE', key, body: '' }); this.run(); }
  run() { if (!this.busy) this.busy = this.loop().finally(() => { this.busy = null; if (this.q.length) this.run(); }); }
  async loop() {
    while (this.q.length) {
      const j = this.q.shift();
      for (let i = 1; ; i++) {
        try { await this.send(j); this.lastOkAt = Date.now(); this.lastError = null; break; }
        catch (e) {
          this.failures++; this.lastError = String(e.message || e);
          if (Date.now() - this.logAt > 60000) { this.logAt = Date.now(); this.log('error', `upload of ${j.key} failed: ${this.lastError}`); }
          if (i >= (j.method === 'DELETE' ? 1 : this.tries)) break;
          await new Promise((r) => setTimeout(r, 250 * 2 ** i));
        }
      }
    }
  }
  async send(j) {
    const url = `${this.endpoint}/${this.bucket}/${(this.prefix + j.key).split('/').map(enc).join('/')}`;
    const headers = j.method === 'PUT' ? { 'content-type': typeFor(j.key), 'cache-control': cacheFor(j.key) } : {};
    const r = await this.fetch(url, { method: j.method, headers: signV4({ method: j.method, url, body: j.body, headers, accessKeyId: this.accessKeyId, secret: this.secret, region: this.region }), body: j.method === 'PUT' ? j.body : undefined, signal: AbortSignal.timeout(this.timeoutMs) });
    if (!r.ok && !(j.method === 'DELETE' && r.status === 404)) { const t = await r.text().catch(() => ''); throw new Error(r.status + ' ' + (/<Code>([^<]*)/.exec(t)?.[1] || '')); }
    await r.arrayBuffer().catch(() => {});
  }
  status() { return { kind: 's3', failures: this.failures, waiting: this.q.length, last_ok_ms: this.lastOkAt, last_error: this.lastError }; }
  async idle() { while (this.busy) await this.busy; }
}

/** Hands files to the ONUS live worker, which keeps them in the bucket. Same order and tries as S3Sink, with one shared token in place of bucket keys. */
export class WorkerSink extends S3Sink {
  constructor({ url, token, timeoutMs = 8000, tries = 4, log = () => {}, fetch: f = fetch }) {
    if (!url || !token) throw new Error('The worker sink needs an address and a token.');
    super({ endpoint: url, bucket: '-', accessKeyId: '-', secret: '-', timeoutMs, tries, log, fetch: f }); this.token = token;
  }
  async send(j) {
    const put = j.method === 'PUT', r = await this.fetch(`${this.endpoint}/${j.key}`, { method: j.method, headers: { authorization: 'Bearer ' + this.token, ...(put ? { 'content-type': typeFor(j.key), 'cache-control': cacheFor(j.key) } : {}) }, body: put ? j.body : undefined, signal: AbortSignal.timeout(this.timeoutMs) });
    await r.arrayBuffer().catch(() => {}); if (!r.ok) throw new Error('answer ' + r.status);
  }
  status() { return { ...super.status(), kind: 'worker' }; }
}
