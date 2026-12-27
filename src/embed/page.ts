/**
 * The page inside the frame: a small ONUS player with its style in the page. The worker paints the names, client.ts
 * does the rest. Everything typed by people goes through escapeHtml(). No style attributes: the page's
 * content-security-policy allows this one style block and this one script, by hash.
 */
import { plateSvg } from "../lib/plate";
import { MARK_A, MARK_B, MARK_H, MARK_W } from "../lib/mark";
import { aiTag, madeTag } from "../lib/models";
import { EMBED_ORIGIN, escapeHtml as e, frameTitle, pagePath, type EmbedSong, type EmbedTarget, type EmbedTheme } from "../lib/features/new/embed";

const FONTS = "/embed-assets";

export const CSS = `
@font-face{font-family:Archivo;src:url(${FONTS}/archivo.woff2) format("woff2");font-weight:100 900;font-stretch:62% 125%;font-display:swap}
@font-face{font-family:"JetBrains Mono";src:url(${FONTS}/jetbrains-mono.woff2) format("woff2");font-weight:100 800;font-display:swap}
:root{color-scheme:dark;--bg:#0e0d0b;--fg:#f3eee2;--muted:#b3ab99;--edge:#3b382e;--hot:#ff7dba;--track:#7d7563;--done:#ff5aa8;--thumb:#f3eee2;--go:#d7ff3f;--gofg:#0e0d0b;--focus:#d7ff3f;--plate:44px;--key:44px;--dots:0px}
[data-theme=paper]{color-scheme:light;--bg:#f3eee2;--fg:#0e0d0b;--muted:#4e4a3e;--edge:#b3ab99;--hot:#0e0d0b;--done:#0e0d0b;--thumb:#0e0d0b;--go:#0e0d0b;--gofg:#d7ff3f;--focus:#0e0d0b}
*{box-sizing:border-box;margin:0}
html,body{height:100%;overflow:hidden}
body{background:var(--bg);color:var(--fg);font:400 13px/1.25 Archivo,ui-sans-serif,system-ui,sans-serif;-webkit-font-smoothing:antialiased;-webkit-text-size-adjust:100%}
a{color:inherit;text-decoration:none}
a:hover{text-decoration:underline}
[hidden]{display:none!important}
:focus-visible{outline:2px solid var(--focus);outline-offset:2px;border-radius:3px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.p{height:100%;border:1px solid var(--edge);display:grid;column-gap:10px;padding:6px 9px 0;align-items:center;grid-template:"plate words mark key" minmax(0,1fr) "line line line line" 24px/auto minmax(0,1fr) auto auto}
.plate{grid-area:plate;width:var(--plate);height:var(--plate);overflow:hidden;border-radius:12px 3px 12px 3px}
.plate svg{display:block;width:100%;height:100%}
.words{grid-area:words;min-width:0}
.words p{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kick{font:600 10px/12px "JetBrains Mono",ui-monospace,Menlo,monospace;letter-spacing:.06em;text-transform:uppercase;color:var(--hot)}
.words .title{font-size:15px;line-height:18px;font-weight:800;font-stretch:87%;display:flex;align-items:center;gap:6px}
.title a{min-width:0;overflow:hidden;text-overflow:ellipsis}
.e{flex:none;font:700 10px/14px "JetBrains Mono",ui-monospace,Menlo,monospace;padding:0 4px;border:1px solid var(--track);border-radius:2px}
.by,.note,.time{font:400 11px/14px "JetBrains Mono",ui-monospace,Menlo,monospace;color:var(--muted)}
.note{color:var(--fg)}
.note a{text-decoration:underline;text-underline-offset:2px}
.note:empty{display:none}
.words .title+.note{white-space:normal}
.note:not(:empty)~.tags{display:none}
.tags{display:none;gap:4px;margin-top:6px}
.tag{font:600 11px/17px "JetBrains Mono",ui-monospace,Menlo,monospace;padding:0 5px;border-radius:2px;border:1px solid var(--track);background:#0e0d0b;color:#f3eee2}
.tag[data-ai]{border-color:#0e0d0b;background:#d7ff3f;color:#0e0d0b}
.tag[data-ai=ai_core],.tag[data-ai=ai_production]{background:#7cc8ff}
.tag[data-ai=no_ai]{background:#f3eee2}
.mark{grid-area:mark;align-self:start;display:grid;place-items:center;width:28px;height:28px;margin:-2px -4px 0 0}
.mark svg{width:18px;height:20px;fill:currentColor}
.key{grid-area:key;width:var(--key);height:var(--key);display:grid;place-items:center;border:0;border-radius:4px;padding:0;background:var(--go);color:var(--gofg);cursor:pointer;box-shadow:3px 3px 0 #ff5aa8}
.key svg{width:20px;height:20px;fill:currentColor}
.key .on,.key[data-on] .off{display:none}
.key[data-on] .on{display:block}
.line{grid-area:line;min-width:0;display:grid;grid-template:"dots dots" auto "bar time" 24px/minmax(0,1fr) auto;column-gap:10px;align-items:center}
.dots{grid-area:dots;display:block;width:100%;height:var(--dots)}
.bar{grid-area:bar;display:block;width:100%;height:24px;margin:0;padding:0;background:linear-gradient(90deg,var(--done) var(--at,0%),var(--track) 0) center/100% 5px no-repeat}
input.bar{-webkit-appearance:none;appearance:none;cursor:pointer;touch-action:pan-y}
input.bar::-webkit-slider-thumb{-webkit-appearance:none;width:8px;height:18px;border-radius:2px;background:var(--thumb);border:0}
input.bar::-moz-range-thumb{width:8px;height:18px;border-radius:2px;background:var(--thumb);border:0}
input.bar::-moz-range-track{background:none}
.time{grid-area:time;font-variant-numeric:tabular-nums;white-space:nowrap}
.go{grid-area:key;display:none;align-items:center;justify-content:center;min-height:44px;padding:0 12px;border-radius:4px;background:var(--go);color:var(--gofg);font-weight:650;font-stretch:87%;font-size:13px;letter-spacing:.04em;text-transform:uppercase;white-space:nowrap;box-shadow:3px 3px 0 #ff5aa8}
.go:hover{text-decoration:none}
[data-out] .go{display:inline-flex}
[data-out] .key,[data-out] .line{display:none}
[data-out] .p{padding-bottom:6px;grid-template:"plate words mark key" minmax(0,1fr)/auto minmax(0,1fr) auto auto}
@media (max-height:119px){.words:has(.note:not(:empty)) .by{display:none}}
@media (max-width:319px) and (max-height:119px){.plate{display:none}[data-out] .mark{display:none}.p{column-gap:8px}}
@media (min-height:120px){
:root{--plate:56px;--key:48px;--dots:26px}
.p,[data-out] .p{padding:11px;column-gap:12px;row-gap:4px;grid-template:"plate words words mark" minmax(0,1fr) "key line line line" auto/auto minmax(0,1fr) auto auto}
.words{align-self:start}
.words .title{font-size:18px;line-height:22px}
.by,.note{font-size:12px;line-height:17px}
.kick{font-size:11px;line-height:15px}
.tags{display:flex}
.plate{align-self:start}
.key{align-self:end;margin:0 0 3px 4px}
.line{align-self:end}
.go,[data-out] .go{grid-column:1/-1;justify-self:start;margin-bottom:3px}
.mark{width:32px;height:32px}
}
@media (min-height:120px) and (min-width:380px){
:root{--plate:min(34vw,calc(100vh - 24px))}
.p,[data-out] .p{column-gap:14px;grid-template:"plate words words mark" minmax(0,1fr) "plate key line line" auto/auto auto minmax(0,1fr) auto}
.key{margin-left:0}
.go,[data-out] .go{grid-column:2/-1}
}
@media (min-height:120px) and (max-height:149px){.tags{display:none}.words{max-height:100%;overflow:hidden}}
@media (min-height:320px){
:root{--plate:min(38vw,150px);--key:56px;--dots:60px}
.p,[data-out] .p{padding:15px;row-gap:12px;grid-template:"plate words words mark" minmax(0,1fr) "key line line line" auto/auto minmax(0,1fr) auto auto}
.plate{border-radius:22px 4px 22px 4px}
.words .title{display:block;font-size:24px;line-height:26px}
.words .title,.title a{white-space:normal;overflow-wrap:anywhere}
.title a{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3}
.e{display:inline-block;margin-top:4px}
.note{white-space:normal!important}
.by{margin-top:6px}
.kick{margin-bottom:6px}
.tags{margin-top:10px;flex-wrap:wrap}
.key svg{width:26px;height:26px}
.key{margin-left:0}
}
@media (min-height:320px) and (min-width:480px){
:root{--plate:min(50vw,calc(100vh - 32px))}
.p,[data-out] .p{column-gap:18px;grid-template:"plate words words mark" minmax(0,1fr) "plate key line line" auto/auto auto minmax(0,1fr) auto}
.words .title{font-size:28px;line-height:30px}
}
@media (forced-colors:active){.key,.go,.bar{border:1px solid ButtonText}}
`;

