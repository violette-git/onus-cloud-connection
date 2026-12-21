/**
 * Content credential checks for song files (a "content credential" is a signed "made with" stamp inside
 * the file; C2PA is the open standard for it). Runs after POST /radio/song-file has stored a file, inside
 * ctx.waitUntil: best effort, short timeouts, never blocks or fails the upload.
 *
 * One adapter per tool, picked by toolInfo(tool).provenance (src/lib/tools.ts):
 *
 *   suno_c2pa         Suno's free public detector, documented on Suno's own page (suno.com/suno-credentials):
 *                     POST https://studio-api.prod.suno.com/api/c2pa/detect/url, JSON {"url": <public file link>},
 *                     answer JSON {verdict: verified_suno | no_suno_provenance | inconclusive, ...}. No key.
 *                     We send the file's own public ONUS link (/radio/audio/<key>), never the bytes: the upload
 *                     form's field name is not legible on Suno's page, and the link form is fully documented.
 *                     Off by default: runs only when the Pages variable SUNO_C2PA_CHECK is "1" (the owner
 *                     has not decided yet whether ONUS sends Suno these links). See provenanceChecker() in routes.ts.
 *   eleven_watermark  ElevenLabs' Content Provenance API (Beta), documented at
 *                     elevenlabs.io/docs/eleven-api/concepts/content-provenance:
 *                     POST https://api.elevenlabs.io/v1/content-provenance/watermark, multipart field "file",
 *                     header xi-api-key (a key with the watermark permission), answer {is_detected, details}.
 *                     25 checks a day per key, files up to 50 MB and 5 minutes. Runs only once the owner adds
 *                     the ELEVENLABS_PROVENANCE_KEY secret; until then Eleven Music songs are not checked.
 *   SynthID (Google)  No documented public API for audio yet (Google's SynthID Detector is a web portal; its
 *                     Verify AI API covers images only). Stub below; Flow Music songs get a manual check link.
 *
 * The answer is recorded with song_provenance_set, signed with the upload secret (like song_file_add), so
 * an artist can't mark their own song as verified.
 */
import type { ProvenanceStatus } from "../lib/tools";

export type ProvenanceSource = "suno_c2pa" | "eleven_watermark";

export const SUNO_DETECT_URL = "https://studio-api.prod.suno.com/api/c2pa/detect/url";
export const ELEVEN_PROVENANCE_URL = "https://api.elevenlabs.io/v1/content-provenance/watermark";
/** How long one check may take before it counts as no answer. */
export const PROVENANCE_TIMEOUT_MS = 8000;
const ELEVEN_MAX_BYTES = 50 * 1024 * 1024;
const ELEVEN_MAX_MS = 5 * 60 * 1000;

/** Suno's verdict words to ONUS's four results. Anything else is "unclear". */
export function sunoVerdict(v: unknown): ProvenanceStatus {
  if (v === "verified_suno") return "verified";
  if (v === "no_suno_provenance") return "no_record";
  return "unclear";
}

/** ElevenLabs' answer to ONUS's results. */
export function elevenVerdict(body: unknown): ProvenanceStatus {
  const d = (body as { is_detected?: unknown } | null)?.is_detected;
  if (d === true) return "verified";
  if (d === false) return "no_record";
  return "unclear";
}

export async function checkSuno(fileUrl: string, timeoutMs = PROVENANCE_TIMEOUT_MS): Promise<ProvenanceStatus> {
  try {
    const res = await fetch(SUNO_DETECT_URL, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ url: fileUrl }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return "error";
    const body = (await res.json()) as { verdict?: unknown };
    return sunoVerdict(body?.verdict);
  } catch {
    return "error";
  }
}

export async function checkEleven(
  bytes: Uint8Array,
  type: string,
  ms: number,
  apiKey: string,
  timeoutMs = PROVENANCE_TIMEOUT_MS,
): Promise<ProvenanceStatus | null> {
  // outside the API's limits: leave the song unchecked rather than record a false "no answer"
  if (bytes.byteLength > ELEVEN_MAX_BYTES || ms > ELEVEN_MAX_MS) return null;
  try {
    const form = new FormData();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    form.append("file", new Blob([copy.buffer], { type }), type === "audio/mpeg" ? "song.mp3" : "song.m4a");
    const res = await fetch(ELEVEN_PROVENANCE_URL, {
      method: "POST",
      headers: { "xi-api-key": apiKey, accept: "application/json" },
      body: form,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return "error";
    return elevenVerdict(await res.json());
  } catch {
    return "error";
  }
}

/** Google SynthID: no documented public audio API yet. Keep returning null until Google publishes one. */
export async function checkSynthId(): Promise<ProvenanceStatus | null> {
  return null;
}

function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/** '<expires>.<HMAC-SHA256 hex>' over 'p1|uid|song|status|source|expires' (see song_provenance_set). */
export async function provenanceTicket(
  secret: string,
  t: { uid: string; song: string; status: ProvenanceStatus; source: ProvenanceSource; expires: number },
): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const msg = ["p1", t.uid, t.song, t.status, t.source, t.expires].join("|");
  return `${t.expires}.${hex(await crypto.subtle.sign("HMAC", k, enc.encode(msg)))}`;
}

export interface ProvenanceJob {
  source: ProvenanceSource;
  uid: string;
  song: string;
  /** The stored original's public link on this site (Suno). */
  fileUrl: string;
  /** The original's bytes and type (ElevenLabs). */
  bytes: Uint8Array;
  type: string;
  ms: number;
}

/**
 * Run one check and record it. `record` posts to song_provenance_set as the uploader. Never throws.
 * Returns the status it recorded, or null when nothing was checked or recorded.
 */
export async function runProvenance(
  job: ProvenanceJob,
  secret: string,
  keys: { eleven?: string | undefined },
  record: (args: { p_song: string; p_status: ProvenanceStatus; p_source: ProvenanceSource; p_ticket: string }) => Promise<boolean>,
): Promise<ProvenanceStatus | null> {
  try {
    let status: ProvenanceStatus | null = null;
    if (job.source === "suno_c2pa") status = await checkSuno(job.fileUrl);
    else if (job.source === "eleven_watermark") {
      if (!keys.eleven) return null;
      status = await checkEleven(job.bytes, job.type, job.ms, keys.eleven);
    }
    if (!status) return null;
    const expires = Math.floor(Date.now() / 1000) + 600;
    const ticket = await provenanceTicket(secret, { uid: job.uid, song: job.song, status, source: job.source, expires });
    return (await record({ p_song: job.song, p_status: status, p_source: job.source, p_ticket: ticket })) ? status : null;
  } catch {
    return null;
  }
}
