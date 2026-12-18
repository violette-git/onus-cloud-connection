// Where to send someone after sign-in. Only a path on this site is allowed, so a link like
// /auth?next=/\other-site can never bounce a visitor to another website (open redirect).
//
// Accepted: a string that starts with exactly one "/" followed by anything but "/" or "\",
// with no backslash anywhere and no control or space characters. The path part (before any
// "?" or "#") must also pass after percent-decoding, so /%5Cother-site or /%2F/other-site fail.
// The query part may hold encoded spaces (/explore?q=late%20night stays allowed).
// Anything else gives the fallback ("/").

const TEST_ORIGIN = "https://onus.example";
const MAX_DECODE_ROUNDS = 3;

// Control characters, space, DEL, C1 controls and the Unicode spaces browsers may strip.
const BAD_CHARS = /[\u0000-\u0020\u007f-\u00a0\u1680\u2000-\u200b\u2028\u2029\u202f\u205f\u3000\ufeff]/;
// In a decoded path a plain space is allowed after the first two characters, other controls are not.
const BAD_DECODED_CHARS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

function startsAsSitePath(value: string): boolean {
  if (!value.startsWith("/")) return false;
  const second = value.charAt(1);
  return second !== "/" && second !== "\\" && !BAD_CHARS.test(second);
}

function passesRawRules(value: string): boolean {
  return startsAsSitePath(value) && !value.includes("\\") && !BAD_CHARS.test(value);
}

function passesDecodedPathRules(path: string): boolean {
  return startsAsSitePath(path) && !path.includes("\\") && !BAD_DECODED_CHARS.test(path);
}

export function isSafeNext(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0) return false;
  if (!passesRawRules(value)) return false;

  // Percent-decode the path part until it stops changing; every form must still pass.
  const cut = value.search(/[?#]/);
  let path = cut === -1 ? value : value.slice(0, cut);
  for (let round = 0; ; round++) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(path);
    } catch {
      return false;
    }
    if (decoded === path) break;
    if (round >= MAX_DECODE_ROUNDS) return false;
    if (!passesDecodedPathRules(decoded)) return false;
    path = decoded;
  }

  // Last check: the browser must resolve it to this same site.
  try {
    return new URL(value, TEST_ORIGIN).origin === TEST_ORIGIN;
  } catch {
    return false;
  }
}

export function safeNext(value: unknown, fallback = "/"): string {
  return isSafeNext(value) ? value : fallback;
}