const MARK = `<svg viewBox="0 0 ${MARK_W} ${MARK_H}" aria-hidden="true"><path d="${MARK_A}${MARK_B}"/></svg>`;
const KEY = `<svg class="off" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5v17L20 12z"/></svg><svg class="on" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h5v16H5zM14 4h5v16h-5z"/></svg>`;
const out = `target="_blank" rel="noopener"`;

interface Parts {
  target: EmbedTarget | null;
  theme: EmbedTheme;
  /** Browser tab name; nobody sees it in a frame, screen readers may say it. */
  name: string;
  words: string;
  plate: string;
  go: string;
  /** No sound here: a link to ONUS stands in for the player. */
  linkOnly: boolean;
  line: string;
  keyLabel: string;
  script: string;
}

function page(p: Parts): string {
  const href = `${EMBED_ORIGIN}${p.target ? pagePath(p.target) : ""}`;
  const about = p.target ? ` data-kind="${p.target.kind}" data-id="${p.target.kind === "song" ? p.target.id : p.target.channel}"` : "";
  return `<!doctype html>
<html lang="en" data-theme="${p.theme}"${about}${p.linkOnly ? " data-out" : ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(p.name)}</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="${e(href)}">
<style>${CSS}</style>
</head>
<body>
<main class="p" aria-label="ONUS player">
<a class="plate" id="plate" href="${e(href)}" ${out} aria-hidden="true" tabindex="-1">${p.plate}</a>
<div class="words">${p.words}</div>
<a class="mark" href="${EMBED_ORIGIN}" ${out} aria-label="ONUS, opens onus.social">${MARK}</a>
<button class="key" id="key" type="button" aria-label="${e(p.keyLabel)}">${KEY}</button>
<div class="line">${p.line}</div>
<a class="go" id="go" href="${e(href)}" ${out}>${e(p.go)}</a>
</main>
<p class="sr" id="say" role="status"></p>
${p.script ? `<script>${p.script}</script>` : ""}
</body>
</html>
`;
}

