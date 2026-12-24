// Opens every screen of the phone app at every window shape (closed, open and half-folded phones, a flip
// phone's outside screen, a phone on its side) in real Chrome, looks for layout faults and takes pictures.
// Runs in GitHub Actions (.github/workflows/app-shapes-check.yml). Supabase is mocked: nothing live is touched.
//
//   npx vite build && SHARD=1/6 OUT_DIR=out node scripts/app-shapes-check.mjs    one part of the work
//   PARTS=6 OUT_DIR=out node scripts/app-shapes-check.mjs --merge parts           all parts into one report
//
// ONLY=route,journey,fold keeps some kinds of work; PAGES=/settings,/chat keeps some routes.
// Faults fail the check, warnings don't. How to read the results: the top of report.md.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, cpSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { MOCK_ROUTES, STORAGE_KEY, SUPABASE, fakeSession, mockRest, uuid } from "./mock-data.mjs";

const PORT = Number(process.env.PORT ?? 4173);
const BASE = `http://localhost:${PORT}`;
const OUT = resolve(process.env.OUT_DIR ?? "out-shapes");
const WORKERS = Number(process.env.WORKERS ?? 4);

/* ------------------------------------------------------------------ what to open */

// Both lists live in files that run when imported, so their text is read instead. A changed list is followed by itself.
const listIn = (file, re) => {
  const hit = readFileSync(new URL(file, import.meta.url), "utf8").match(re);
  if (!hit) throw new Error(`The list this check reads from ${file} has moved.`);
  return new Function(`return ${hit[1]}`)();
};
const APP_ROUTES = listIn("./ssr-check.mjs", /const APP_ROUTES = (\[[\s\S]*?\n\]);/);
const SCREENS = listIn("../src/app/shape.test.mjs", /export const SCREENS = (\[[\s\S]*?\n\]);/);

const EXTRA = ["/me/song-files", "/auth/welcome", "/reset", "/this-page-does-not-exist"];
const ROUTES = [
  ...new Set([...APP_ROUTES.map((r) => r[1]), ...MOCK_ROUTES.map((r) => r[1]).filter((p) => !p.startsWith("/admin")), ...EXTRA]),
].filter((p) => !process.env.PAGES || process.env.PAGES.split(",").includes(p));

// The sign-in pages send someone who is signed in home, so these are opened signed out.
const OUT_ROUTES = ["/auth", "/auth?mode=signup", "/", "/library", "/community", "/you", "/my-songs"];

const ROUTE_SIZES = [[323, 792], [360, 374], [474, 524], [656, 728], [752, 835], [832, 384], [951, 669]];
const ALL_SIZES = [...new Map(SCREENS.map(([, w, h]) => [`${w}x${h}`, [w, h]])).values()];
const FOLDS = [
  ...[[656, 728], [616, 816], [669, 951], [951, 669]].flatMap(([w, h]) => ["half-horizontal", "half-vertical", "flat-vertical"].map((f) => [w, h, f])),
  [360, 840, "half-horizontal"],
];
const LOOKS = [["larger", { largeText: true }], ["simpler", { simple: true }]];
const LOOK_SIZES = [[360, 374], [656, 728], [832, 384]];

/** A closed iPhone Duo keeps its clock and camera in a strip at the top right (seen on Apple's simulator). */
const STRIP = { w: 466, h: 678, width: 84, height: 160, bottom: 21 };
/** The same phone opened: the strip is still at the top right. */
const STRIP_OPEN = { w: 951, h: 669, width: 84, height: 160, bottom: 34 };

/** The work, in pieces: { kind, w, h, fold, look, weight }. */
function plan() {
  const units = [];
  for (const [w, h] of ROUTE_SIZES)
    for (let i = 0; i < ROUTES.length; i += 12) units.push({ kind: "route", w, h, paths: ROUTES.slice(i, i + 12), weight: 12 });
  for (const [w, h] of ROUTE_SIZES) units.push({ kind: "route", w, h, paths: OUT_ROUTES, signedOut: true, weight: 7 });
  for (const [w, h] of ALL_SIZES) units.push({ kind: "journey", w, h, weight: 22 });
  for (const [w, h, fold] of FOLDS) units.push({ kind: "journey", w, h, fold, weight: 22 });
  for (const [w, h] of LOOK_SIZES) for (const [look, prefs] of LOOKS) units.push({ kind: "journey", w, h, look, prefs, weight: 23 });
  units.push({ kind: "journey", w: STRIP.w, h: STRIP.h, look: "strip", prefs: {}, strip: STRIP, weight: 23 });
  units.push({ kind: "journey", w: STRIP_OPEN.w, h: STRIP_OPEN.h, look: "strip", prefs: {}, strip: STRIP_OPEN, weight: 23 });
  units.push({ kind: "fold", name: "fold", steps: [["closed", 360, 840], ["open", 656, 728], ["closed again", 360, 840], ["on its side", 840, 360]], weight: 14 });
  units.push({ kind: "fold", name: "flip", steps: [["open", 360, 840], ["outside screen", 474, 524], ["open again", 360, 840], ["on its side", 840, 360]], weight: 14 });
  const only = process.env.ONLY?.split(",");
  return units.filter((u) => !only || only.includes(u.kind));
}
/** Shares the pieces out evenly, the same way on every runner. */
function share(units, n, of) {
  const load = Array(of).fill(0);
  const mine = [];
  for (const u of [...units].sort((a, b) => b.weight - a.weight)) {
    const i = load.indexOf(Math.min(...load));
    load[i] += u.weight;
    if (i === n - 1) mine.push(u);
  }
  return mine;
}

