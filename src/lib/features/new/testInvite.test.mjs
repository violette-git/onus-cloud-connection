import assert from "node:assert/strict";
import test from "node:test";
import { cleanEmail, emailLine, googleLink, mayPop } from "./testInvite.ts";

const invite = (state, laters = 0) => ({ state, laters, email: null, way: "list", link: null, group_page: null });

test("the pop-up asks twice at most, and shows a link that is ready", () => {
  assert.equal(mayPop(null), false);
  assert.equal(mayPop(invite("asked")), true);
  assert.equal(mayPop(invite("asked", 1)), true);
  assert.equal(mayPop(invite("asked", 2)), false);
  assert.equal(mayPop(invite("sent", 2)), true);
  for (const s of ["waiting", "no", "iphone", "app", "off"]) assert.equal(mayPop(invite(s)), false, s);
});

test("one plain email, never two", () => {
  assert.equal(cleanEmail("  Ann.Lee+onus@Gmail.com "), "ann.lee+onus@gmail.com");
  for (const bad of ["", "ann", "ann@gmail", "a@gmail.com,b@gmail.com", "a b@gmail.com", '"a"@gmail.com', "a@gmail.com;"]) assert.equal(cleanEmail(bad), null, bad);
});

test("links go to Google and nowhere else", () => {
  assert.equal(googleLink("https://play.google.com/apps/testing/a.b"), "https://play.google.com/apps/testing/a.b");
  for (const bad of [null, "", "http://play.google.com/x", "https://play.google.com.evil.example/x", "javascript:alert(1)"]) assert.equal(googleLink(bad), null);
});

test("the emails to paste, each once", () => assert.equal(emailLine(["a@x.com", null, "b@x.com", "a@x.com"]), "a@x.com, b@x.com"));
