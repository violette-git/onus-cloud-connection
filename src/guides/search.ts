/**
 * Search for the member guides. It runs on the page itself: nothing typed here is sent anywhere.
 *
 * People type what is wrong in their own words ("why cant i hear my song"), so it ignores small words,
 * matches other forms of a word, forgives a typo, knows a few everyday words for the ones ONUS uses, and
 * counts a rare word for more than one that is in every guide.
 */
import type { Guide, GuideBlock, Word } from "./types";

export interface GuideHit {
  kind: "guide";
  guide: Guide;
  /** The part of the guide that fits best: "" for the top. */
  anchor: string;
  /** Its heading or question, when it is not the top. */
  part: string | null;
  text: string;
  score: number;
}
export interface WordHit {
  kind: "word";
  word: Word;
  score: number;
}

export const SMALL = new Set(
  "a an and any are as at be been but by can cant could did do does doesnt dont for from get gets getting go had has have help hi how i id if im in into is isnt it its ive just like make me my need no not of off on one onus or our please put so some something that the their them then there these they thing this to too up us use using want was we were what when where which who why will with wont would you your".split(" "),
);

/** Everyday words for the ones on the screens. Both sides are stems (see stem). */
const SAME: Record<string, string[]> = {
  upload: ["add", "file"], mp3: ["file", "audio"], wav: ["file", "audio"], track: ["song"], tune: ["song"], music: ["song"], beat: ["song", "collab"], singer: ["vocal", "collab"], rapper: ["vocal", "collab"],
  delete: ["remove", "take"], remove: ["delete"], erase: ["delete", "remove"], hide: ["private", "remove"], login: ["sign"], log: ["sign"], signin: ["sign"], signup: ["sign", "account"], register: ["sign", "account"], join: ["sign"],
  password: ["sign", "reset"], locked: ["sign"], photo: ["picture"], pic: ["picture"], pfp: ["picture", "profile"], avatar: ["picture", "profile"], banner: ["picture"], art: ["cover"], artwork: ["cover"], image: ["picture", "cover"],
  dm: ["message"], text: ["message"], inbox: ["message"], station: ["radio"], broadcast: ["radio"], airplay: ["radio"], dj: ["host"], silent: ["sound", "play"], hear: ["sound", "play", "listen"], sound: ["play"], broken: ["play"], stuck: ["play"],
  feature: ["collab"], feat: ["collab"], collaborate: ["collab"], partner: ["collab"], team: ["crew"], group: ["crew"], band: ["crew"], feedback: ["review"], critique: ["review"], rate: ["review"], opinion: ["review"],
  promote: ["share"], instagram: ["share", "clip"], tiktok: ["share", "clip"], embed: ["website", "player"], chart: ["trend"], popular: ["trend"], viral: ["trend"], stat: ["number"], analytic: ["number"], stream: ["play", "number"], view: ["number"],
  bully: ["report", "block"], spam: ["report"], harass: ["report", "block"], stolen: ["report", "copyright"], stole: ["report", "copyright"], quit: ["delete", "account"], leave: ["delete", "account"], close: ["delete", "account"], cancel: ["delete"],
  gift: ["seal"], birthday: ["gift", "seal", "dedication"], mom: ["gift", "dedication"], dad: ["gift", "dedication"], wife: ["gift", "dedication"], husband: ["gift", "dedication"], friend: ["invite", "follow", "party"], annoy: ["turn", "off"], letter: ["text"], shoutout: ["dedication"], phone: ["app"], android: ["app", "phone"], iphone: ["app", "phone"], install: ["app", "phone"], download: ["app", "file"], dark: ["display"], font: ["text", "display"], bigger: ["large", "text"], dyslexia: ["display", "text"], animation: ["motion", "display"],
};

const plain = (s: string): string =>
  s
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\*\*/g, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['\u2019]/g, "");

/** A word without its common endings, so uploads, uploading and uploaded meet. */
export function stem(w: string): string {
  if (w.length > 5 && w.endsWith("ing")) return undouble(w.slice(0, -3));
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && w.endsWith("ed")) return undouble(w.slice(0, -2));
  if (w.length > 4 && /(ss|sh|ch|x)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}
const undouble = (w: string) => (/([bdgklmnprt])\1$/.test(w) && !/ll$/.test(w) ? w.slice(0, -1) : w);
/** "delete" and "delet" (from deleting) are the same word. */
const root = (w: string) => (w.length > 4 && w.endsWith("e") ? w.slice(0, -1) : w);
const words = (s: string): string[] => plain(s).split(/[^a-z0-9+]+/).filter(Boolean);
const stems = (s: string): string[] => words(s).map((w) => root(stem(w)));

/** One letter wrong, missing, extra or swapped with its neighbor. */
export function nearly(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1 || a.length < 4 || b.length < 4) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const [ra, rb] = [a.slice(i), b.slice(i)];
  return ra.slice(1) === rb.slice(1) || ra === rb.slice(1) || ra.slice(1) === rb || (ra[0] === rb[1] && ra[1] === rb[0] && ra.slice(2) === rb.slice(2));
}

interface Part {
  anchor: string;
  title: string | null;
  text: string;
  /** stem -> weight of the best place it stands in */
  at: Map<string, number>;
}
interface Entry {
  guide: Guide;
  parts: Part[];
  phrases: string[];
}
export interface GuideIndex {
  entries: Entry[];
  words: Array<{ word: Word; at: Map<string, number>; name: string }>;
  /** How many guides hold each stem. */
  df: Map<string, number>;
}