const sizeName = (u) => `${u.w}x${u.h}${u.fold ? `-${u.fold}` : ""}${u.look ? `-${u.look}` : ""}`;
const fileName = (s) => s.replace(/^\/+/, "").replace(/0{8}-0000-4000-8000-0*/g, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "listen";

/* ------------------------------------------------------------------ the look at one screen (runs in the page) */

/**
 * Returns [{ kind, warn, sel, text, msg }]. `o`: w, h (the window asked for), player (a player screen: its keys must
 * be in reach without scrolling), fold (what ?fold= asked for).
 */
function look(o) {
  const { w: W, h: H } = o;
  const found = [];
  const root = document.documentElement;
  const style = (el) => getComputedStyle(el);
  const words = (s) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, 70);
  const nameOf = (el) => words(el.getAttribute?.("aria-label") || el.textContent.trim() || el.placeholder || el.name);
  const step = (el) => {
    const cls = [...el.classList].filter((c) => !/[:[\]/.]/.test(c));
    const own = cls.filter((c) => c.startsWith("oa-"));
    return el.tagName.toLowerCase() + (el.id && !/[:«»]/.test(el.id) ? `#${el.id}` : (own.length ? own : cls.slice(0, 2)).map((c) => `.${c}`).join(""));
  };
  const sel = (el) => {
    const parts = [step(el)];
    for (let p = el.parentElement; p && p !== document.body && parts.length < 4; p = p.parentElement) {
      const s = step(p);
      if (/[.#]/.test(s)) parts.unshift(s);
      if (/oa-|#/.test(s)) break;
    }
    return parts.join(" > ");
  };
  const px = (n) => Math.round(n * 10) / 10;
  const box = (r) => `${px(r.left)},${px(r.top)} to ${px(r.right)},${px(r.bottom)}`;
  const add = (kind, el, msg, warn = false) => found.push({ kind, warn, sel: el ? sel(el) : "", text: el ? nameOf(el) : "", msg });

  const dialogs = [...document.querySelectorAll('[aria-modal="true"]')].filter((d) => d.checkVisibility());
  const modal = dialogs[dialogs.length - 1] ?? null;
  const scope = modal ?? document.body;

  const seen = (el) => {
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || el.closest(".sr-only, [inert]")) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 2 || r.height <= 2) return false;
    // Words for screen readers only sit in a box of 1 px, whatever the class is called.
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (p.offsetWidth <= 2 && p.offsetHeight <= 2 && /hidden|clip/.test(style(p).overflowX)) return false;
    return true;
  };
  const sideScroller = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement)
      if (/auto|scroll/.test(style(p).overflowX) && p.scrollWidth > p.clientWidth + 1) return p;
    return null;
  };
  // The stations left and right of the chosen one run off the dial on purpose.
  const offDial = (el) => Boolean(el.closest(".oa-scale")) && !el.closest('[aria-pressed="true"]');

  /* the window is filled edge to edge, and nothing is wider than it */
  const app = document.querySelector(".oa-app");
  if (!app) return [{ kind: "crash", warn: false, sel: "", text: words(document.body.textContent), msg: "The app's frame (.oa-app) is not on the page" }];
  const a = app.getBoundingClientRect();
  if (a.left > 0.5 || a.right < W - 0.5 || a.height < H - 0.5) add("bars", app, `The app is ${px(a.width)} x ${px(a.height)} at ${px(a.left)} from the left in a window of ${W} x ${H}`);
  if (modal) {
    const over = modal.closest(".oa-over")?.getBoundingClientRect();
    if (over && (over.left > 0.5 || over.right < W - 0.5 || over.height < H - 0.5)) add("bars", modal, `The shade behind the sheet covers ${px(over.width)} x ${px(over.height)} of ${W} x ${H}`);
  }
  // The page cuts what sticks out at its side, so that is let go here: anything cut off still counts, past a rounding pixel.
  const cut = document.querySelector(".oa-page");
  const slides = root.scrollWidth > W;
  if (cut) cut.style.overflowX = "visible";
  if (slides || root.scrollWidth > W + 1 || innerWidth > W) {
    const wide = [...scope.querySelectorAll("*")].filter((el) => {
      const r = el.getBoundingClientRect();
      if (!(r.right > W + 1) || !el.checkVisibility() || sideScroller(el) || style(el).position === "fixed") return false;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (/hidden|clip/.test(style(p).overflowX) && p.getBoundingClientRect().right <= W + 1) return false;
      return true;
    });
    // The innermost ones say what is too wide.
    const inner = wide.filter((el) => !wide.some((x) => x !== el && el.contains(x))).slice(0, 3);
    const msg = `The page is ${Math.max(root.scrollWidth, innerWidth)} wide in a window of ${W}`;
    if (inner.length) inner.forEach((el) => add("sideways", el, `${msg}: this reaches ${px(el.getBoundingClientRect().right)}`));
    else {
      // Something without a box of its own to see (words for screen readers, a drawn line): take parts away until the page fits.
      const fits = (el) => {
        const was = el.style.cssText;
        el.style.setProperty("display", "none", "important");
        const ok = root.scrollWidth <= W;
        el.style.cssText = was;
        return ok;
      };
      let at = document.body;
      for (let next = at; next; ) {
        at = next;
        next = [...at.children].find(fits);
      }
      add("sideways", at === document.body ? null : at, msg);
    }
  }
  if (cut) cut.style.overflowX = "";

  const controls = [...scope.querySelectorAll('a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="tab"], [role="switch"]')].filter((el) => seen(el) && !offDial(el) && !el.closest('[aria-hidden="true"]'));

  /* text: every line of it against the boxes that cut */
  const lines = [];
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!n.textContent.trim() || !el || !seen(el) || offDial(el) || el.closest('.cover-plate, svg, [aria-hidden="true"], select, textarea, script, style')) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    const own = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
    own.forEach((r) => lines.push({ el, r }));
    const rows = new Set(own.map((r) => Math.round(r.top))).size;
    const count = n.textContent.trim().split(/\s+/).length;
    const widest = Math.max(0, ...own.map((r) => r.width));
    if ((rows > count + 1 && count > 1) || (rows > 6 && widest < 64)) add("text-broken", el, `${count} words over ${rows} lines, ${px(widest)} px wide`);
  }
  const told = new Set();
  for (const { el, r } of lines) {
    if (told.has(el)) continue;
    let checkX = true;
    let checkY = true;
    let meant = false;
    for (let p = el; p && p !== document.body; p = p.parentElement) {
      const s = style(p);
      if ((s.textOverflow === "ellipsis" && s.overflowX !== "visible") || (s.webkitLineClamp && s.webkitLineClamp !== "none")) {
        // Cutting long names with dots is meant, but not down to a letter or two.
        if (p.scrollWidth > p.clientWidth + 1 && p.clientWidth < 40) (add("text-squeezed", p, `Only ${p.clientWidth} px wide, so nearly all of it is dots`, true), told.add(el));
        meant = true;
        break;
      }
      if (/auto|scroll/.test(s.overflowX)) checkX = false;
      if (/auto|scroll/.test(s.overflowY)) checkY = false;
      const b = p.getBoundingClientRect();
      const cutX = checkX && /hidden|clip/.test(s.overflowX) && (r.left < b.left - 2 || r.right > b.right + 2);
      const cutY = checkY && /hidden|clip/.test(s.overflowY) && Math.max(b.top - r.top, r.bottom - b.bottom) > r.height * 0.3;
      if (cutX || cutY) {
        add("text-cut", el, `Text at ${box(r)} is cut by ${sel(p)} at ${box(b)}`);
        told.add(el);
        meant = true;
        break;
      }
      if (s.position === "fixed") break;
    }
    if (!meant && checkX && (r.left < -1 || r.right > W + 1)) (add("text-cut", el, `Text at ${box(r)} runs off the window (${W} wide)`), told.add(el));
    const c = el.closest("button, a");
    if (!meant && c && !told.has(el) && style(c).display !== "inline") {
      const b = c.getBoundingClientRect();
      if (r.left < b.left - 3 || r.right > b.right + 3) (add("text-spills", el, `The words are ${px(r.width)} wide in a button of ${px(b.width)}`, true), told.add(el));
    }
  }

  /* buttons, links and fields cut by the sides */
  for (const el of controls) {
    if (sideScroller(el)) continue;
    const { top, bottom, ...own } = el.getBoundingClientRect().toJSON();
    const r = { left: own.left, right: own.right, top, bottom };
    let left = 0;
    let right = W;
    let by = null;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = style(p);
      if (!/hidden|clip/.test(s.overflowX)) continue;
      const b = p.getBoundingClientRect();
      // A link in a line that ends in dots is only as long as that line.
      if (s.textOverflow === "ellipsis" || s.webkitLineClamp !== "none") {
        r.left = Math.max(r.left, b.left);
        r.right = Math.min(r.right, b.right);
        continue;
      }
      if (b.left > left) (left = b.left), (by = p);
      if (b.right < right) (right = b.right), (by = p);
    }
    if (r.left < left - 2 || r.right > right + 2) add("cut-off", el, `It sits at ${box(r)}, and ${by && left + W - right > 0 && r.right <= W + 1 && r.left >= -1 ? `${sel(by)} cuts it at ${px(left)} to ${px(right)}` : `the window is ${W} wide`}`);
  }

  /* player: everything to press is in reach at once */
  const tabs = [...document.querySelectorAll(".oa-tabs, .oa-mini")].filter(seen);
  const meets = (r, b, by = 2) => r.left < b.right - by && r.right > b.left + by && r.top < b.bottom - by && r.bottom > b.top + by;
  if (o.player && !modal) {
    window.scrollTo(0, 0);
    const keys = [...document.querySelectorAll(".oa-now .oa-go, .oa-now .oa-key, .oa-now .oa-run input")].filter(seen);
    if (!keys.some((k) => k.matches(".oa-go"))) add("player-reach", app, "There is no play button on the player");
    for (const k of keys) {
      const r = k.getBoundingClientRect();
      if (r.top < -1 || r.left < -1 || r.bottom > H + 1 || r.right > W + 1) add("player-reach", k, `It sits at ${box(r)}, outside the window of ${W} x ${H} until someone scrolls`);
      else {
        const b = tabs.find((t) => meets(r, t.getBoundingClientRect()));
        if (b) add("player-reach", k, `It sits at ${box(r)}, under ${sel(b)}`);
      }
    }
    /* and nothing sits on the crease */
    const [posture, crease] = (o.fold ?? "").split("-");
    if (crease) {
      if (root.dataset.crease !== crease || root.dataset.fold !== posture) add("crease", root, `The page says data-fold="${root.dataset.fold}" data-crease="${root.dataset.crease}", not ${o.fold}`);
      const across = crease === "horizontal";
      const at = parseFloat(root.style.getPropertyValue(across ? "--fold-y" : "--fold-x")) || (across ? H : W) / 2;
      const on = (r) => (across ? r.top < at + 8 && r.bottom > at - 8 : r.left < at + 8 && r.right > at - 8);
      // A list that scrolls in its own half and stops at the crease is cut there, as at any edge.
      const ends = (el, r) => across && el.closest(".oa-scroll") && el.closest(".oa-scroll").getBoundingClientRect().bottom <= at + 1 && r.bottom > el.closest(".oa-scroll").getBoundingClientRect().bottom - 10;
      const place = `the crease at ${px(at)} from the ${across ? "top" : "left"}`;
      for (const el of controls) {
        const r = el.getBoundingClientRect();
        if (!on(r) || ends(el, r) || (across && (r.bottom < 0 || r.top > H))) continue;
        if (across || el.closest(".oa-now")) add("crease", el, `It sits at ${box(r)}, on ${place}`);
        else if (posture === "half" && el.closest(".oa-tabs")) add("crease-tab", el, `This tab sits on ${place}`, true);
      }
      const once = new Set();
      if (across) for (const { el, r } of lines) if (on(r) && !ends(el, r) && !el.closest("button, a") && !once.has(el)) (once.add(el), add("crease", el, `Text at ${box(r)} is on ${place}`));
    }
  }

  /* at the end of the page nothing hides behind the tabs or the small player */
  const go = (y) => window.scrollTo({ top: y, behavior: "instant" });
  if (!modal) {
    go(root.scrollHeight);
    for (const el of controls) {
      if (el.closest(".oa-tabs, .oa-mini, .oa-foot")) continue;
      // A panel that scrolls by itself first brings the button up inside itself.
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement)
        if (/auto|scroll/.test(style(p).overflowY) && p.scrollHeight > p.clientHeight + 1) p.scrollTop += el.getBoundingClientRect().bottom - p.getBoundingClientRect().bottom + 8;
      const r = el.getBoundingClientRect();
      const b = tabs.find((t) => meets(r, t.getBoundingClientRect(), 4));
      if (b && style(el).position !== "fixed") add("behind-foot", el, `At the end of the page it sits at ${box(r)}, behind ${sel(b)}`);
    }
  }

  /* each one can be brought on screen, is not under something else, and is big enough for a finger */
  const mine = (el, h) => h && (h === el || el.contains(h) || [...(el.labels ?? [])].some((l) => l.contains(h)));
  for (const el of controls) {
    if (el.disabled || style(el).pointerEvents === "none") continue;
    el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
    const rects = [...el.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
    if (!rects.length) continue;
    const spots = rects.flatMap((r) => [[0.5, 0.5], [0.25, 0.3], [0.75, 0.7], [0.75, 0.3], [0.25, 0.7]].map(([x, y]) => [r.left + r.width * x, r.top + r.height * y]));
    let hit = null;
    let top = null;
    for (const [x, y] of spots) {
      const h = document.elementFromPoint(x, y);
      top ??= h;
      if (mine(el, h)) {
        hit = [x, y];
        break;
      }
    }
    if (!hit) {
      // A message that passes by, or a frame of the browser, is not the page's layout.
      if (top?.closest("[aria-live].fixed")) continue;
      add("covered", el, top ? `Under ${sel(top)}${nameOf(top) ? ` (${nameOf(top).slice(0, 40)})` : ""} even when scrolled into view` : `Can't be scrolled into the window: it stays at ${box(rects[0])}`);
      continue;
    }
    const r = el.getBoundingClientRect();
    const s = style(el);
    // Links inside a sentence follow the line height, as the accessibility rules allow.
    if (s.display === "inline" && (el.parentElement.textContent ?? "").trim().length > (el.textContent ?? "").trim().length + 3) continue;
    let [bw, bh] = [r.width, r.height];
    for (const l of el.labels ?? []) if (seen(l) && l.contains(el)) ((bw = Math.max(bw, l.getBoundingClientRect().width)), (bh = Math.max(bh, l.getBoundingClientRect().height)));
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const reach = (dx, dy) => mine(el, document.elementFromPoint(cx + dx, cy + dy));
    // The place to press can be bigger than the drawing (a padding made with ::before).
    if (bw < 39.5 && reach(-19.5, 0) && reach(19.5, 0)) bw = 40;
    if (bh < 39.5 && reach(0, -19.5) && reach(0, 19.5)) bh = 40;
    if (bw < 39.5 || bh < 39.5) add("small", el, `${px(bw)} x ${px(bh)} to press`, true);
  }
  go(0);
  return found;
}

