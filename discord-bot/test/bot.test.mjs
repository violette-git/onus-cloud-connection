// ONUS Discord bot checks: Ed25519 signature checks, PING, command routing and the answers,
// with a fake ONUS API and a fake Discord. Demo data only; no network.
//   node --test test/bot.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import bot, { route, verifyDiscord, safe, cleanQuery, findLink, onAirNow } from "../src/index.js";
import { COMMANDS } from "../src/commands.js";

const toHex = (b) => Buffer.from(b).toString("hex");
const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
const PUB = toHex(await crypto.subtle.exportKey("raw", pair.publicKey));
const env = { DISCORD_PUBLIC_KEY: PUB, SUPABASE_URL: "https://demo.supabase.co", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_demo", ONUS_SITE: "https://onus.social" };

async function signed(body, ts = String(Math.floor(Date.now() / 1000))) {
  const sig = await crypto.subtle.sign({ name: "Ed25519" }, pair.privateKey, new TextEncoder().encode(ts + body));
  return new Request("https://bot.example/", { method: "POST", body, headers: { "x-signature-ed25519": toHex(sig), "x-signature-timestamp": ts } });
}
const cmd = (sub, opts = {}) => ({ type: 2, application_id: "123456789012345678", token: "demo-token", data: { name: "onus", options: [{ name: sub, type: 1, options: Object.entries(opts).map(([name, value]) => ({ name, value, type: 3 })) }] } });

function fakeFetch() {
  const calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    calls.push({ u, init });
    if (u.includes("/rest/v1/collab_posts")) return Response.json([
      { id: "p1", title: "Demo hook needs a voice", looking_for: ["Vocals"], genres: ["R&B"] },
      { id: "p2", title: "Demo cover art swap", looking_for: ["Cover art"], genres: ["Folk"] },
    ]);
    if (u.includes("/rpc/radio_lineup")) return Response.json({ channels: [{ id: "onus", name: "ONUS Radio" }, { id: "drift", name: "Drift" }] });
    if (u.includes("/rpc/radio_channel_now")) return Response.json({ server_now_ms: 1000, block: { name: "Late Night" }, items: [{ kind: "song", starts_ms: 500, ends_ms: 9000, track: { title: "Demo Porch Song", handle: "demo_artist" } }] });
    if (u.includes("/rest/v1/songs")) return Response.json([{ id: "s1", title: "Demo Porch Song", owner: { handle: "demo_artist" } }]);
    if (u.startsWith("https://discord.com/api/v10/webhooks/")) return new Response("{}");
    throw new Error(`unexpected ${u}`);
  };
  return { calls, restore: () => (globalThis.fetch = real) };
}

test("signature: a good one passes, a changed body or wrong key fails", async () => {
  const body = '{"type":1}';
  const req = await signed(body);
  const sig = req.headers.get("x-signature-ed25519");
  const ts = req.headers.get("x-signature-timestamp");
  assert.equal(await verifyDiscord(PUB, sig, ts, body), true);
  assert.equal(await verifyDiscord(PUB, sig, ts, '{"type":2}'), false);
  assert.equal(await verifyDiscord("00".repeat(32), sig, ts, body), false);
  assert.equal(await verifyDiscord(PUB, "zz", ts, body), false);
  assert.equal(await verifyDiscord(undefined, sig, ts, body), false);
});

test("worker: unsigned requests get 401, PING gets PONG", async () => {
  const bad = await bot.fetch(new Request("https://bot.example/", { method: "POST", body: '{"type":1}' }), env, { waitUntil() {} });
  assert.equal(bad.status, 401);
  const res = await bot.fetch(await signed('{"type":1}'), env, { waitUntil() {} });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { type: 1 });
});

test("routing: find answers at once, the others defer and fill in", async () => {
  assert.ok(route(cmd("find", { role: "Vocals" }), env).now);
  for (const sub of ["lookingfor", "radio", "song"]) assert.equal(typeof route(cmd(sub, { title: "porch" }), env).later, "function");
  assert.match(route({ data: { name: "other" } }, env).now.content, /do not know/);
  assert.match(route(cmd("nope"), env).now.content, /Try \/onus/);
});

test("worker: a data command answers type 5 and edits the original with the answer", async () => {
  const f = fakeFetch();
  try {
    const waits = [];
    const res = await bot.fetch(await signed(JSON.stringify(cmd("lookingfor", { role: "Vocals" }))), env, { waitUntil: (p) => waits.push(p) });
    assert.deepEqual(await res.json(), { type: 5 });
    await Promise.all(waits);
    const edit = f.calls.find((c) => c.u.includes("/webhooks/123456789012345678/demo-token/messages/@original"));
    assert.ok(edit);
    const body = JSON.parse(edit.init.body);
    assert.deepEqual(body.allowed_mentions, { parse: [] });
    assert.equal(body.embeds[0].fields.length, 1, "only the Vocals post");
    assert.match(body.embeds[0].fields[0].value, /https:\/\/onus\.social\/collabs\/p1/);
  } finally {
    f.restore();
  }
});

test("radio and song answers link to onus.social", async () => {
  const f = fakeFetch();
  try {
    const radio = await route(cmd("radio"), env).later();
    assert.equal(radio.embeds[0].fields.length, 2);
    assert.match(radio.embeds[0].fields[1].value, /Now: Demo Porch Song by @demo\\_artist/);
    assert.match(radio.embeds[0].fields[1].value, /radio\?ch=drift/);
    const song = await route(cmd("song", { title: "porch*),or=(x" }), env).later();
    assert.match(song.embeds[0].description, /onus\.social\/songs\/s1/);
    const q = f.calls.find((c) => c.u.includes("/rest/v1/songs"));
    assert.doesNotMatch(decodeURIComponent(q.u.split("title=")[1].split("&")[0]), /[(),]/, "filter cannot be broken out of");
  } finally {
    f.restore();
  }
});

test("helpers: safe text, clean query, find link, on air", () => {
  assert.equal(safe("@everyone **hi**"), "@\u200beveryone \\*\\*hi\\*\\*");
  assert.equal(cleanQuery("a(b),c*"), "a b c");
  assert.equal(findLink(env, "Vocals", "R&B"), "https://onus.social/find?role=Vocals&genre=R%26B");
  assert.equal(onAirNow({ server_now_ms: 10, items: [] }), null);
});

test("commands: one /onus command with four subcommands, under Discord's limits", () => {
  assert.equal(COMMANDS.length, 1);
  assert.deepEqual(COMMANDS[0].options.map((o) => o.name), ["lookingfor", "find", "radio", "song"]);
  for (const o of COMMANDS[0].options) assert.ok(o.description.length <= 100 && /^[a-z]{1,32}$/.test(o.name));
});
