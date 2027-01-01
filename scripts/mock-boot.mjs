// Demo-only boot script for a throwaway "mock" preview (never production): answers Supabase from
// scripts/mock-data.mjs, signs in a fake demo user, and fakes the song file upload so the page can be
// screenshotted and the car copy checked in a real browser. Built into dist-mock only.
import { SUPABASE, STORAGE_KEY, fakeSession, mockRest, tables, uuid } from "./mock-data.mjs";
import { sniffAudio } from "../src/radio/audio.ts";
globalThis.Buffer ??= {
  from: (s) => ({ toString: () => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") }),
};

const q = new URLSearchParams(location.search);
if (q.get("signedout") === "1" || window.__ONUS_SIGNED_OUT__) localStorage.removeItem(STORAGE_KEY);
else localStorage.setItem(STORAGE_KEY, JSON.stringify(fakeSession()));
if (q.get("nofile") === "1") {
  const i = tables.radio_tracks.findIndex((r) => r.song_id === uuid(701));
  if (i >= 0) tables.radio_tracks.splice(i, 1);
}

// ?bulk=1: demo songs with no file for the "Add songs" box; ?left=N sets today's allowance;
// ?demofiles=1 drops demo files on the page (short silent wavs named like Suno downloads).
const BULK = q.get("bulk") === "1";
const LEFT = Number(q.get("left") ?? 14);
if (BULK) {
  const demo = ["Demo: Paper Lanterns", "Demo: Slow Motor", "Demo: Slow Motor?", "Demo: Harbor Lights (Remastered)", "Demo: Kitchen Radio", "Demo: Seventh Floor", "Demo: \u{1F319} Moon Errand"];
  demo.forEach((title, i) => {
    tables.songs.push({ id: uuid(3100 + i), owner_id: fakeSession().user.id, suno_url: `https://suno.com/song/${uuid(3200 + i)}`, suno_song_id: uuid(3200 + i), title, description: null, genres: ["Demo"], created_at: new Date(Date.now() - i * 3600000).toISOString() });
  });
}
// ?standing=1: the person has turned on "Rights for all songs I add" (the per-batch boxes hide).
if (q.get("standing") === "1") {
  tables.standing_rights = [{ id: uuid(3300), user_id: fakeSession().user.id, plan: "pro", pro_group: "none", made_and_paid: true, stream_license: true, declared_at: new Date(Date.now() - 86400000).toISOString(), revoked_at: null }];
}
function silentWav(seconds) {
  const rate = 8000, n = rate * seconds, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
  const w = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, "data"); v.setUint32(40, n, true);
  new Uint8Array(buf, 44).fill(128);
  return buf;
}
if (BULK && q.get("demofiles") === "1") {
  const names = ["Demo Paper Lanterns.wav", `${uuid(3205)}.mp3`, "Demo Slow Motor.wav", "Demo Harbor Lights.wav", "Demo Kitchen Radio (1).wav", "Demo Kitchen Radio.wav", "track 07.wav"];
  const drop = () => {
    const input = document.querySelector('input[type="file"][multiple]');
    if (!input) return void setTimeout(drop, 300);
    const dt = new DataTransfer();
    names.forEach((n, i) => dt.items.add(new File([silentWav(31 + i)], n, { type: n.endsWith(".mp3") ? "audio/mpeg" : "audio/wav" })));
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  setTimeout(drop, 1500);
}

const realFetch = window.fetch.bind(window);
window.fetch = async (input, init = {}) => {
  const req = input instanceof Request ? input : null;
  const url = req ? req.url : String(input);
  const method = (init.method ?? req?.method ?? "GET").toUpperCase();
  if (url.startsWith(`${SUPABASE}/rest/v1/rpc/song_file_allowance`)) {
    return new Response(JSON.stringify(LEFT), { status: 200, headers: { "content-type": "application/json" } });
  }
  if (url.startsWith(SUPABASE)) {
    const headers = new Headers(init.headers ?? req?.headers ?? {});
    let body = init.body ?? null;
    if (body == null && req && method !== "GET" && method !== "HEAD") body = await req.clone().text();
    const res = mockRest(method, url, headers.get("accept") ?? "", fakeSession().user, typeof body === "string" ? body : null);
    return new Response(res.body, { status: res.status, headers: res.headers });
  }
  if (new URL(url, location.href).pathname === "/radio/status") {
    return new Response(JSON.stringify({ on: true, uploads: true }), { status: 200, headers: { "content-type": "application/json" } });
  }
  return realFetch(input, init);
};

// Fake upload: keeps what would have been sent (original + car copy) in window.__lastUpload.
const RealXHR = window.XMLHttpRequest;
class FakeXHR {
  constructor() { this.upload = {}; this.status = 0; this.responseText = ""; this._real = null; }
  open(method, url) {
    this._url = url;
    if (!String(url).includes("/radio/song-file")) { this._real = new RealXHR(); this._real.open(method, url); }
  }
  setRequestHeader(k, v) { this._real?.setRequestHeader(k, v); }
  async send(body) {
    if (this._real) {
      const r = this._real;
      r.upload.onprogress = this.upload.onprogress; r.onload = () => { this.status = r.status; this.responseText = r.responseText; this.onload?.(); }; r.onerror = () => this.onerror?.();
      return r.send(body);
    }
    const params = new URL(this._url, location.href).searchParams;
    const bytes = new Uint8Array(await body.arrayBuffer());
    const split = Number(params.get("split") ?? bytes.length);
    const car = bytes.subarray(split);
    window.__lastUpload = { params: Object.fromEntries(params), originalBytes: split, carBytes: car.length, car };
    const info = car.length ? sniffAudio(car) : null;
    const kbps = info ? Math.round((car.length * 8) / info.durationMs) : 0;
    const note = document.createElement("pre");
    note.id = "mock-upload-check";
    note.style.cssText = "position:fixed;left:8px;bottom:8px;z-index:9999;background:#fff;color:#000;padding:6px;font:12px monospace;white-space:pre-wrap;max-width:90vw";
    note.textContent = `MOCK UPLOAD CHECK (demo only)\noriginal: ${split} bytes, duration_ms param ${params.get("duration_ms")}\ncar copy: ${car.length ? `${car.length} bytes, ${info?.type}, ${info ? Math.round(info.durationMs) : "?"} ms, about ${kbps} kbps` : "none (original reused)"}\nflags: rights=${params.get("rights")} explicit=${params.get("explicit")} radio=${params.get("radio")}`;
    if (!BULK) document.body.appendChild(note);
    for (let i = 1; i <= 5; i++) { await new Promise((r) => setTimeout(r, q.get("slow") === "1" ? 2500 : 120)); this.upload.onprogress?.({ lengthComputable: true, loaded: (bytes.length * i) / 5, total: bytes.length }); }
    this.status = 201;
    this.responseText = JSON.stringify({ duration_ms: Number(params.get("duration_ms") ?? 0), car_copy: car.length > 0 });
    this.onload?.();
  }
}
window.XMLHttpRequest = FakeXHR;

// ONUS Guess demo clip: a made-up 30 second tune (no real song), so the game's player works in the demo.
{
  const rate = 8000, secs = 30, n = rate * secs, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
  const w = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, "data"); v.setUint32(40, n, true);
  const notes = [220, 277.18, 329.63, 440, 329.63, 277.18, 246.94, 293.66];
  const out = new Uint8Array(buf, 44);
  for (let i = 0; i < n; i++) {
    const t = i / rate, f = notes[Math.floor(t * 2) % notes.length], env = 1 - ((t * 2) % 1) * 0.7;
    out[i] = 128 + Math.round(40 * env * Math.sin(2 * Math.PI * f * t) + 12 * Math.sin(2 * Math.PI * (f / 2) * t));
  }
  globalThis.__ONUS_DEMO_CLIP__ = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}
