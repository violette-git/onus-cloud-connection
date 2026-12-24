import test from "node:test";
import assert from "node:assert/strict";
import * as c from "./socialAuthCore.ts";

test("only services that are switched on show, in a fixed order", () => {
  assert.deepEqual(c.enabledProviders({ external: { email: true, discord: true, google: true, github: false, twitter: true } }), ["google", "discord"]);
  for (const bad of [null, undefined, {}, { external: null }, { external: { google: "true" } }]) assert.deepEqual(c.enabledProviders(bad), []);
});

test("the app is told apart by its user agent", () => {
  assert.equal(c.isOnusApp("Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Chrome/143 Mobile Safari/537.36 ONUS-Android"), true);
  assert.equal(c.isOnusApp("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/143 Mobile Safari/537.36"), false);
  assert.equal(c.isOnusApp("Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 ONUS-iOS"), true);
  assert.equal(c.isOnusApp("Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.1 Mobile/15E148 Safari/604.1"), false);
});

test("the way back to the app names the app and passes on only the sign-in answer", () => {
  assert.equal(c.appReturnIntent("?code=abc-1&evil=1&next=//x"), "intent://open/auth/callback?code=abc-1#Intent;scheme=onus;package=com.spottventures.onus;end");
  assert.equal(c.appReturnIntent(""), "intent://open/auth/callback#Intent;scheme=onus;package=com.spottventures.onus;end");
  const tricky = c.appReturnIntent("?code=" + encodeURIComponent("a#Intent;package=evil;end"));
  assert.equal(tricky.split("#").length, 2);
  assert.ok(tricky.endsWith("#Intent;scheme=onus;package=com.spottventures.onus;end"));
});

test("iPhones and iPads are known, a Mac is not one", () => {
  assert.equal(c.isAppleTouch("Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)", 5), true);
  assert.equal(c.isAppleTouch("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5), true);
  assert.equal(c.isAppleTouch("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0), false);
  assert.equal(c.isAppleTouch("Mozilla/5.0 (Linux; Android 14) Mobile", 5), false);
});

test("on an iPhone the way back is an onus:// address with only the sign-in answer", () => {
  assert.equal(c.appReturnLink("?code=abc-1&evil=1&next=//x"), "onus://open/auth/callback?code=abc-1");
  assert.equal(c.appReturnLink(""), "onus://open/auth/callback");
});

test("the iPhone app finishes on its own callback page, whatever address comes back", () => {
  assert.equal(c.callbackPageFor("onus://open/auth/callback?code=abc-1&sb_flow_id=f&evil=1"), "/auth/callback?code=abc-1&sb_flow_id=f");
  assert.equal(c.callbackPageFor("onus://open/auth/callback?error=access_denied#x"), "/auth/callback?error=access_denied");
  for (const odd of ["onus://open/auth/callback", "onus://open/auth/callbackx?code=1", "https://evil.example/auth/callback?code=1", ""])
    assert.equal(c.callbackPageFor(odd), "/auth/callback?error=server_error");
});

test("the answer is read from the query or the # part, and an error wins over a code", () => {
  assert.deepEqual(c.readCallback("?code=x&sb_flow_id=f"), { code: "x", flowId: "f", error: null });
  assert.deepEqual(c.readCallback("?error=access_denied&code=x"), { code: null, flowId: null, error: { code: "access_denied", text: "" } });
  assert.equal(c.readCallback("", "#error=server_error&error_code=unexpected_failure&error_description=No").error.code, "unexpected_failure");
  assert.deepEqual(c.readCallback(""), { code: null, flowId: null, error: null });
});

test("problems read as plain sentences", () => {
  const t = (code, text = "", linking = false) => c.socialErrorText({ code, text }, "google", linking);
  assert.match(t("access_denied", "The user denied"), /You left Google/);
  assert.match(t("access_denied", "", true), /wasn't connected/);
  assert.match(t("identity_already_exists"), /different ONUS account/);
  assert.match(t("unexpected_failure", "Error getting user email from external provider"), /confirmed email/);
  assert.match(t("signup_disabled"), /paused/);
  assert.match(t("access_denied", "Signups not allowed for this instance"), /paused/);
  assert.match(t("flow_state_not_found"), /too long/);
  for (const code of ["x", "user_banned", "bad_oauth_state", "access_denied"]) assert.doesNotMatch(t(code), /[\u2013\u2014_]/);
});

test("the starter handle matches what the database makes", () => {
  const id = "1a2b3c4d-0000-4000-8000-000000000001";
  assert.equal(c.hasStarterHandle(id, "user_1a2b3c4d"), true);
  assert.equal(c.hasStarterHandle(id, "funkfuture"), false);
  assert.equal(c.hasStarterHandle(id, null), false);
});

test("only an account made in the last hour can be undone", () => {
  const now = Date.parse("2026-12-24T05:00:00Z");
  assert.equal(c.isFreshAccount("2026-12-24T04:59:00Z", now), true);
  assert.equal(c.isFreshAccount("2026-12-24T03:59:00Z", now), false);
  assert.equal(c.isFreshAccount("2026-12-25T03:59:00Z", now), false);
  assert.equal(c.isFreshAccount(undefined, now), false);
});

test("the last way to sign in can't be removed", () => {
  const g = { provider: "google", identity_id: "1" };
  assert.equal(c.canDisconnect([g], "google"), false);
  assert.equal(c.canDisconnect([g, { provider: "email", identity_id: "2" }], "google"), true);
  assert.equal(c.canDisconnect([{ provider: "email", identity_id: "2" }, { provider: "github", identity_id: "3" }], "google"), false);
});
