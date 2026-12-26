import test from "node:test";
import assert from "node:assert/strict";
import { isAppAddress, shareOrigin } from "./siteAddress.ts";

test("only the app's own addresses count as the app", () => {
  for (const h of ["app.onus.social", "android-preview.onus-2rv.pages.dev", "app.onus-2rv.pages.dev"]) assert.equal(isAppAddress(h), true, h);
  for (const h of ["onus.social", "www.onus.social", "localhost", "evil-onus-2rv.pages.dev", "app.onus.social.evil.com", "xapp.onus.social"]) assert.equal(isAppAddress(h), false, h);
});

test("a link copied in the app opens the website", () => {
  assert.equal(shareOrigin({ hostname: "app.onus.social", origin: "https://app.onus.social" }), "https://onus.social");
  assert.equal(shareOrigin({ hostname: "android-preview.onus-2rv.pages.dev", origin: "https://android-preview.onus-2rv.pages.dev" }), "https://onus.social");
  assert.equal(shareOrigin({ hostname: "www.onus.social", origin: "https://www.onus.social" }), "https://www.onus.social");
  assert.equal(shareOrigin({ hostname: "localhost", origin: "http://localhost:5173" }), "http://localhost:5173");
});