const by = (handle: string | null) => (handle ? `<a href="${EMBED_ORIGIN}/u/${e(encodeURIComponent(handle))}" ${out}>@${e(handle)}</a>` : "");
const minutes = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

export function songPage(s: EmbedSong, theme: EmbedTheme, script: string): string {
  const target: EmbedTarget = { kind: "song", id: s.id };
  const made = madeTag(s.made_with, s.model_version);
  const ai = aiTag(s.ai_level);
  const tags =
    (made ? `<span class="tag"><span class="sr">Made with </span>${e(made.text)}</span>` : "") +
    (ai ? `<span class="tag" data-ai="${e(s.ai_level ?? "")}"><span class="sr">The artist's AI label: </span>${e(ai.short)}</span>` : "");
  const seconds = Math.max(1, Math.round(s.duration_ms / 1000));
  return page({
    target,
    theme,
    script,
    name: frameTitle(target, s.title, s.artist),
    plate: plateSvg({ seed: s.id, title: s.title }),
    words:
      `<p class="title"><a id="title" href="${EMBED_ORIGIN}${pagePath(target)}" ${out}>${e(s.title)}</a>${s.explicit ? `<span class="e"><span aria-hidden="true">E</span><span class="sr">Explicit</span></span>` : ""}</p>` +
      `<p class="by" id="by">${by(s.handle)}</p><p class="note" id="note" role="status"></p>${tags ? `<p class="tags">${tags}</p>` : ""}`,
    go: "Play it on ONUS",
    linkOnly: !s.plays,
    keyLabel: `Play ${s.title}`,
    line: `<canvas class="dots" id="dots" aria-hidden="true"></canvas><input class="bar" id="bar" type="range" min="0" max="${seconds}" value="0" step="1" aria-label="Place in the song"><span class="time" id="time" aria-hidden="true">0:00 / ${minutes(s.duration_ms)}</span>`,
  });
}

export function stationPage(channel: string, name: string, theme: EmbedTheme, script: string): string {
  const target: EmbedTarget = { kind: "radio", channel };
  return page({
    target,
    theme,
    script,
    name: frameTitle(target, name),
    plate: plateSvg({ seed: channel, title: name }),
    words:
      `<p class="kick" id="kick">${e(name)}</p>` +
      `<p class="title"><a id="title" href="${EMBED_ORIGIN}${pagePath(target)}" ${out}>Live radio</a><span class="e" id="e" hidden><span aria-hidden="true">E</span><span class="sr">Explicit</span></span></p>` +
      `<p class="by" id="by"></p><p class="note" id="note"></p>`,
    go: "Listen live",
    linkOnly: false,
    keyLabel: `Tune in to ${name}`,
    line: `<canvas class="dots" id="dots" aria-hidden="true"></canvas><span class="bar" id="bar" aria-hidden="true"></span><span class="time" id="time" aria-hidden="true"></span>`,
  });
}

/** Nothing to play: a song that is gone, an address that never was one, or a database that did not answer. */
export function plainPage(words: string, theme: EmbedTheme): string {
  return page({
    target: null,
    theme,
    script: "",
    name: "ONUS",
    plate: plateSvg({ seed: "onus" }),
    words: `<p class="title"><span>ONUS</span></p><p class="note">${e(words)}</p>`,
    go: "Open ONUS",
    linkOnly: true,
    keyLabel: "Play",
    line: "",
  });
}
