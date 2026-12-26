/**
 * The voices the ONUS Radio hosts can use. One list for the worker (src/radio/hosts.ts), the owner's
 * voice picker (/admin/radio) and the recorder (scripts/host-clips).
 *
 *   recorded  free open voices (Kokoro, Supertonic, Kitten, Piper). Every line is recorded ahead by the
 *             "Record host lines" workflow and kept on the host-clips branch; the site only plays files.
 *   live      Deepgram Aura on Cloudflare Workers AI. Speaks any line on the spot, with a daily cap.
 *
 * No imports, so node can load this file directly.
 */

export type VoiceEngine = "kokoro" | "supertonic" | "kitten" | "piper" | "aura";
export interface HostVoice {
  id: string;
  name: string;
  engine: VoiceEngine;
  sex: "F" | "M";
  /** The maker's own words, or its own grade. */
  about: string;
}

export const ENGINES: Record<VoiceEngine, { label: string; live: boolean; cost: string; license: string }> = {
  kokoro: { label: "Kokoro", live: false, cost: "Free", license: "Apache 2.0" },
  supertonic: { label: "Supertonic 3", live: false, cost: "Free", license: "OpenRAIL-M: listeners must be told the voice is AI" },
  kitten: { label: "Kitten 0.8", live: false, cost: "Free", license: "Apache 2.0" },
  piper: { label: "Piper", live: false, cost: "Free", license: "Public domain recordings" },
  aura: { label: "Deepgram Aura 2", live: true, cost: "Free up to a daily limit", license: "Deepgram terms: listeners must be told the voice is AI" },
};

const v = (engine: VoiceEngine, name: string, sex: "F" | "M", about: string): HostVoice => ({ id: `${engine}-${name.toLowerCase()}`, name, engine, sex, about });

export const VOICES: readonly HostVoice[] = [
  v("kokoro", "Bella", "F", "American, graded A-"),
  v("kokoro", "Michael", "M", "American, graded C+"),
  v("kokoro", "Heart", "F", "American, graded A"),
  v("kokoro", "Nicole", "F", "American, graded B-"),
  v("kokoro", "Aoede", "F", "American, graded C+"),
  v("kokoro", "Kore", "F", "American, graded C+"),
  v("kokoro", "Sarah", "F", "American, graded C+"),
  v("kokoro", "Jessica", "F", "American, graded D"),
  v("kokoro", "Fenrir", "M", "American, graded C+"),
  v("kokoro", "Puck", "M", "American, graded C+"),
  v("kokoro", "Liam", "M", "American, graded D"),
  v("kokoro", "Eric", "M", "American, graded D"),
  v("kokoro", "Emma", "F", "British, graded B-"),
  v("kokoro", "Isabella", "F", "British, graded C"),
  v("kokoro", "Lily", "F", "British, graded D"),
  v("kokoro", "George", "M", "British, graded C"),
  v("kokoro", "Lewis", "M", "British, graded D+"),
  v("supertonic", "F1", "F", "Calm, slightly low tone"),
  v("supertonic", "F2", "F", "Bright, cheerful, playful"),
  v("supertonic", "F3", "F", "Clear, professional, announcer style"),
  v("supertonic", "F4", "F", "Crisp, confident"),
  v("supertonic", "F5", "F", "Kind, gentle"),
  v("supertonic", "M1", "M", "Lively, upbeat, confident energy"),
  v("supertonic", "M2", "M", "Deep, robust, calm"),
  v("supertonic", "M3", "M", "Polished, authoritative"),
  v("supertonic", "M4", "M", "Soft, youthful, friendly"),
  v("supertonic", "M5", "M", "Warm, soft-spoken storyteller"),
  v("kitten", "Luna", "F", "No description from the maker"),
  v("kitten", "Bella", "F", "No description from the maker"),
  v("kitten", "Rosie", "F", "No description from the maker"),
  v("kitten", "Kiki", "F", "No description from the maker"),
  v("kitten", "Bruno", "M", "No description from the maker"),
  v("kitten", "Hugo", "M", "No description from the maker"),
  v("kitten", "Jasper", "M", "No description from the maker"),
  v("kitten", "Leo", "M", "No description from the maker"),
  v("piper", "Kristin", "F", "American, made from public domain audiobooks"),
  v("piper", "LJSpeech", "F", "American, made from public domain audiobooks"),
  v("piper", "Norman", "M", "American, made from public domain audiobooks"),
  v("piper", "John", "M", "American, made from public domain audiobooks"),
  v("piper", "Cori", "F", "British, made from public domain audiobooks"),
  v("aura", "Thalia", "F", "Clear, confident, energetic"),
  v("aura", "Aurora", "F", "Cheerful, expressive, energetic"),
  v("aura", "Luna", "F", "Friendly, natural, engaging"),
  v("aura", "Delia", "F", "Casual, friendly, breathy"),
  v("aura", "Phoebe", "F", "Energetic, warm, casual"),
  v("aura", "Janus", "F", "Southern, smooth, trustworthy"),
  v("aura", "Pandora", "F", "British, smooth, calm, breathy"),
  v("aura", "Theia", "F", "Australian, expressive, sincere"),
  v("aura", "Apollo", "M", "Confident, comfortable, casual"),
  v("aura", "Aries", "M", "Warm, energetic, caring"),
  v("aura", "Atlas", "M", "Enthusiastic, confident, friendly"),
  v("aura", "Orion", "M", "Approachable, comfortable, calm"),
  v("aura", "Jupiter", "M", "Expressive, knowledgeable, baritone"),
  v("aura", "Zeus", "M", "Deep, trustworthy, smooth"),
  v("aura", "Draco", "M", "British, warm, baritone"),
  v("aura", "Hyperion", "M", "Australian, caring, warm"),
];

export const DEFAULT_VOICE_A = "kokoro-bella";
export const DEFAULT_VOICE_B = "kokoro-michael";
const BY_ID = new Map(VOICES.map((x) => [x.id, x]));
export const voiceById = (id: string | null | undefined): HostVoice | null => BY_ID.get(String(id ?? "")) ?? null;
export const isLive = (x: HostVoice): boolean => ENGINES[x.engine].live;
export const voiceLabel = (x: HostVoice): string => `${x.name}, ${ENGINES[x.engine].label}`;
