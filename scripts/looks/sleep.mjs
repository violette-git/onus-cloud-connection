// The sleep timer on the website's and the app's players, and the app's wake-up song with a made-up phone behind it.
export default async ({ open, say, picture, seen, sideways, APP }) => {
  if (!APP) {
    const p = await open("/radio", { signedIn: false });
    const moon = p.getByRole("button", { name: /^Sleep timer/ }).first();
    say("the radio page has a sleep timer", await seen(moon));
    await moon.click();
    const box = p.getByRole("dialog");
    say("it offers five times and the end of the song", (await seen(box.getByRole("button", { name: "90 min" }))) && (await box.getByRole("button", { name: "End of this song" }).count()) === 1);
    await picture(p, "choices");
    await box.getByRole("button", { name: "30 min" }).click();
    say("it counts down on the player", await seen(p.getByRole("button", { name: /Sleep timer: the sound stops in (30|29) min/ }).first()));
    await p.getByRole("button", { name: /^Sleep timer/ }).first().click();
    await p.getByRole("dialog").getByRole("button", { name: "10 min" }).last().click();
    say("ten more minutes", await seen(p.getByRole("dialog").getByText(/in (40|39) min/)));
    await picture(p, "running");
    await p.getByRole("dialog").getByRole("button", { name: "Turn off" }).click();
    say("and off again", await seen(p.getByRole("button", { name: "Sleep timer", exact: true }).first()));
    return;
  }
  const more = async (p) => {
    await p.getByRole("button", { name: /^More/ }).first().click();
    return p.getByRole("dialog");
  };
  let p = await open("/player");
  let sheet = await more(p);
  say("More has the sleep timer", await seen(sheet.getByText("Sleep timer")));
  say("no wake-up song where nothing can ring", (await sheet.getByText("Wake-up song").count()) === 0);
  await sheet.getByText("Sleep timer").click();
  await seen(p.getByRole("button", { name: "45 min" }));
  await p.waitForTimeout(400);
  await picture(p, "choices");
  await p.getByRole("button", { name: "45 min" }).click();
  await p.waitForTimeout(500);
  sheet = await more(p);
  say("the time left shows there", await seen(sheet.getByText(/The sound stops in (45|44) min/)));

  /** A phone that can ring. Its side is kept in the page. */
  const phone = async (page, state = {}) => {
    await page.addInitScript((state) => {
      const at = () => {
        if (!w.plan?.on) return null;
        const d = new Date();
        d.setDate(d.getDate() + 1);
        d.setHours(w.plan.hour, w.plan.minute, 0, 0);
        return d.getTime();
      };
      const w = (window.__wake = { plan: null, allowed: true, notes: true, ringing: false, opened: 0, ...state });
      const all = () => ({ plan: w.plan, next: w.allowed ? at() : null, snoozed: false, allowed: w.allowed, notes: w.notes, ringing: w.ringing });
      window.androidBridge = { postMessage() {} };
      window.Capacitor = {
        PluginHeaders: [{ name: "OnusWake", methods: ["get", "set", "clear", "stop", "snooze", "openSettings"].map((name) => ({ name, rtype: "promise" })).concat(["addListener", "removeListener"].map((name) => ({ name, rtype: "callback" }))) }],
        nativeCallback: async () => "1",
        nativePromise: async (plugin, method, options) => {
          if (plugin !== "OnusWake") throw new Error("not here");
          if (method === "set") w.plan = { ...options, on: true };
          if (method === "clear") w.plan = { ...w.plan, on: false };
          if (method === "stop" || method === "snooze") w.ringing = false;
          if (method === "openSettings") return void w.opened++;
          return all();
        },
      };
    }, state);
    await page.reload();
    return page;
  };
  const wakeSheet = async (state, opts) => {
    const q = await phone(await open("/you", opts), state);
    await q.getByText("Wake-up song").first().click();
    await q.getByRole("dialog").waitFor();
    return q;
  };
  p = await wakeSheet();
  await p.getByLabel("Time").fill("06:45");
  for (const d of ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]) await p.getByRole("button", { name: d }).click();
  say("weekdays are said the short way", await seen(p.getByText("Weekdays")));
  await p.getByLabel("What plays").selectOption("liked:");
  await picture(p, "wake");
  await p.getByRole("button", { name: "Turn on" }).click();
  await seen(p.getByRole("button", { name: "Turn off" }));
  const plan = await p.evaluate(() => window.__wake.plan);
  say("the phone gets the whole plan", plan?.hour === 6 && plan.minute === 45 && plan.days.join() === "1,2,3,4,5" && plan.kind === "liked" && plan.name === "Liked songs", JSON.stringify(plan));
  await p.getByRole("button", { name: "Turn off" }).click();
  say("and can be turned off", (await seen(p.getByRole("button", { name: "Turn on" }))) && (await p.evaluate(() => window.__wake.plan.on)) === false);
  p = await wakeSheet({ allowed: false });
  await p.getByRole("button", { name: "Open the setting" }).click();
  say("a phone that does not allow alarms says where to turn them on", (await p.evaluate(() => window.__wake.opened)) === 1);
  await picture(p, "wake-not-allowed");
  p = await wakeSheet({ ringing: true, plan: { on: true, hour: 7, minute: 0, days: [], kind: "station", id: "main", name: "ONUS Radio" } });
  say("while it rings there is Stop and Snooze", (await seen(p.getByRole("button", { name: "Stop", exact: true }))) && (await seen(p.getByRole("button", { name: "Snooze 9 min" }))));
  await picture(p, "wake-ringing");
  for (const size of [[320, 640], [360, 374], [768, 830], [844, 390]]) {
    p = await wakeSheet({}, { size });
    const over = await sideways(p);
    say(`wake-up song fits ${size.join("x")}`, over <= 0, `${over}px`);
    await picture(p, `wake-${size.join("x")}`);
  }
};