const put = (at: Map<string, number>, s: string, w: number) => {
  for (const x of stems(s)) if ((at.get(x) ?? 0) < w) at.set(x, w);
};

export const fixId = (q: string): string => `fix-${words(q).slice(0, 7).join("-")}`;

const blockText = (b: GuideBlock): string => (b.k === "p" || b.k === "h" || b.k === "note" ? b.t : b.k === "steps" || b.k === "list" ? b.items.join(" ") : b.k === "go" ? b.label : `${b.q} ${b.a}`);

export function buildIndex(guides: Guide[], glossary: Word[], blocksOf: (g: Guide) => GuideBlock[]): GuideIndex {
  const df = new Map<string, number>();
  const entries = guides.map((guide) => {
    const top: Part = { anchor: "", title: null, text: guide.summary, at: new Map() };
    put(top.at, guide.title, 6);
    put(top.at, guide.words.join(" "), 4);
    put(top.at, guide.summary, 3);
    const parts = [top];
    let now = top;
    for (const b of blocksOf(guide)) {
      if (b.k === "h") {
        now = { anchor: b.id, title: b.t, text: "", at: new Map() };
        put(now.at, b.t, 5);
        parts.push(now);
      } else if (b.k === "fix") {
        const p: Part = { anchor: fixId(b.q), title: b.q, text: b.a, at: new Map() };
        put(p.at, b.q, 5);
        put(p.at, b.a, 1.5);
        parts.push(p);
      } else {
        if (!now.text && b.k !== "go") now.text = blockText(b);
        put(now.at, blockText(b), 1.5);
      }
    }
    for (const s of new Set(parts.flatMap((p) => [...p.at.keys()]))) df.set(s, (df.get(s) ?? 0) + 1);
    return { guide, parts, phrases: [guide.title, ...guide.words].map((p) => plain(p)) };
  });
  return {
    entries,
    df,
    words: glossary.map((word) => {
      const at = new Map<string, number>();
      put(at, word.t, 1);
      put(at, word.term, 6);
      return { word, at, name: plain(word.term) };
    }),
  };
}

/** How well a typed word fits what stands there, from 0 to the weight of the place. */
function fit(at: Map<string, number>, q: string, last: boolean): number {
  const exact = at.get(q);
  let best = exact ?? 0;
  for (const other of SAME[q] ?? SAME[`${q}e`] ?? []) best = Math.max(best, (at.get(root(other)) ?? 0) * 0.6);
  if (exact) return best;
  for (const [s, w] of at) {
    if (q.length >= 3 && s.startsWith(q)) best = Math.max(best, w * (last ? 0.8 : 0.6));
    else if (nearly(q, s)) best = Math.max(best, w * 0.55);
  }
  return best;
}

export function searchGuides(index: GuideIndex, typed: string, limit = 8): { guides: GuideHit[]; words: WordHit[] } {
  const all = words(typed.slice(0, 120));
  if (!all.length) return { guides: [], words: [] };
  const useful = all.filter((w) => !SMALL.has(w));
  const terms = [...new Set((useful.length ? useful : all).map((w) => root(stem(w))))].slice(0, 10);
  const phrase = plain(typed).trim().replace(/\s+/g, " ");
  const rare = (t: string) => Math.log(1 + index.entries.length / (1 + (index.df.get(t) ?? 0)));
  const total = terms.reduce((n, t) => n + rare(t), 0);
  const guides: GuideHit[] = [];
  for (const { guide, parts, phrases } of index.entries) {
    let score = 0;
    let found = 0;
    const each = parts.map(() => 0);
    terms.forEach((t, i) => {
      const fits = parts.map((p) => fit(p.at, t, i === terms.length - 1));
      const best = Math.max(...fits);
      if (best > 0) found += rare(t);
      score += best * rare(t);
      fits.forEach((f, j) => (each[j] = (each[j] ?? 0) + f * rare(t)));
    });
    const share = found / total;
    if (share < 0.5) continue;
    score *= share * share;
    if (phrase.length > 3 && phrases.some((p) => p.includes(phrase))) score += 10;
    // The top of the guide answers it, unless a part further down fits clearly better.
    let at = 0;
    each.forEach((s, j) => {
      if (j > 0 && s > (each[at] ?? 0) * (at === 0 ? 1.05 : 1)) at = j;
    });
    const p = parts[at]!;
    guides.push({ kind: "guide", guide, anchor: p.anchor, part: p.title, text: p.text || guide.summary, score });
  }
  guides.sort((a, b) => b.score - a.score);
  const floor = (guides[0]?.score ?? 0) * 0.3;
  const wordHits = index.words
    .map(({ word, at, name }): WordHit => {
      const fits = terms.map((t, i) => fit(at, t, i === terms.length - 1));
      const every = fits.every((f) => f > 0);
      return { kind: "word", word, score: every ? fits.reduce((a, b) => a + b, 0) / fits.length + (name === phrase ? 6 : 0) : 0 };
    })
    .filter((w) => w.score >= 3)
    .sort((a, b) => b.score - a.score);
  return { guides: guides.filter((g) => g.score >= floor).slice(0, limit), words: wordHits.slice(0, 4) };
}