/* ------------------------------------------------------------------ the browser's surroundings */

/** Quiet sound, long enough that no song ends while the check looks around. */
const WAV = (() => {
  const rate = 8000;
  const n = rate * 120;
  const b = Buffer.alloc(44 + n, 128);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + n, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate, 28);
  b.writeUInt16LE(1, 32);
  b.writeUInt16LE(8, 34);
  b.write("data", 36);
  b.writeUInt32LE(n, 40);
  return b;
})();

/** The demo song files have no address in them, and the app needs one to play them. */
function withAudio(url, body) {
  if (!body || !new URL(url).pathname.endsWith("/rest/v1/radio_tracks")) return body;
  const fill = (row) => row && { ...row, r2_key: row.r2_key ?? `radio/${"1".repeat(32)}.mp3` };
  const rows = JSON.parse(body);
  return JSON.stringify(Array.isArray(rows) ? rows.map(fill) : fill(rows));
}

// A long trending list for the folding test: forty songs with files, copied from one demo song.
const LONG = Array.from({ length: 40 }, (_, i) => uuid(9100 + i));
function longList(url) {
  const u = new URL(url);
  const ids = (key) => LONG.filter((id) => (u.searchParams.get(key) ?? "").includes(id));
  if (u.pathname.endsWith("/rpc/hot_songs")) return LONG.map((song_id, i) => ({ song_id, score: String(90 - i), like_count: 3, dislike_count: 0, comment_count: 1, heat_count: 0 }));
  for (const [table, key] of [["songs", "id"], ["radio_tracks", "song_id"]]) {
    if (!u.pathname.endsWith(`/rest/v1/${table}`) || !ids(key).length) continue;
    const one = JSON.parse(withAudio(url, mockRest("GET", `${SUPABASE}/rest/v1/${table}?${key}=eq.${uuid(702)}`).body))[0];
    return ids(key).map((id) => ({ ...one, id: table === "songs" ? id : one.id, song_id: id, title: `Demo song: Number ${LONG.indexOf(id) + 1}` }));
  }
  return null;
}

