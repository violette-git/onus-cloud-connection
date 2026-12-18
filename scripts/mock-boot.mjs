// Demo-only boot script for a throwaway "mock" preview (never production): answers Supabase from
// scripts/mock-data.mjs, signs in a fake demo user, and fakes the song file upload so the page can be
// screenshotted and the car copy checked in a real browser. Built into dist-mock only.
import { SUPABASE, STORAGE_KEY, fakeSession, mockRest, tables, uuid } from "./mock-data.mjs";
import { sniffAudio } from "../src/radio/audio.ts";
globalThis.Buffer ??= {
  from: (s) => ({ toString: () => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") }),
};

const q = new URLSearchParams(location.search);
if (q.get("signedout") === "1") localStorage.removeItem(STORAGE_KEY);
else localStorage.setItem(STORAGE_KEY, JSON.stringify(fakeSession()));
if (q.get("nofile") === "1") {
  const i = tables.radio_tracks.findIndex((r) => r.song_id === uuid(701));
  if (i >= 0) tables.radio_tracks.splice(i, 1);
}

const realFetch = window.fetch.bind(window);
window.fetch = async (input, init = {}) => {
  const req = input instanceof Request ? input : null;
  const url = req ? req.url : String(input);
  const method = (init.method ?? req?.method ?? "GET").toUpperCase();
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
    document.body.appendChild(note);
    for (let i = 1; i <= 5; i++) { await new Promise((r) => setTimeout(r, 120)); this.upload.onprogress?.({ lengthComputable: true, loaded: (bytes.length * i) / 5, total: bytes.length }); }
    this.status = 201;
    this.responseText = JSON.stringify({ duration_ms: Number(params.get("duration_ms") ?? 0), car_copy: car.length > 0 });
    this.onload?.();
  }
}
window.XMLHttpRequest = FakeXHR;
