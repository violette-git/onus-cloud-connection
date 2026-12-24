// friendlyError never shows raw database text. Run: npm run test:errors
import assert from "node:assert/strict";
import { test } from "node:test";
import { friendlyError, looksTechnical, setHiddenErrorReporter } from "./errors.ts";

test("not-null database error becomes a plain sentence and is reported", () => {
  const seen = [];
  setHiddenErrorReporter((e) => seen.push(e));
  const err = { code: "23502", message: 'null value in column "bio" of relation "profiles" violates not-null constraint' };
  const out = friendlyError(err);
  assert.ok(!/column|relation|constraint|null value/i.test(out), out);
  assert.equal(seen.length, 1);
  setHiddenErrorReporter(null);
});

test("unknown technical messages fall back", () => {
  for (const message of [
    'column "foo" does not exist',
    "Could not find the function public.x(p) in the schema cache",
    "JWT expired",
    "invalid input syntax for type uuid: \"abc\"",
    "Cannot read properties of undefined (reading 'id')",
    "PGRST301",
  ]) {
    assert.equal(friendlyError({ message }, "Fallback."), "Fallback.", message);
  }
});

test("our own plain server messages still show", () => {
  assert.equal(friendlyError({ code: "P0001", message: "You can add 20 song files a day. Try again tomorrow" }), "You can add 20 song files a day. Try again tomorrow.");
  assert.equal(friendlyError({ message: "Sign in first" }), "Sign in first.");
  assert.equal(looksTechnical("This song is already on the radio"), false);
});

test("auth messages stay friendly", () => {
  assert.match(friendlyError({ message: "Invalid login credentials" }), /do not match/);
  assert.match(friendlyError({ message: "email rate limit exceeded" }), /wait a minute/);
  assert.match(friendlyError({ message: "Email address not authorized" }), /could not send the email/);
});
