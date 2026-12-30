// One use keys. A key is 32 random bytes, shown once to whoever asked for it; only its SHA-256 is kept.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const hash = (k) => createHash('sha256').update(String(k)).digest();
export function sameSecret(a, b) { return timingSafeEqual(hash(a), hash(b)); }

export class Keys {
  constructor({ ttlMs = 60000, now = Date.now } = {}) { this.ttlMs = ttlMs; this.now = now; this.list = []; }
  /** A new key for one show, one person, one role. Older unused keys for the same three stop working. */
  issue({ show, user, role }) {
    this.sweep(); this.withdraw({ show, user, role });
    const key = randomBytes(32).toString('base64url');
    this.list.push({ h: hash(key), show, user, role, until: this.now() + this.ttlMs });
    return { key, expires_ms: this.now() + this.ttlMs };
  }
  /** Use a key up. Gives { show, user, role } or null. Every stored key is compared, in constant time. */
  use(key, { show, role }) {
    this.sweep(); if (typeof key !== 'string' || key.length > 100) key = '';
    const h = hash(key); let hit = null;
    for (const k of this.list) { const same = timingSafeEqual(k.h, h); if (same && k.show === show && k.role === role) hit = k; }
    if (!hit) return null;
    this.list = this.list.filter((k) => k !== hit);
    return { show: hit.show, user: hit.user, role: hit.role };
  }
  withdraw({ show, user, role }) { this.list = this.list.filter((k) => !(k.show === show && (user == null || k.user === user) && (role == null || k.role === role))); }
  sweep() { const n = this.now(); this.list = this.list.filter((k) => k.until > n); }
}

/** Counts wrong keys per address. After `max` in a minute that address waits a minute. */
export class FailGate {
  constructor({ max = 10, windowMs = 60000, now = Date.now } = {}) { Object.assign(this, { max, windowMs, now }); this.m = new Map(); }
  fail(ip) { const n = this.now(), e = this.m.get(ip); if (!e || n - e.at > this.windowMs) this.m.set(ip, { at: n, n: 1 }); else { e.n++; if (e.n >= this.max) e.at = n; } if (this.m.size > 5000) this.m.delete(this.m.keys().next().value); }
  shut(ip) { const e = this.m.get(ip); if (!e) return false; if (this.now() - e.at > this.windowMs) { this.m.delete(ip); return false; } return e.n >= this.max; }
}
/** Bytes per second allowance with room for a burst. */
export class Bucket { constructor(rate, burst) { this.rate = rate; this.left = this.burst = burst; this.at = Date.now(); } take(n) { const t = Date.now(); this.left = Math.min(this.burst, this.left + (t - this.at) / 1000 * this.rate); this.at = t; if (this.left < n) return false; this.left -= n; return true; } }
