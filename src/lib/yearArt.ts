/** The year as a picture to share, 1080 x 1350, drawn like the lyric card (lyricArt.ts). */
import type { Year } from "./features/year";
import { FLYER_COLORS as C, drawMark, drawText, ellipsize, fitTitle, halftoneCorner, loadFonts, setDisplay, setMono, widthOf, type Ctx } from "./flyer";
import { MARK_H, MARK_W } from "./mark";

const ACID = "#D7FF3F";
const W = 1080;
const H = 1350;
const M = 90;

export async function renderYear(y: Year, handle: string, simple = false): Promise<Blob> {
  await loadFonts();
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d") as Ctx | null;
  if (!ctx) throw new Error("This browser cannot draw the card.");
  ctx.fillStyle = C.night;
  ctx.fillRect(0, 0, W, H);
  if (!simple) halftoneCorner(ctx);
  setMono(ctx, 32, 700, 0.08);
  ctx.fillStyle = C.paper;
  ctx.fillText(ellipsize(ctx, `@${handle}`, 520, 1), M, 124);
  const label = `ONUS ${y.year}`;
  ctx.fillText(label, W - M - ctx.measureText(label).width, 124);

  const big = y.heard ? y.heard.minutes.toLocaleString() : y.made.songs.toLocaleString();
  const fit = fitTitle(ctx, big, W - 2 * M, 330, 1, 400, 160);
  ctx.fillStyle = ACID;
  drawText(ctx, fit.lines[0] ?? big, M, 152 + fit.size * 0.86, fit.squeeze);
  // The comma of a big number hangs below the line.
  let at = 152 + fit.size * 0.86 + (big.includes(",") ? 124 : 80);
  const sq = setDisplay(ctx, 56);
  ctx.fillStyle = C.paper;
  drawText(ctx, y.heard ? "minutes of music" : y.made.songs === 1 ? "song made" : "songs made", M, at, sq);

  const list = (title: string, rows: string[], x: number, w: number, top: number) => {
    setMono(ctx, 26, 700, 0.08);
    ctx.fillStyle = C.muted;
    ctx.fillText(title.toUpperCase(), x, top);
    rows.slice(0, 5).forEach((r, i) => {
      const s = setDisplay(ctx, 44);
      ctx.fillStyle = i ? C.paper : ACID;
      let t = r;
      while (widthOf(ctx, t, s) > w && t.length > 3) t = `${t.slice(0, -2).trimEnd()}…`;
      drawText(ctx, t, x, top + 62 + i * 58, s);
    });
  };
  at += 90;
  if (y.heard) {
    list("Most heard", (y.heard.top_songs ?? []).map((s) => s.title), M, 470, at);
    list("Artists", (y.heard.top_artists ?? []).map((a) => a.name), M + 500, 400, at);
    at += 400;
  }
  const facts = [
    ...(y.heard ? [`${y.heard.songs} songs`, `${y.heard.artists} artists`, `${y.heard.days} days`] : []),
    ...(y.made.songs && y.heard ? [`${y.made.songs} made`] : []),
    ...(y.made.likes ? [`${y.made.likes} likes`] : []),
    ...(!y.heard && y.made.followers ? [`${y.made.followers} followers`] : []),
  ];
  const line = facts.join(" / ");
  for (let size = 30; size >= 20; size -= 2) {
    setMono(ctx, size, 600, 0);
    if (ctx.measureText(line).width <= W - 2 * M) break;
  }
  ctx.fillStyle = C.paper;
  ctx.fillText(ellipsize(ctx, line, W - 2 * M, 1), M, Math.min(at, 1120));
  ctx.fillStyle = C.rule;
  ctx.fillRect(M, 1190, W - 2 * M, 3);
  drawMark(ctx, M, 1220, 48, C.paper);
  setMono(ctx, 30, 700, 0.08);
  ctx.fillStyle = C.paper;
  ctx.fillText("ONUS", M + (48 * MARK_W) / MARK_H + 16, 1255);
  setMono(ctx, 26, 500, 0);
  ctx.fillStyle = C.muted;
  ctx.fillText("onus.social", W - M - ctx.measureText("onus.social").width, 1254);
  return new Promise((ok, bad) => canvas.toBlob((b) => (b ? ok(b) : bad(new Error("The card came out empty."))), "image/png"));
}