async function openContext(browser, { w, h, prefs, long, signedOut }) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, screen: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, colorScheme: "dark", reducedMotion: "reduce", serviceWorkers: "block", timezoneId: "America/Chicago" });
  context.setDefaultTimeout(8000);
  await context.addInitScript(
    ([key, session, prefs]) => {
      globalThis.__ONUS_APP_SHELL__ = true;
      try {
        if (session) localStorage.setItem(key, session);
        if (prefs) localStorage.setItem("onus:display", prefs);
      } catch {
        /* a frame without storage */
      }
    },
    [STORAGE_KEY, signedOut ? null : JSON.stringify(fakeSession()), prefs ? JSON.stringify(prefs) : null],
  );
  // Playwright asks the newest rule first, so the one that lets nothing out comes first here.
  await context.route((url) => url.host !== `localhost:${PORT}`, (route) => route.abort());
  await context.routeWebSocket(/supabase/, () => undefined);
  await context.route(`${SUPABASE}/**`, (route) => {
    const req = route.request();
    const more = long && req.method() !== "OPTIONS" ? longList(req.url()) : null;
    if (more) return route.fulfill({ json: more, headers: { "access-control-allow-origin": "*", "access-control-expose-headers": "content-range", "content-range": `0-${more.length - 1}/${more.length}` } });
    const res = mockRest(req.method(), req.url(), req.headers()["accept"] ?? "", fakeSession().user, req.postData() ?? null);
    return route.fulfill({ status: res.status, headers: res.headers, body: withAudio(req.url(), res.body) ?? undefined });
  });
  await context.route("**/radio/status", (route) => route.fulfill({ json: { on: true, uploads: true } }));
  await context.route("https://radio.onus.social/**", (route) => route.fulfill({ status: 503, json: {} }));
  // The Pages worker serves songs, and it is not running here.
  await context.route("**/radio/audio/**", (route) => {
    const from = Number(/bytes=(\d+)-/.exec(route.request().headers()["range"] ?? "")?.[1] ?? 0);
    return route.fulfill({ status: 206, contentType: "audio/wav", headers: { "accept-ranges": "bytes", "content-range": `bytes ${from}-${WAV.length - 1}/${WAV.length}` }, body: WAV.subarray(from) });
  });
  const stub = (label) => (route) => route.fulfill({ contentType: "text/html", body: `<body style="margin:0;height:100vh;display:grid;place-items:center;background:#16141d;color:#8d8a97;font:14px system-ui">${label} (mocked)</body>` });
  await context.route("https://suno.com/embed/**", stub("Suno player"));
  await context.route("https://www.youtube-nocookie.com/embed/**", stub("YouTube player"));
  await context.route("https://www.tiktok.com/player/**", stub("TikTok player"));
  await context.route("https://player.vimeo.com/video/**", stub("Vimeo player"));
  return context;
}

const CRASHED = "crashed";
const results = []; // one line per look: { page, size, faults: [...], shot, group }
const skipped = [];

