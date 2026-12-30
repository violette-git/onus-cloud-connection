// The admin console on a phone: the row on the You tab, the menu, the way back, the music, and every page at every size. Demo data only.
import { fakeSession, mockRest, uuid } from "../mock-data.mjs";
import { song } from "./add-songs.mjs";

const PAGES = ["menu", "", "analytics", "listeners", "health", "moderation", "provenance", "song-checks", "game", "errors", "songs", `songs/${uuid(9000)}`, "labels", "users", `users/${uuid(10)}`, "radio", "discord", "posts", "flags", "team", "audit", "android-test"];
const nameOf = (p) => (p === "" ? "overview" : p.replace(/\/.*/, "-one"));

export default async ({ open, say, picture, seen, sideways, APP, SUPABASE }) => {
  const asked = [];
  const role = (role, caps = []) => [`${SUPABASE}/rest/v1/rpc/admin_*`, (r) => {
    const fn = r.request().url().match(/rpc\/(\w+)/)[1];
    asked.push(fn);
    return fn === "admin_whoami" && role !== "owner" ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ role, caps, handle: "demo_you" }) }) : r.fallback();
  }];
  if (APP) {
    // 1. A song plays, You, the row, the menu, a page and back: the music never stops.
    const sound = song({ title: "Demo quiet", tagged: false, seconds: 60 }).buffer;
    const audio = ["**/radio/audio/**", (route) => {
      const from = Number(/bytes=(\d+)/.exec(route.request().headers().range ?? "")?.[1] ?? 0);
      return route.fulfill({ status: 206, contentType: "audio/wav", headers: { "accept-ranges": "bytes", "content-range": `bytes ${from}-${sound.length - 1}/${sound.length}` }, body: sound.subarray(from) });
    }];
    // The demo files have no address of their own.
    const files = ["**/rest/v1/radio_tracks*", (route) => {
      const q = route.request();
      if (q.method() !== "GET" || !new URL(q.url()).searchParams.get("select")?.includes("car_r2_key")) return route.fallback();
      const r = mockRest("GET", q.url(), q.headers().accept ?? "", fakeSession().user, null);
      const fill = (x) => x && { ...x, r2_key: x.r2_key ?? `radio/${"1".repeat(32)}.mp3` };
      const body = JSON.parse(r.body);
      return route.fulfill({ status: r.status, headers: r.headers, body: JSON.stringify(Array.isArray(body) ? body.map(fill) : fill(body)) });
    }];
    const p = await open("/explore?tab=trending", { routes: [role("owner"), files, audio] });
    const at = () => p.locator(".oa-mini .oa-prog").evaluate((e) => parseFloat(e.style.width));
    await p.locator('.oa-row button[aria-label^="Play "]').first().click();
    const mini = p.locator(".oa-mini");
    await seen(mini);
    say("nothing about admins is asked before You opens", asked.length === 0, asked.join());
    await p.evaluate(() => { document.querySelector(".oa-mini").dataset.same = "yes"; });
    await p.locator(".oa-tabs a", { hasText: "You" }).click();
    const row = p.locator(".oa-admin");
    say("the row is there with what waits", (await seen(row)) && (await seen(row.getByText(/reports/))), await row.textContent().catch(() => ""));
    await row.scrollIntoViewIfNeeded();
    await picture(p, "you");
    await row.getByRole("link").click();
    say("it opens the menu", await seen(p.locator(".desk-ticket")));
    const t = await at();
    await p.waitForTimeout(2500);
    say("the same song goes on under it", (await p.locator('.oa-mini[data-same="yes"]').count()) === 1 && (await at()) > t && t > 0, `${t} to ${await at()}`);
    await picture(p, "menu-playing");
    await p.locator(".desk-ticket", { hasText: "Moderation" }).click();
    say("a ticket opens its page", await seen(p.getByRole("heading", { name: "Moderation" })));
    await p.locator(".desk-tomenu").click();
    say("back to the menu", await seen(p.locator(".desk-ticket")));
    await p.goBack();
    say("the phone's own back goes on to You", await seen(p.locator(".oa-admin")));
    await p.goForward();
    await p.locator(".desk-out").click();
    say("Back to ONUS opens You, the player still going", (await seen(p.locator(".oa-admin"))) && (await p.locator('.oa-mini[data-same="yes"]').count()) === 1);
    // 2. A member never sees it, and is asked about once.
    asked.length = 0;
    const m = await open("/you", { routes: [role(null)] });
    await m.waitForTimeout(900);
    await m.reload();
    await m.waitForTimeout(900);
    say("a member has no row", (await m.getByText("Your songs").count()) > 0 && (await m.locator(".oa-admin").count()) === 0);
    say("a member is asked about once and nothing else is", asked.join() === "admin_whoami", asked.join());
    const no = await open("/admin/menu", { routes: [role(null)] });
    say("the address alone lets nobody in", (await seen(no.getByText("Backstage is closed"))) && (await no.locator(".desk-ticket").count()) === 0);
  }
  const few = await open("/admin/menu", { routes: [role("curator", ["overview", "provenance", "songs", "health"])] });
  await seen(few.locator(".desk-pages"));
  say("a curator sees only a curator's pages", (await few.locator(".desk-menu").getByText("Users").count()) === 0 && (await few.locator(".desk-ticket").count()) === 1);

  // 3. Every page at every shape: nothing slides sideways, no table is cut, keys are big enough for a thumb.
  const sizes = (process.env.SIZES ?? "390x844,320x640,360x374,840x380,768x830,951x669").split(",").map((s) => s.split("x").map(Number))
    // The website has room for the side menu there: that is the computer layout.
    .filter(([w, h]) => APP || w < 860 || h < 500);
  await Promise.all(sizes.map(async (size) => {
    const s = await open("/admin/menu", { size, routes: [role("owner")] });
    await seen(s.locator(".desk-ticket"));
    const wide = [], cut = [], small = [];
    for (const path of PAGES) {
      await s.evaluate((to) => { window.history.pushState({}, "", to); window.dispatchEvent(new PopStateEvent("popstate")); }, `/admin/${path}`);
      await s.waitForTimeout(700);
      if ((await sideways(s)) > 0) wide.push(nameOf(path));
      const r = await s.evaluate(() => {
        const main = document.querySelector("#admin-main");
        const shown = (e) => { const b = e.getBoundingClientRect(); return b.width > 2 && b.height > 2; };
        return {
          cut: [...main.querySelectorAll(".desk-tw")].filter((e) => e.scrollWidth > e.clientWidth + 1).length + [...main.querySelectorAll("button, select, input")].filter((e) => shown(e) && e.getBoundingClientRect().right > innerWidth).length,
          small: [...main.querySelectorAll("button:not([role=switch]), select")].filter((e) => shown(e) && e.getBoundingClientRect().height < 43).map((e) => (e.textContent || e.getAttribute("aria-label")).slice(0, 20)),
        };
      });
      if (r.cut) cut.push(nameOf(path));
      if (r.small.length) small.push(`${nameOf(path)}: ${r.small[0]}`);
      await picture(s, `${size.join("x")}-${nameOf(path)}`);
    }
    say(`${size.join("x")}: nothing slides sideways`, wide.length === 0, wide.join());
    say(`${size.join("x")}: nothing is cut off`, cut.length === 0, cut.join());
    say(`${size.join("x")}: every key is big enough`, small.length === 0, small.join("; "));
  }));

  // 4. A computer keeps its side menu.
  const w = await open("/admin", { wide: true, app: false, routes: [role("owner")] });
  await seen(w.getByRole("heading", { name: "Overview" }));
  say("a computer keeps the side menu", (await w.locator("aside nav").isVisible()) && (await w.locator(".desk-bar").count()) === 0);
  await w.waitForTimeout(500);
  await picture(w, "wide-overview");
};
