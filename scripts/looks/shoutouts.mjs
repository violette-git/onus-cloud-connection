// Dedications and voice messages: the page, the words on the radio, the yes or no in admin, and the worker's own route.
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { shoutsDemo } from "../mock-shouts.mjs";

const SIZES = [[320, 640], [360, 374], [768, 830], [844, 390]];
export default async ({ open, say, picture, seen, sideways, APP }) => {
  shoutsDemo.reset();
  let p = await open("/shoutouts", { wide: !APP });
  await seen(p.getByText("Which song?"));
  await picture(p, "dedicate");
  await p.getByRole("button", { name: "Send it to the station" }).click();
  say("it says what is missing", await seen(p.getByText("Pick a song.")));
  await p.getByTestId("song-find").getByRole("button").first().click();
  await p.getByLabel("Who is it for?").fill("Ruth");
  await p.getByLabel("Your words", { exact: false }).fill("Demo words: thank you for everything.");
  await p.getByRole("button", { name: "Send it to the station" }).click();
  say("a dedication waits for a yes", (await seen(p.getByText("For Ruth"))) && (await seen(p.getByText("Waiting for a yes"))));

  const sent = [];
  p = await open("/shoutouts", { wide: !APP, routes: [["**/radio/call?**", async (r) => { sent.push({ url: r.request().url(), body: r.request().postDataBuffer() }); await r.fulfill({ status: 200, contentType: "application/json", body: '{"id":"x"}' }); }]] });
  await p.getByRole("button", { name: "A voice message" }).click();
  await p.getByTestId("song-find").getByRole("button").first().click();
  await p.getByRole("button", { name: "Record", exact: true }).click();
  say("it records", await seen(p.getByText(/^[1-3] of 20 s$/)));
  await p.waitForTimeout(1500);
  await picture(p, "recording");
  await p.getByRole("button", { name: "Done", exact: true }).click();
  const hear = p.getByRole("button", { name: /^Hear it \(/ });
  say("and can be heard first", await seen(hear));
  await hear.click();
  say("it plays", await seen(p.getByRole("button", { name: "Stop", exact: true })));
  await p.getByRole("button", { name: "Send it to the station" }).click();
  say("it asks about the voice", await seen(p.getByText("Tick the box about your voice.")));
  await p.getByRole("checkbox").check();
  await picture(p, "voice");
  await p.getByRole("button", { name: "Send it to the station" }).click();
  say("the message goes out as a small WAV", (await seen(p.getByText("Sent. It waits for a yes now."))) && sent.length === 1 && sent[0].body?.subarray(0, 4).toString() === "RIFF" && sent[0].body.length < 1024 * 1024, sent[0]?.body?.length);

  p = await open(APP ? "/radio/station" : "/radio", { wide: !APP });
  const words = p.getByTestId("shout").first();
  say("the words show with the song", (await seen(words)) && /For Sam, from @demo_creator/.test(await words.innerText()));
  await words.scrollIntoViewIfNeeded();
  await picture(p, "on-air");
  await words.getByRole("button", { name: "Report these words" }).click();
  say("a report takes them off the screen", await words.waitFor({ state: "detached" }).then(() => true, () => false));

  if (!APP) {
    p = await open("/admin/radio", { wide: true });
    const list = p.getByTestId("shouts-admin");
    say("admin lists what waits", (await seen(list)) && (await list.locator("li").count()) === 3);
    await list.scrollIntoViewIfNeeded();
    await picture(list, "admin");
    await list.getByRole("button", { name: "Yes, play it" }).first().click();
    say("a yes is a yes", (await seen(list.getByText("You said yes").nth(1))) && (await list.getByRole("button", { name: "Yes, play it" }).count()) === 1);

    // The real worker, with a store in memory and the demo database.
    const { default: worker } = await import(pathToFileURL(join(process.cwd(), "dist", "_worker.js")).href);
    const kept = new Map();
    const RADIO = {
      get: async (k) => { const b = kept.get(k); return b ? { size: b.length, body: new Response(b).body, httpEtag: '"x"', writeHttpMetadata() {} } : null; },
      head: async (k) => (kept.has(k) ? { size: kept.get(k).length, httpEtag: '"x"' } : null),
      put: async (k, b) => void kept.set(k, new Uint8Array(b)),
      delete: async (k) => void kept.delete(k),
    };
    const ask = (path, init = {}, signedIn = true) =>
      worker.fetch(new Request(`https://onus.social${path}`, { ...init, headers: { ...(signedIn ? { authorization: `Bearer ${"a".repeat(40)}` } : {}), ...init.headers } }), { RADIO, RADIO_UPLOAD_SECRET: "s".repeat(40), ASSETS: { fetch: async () => new Response("") } }, { waitUntil() {}, passThroughOnException() {} });
    const wav = (s) => { const n = 16000 * s; const b = Buffer.alloc(44 + n * 2, 1); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40); return b; };
    const to = "/radio/call?own=1&song=00000000-0000-4000-8000-000000000702";
    const post = (body, path = to, signedIn) => ask(path, { method: "POST", body, headers: { "content-type": "audio/wav" } }, signedIn);
    const good = await post(wav(5));
    say("the worker keeps a good message", good.status === 200 && kept.size === 1 && /^calls\/[0-9a-f]{32}\.wav$/.test([...kept.keys()][0]), `${good.status} ${await good.text()}`);
    say("it turns away the rest", (await post(wav(25))).status === 422 && (await post(Buffer.from("x".repeat(4000)))).status === 415 && (await post(Buffer.alloc(1100000))).status === 413 && (await post(wav(5), to.replace("own=1&", ""))).status === 400 && (await post(wav(5), to, false)).status === 401 && kept.size === 1);
    const key = [...kept.keys()][0] ?? "";
    const heard = await ask(`/radio/call/${key.slice(6)}`);
    say("only someone signed in hears it", heard.status === 200 && heard.headers.get("cache-control")?.includes("no-store") && (await ask(`/radio/call/${key.slice(6)}`, {}, false)).status === 401 && (await ask("/radio/call/../radio/x.mp3")).status !== 200, heard.status);
  }
  for (const size of APP ? SIZES : [[320, 640], [390, 844]]) {
    p = await open("/shoutouts", { size });
    await seen(p.getByText("Which song?"));
    await p.getByRole("button", { name: "A voice message" }).click();
    say(`fits ${size.join("x")}`, (await sideways(p)) <= 0);
    if (APP) await picture(p, `size-${size[0]}`);
  }
  shoutsDemo.reset();
};