/** One tab of the browser, with what went wrong in it since the last look. */
async function openPage(context, unit) {
  const page = await context.newPage();
  if (unit.strip) {
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 0, left: 0, right: unit.strip.width, bottom: unit.strip.bottom } });
    // Something real sits there, so a button under it is found like any other that is covered.
    await page.addInitScript(({ width, height }) => {
      const put = () => {
        const el = document.createElement("div");
        el.id = "phone-strip";
        el.style.cssText = `position:fixed;top:0;right:0;width:${width - 14}px;height:${height}px;z-index:2147483647;background:rgb(120 120 120 / 0.5)`;
        document.documentElement.append(el);
      };
      if (document.documentElement && document.readyState !== "loading") put();
      else document.addEventListener("DOMContentLoaded", put);
    }, unit.strip);
  }
  const errors = [];
  page.on("console", (m) => {
    // Requests that get no answer are the mocks' doing, and the screens handle them.
    if (m.type() === "error" && !/Failed to load resource|net::ERR_/i.test(m.text())) errors.push({ kind: "console", warn: false, sel: "", text: "", msg: m.text().slice(0, 300) });
  });
  page.on("pageerror", (e) => errors.push({ kind: "crash", warn: false, sel: "", text: "", msg: `${e.message}`.slice(0, 300) }));
  page.on("crash", () => errors.push({ kind: "crash", warn: false, sel: "", text: "", msg: "The browser tab crashed" }));

  const settle = async (ms = 150) => {
    await page.waitForFunction(() => document.querySelector(".oa-app, #root > *") && !document.querySelector('[aria-busy="true"]'), null, { timeout: 15000 }).catch(() => errors.push({ kind: "loading", warn: false, sel: "", text: "", msg: "Still loading after 15 seconds" }));
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
    await page.waitForTimeout(ms);
  };
  const shoot = async (name, folder) => {
    const file = join(folder, sizeName(unit), `${name}.jpg`);
    mkdirSync(join(OUT, folder, sizeName(unit)), { recursive: true });
    await page.screenshot({ path: join(OUT, file), type: "jpeg", quality: 50 });
    return file;
  };
  /** A picture, then the look. `keep` puts the picture itself in the results, not only on a contact sheet. */
  const check = async (name, { player = false, keep = false } = {}) => {
    const size = sizeName(unit);
    const w = page.viewportSize();
    let shot = null;
    let faults = [];
    try {
      shot = await shoot(fileName(name), keep ? "screens" : "small");
      faults = await page.evaluate(look, { w: w.width, h: w.height, fold: unit.fold, player });
      if (await page.getByText(/^Something went wrong/).first().isVisible()) faults.push({ kind: "crash", warn: false, sel: "", text: "", msg: "The page shows its Something went wrong screen" });
    } catch (e) {
      faults.push({ kind: "crash", warn: false, sel: "", text: "", msg: `The look at this page failed: ${e.message.slice(0, 200)}` });
    }
    results.push({ group: unit.kind, page: name, size, shot, faults: [...errors.splice(0), ...faults] });
    // Nothing works on a screen that crashed, so whatever came after it would only be noise.
    if (faults.some((f) => f.kind === "crash")) throw new Error(CRASHED);
  };
  return { page, errors, settle, check };
}

/* ------------------------------------------------------------------ the three kinds of work */

/** Every address, opened fresh. */
async function runRoutes(browser, unit) {
  const context = await openContext(browser, unit);
  for (const path of unit.paths) {
    const name = unit.signedOut ? `Signed out: ${path}` : path;
    const t = await openPage(context, unit);
    try {
      await t.page.goto(BASE + path, { waitUntil: "domcontentloaded" });
      await t.settle();
      await t.check(name, { player: ["/", "/radio", "/player"].includes(path) });
    } catch (e) {
      if (e.message !== CRASHED) results.push({ group: "route", page: name, size: sizeName(unit), shot: null, faults: [{ kind: "crash", warn: false, sel: "", text: "", msg: `Did not open: ${e.message.slice(0, 200)}` }] });
    }
    await t.page.close();
  }
  await context.close();
}

/** Through the app like a listener: the radio, its sheets, the tabs, a song from a list, its sheets, the tabs again. */
async function runJourney(browser, unit) {
  const context = await openContext(browser, unit);
  const t = await openPage(context, unit);
  const { page } = t;
  const at = (path) => BASE + path + (unit.fold ? `${path.includes("?") ? "&" : "?"}fold=${unit.fold}` : "");
  const go = async (path) => {
    await page.goto(at(path), { waitUntil: "domcontentloaded" });
    await t.settle();
  };
  /** Presses like a finger would. When something is in the way it is noted and pressed anyway, so the walk goes on. */
  const press = async (target, what) => {
    try {
      await target.click({ timeout: 3000 });
    } catch (e) {
      results.push({ group: "journey", page: what, size: sizeName(unit), shot: null, faults: [{ kind: "press", warn: false, sel: "", text: what, msg: `Could not be pressed: ${(e.message.match(/<[^>]*>[^\n]*intercepts[^\n]*|element is (not visible|outside of the viewport|not enabled)/)?.[0] ?? e.message.split("\n")[0]).slice(0, 200)}` }] });
      await target.evaluate((el) => el.click()).catch(() => undefined);
    }
    await t.settle();
  };
  const tab = async (name) => press(page.locator(".oa-tabs a", { hasText: name }).first(), `${name} tab`);
  const sheet = async (button, name, opts = {}) => {
    const b = page.locator(".oa-app").getByRole("button", { name: button }).first();
    if (!(await b.isVisible().catch(() => false))) return void skipped.push(`${name} at ${sizeName(unit)}: no button for it on this shape`);
    await press(b, `Button for ${name}`);
    await t.check(name, opts);
    // An open sheet is a step in the history, so back closes it. A panel beside the player is not.
    if (await page.evaluate(() => Boolean(history.state?.usr?.sheet))) {
      await page.goBack();
      await t.settle(80);
    }
  };
  try {
    await go("/");
    await t.check("Listen, radio", { player: true, keep: true });
    await sheet(/^Up next/, "Listen, radio, up next");
    await sheet(/^Comments/, "Listen, radio, comments");
    await sheet(/^More$/, "Listen, radio, more");
    await sheet(/^Add or make/, "Make sheet");
    for (const name of ["Explore", "Library", "Community", "You"]) {
      await tab(name);
      await t.check(name, { keep: true });
    }
    if (unit.look) {
      await go("/settings");
      await t.check("/settings", { keep: true });
    }
    await go("/radio");
    await t.check("/radio", { player: true, keep: true });
    await go("/player");
    await t.check("/player, radio", { player: true, keep: true });

    await go("/explore?tab=trending");
    await press(page.locator('.oa-row button[aria-label^="Play "]').first(), "Song in Trending");
    const plays = await page.waitForFunction(() => [...document.querySelectorAll("audio")].some((a) => !a.paused && a.currentTime > 0), null, { timeout: 6000 }).catch(() => null);
    await t.check("Trending, song on");
    if (!plays) {
      // The rest of the walk is about a song that plays, so its looks would only mislead.
      const why = await page.evaluate(() => [...document.querySelectorAll("audio")].map((a) => `${a.paused ? "paused" : "on"} at ${a.currentTime}, ready ${a.readyState}, ${a.error?.message ?? "no error"}, ${a.currentSrc}`).join("; "));
      results.push({ group: "journey", page: "Trending, song on", size: sizeName(unit), shot: null, faults: [{ kind: "song", warn: false, sel: "", text: "", msg: `The song tapped in the list did not start (${why})` }] });
      return;
    }
    await press(page.locator(".oa-mini .oa-open").first(), "Small player");
    await t.check("Player, song", { player: true, keep: true });
    await sheet(/^Comments/, "Player, song, comments");
    await sheet(/^Add to a playlist/, "Player, song, add to a playlist");
    await sheet(/^More$/, "Player, song, more");
    if (!(await page.locator(".oa-tabs").isVisible().catch(() => false))) await page.goBack();
    await t.settle();
    for (const name of ["Listen", "Explore", "Library", "Community", "You"]) {
      await tab(name);
      // Listen shows the face used last, so with a song on it is a player screen too.
      await t.check(`${name}, song on`, { keep: true, player: name === "Listen" });
    }
    await press(page.locator(".oa-mini .oa-open").first(), "Small player");
    await sheet(/^Queue$/, "Player, song, queue");
    await t.check("Player, song, queue closed again", { player: true });
  } catch (e) {
    if (e.message === CRASHED) skipped.push(`The rest of the walk at ${sizeName(unit)}: the app crashed at "${results.findLast((x) => x.group === "journey" && x.size === sizeName(unit)).page}"`);
    else results.push({ group: "journey", page: "Walk through the app", size: sizeName(unit), shot: null, faults: [...t.errors.splice(0), { kind: "crash", warn: false, sel: "", text: "", msg: `Stopped halfway: ${e.message.slice(0, 250)}` }] });
  } finally {
    await context.close();
  }
}

