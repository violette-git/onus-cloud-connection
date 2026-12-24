// Works Apple's Device Hub from a script (osascript -l JavaScript): simctl can't fold an iPhone Duo, only the buttons
// under the device can. "dump" lists what is on screen, "press <label>" clicks a button, "menu <menu> <item>" picks a menu item.
function run(argv) {
  const se = Application("System Events");
  const count = (x) => {
    try {
      return x.windows().length;
    } catch (_) {
      return 0;
    }
  };
  // Helper processes share the name: the one with a window is the app.
  const hub = se.processes.whose({ bundleIdentifier: { _contains: "eviceHub" } })().sort((a, b) => count(b) - count(a));
  const p = hub[0] || se.processes.whose({ name: { _contains: "Device" } })().filter((x) => /device ?hub/i.test(x.name()))[0];
  if (!p) return "Device Hub is not running. Running: " + se.processes.whose({ backgroundOnly: false })().map((x) => x.name() + " " + x.bundleIdentifier()).join(", ");
  p.frontmost = true;
  const read = (e, k) => {
    try {
      return String(e[k]() || "");
    } catch (_) {
      return "";
    }
  };
  if (argv[0] === "menu") {
    p.menuBars[0].menuBarItems.byName(argv[1]).menus[0].menuItems.byName(argv[2]).click();
    return "picked " + argv[1] + " > " + argv[2];
  }
  const lines = [];
  let hit = null;
  const want = (argv[1] || "").toLowerCase();
  const walk = (e, depth) => {
    if (hit || depth > 14) return;
    const role = read(e, "role");
    const words = ["title", "description", "help", "name"].map((k) => read(e, k)).filter(Boolean);
    lines.push("  ".repeat(depth) + role + " " + words.join(" | "));
    if (argv[0] === "press" && /Button/.test(role) && words.some((w) => w.toLowerCase() === want)) {
      hit = e;
      return;
    }
    let kids = [];
    try {
      kids = e.uiElements();
    } catch (_) {}
    for (const k of kids) walk(k, depth + 1);
  };
  for (let i = 0; i < 5 && !count(p); i++) delay(2);
  try {
    for (const w of p.windows()) walk(w, 0);
  } catch (e) {
    lines.push("could not read the window: " + e);
  }
  if (argv[0] === "press") {
    // Not every start lets a script read the window. The buttons under the device are always in the same place on this
    // Mac's 1024 x 768 screen, and the pictures show whether the click did it.
    const at = { closed: 675, "partially open": 709, open: 743, "rotate left": 638 }[want];
    if (!hit && at) {
      ObjC.import("CoreGraphics");
      const where = $.CGPointMake(at, 679);
      for (const kind of [$.kCGEventMouseMoved, $.kCGEventLeftMouseDown, $.kCGEventLeftMouseUp]) {
        $.CGEventPost($.kCGHIDEventTap, $.CGEventCreateMouseEvent($(), kind, where, $.kCGMouseButtonLeft));
        delay(0.15);
      }
      return "clicked at " + at + ",679 for " + argv[1] + " (windows: " + count(p) + ", processes: " + hub.map((x) => x.name() + ":" + count(x)).join(", ") + ")\n" + lines.join("\n");
    }
    if (!hit) return "no button called " + argv[1] + "\n" + lines.join("\n");
    try {
      hit.actions.byName("AXPress").perform();
    } catch (_) {
      hit.click();
    }
    return "pressed " + argv[1];
  }
  const bar = p.menuBars.length ? p.menuBars[0].menuBarItems() : [];
  const menus = bar.map((m) => {
    let items = [];
    try {
      items = m.menus[0].menuItems().map((i) => i.name());
    } catch (_) {}
    return m.name() + ": " + items.join(", ");
  });
  return p.name() + "\n" + lines.join("\n") + "\n" + menus.join("\n");
}
