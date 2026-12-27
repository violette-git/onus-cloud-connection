// now.json and heartbeat.json, with the same field names as the Windows deck, so the site, the app and the worker need no change.
import path from 'node:path';
import fs from 'node:fs';
import { writeAtomic } from './hls.mjs';

const HISTORY_MAX = 8;
export class NowOut {
  constructor({ dir, sink, leadMs = 0, segSeconds = 4, channel = null, log = () => {} }) { Object.assign(this, { dir, sink, leadMs, segSeconds, channel, log }); this.now = null; this.hist = []; this.onStream = false; this.admin = null; fs.mkdirSync(dir, { recursive: true }); }
  /** item: { kind: 'song'|'live', song_id, title, artist, starts_ms, ends_ms } on the stream's own clock. */
  show(item, t, block = null) {
    this.hist.push({ kind: item.kind, song_id: item.song_id || '', deck_song_id: '', title: item.title || '', artist: item.artist || '', started_at: Math.round(t) });
    if (this.hist.length > HISTORY_MAX) this.hist.shift();
    this.now = { song_id: item.song_id || '', deck_song_id: '', title: item.title || '', handle: item.artist || '', starts_ms: Math.round(item.starts_ms ?? t), ends_ms: Math.round(item.ends_ms ?? t), lead_ms: this.leadMs, updated_ms: Date.now(), kind: item.kind,
      ...(this.channel ? { channel: this.channel, block } : {}), ...(item.insert_id ? { insert_id: item.insert_id } : {}), history: [...this.hist], segment_seconds: this.segSeconds };
    this.put('now.json', this.now);
  }
  beat() { this.last = { updated_ms: Date.now(), lead_ms: this.leadMs, on_stream: this.onStream, admin_on: this.admin, live_ok: this.onStream && this.admin === true }; this.put('heartbeat.json', this.last); }
  put(name, obj) { const s = JSON.stringify(obj); try { writeAtomic(path.join(this.dir, name), s); } catch (e) { this.log('error', name + ': ' + e.message); } this.sink.put(name, s); }
}