/** The phone is folded, unfolded and turned while a song plays: nothing may start over. */
async function runFold(browser, unit) {
  const [[, w0, h0], ...moves] = unit.steps;
  const size = { w: w0, h: h0, look: unit.name };
  const context = await openContext(browser, { ...size, long: true });
  const t = await openPage(context, size);
  const { page } = t;
  const say = (where, kind, msg, fine = "") => results.push({ group: "fold", page: `Folding test (${unit.name}): ${where}`, size: "moving", shot: null, fine: msg ? null : fine, faults: msg ? [{ kind, warn: false, sel: "", text: "", msg }] : [] });
  const sound = () =>
    page.evaluate(() => {
      const on = [...document.querySelectorAll("audio")].find((a) => !a.paused);
      return { stayed: window.__stayed === true, same: Boolean(on) && on === window.__sound, at: on?.currentTime ?? null };
    });
  const steady = async (where) => {
    const one = await sound();
    await page.waitForTimeout(700);
    const two = await sound();
    say(where, "fold-reload", two.stayed ? null : "The page loaded again, so everything started over", "the page did not load again");
    say(where, "fold-sound", !two.same ? (two.at === null ? "The song stopped" : "The song is played by a new <audio> element") : two.at > one.at ? null : `The song stands still at ${two.at}`, `the same <audio> went from ${one.at?.toFixed(1)} to ${two.at?.toFixed(1)} s`);
  };
  /** The first row that shows below the top of the window. */
  const topRow = () =>
    page.evaluate(() => {
      const top = Math.max(0, ...[...document.querySelectorAll(".oa-sub")].map((s) => s.getBoundingClientRect().bottom));
      const row = [...document.querySelectorAll("main .oa-row")].find((r) => r.getBoundingClientRect().bottom > top + 24);
      return row ? { name: row.querySelector("b")?.textContent, y: Math.round(row.getBoundingClientRect().top - top), scroll: Math.round(scrollY) } : null;
    });
  const rowAt = (name) =>
    page.evaluate((name) => {
      const row = [...document.querySelectorAll("main .oa-row")].find((r) => r.querySelector("b")?.textContent === name);
      return row ? { y: Math.round(row.getBoundingClientRect().top), h: Math.round(row.getBoundingClientRect().height) } : null;
    }, name);
  const move = async ([, w, h]) => {
    await page.setViewportSize({ width: w, height: h });
    await t.settle(350);
  };
  try {
    await page.goto(`${BASE}/explore?tab=trending`, { waitUntil: "domcontentloaded" });
    await t.settle();
    await page.locator('.oa-row button[aria-label^="Play "]').first().click();
    await page.waitForFunction(() => [...document.querySelectorAll("audio")].some((a) => !a.paused && a.currentTime > 0.2), null, { timeout: 8000 });
    await page.evaluate(() => {
      window.__stayed = true;
      window.__sound = [...document.querySelectorAll("audio")].find((a) => !a.paused);
    });
    // Reading a list.
    await page.evaluate(() => {
      const row = [...document.querySelectorAll("main .oa-row")][18];
      window.scrollTo(0, row.getBoundingClientRect().top + scrollY - (document.querySelector(".oa-sub")?.getBoundingClientRect().bottom ?? 0));
    });
    await page.waitForTimeout(300);
    const first = await topRow();
    if (!first || first.scroll < 200) throw new Error(`the list did not scroll (${JSON.stringify(first)})`);
    for (const m of moves) {
      await move(m);
      const where = `list, ${m[0]} ${m[1]}x${m[2]}`;
      await steady(where);
      const now = await rowAt(first.name);
      // In two columns the list can be too short to bring a late row to the top: at its end, on screen is enough.
      const atEnd = await page.evaluate(() => scrollY + innerHeight >= document.documentElement.scrollHeight - 2);
      // Near the top still: the old first row starts within a row or two of the top of the list.
      say(where, "fold-place", now && now.y > -now.h && (now.y < 52 + now.h * 2.2 || (atEnd && now.y < m[2] * 0.8)) ? null : `"${first.name}" was at the top, and now it is ${now ? `${now.y} px from the window's top` : "gone"} (at the top: ${(await topRow())?.name})`, `"${first.name}" is ${now?.y} px from the window's top`);
    }
    await move(unit.steps[0]);
    // Writing a comment on the player.
    await page.locator(".oa-mini .oa-open").first().click();
    await t.settle();
    await page.getByRole("button", { name: /^Comments/ }).first().click();
    await t.settle();
    const words = "Half a comment, and the phone gets";
    await page.locator("textarea:visible").first().click();
    await page.keyboard.type(words);
    for (const m of moves) {
      await move(m);
      const where = `comment, ${m[0]} ${m[1]}x${m[2]}`;
      await steady(where);
      const kept = await page.evaluate(() => [...document.querySelectorAll("textarea")].filter((x) => x.checkVisibility()).map((x) => x.value));
      say(where, "fold-text", kept.includes(words) ? null : kept.length ? `The half-typed comment is gone (the box says "${kept[0]}")` : "The comment box is gone", "the half-typed comment is still there");
      const file = join("folding", `${unit.name}-${fileName(m[0])}.jpg`);
      mkdirSync(join(OUT, "folding"), { recursive: true });
      await page.screenshot({ path: join(OUT, file), type: "jpeg", quality: 62 });
    }
  } catch (e) {
    say("stopped halfway", "crash", e.message.slice(0, 250));
  }
  if (t.errors.length) results.push({ group: "fold", page: `Folding test (${unit.name})`, size: "moving", shot: null, faults: t.errors.splice(0) });
  await context.close();
}

/* ------------------------------------------------------------------ one part */

async function runPart() {
  const [n, of] = (process.env.SHARD ?? "1/1").split("/").map(Number);
  mkdirSync(OUT, { recursive: true });
  const up = () => fetch(BASE).then((r) => r.ok, () => false);
  let server = null;
  if (!(await up())) {
    server = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(PORT), "--strictPort"], { stdio: "ignore" });
    for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 250));
  }
  const browser = await chromium.launch({ channel: "chrome", args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"] });
  const queue = share(plan(), n, of);
  const started = Date.now();
  await Promise.all(
    Array.from({ length: WORKERS }, async () => {
      for (let u = queue.shift(); u; u = queue.shift()) {
        const t0 = Date.now();
        try {
          await (u.kind === "route" ? runRoutes : u.kind === "journey" ? runJourney : runFold)(browser, u);
        } catch (e) {
          results.push({ group: u.kind, page: u.name ?? "Setup", size: u.w ? sizeName(u) : "moving", shot: null, faults: [{ kind: "crash", warn: false, sel: "", text: "", msg: `The check itself stopped: ${e.message.slice(0, 250)}` }] });
        }
        console.log(`${u.kind} ${u.name ?? sizeName(u)} ${((Date.now() - t0) / 1000).toFixed(1)}s`);
      }
    }),
  );
  await browser.close();
  server?.kill();
  writeFileSync(join(OUT, `part-${n}.json`), JSON.stringify({ seconds: Math.round((Date.now() - started) / 1000), results, skipped }));
  console.log(`Part ${n} of ${of}: ${results.length} looks in ${Math.round((Date.now() - started) / 1000)}s`);
}

/* ------------------------------------------------------------------ all parts into one report */

const KINDS = {
  crash: "Crashed or did not open",
  loading: "Never finished loading",
  console: "Error in the console",
  bars: "Bars: the app does not fill the window",
  sideways: "Scrolls sideways",
  "player-reach": "Player: a key is out of reach without scrolling",
  crease: "On the crease",
  "cut-off": "Button, link or field cut off at the side",
  covered: "Button, link or field under something else",
  "behind-foot": "Behind the tabs or the small player at the end of the page",
  press: "Could not be pressed",
  song: "A song did not start",
  "text-cut": "Text cut off",
  "text-broken": "Text squeezed into a narrow strip",
  "fold-reload": "Folding: the page loaded again",
  "fold-sound": "Folding: the song stopped or started over",
  "fold-text": "Folding: typed text was lost",
  "fold-place": "Folding: the list lost its place",
  small: "Smaller than 40 x 40 to press",
  "text-squeezed": "Name squeezed to a few letters",
  "text-spills": "Words wider than their button",
  "crease-tab": "Tab on the crease of a half-folded phone",
};

const short = (page) => page.replace(/0{8}-0000-4000-8000-0*/g, "");

/** Pictures side by side with their names. Under 2 MB each, and small enough on screen to read. */
async function contactSheet(browser, title, shots, out, dir) {
  const [w, h] = /(\d+)x(\d+)/.exec(shots[0].size).slice(1).map(Number);
  const cell = w > h * 1.3 ? 330 : w < h * 0.7 ? 170 : 225;
  const cols = Math.floor(1880 / (cell + 10));
  const page = await browser.newPage({ viewport: { width: cols * (cell + 10) + 10, height: 800 } });
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const cells = shots.map((s) => {
    const bad = s.faults.filter((f) => !f.warn).length;
    return `<figure><figcaption${bad ? ' class="bad"' : ""}>${bad ? `${bad} ! ` : ""}${esc(s.label)}</figcaption><img src="${pathToFileURL(join(dir, s.shot)).href}" width="${cell}" height="${Math.round((cell * h) / w)}"></figure>`;
  });
  const html = join(dir, "contact.html");
  writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:5px;background:#55606b;font:600 12px/15px system-ui;color:#fff}h1{font-size:18px;margin:6px 5px 8px}div{display:grid;grid-template-columns:repeat(${cols},${cell}px);gap:10px;padding:0 5px}figure{margin:0}figcaption{height:30px;overflow:hidden;overflow-wrap:anywhere}.bad{color:#ffd23f}img{display:block}</style><h1>${esc(title)}</h1><div>${cells.join("")}</div>`);
  await page.goto(pathToFileURL(html).href);
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => undefined))));
  for (const quality of [60, 45, 30]) {
    await page.screenshot({ path: out, type: "jpeg", quality, fullPage: true });
    if (statSync(out).size < 1_900_000) break;
  }
  await page.close();
}

