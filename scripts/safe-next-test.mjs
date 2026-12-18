// Checks the sign-in "next" guard (src/lib/safeNext.ts): only paths on this site pass,
// everything that could send a visitor to another website falls back to "/".
//
//   npm run test:safe-next
import { safeNext } from "../src/lib/safeNext.ts";

const cases = [
  // [input, expected]
  ["/songs/x", "/songs/x"],
  ["/radio?x=1", "/radio?x=1"],
  ["/", "/"],
  ["/songs/a%2Fb", "/songs/a%2Fb"],
  ["/explore?q=late%20night#top", "/explore?q=late%20night#top"],
  ["/explore?q=a%5Cb&next=%2F%2Fx", "/explore?q=a%5Cb&next=%2F%2Fx"],
  ["/songs/late%20night", "/songs/late%20night"],
  ["/%20/evil.com", "/"],
  ["/songs/%0A", "/"],
  ["//", "/"],
  ["// x", "/"],
  ["//evil.com", "/"],
  ["/\\evil.com", "/"],
  ["/%5Cevil.com", "/"],
  ["/%5cevil.com", "/"],
  ["/%09/evil.com", "/"],
  ["/%2F/evil.com", "/"],
  ["/%2f/evil.com", "/"],
  ["/%252F/evil.com", "/"],
  ["/\t/evil.com", "/"],
  ["\t/evil.com", "/"],
  [" /evil.com", "/"],
  ["/\n/evil.com", "/"],
  ["/songs/x\\y", "/"],
  ["/%E0%A4%A", "/"],
  ["https://evil.com", "/"],
  ["http:/evil.com", "/"],
  ["javascript:alert(1)", "/"],
  ["/javascript:alert(1)", "/javascript:alert(1)"],
  ["evil.com", "/"],
  ["", "/"],
  [null, "/"],
  [undefined, "/"],
  [42, "/"],
];

let failed = 0;
for (const [input, expected] of cases) {
  const got = safeNext(input);
  const ok = got === expected;
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${JSON.stringify(input)} -> ${JSON.stringify(got)}${ok ? "" : ` (expected ${JSON.stringify(expected)})`}`);
}
console.log(`${cases.length - failed}/${cases.length} passed`);
if (failed) process.exit(1);
