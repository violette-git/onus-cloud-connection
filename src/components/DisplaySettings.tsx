import { useDisplayPrefs } from "../lib/displayPrefs";
import { Toggle } from "./Field";

/** Calmer and easier-to-read display choices. Saved on this device only. */
export function DisplaySettings() {
  const [prefs, update] = useDisplayPrefs();
  return (
    <div className="space-y-6">
      <Toggle
        checked={prefs.reduceMotion}
        onChange={(v) => update({ reduceMotion: v })}
        label="Reduce motion"
        description="Stops sliding panels, fades and cards that lift when you point at them."
      />
      <Toggle
        checked={prefs.simple}
        onChange={(v) => update({ simple: v })}
        label="Simpler look"
        description="Removes background glows and the logo echo, underlines every link and adds a little space between words."
      />
      <Toggle
        checked={prefs.largeText}
        onChange={(v) => update({ largeText: v })}
        label="Larger text"
        description="Makes text about 12 percent bigger across ONUS."
      />
      <p className="text-xs text-fg-subtle">These choices are saved in this browser on this device. They are not shared with anyone.</p>
    </div>
  );
}