async function merge(dir) {
  const parts = existsSync(dir) ? readdirSync(dir).filter((f) => f.startsWith("part-")).sort() : [];
  const all = [];
  const notes = [];
  let seconds = 0;
  for (const f of parts) {
    const p = JSON.parse(readFileSync(join(dir, f), "utf8"));
    all.push(...p.results);
    notes.push(...p.skipped);
    seconds = Math.max(seconds, p.seconds);
  }
  const expected = Number(process.env.PARTS ?? parts.length);
  mkdirSync(join(OUT, "contact"), { recursive: true });
  for (const keep of ["screens", "folding"]) if (existsSync(join(dir, keep))) cpSync(join(dir, keep), join(OUT, keep), { recursive: true });

  // The same fault on the same page at several sizes is one line with its sizes behind it, and one thing
  // that goes wrong on many pages (the app's frame, a button they share) is one line with its pages.
  const shared = new Map();
  for (const r of all) for (const f of r.faults) if (f.sel) shared.set(`${f.kind}|${f.sel}`, (shared.get(`${f.kind}|${f.sel}`) ?? new Set()).add(r.page));
  const groups = new Map();
  let places = 0;
  for (const r of all)
    for (const f of r.faults) {
      const pages = shared.get(`${f.kind}|${f.sel}`);
      const many = pages?.size > 5 ? `${pages.size} pages: ${[...pages].slice(0, 5).map(short).join(", ")} and more` : null;
      // Of a row of small buttons one is enough, and of the frame its name says nothing.
      const text = f.warn || f.kind === "bars" ? "" : f.text;
      const key = [f.kind, many ?? r.page, f.sel, text, f.sel ? "" : f.msg].join("|");
      const g = groups.get(key) ?? { kind: f.kind, warn: f.warn, page: many ?? short(r.page), sel: f.sel, text: f.kind === "bars" ? "" : f.text, pages: new Set(), seen: new Map() };
      if (!g.seen.has(r.size)) g.seen.set(r.size, f.msg);
      g.pages.add(r.page);
      groups.set(key, g);
      if (!f.warn) places++;
    }
  const order = Object.keys(KINDS);
  const list = [...groups.values()].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.page.localeCompare(b.page) || b.seen.size - a.seen.size);
  const faults = list.filter((g) => !g.warn);
  const warnings = list.filter((g) => g.warn);
  const screens = new Set(all.map((r) => r.page)).size;
  const clean = all.filter((r) => !r.faults.some((f) => !f.warn)).length;
  const missing = expected - parts.length;

  const count = (gs) => order.filter((k) => gs.some((g) => g.kind === k)).map((k) => `| ${KINDS[k]} | ${gs.filter((g) => g.kind === k).length} | ${new Set(gs.filter((g) => g.kind === k).flatMap((g) => [...g.pages])).size} |`);
  const line = (g) => {
    const [size, msg] = [...g.seen][0];
    const others = [...g.seen.keys()].slice(1);
    return `- \`${g.sel || "page"}\`${g.text ? ` "${g.text}"` : ""}: ${msg} (${size})${others.length ? `. Also at ${others.join(", ")}` : ""}`;
  };
  const byKind = (gs, most) =>
    order
      .filter((k) => gs.some((g) => g.kind === k))
      .flatMap((k) => {
        const of = gs.filter((g) => g.kind === k);
        const out = ["", `### ${KINDS[k]} (${of.length})`];
        for (const p of [...new Set(of.map((g) => g.page))]) {
          const here = of.filter((g) => g.page === p);
          out.push("", `**${p}**`, ...here.slice(0, most).map(line), ...(here.length > most ? [`- and ${here.length - most} more (report.json)`] : []));
        }
        return out;
      });
  const head = [
    `# App shapes check ${process.env.GITHUB_RUN_NUMBER ? `, run ${process.env.GITHUB_RUN_NUMBER}` : ""}`.replace(" , ", ", "),
    "",
    process.env.GITHUB_SHA ? `Commit ${process.env.GITHUB_SHA.slice(0, 8)} on ${process.env.GITHUB_REF_NAME}.` : "",
    `**${faults.length} faults** (${places} counting every size) and ${warnings.length} warnings. ${clean} of ${all.length} looks were clean: ${screens} screens over ${new Set(all.map((r) => r.size)).size} shapes, ${seconds}s in the slowest part.`,
    missing > 0 ? `\n**${missing} of ${expected} parts did not finish, so this report has holes.**` : "",
    "",
    "How to read this: one line is one thing on one page (or on many pages that share it), with the first size it went wrong at and the other sizes behind it. Sizes are width x height, then the fold or the display setting. Positions are px from the window's top left. `contact/` has every screen side by side (yellow names have faults), `screens/` has the player and the tabs at full size, `folding/` has the folding test. Faults fail the check. Warnings don't.",
    "",
    "| Faults | Lines | Pages |",
    "|---|---|---|",
    ...count(faults),
    "",
    "| Warnings | Lines | Pages |",
    "|---|---|---|",
    ...count(warnings),
  ];
  const unseen = [...new Set(notes)].sort();
  const moved = all.filter((r) => r.group === "fold");
  const held = moved.filter((r) => r.fine).map((r) => `- ${r.page.replace("Folding test ", "")}: ${r.fine}`);
  const md = [...head, "", "## Faults", ...byKind(faults, 12), "", "## Warnings", ...byKind(warnings, 5), "", `## Folding test: ${held.length} of ${moved.length} held`, "", ...held, ...(unseen.length ? ["", "## Not opened", "", ...unseen.map((s) => `- ${s}`)] : []), ""].join("\n");
  writeFileSync(join(OUT, "report.md"), md);
  writeFileSync(join(OUT, "report.json"), JSON.stringify({ faults: faults.length, places, warnings: warnings.length, looks: all.length, clean, missing, list: list.map((g) => ({ ...g, pages: [...g.pages], seen: Object.fromEntries(g.seen) })) }, null, 1));
  if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, head.join("\n"));
  console.log(head.join("\n"));

  const browser = await chromium.launch({ channel: "chrome" });
  const jobs = [];
  for (const group of ["route", "journey"]) {
    const shots = all.filter((r) => r.group === group && r.shot);
    for (const size of new Set(shots.map((s) => s.size))) {
      const seen = new Set();
      const mine = shots
        .filter((s) => s.size === size && !seen.has(s.shot) && seen.add(s.shot))
        .map((s) => ({ ...s, label: short(s.page) }));
      if (group === "route") mine.sort((a, b) => (ROUTES.indexOf(a.page) + 1 || 999) - (ROUTES.indexOf(b.page) + 1 || 999));
      const [w, h] = size.split(/[x-]/).map(Number);
      const per = w > h * 1.3 ? 50 : 48;
      for (let i = 0; i < mine.length; i += per)
        jobs.push([`${group === "route" ? "Every page" : "Player, tabs and sheets"}, ${size}${mine.length > per ? `, ${i / per + 1} of ${Math.ceil(mine.length / per)}` : ""}`, mine.slice(i, i + per), join(OUT, "contact", `${group === "route" ? "pages" : "player"}-${size}${mine.length > per ? `-${i / per + 1}` : ""}.jpg`)]);
    }
  }
  for (const [title, shots, out] of jobs) await contactSheet(browser, title, shots, out, resolve(dir));
  await browser.close();
  console.log(`${jobs.length} contact sheets.`);
  // Read by the workflow after the results are saved.
  writeFileSync(join(OUT, "verdict.txt"), faults.length || missing > 0 || !all.length ? "faults" : "clean");
}

const at = process.argv.indexOf("--merge");
await (at > 0 ? merge(process.argv[at + 1]) : runPart());
