// node --experimental-strip-types --no-warnings --test src/lib/features/accountLogic.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { handleMatches } from "./accountLogic.ts";

test("handle confirmation ignores @, spaces and case", () => {
  assert.equal(handleMatches("demo_creator", "demo_creator"), true);
  assert.equal(handleMatches("  @Demo_Creator ", "demo_creator"), true);
  assert.equal(handleMatches("demo_creato", "demo_creator"), false);
  assert.equal(handleMatches("", "demo_creator"), false);
  assert.equal(handleMatches("@", "demo_creator"), false);
  assert.equal(handleMatches("@@demo_creator", "demo_creator"), false);
});
