// Listening parties, crews, city scenes, mentors and the invite chain, on the built site or app with demo data.
import { togetherDemo } from "../mock-together.mjs";
import { menu, openMenu, row } from "../talk-fingers.mjs";

// Six minutes of a quiet tone: long enough for any demo song. 8 bit, 8 kHz.
const wav = (() => {
  const n = 8000 * 360;
  const b = Buffer.alloc(44 + n);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write("data", 36); b.writeUInt32LE(n, 40);
  for (let i = 0; i < n; i++) b[44 + i] = 128 + Math.round(20 * Math.sin(i / 6));
  return b;
})();
const audio = ["**/radio/audio/**", (route) => {
  const m = /bytes=(\d+)-(\d*)/.exec(route.request().headers()["range"] ?? "");
  const from = m ? Number(m[1]) : 0;
  const to = m && m[2] ? Math.min(Number(m[2]), wav.length - 1) : wav.length - 1;
  return route.fulfill({ status: m ? 206 : 200, headers: { "content-type": "audio/wav", "accept-ranges": "bytes", "content-length": String(to - from + 1), ...(m ? { "content-range": `bytes ${from}-${to}/${wav.length}` } : {}) }, body: wav.subarray(from, to + 1) });
}];
const SIZES = [[320, 640], [360, 374], [768, 830], [844, 390]];
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

