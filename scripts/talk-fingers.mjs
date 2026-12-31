// A finger on a message, for the looks talk, talk-rooms and talk-screens.
/** A real finger, in steps: Chrome decides by itself what is scrolling. */
export const finger = async (page, l) => {
  await l.scrollIntoViewIfNeeded();
  const b = await l.boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const at = { x: b.x + Math.min(b.width / 2, 60), y: b.y + b.height / 2 };
  const send = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  return {
    down: () => send("touchStart", at.x, at.y),
    to: async (dx, dy, steps = 8) => { for (let i = 1; i <= steps; i++) { await send("touchMove", at.x + (dx * i) / steps, at.y + (dy * i) / steps); await page.waitForTimeout(16); } },
    up: () => send("touchEnd"),
  };
};
export const hold = async (page, l) => { const f = await finger(page, l); await f.down(); await page.waitForTimeout(620); await f.up(); await page.waitForTimeout(260); };
export const swipe = async (page, l, dx = 90, dy = 4, mid) => { const f = await finger(page, l); await f.down(); await f.to(dx, dy); await mid?.(); await f.up(); await page.waitForTimeout(300); };
export const row = (p, text) => p.locator("[data-msg]").filter({ hasText: text }).first();
export const menu = (p) => p.getByRole("dialog");
export const whole = async (p, l) => { const b = await l.boundingBox(); const v = p.viewportSize(); return Boolean(b) && b.x >= 0 && b.y >= 0 && b.x + b.width <= v.width + 1 && b.y + b.height <= v.height + 1; };
/** The menu the way a keyboard opens it: works on a phone and on a computer. */
export const openMenu = async (p, l) => { await l.getByRole("button", { name: /^Reply, emoji and more for/ }).press("Enter"); await menu(p).first().waitFor(); };
