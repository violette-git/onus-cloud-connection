// Which onus.social links open in the phone app: every page of the site is either in the app's list
// (android/app/src/main/AndroidManifest.xml) or named here as one that stays in the browser.
//   node --experimental-strip-types --no-warnings --test scripts/app-links-test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { linkMove } from "../src/lib/appLinks.ts";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const kotlin = read("android/app/src/main/java/com/spottventures/onus/links/OnusLink.kt");
const browser = new Set([...kotlin.match(/val BROWSER = setOf\(([\s\S]*?)\)/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]));
const filter = read("android/app/src/main/AndroidManifest.xml").match(/<intent-filter android:autoVerify="true"[\s\S]*?<\/intent-filter>/)[0];
const exact = new Set([...filter.matchAll(/android:path="([^"]*)"/g)].map((m) => m[1]));
const under = new Set([...filter.matchAll(/android:pathPrefix="([^"]*)"/g)].map((m) => m[1]));

/** The app's own screens, which the website doesn't have, so nobody shares a link to them. */
const APP_ONLY = new Set(["player", "search", "library", "liked", "played", "my-songs", "community", "you"]);

test("every page of the site is decided", () => {
  const src = read("src/App.tsx");
  const paths = [...src.matchAll(/<Route\s+path="([^"]+)"/g)].map((m) => m[1]).filter((p) => p !== "*");
  assert.ok(paths.length > 90, `only ${paths.length} routes read`);
  const admin = src.slice(src.indexOf('path="admin"'), src.indexOf('<Route path="*" element={<AdminNotFound'));
  const inAdmin = new Set([...admin.matchAll(/<Route\s+path="([^"]+)"/g)].map((m) => m[1]));
  const missing = paths.filter((p) => {
    const [first, ...rest] = p.split("/");
    if (browser.has(first) || APP_ONLY.has(first)) return false;
    if (p === "radio/station") return false;
    const listed = rest.length ? under.has(`/${first}/`) : exact.has(`/${first}`);
    return !listed && !(inAdmin.has(p) && paths.filter((x) => x === p).length === 1);
  });
  assert.deepEqual(missing, [], "add these to AndroidManifest.xml, or to BROWSER in OnusLink.kt");
});

test("the phone's list and the app's own are the same", () => {
  const pages = [...kotlin.match(/val PAGES = setOf\(([\s\S]*?)\n    \)/)[1].matchAll(/"([^"]+)"/g)].map((m) => `/${m[1]}/`);
  assert.deepEqual(new Set(pages), under);
});

test("nothing that signs people in is handed to the app", () => {
  for (const p of ["auth", "reset", "settings", "api", "developers", "embed", "admin"]) {
    assert.ok(browser.has(p), p);
    assert.ok(!exact.has(`/${p}`) && !under.has(`/${p}/`), p);
  }
  assert.ok(!filter.includes("app.onus.social"), "signing in from the app ends on app.onus.social, in the browser");
  assert.ok(!under.has("/radio/") && !under.has("/"), "sound files and the rest");
});

test("the open page moves only to a page of ONUS", () => {
  assert.deepEqual(linkMove("/songs/9?via=share", "/"), { path: "/songs/9?via=share", replace: false });
  assert.deepEqual(linkMove("/radio", "/radio"), { path: "/radio", replace: true });
  assert.equal(linkMove("/songs/9?via=share", "/songs/9").replace, true);
  assert.equal(linkMove("/songs/9?via=share&tab=2#c", "/songs/9?tab=2#c").replace, true);
  assert.equal(linkMove("/songs/9?tab=2&via=share", "/songs/9?tab=3").replace, false);
  for (const bad of [undefined, null, 4, "", "songs/9", "//evil.example", "/\\evil.example", "https://evil.example"]) assert.equal(linkMove(bad, "/"), null, String(bad));
});