export default async ({ open, say, picture, seen, sideways, APP }) => {
  const wide = !APP;
  togetherDemo.reset();
  let p = await open("/parties", { wide });
  say("parties on now and coming up", (await seen(p.getByRole("heading", { name: "On now" }))) && (await seen(p.getByRole("heading", { name: "Coming up" }))) && (await p.getByTestId("party").count()) === 2);
  await p.getByRole("button", { name: "Set it up" }).click();
  say("it says what is missing", await seen(p.getByText("Give it a name.")));
  await p.getByLabel("Name", { exact: true }).fill("Demo: first listen");
  await p.getByTestId("song-find").getByRole("button").first().click();
  await p.getByTestId("song-find").getByRole("button").first().click();
  say("songs line up", (await p.getByTestId("party-picks").locator("li").count()) === 2 && (await seen(p.getByText(/^2 songs, \d+ minutes$/))));
  await picture(p, "parties");
  await p.getByRole("button", { name: "Set it up" }).click();
  say("and the party opens", await p.waitForURL(/\/parties\/0/).then(() => true, () => false));

  // Two people press at different moments and still hear the same second.
  togetherDemo.reset();
  p = await open(`/parties/${uuid(6601)}`, { wide, routes: [audio] });
  const q = await open(`/parties/${uuid(6601)}`, { wide, routes: [audio] });
  await seen(p.getByRole("button", { name: "Listen together" }));
  await p.getByRole("button", { name: "Listen together" }).click();
  await p.waitForTimeout(3000);
  await q.getByRole("button", { name: "Listen together" }).click();
  await q.waitForTimeout(3500);
  const at = (x) => x.locator("main audio").first().evaluate((a) => ({ t: a.currentTime, on: !a.paused, now: Date.now() }));
  const [a, b] = await Promise.all([at(p), at(q)]);
  const apart = Math.abs(a.t - b.t - (a.now - b.now) / 1000);
  say("two people hear the same second", a.on && b.on && a.t > 30 && apart < 1.6, `${a.t.toFixed(2)} and ${b.t.toFixed(2)}, ${apart.toFixed(2)} apart`);
  await p.getByLabel("Your message").fill("Demo words: hello from me.");
  await p.getByRole("button", { name: "Send", exact: true }).click();
  const chat = p.getByTestId("party-chat");
  say("a message shows once", (await seen(chat.getByText("hello from me"))) && (await p.waitForTimeout(4500), (await chat.getByText("hello from me").count()) === 1));
  await picture(p, "party");
  await openMenu(p, row(p, "this one is my favorite"));
  await menu(p).getByRole("button", { name: "Report", exact: true }).click();
  say("a report takes it off", await chat.getByText("this one is my favorite").waitFor({ state: "detached" }).then(() => true, () => false));
  await p.getByRole("button", { name: "Leave the music" }).click();
  say("leaving stops the music", !(await at(p)).on);
  await q.close();
  // The first song ends and the next one starts by itself.
  togetherDemo.reset();
  togetherDemo.startIn = -178_000;
  delete togetherDemo.t0;
  p = await open(`/parties/${uuid(6601)}`, { routes: [audio] });
  await p.getByRole("button", { name: "Listen together" }).click();
  await p.waitForTimeout(12_500);
  const next = await at(p);
  say("the next song starts by itself", next.on && next.t < 12 && (await seen(p.getByText("Song 2 of 3"))), next.t.toFixed(2));
  await p.context().close();
  togetherDemo.reset();
  delete togetherDemo.t0;
  p = await open(`/parties/${uuid(6601)}`, { signedIn: false });
  say("signed out: the music, not the chat", (await seen(p.getByRole("link", { name: "Sign in to chat" }))) && (await seen(p.getByRole("button", { name: "Listen together" }))) && !(await p.getByText("this one is my favorite").count()));

  p = await open("/crews", { wide });
  say("crews with an invite", (await seen(p.getByTestId("crew").first())) && (await seen(p.getByText("You're invited"))));
  await p.getByRole("link", { name: "Demo crew: Night Shift" }).click();
  await seen(p.getByRole("heading", { name: "Who's in" }));
  say("a crew has its chart and its people", (await p.getByTestId("song-rows").locator("li").count()) === 3 && (await p.getByRole("button", { name: "Take out" }).count()) === 1 && (await p.getByRole("button", { name: "Take back" }).count()) === 1);
  await picture(p, "crew");
  await p.getByRole("button", { name: "Take back" }).click();
  say("an invite can be taken back", await p.getByRole("button", { name: "Take back" }).waitFor({ state: "detached" }).then(() => true, () => false));
  p = await open(`/crews/${uuid(6622)}`);
  await p.getByRole("button", { name: "Join", exact: true }).click();
  say("an invite is answered on the crew's page", await p.getByTestId("crew-invite").waitFor({ state: "detached" }).then(() => true, () => false));

  p = await open("/scenes", { wide });
  await seen(p.getByTestId("scene"));
  await p.getByLabel("City", { exact: true }).fill("Small Town");
  await p.getByLabel("State or country").fill("AL");
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await p.getByRole("link", { name: "Open Small Town" }).click();
  say("a new city waits for three artists and tells no count", (await seen(p.getByText("You're early."))) && !/\b[12] artists?\b/.test(await p.locator("main").innerText()));
  p = await open("/scenes/demo-city-al", { wide });
  say("an open city has its top 10", (await seen(p.getByRole("heading", { name: "Demo City, AL" }))) && (await p.getByTestId("song-rows").locator("li").count()) === 3);
  await picture(p, "scene");
  p = await open("/scenes/nowhere-al");
  say("a closed one says how it opens", await seen(p.getByText("This city isn't open yet")));

  p = await open("/mentors", { wide });
  say("mentors, and a question for you", (await seen(p.getByTestId("mentor").first())) && (await seen(p.getByTestId("mentor-ask"))) && (await p.getByRole("button", { name: /^Ask / }).nth(1).isDisabled()));
  await picture(p, "mentors");
  await p.getByRole("button", { name: /^Ask / }).first().click();
  await p.getByRole("dialog").getByRole("textbox").fill("Demo words: the drums hide my voice.");
  await p.getByRole("dialog").getByRole("button", { name: "Send" }).click();
  say("a question goes out", await seen(p.getByText("You asked. Their answer comes as a notification.")));
  await p.getByRole("button", { name: "Yes, I'll help" }).click();
  say("a yes leads to the messages", await seen(p.getByTestId("mentor-ask").getByRole("link", { name: "Write" })));

  p = await open("/invite", { wide });
  say("the chain shows who brought whom", (await seen(p.getByTestId("chain"))) && (await p.getByTestId("chain").locator("li").count()) === 2 && /\/join\/demo_you/.test(await p.getByTestId("invite-link").innerText()));
  await picture(p, "invite");
  p = await open("/join/demo_creator", { signedIn: false });
  say("the link says who asks and what they will see", (await seen(p.getByRole("heading", { name: /wants you on ONUS/ }))) && (await seen(p.getByText("sees that you joined", { exact: false }))));
  await picture(p, "join");
  await p.getByRole("link", { name: "Join with this link" }).click();
  say("the invite is kept until there is an account", (await p.evaluate(() => localStorage.getItem("onus:invited-by")))?.includes("demo_creator") ?? false);

  togetherDemo.none = true;
  for (const [path, words] of [["/parties", "No party planned"], ["/crews", "No crews yet"], ["/scenes", "No city is open yet"], ["/mentors", "Nobody here for that yet"], ["/invite", "Nobody yet."]]) {
    p = await open(path);
    say(`${path} empty says what to do`, await seen(p.getByText(words, { exact: false })));
  }
  togetherDemo.reset();
  for (const size of APP ? SIZES : [[320, 640], [390, 844]])
    for (const [path, words] of [["/parties", "Throw one"], [`/parties/${uuid(6601)}`, "The songs"], [`/crews/${uuid(6621)}`, "Who's in"], ["/scenes/demo-city-al", "The artists"], ["/mentors", "Help someone"], ["/invite", "Your link"]]) {
      p = await open(path, { size });
      await seen(p.getByText(words).first());
      if (words === "The songs") say("a party shows how long each song is", await p.getByText("2:31", { exact: true }).count() > 0);
      const over = await sideways(p);
      say(`${path.split("/")[1]} fits ${size.join("x")}`, over <= 0, over);
      if (APP && path.startsWith("/parties/")) await picture(p, `size-${size[0]}`);
      await p.context().close();
    }
  togetherDemo.reset();
};
