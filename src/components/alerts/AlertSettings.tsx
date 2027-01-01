import { useAlertPrefs } from "../../lib/alertPrefs";
import { ALERT_KINDS } from "../../lib/features/new/waiting";
import { Toggle } from "../Field";
import { ChartNotes } from "./ChartNotes";

/** Settings: which alerts drop in while ONUS is open. Kept on this device. */
export function AlertSettings() {
  const [prefs, change] = useAlertPrefs();
  return (
    <section id="alerts" className="card mt-8 scroll-mt-24 p-6 sm:p-8" aria-labelledby="alerts-h">
      <h2 id="alerts-h" className="text-lg font-[750]">
        Alerts while ONUS is open
      </h2>
      <p className="mb-6 mt-1 text-sm text-fg-muted">A slip drops in at the top when something arrives. With one off, it still counts and still waits in your list. This is for this device.</p>
      <div className="space-y-5">
        {ALERT_KINDS.map(([kind, label, description]) => (
          <Toggle key={kind} label={label} description={description} checked={prefs[kind]} onChange={(on) => change({ [kind]: on })} />
        ))}
        <Toggle label="Show what a message says" description="Off, a slip says who wrote and nothing more. Good when others can see your screen." checked={prefs.words} disabled={!prefs.messages} onChange={(words) => change({ words })} />
      </div>
      <ChartNotes />
    </section>
  );
}
