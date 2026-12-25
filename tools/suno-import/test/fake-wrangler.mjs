// Stands in for wrangler in the end-to-end test: "r2 object put <bucket>/<key> --file <f> ..." copies the
// file into $FAKE_R2_DIR/<bucket>/<key> and writes the call to calls.jsonl.
import { appendFileSync, copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
const a = process.argv.slice(2);
if (a[0] === "--version") {
  console.log("fake 4.0.0");
  process.exit(0);
}
const out = process.env.FAKE_R2_DIR;
if (a[0] !== "r2" || a[1] !== "object" || a[2] !== "put" || !out) process.exit(2);
const target = a[3];
// a dropped connection: FAKE_R2_FAIL=all fails every upload, FAKE_R2_FAIL=first fails the first try of each file
if (process.env.FAKE_R2_FAIL) {
  const mark = join(out, `failed-${target.replace(/\W/g, "_")}`);
  if (process.env.FAKE_R2_FAIL === "all" || !existsSync(mark)) {
    mkdirSync(out, { recursive: true });
    writeFileSync(mark, "");
    console.error("fetch failed");
    process.exit(1);
  }
}
const opt = (n) => (a.indexOf(n) >= 0 ? a[a.indexOf(n) + 1] : null);
const file = resolve(process.cwd(), opt("--file"));
const dest = join(out, target);
mkdirSync(dirname(dest), { recursive: true });
copyFileSync(file, dest);
appendFileSync(join(out, "calls.jsonl"), JSON.stringify({ target, remote: a.includes("--remote"), type: opt("--content-type"), cache: opt("--cache-control") }) + "\n");
