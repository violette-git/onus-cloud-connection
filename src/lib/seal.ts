/**
 * The wax seal for sealed songs: a flare disc made from the ONUS mark, cut along the mark's own
 * S-curve into two halves (classes seal-a and seal-b) so CSS can slide them apart when it opens.
 * The mark sits at 62% inside the disc and the cut follows it. Static content, no user text.
 */
import { MARK_A, MARK_B, MARK_SPLIT } from "./mark";

const FLARE = "#FF5AA8";
const NIGHT = "#0E0D0B";
const CX = 310;
const CY = 333.5;
const R = 300;
const INNER = `translate(${CX} ${CY}) scale(.62) translate(-${CX} -${CY})`;
// The S-curve, run on along its own tangent past the disc at both ends, then closed off to the left (A) or right (B).
const CUT = MARK_SPLIT.replace("M415 -60", "M760 -700L760 -240L415 -60") + "L-140 907L-140 1400";
const REGION_A = `${CUT}L-1500 1400L-1500 -700Z`;
const REGION_B = `${CUT}L2100 1400L2100 -700Z`;

function half(which: "a" | "b", mark: string, id: string): string {
  return (
    `<g class="seal-half seal-${which}"><g clip-path="url(#${id}d)"><g clip-path="url(#${id}${which})">` +
    `<circle cx="${CX}" cy="${CY}" r="${R}" fill="${FLARE}"/>` +
    `<circle cx="${CX}" cy="${CY}" r="${R - 10}" fill="none" stroke="${NIGHT}" stroke-opacity=".28" stroke-width="5"/>` +
    `<circle cx="${CX}" cy="${CY}" r="${R - 34}" fill="none" stroke="${NIGHT}" stroke-opacity=".18" stroke-width="3" stroke-dasharray="2 10"/>` +
    `<path d="${mark}" transform="${INNER}" fill="${NIGHT}" fill-opacity=".24"/>` +
    `</g></g></g>`
  );
}

/** The seal as an SVG string. id keeps clip ids unique when two seals share a page. */
export function sealSvg(id = "seal", size?: number): string {
  const dims = size ? ` width="${size}" height="${size}"` : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${CX - 320} ${CY - 320} 640 640"${dims} overflow="visible" focusable="false">` +
    `<defs><clipPath id="${id}d"><circle cx="${CX}" cy="${CY}" r="${R}"/></clipPath>` +
    `<clipPath id="${id}a"><path transform="${INNER}" d="${REGION_A}"/></clipPath>` +
    `<clipPath id="${id}b"><path transform="${INNER}" d="${REGION_B}"/></clipPath></defs>` +
    half("a", MARK_A, id) +
    half("b", MARK_B, id) +
    `<path class="seal-crack" d="${CUT}" transform="${INNER}" fill="none" stroke="${NIGHT}" stroke-opacity=".3" stroke-width="5" clip-path="url(#${id}d)"/>` +
    `</svg>`
  );
}
