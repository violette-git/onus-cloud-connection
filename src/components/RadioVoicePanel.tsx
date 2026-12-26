/**
 * Radio host settings, shown only inside the ONUS Android app. The hosts' lines are files from the ONUS
 * site, played by the phone's own player (HostVoice.kt). An app build from before that still speaks with
 * the phone's own voice: it is switched off here, and the listener is told to update.
 */
import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Toggle } from "./Field";
import { hasNativePlayer, nativePlayer, type VoiceInfo, type VoiceSettings } from "../native/onusPlayer";
import { HOSTS_CREDIT } from "./radio-player/hostBreak";

function Slider(props: { label: string; value: number; min: number; max: number; step: number; shown: string; onChange: (v: number) => void }) {
  return (
    <label className="block text-sm">
      <span className="flex justify-between text-fg-soft">
        <span>{props.label}</span>
        <span className="font-mono text-fg-muted">{props.shown}</span>
      </span>
      <input
        type="range"
        className="mt-1 w-full"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
    </label>
  );
}

export function RadioVoicePanel() {
  const [info, setInfo] = useState<VoiceInfo | null>(null);

  useEffect(() => {
    // The iPhone app has no hosts yet, so it has nothing to set.
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() === "ios" || !hasNativePlayer()) return;
    let live = true;
    void nativePlayer.getVoiceSettings().then((v) => {
      if (!live) return;
      setInfo(v);
      if (v?.voices && v.enabled) void nativePlayer.setVoiceSettings({ enabled: false });
    });
    return () => {
      live = false;
    };
  }, []);

  if (!Capacitor.isNativePlatform() || !info) return null;

  const change = (patch: Partial<VoiceSettings>) => {
    setInfo({ ...info, ...patch });
    void nativePlayer.setVoiceSettings(patch);
  };

  return (
    <section aria-label="Radio hosts" className="mt-10 rounded-lg border border-line p-4">
      <h2 className="text-base font-semibold">Radio hosts</h2>
      {info.voices ? (
        <p className="mt-1 text-sm text-fg-muted">The radio has new hosts. Install the newest ONUS app to hear them between songs. Until then the breaks are quiet.</p>
      ) : (
        <div className="mt-4 space-y-4">
          <Toggle checked={info.enabled} onChange={(on: boolean) => change({ enabled: on })} label="Hosts" description={`They talk between songs. ${HOSTS_CREDIT}`} />
          <Slider label="Song fade out" min={0} max={5000} step={100} value={info.fadeOutMs} shown={`${(info.fadeOutMs / 1000).toFixed(1)} s`} onChange={(v) => change({ fadeOutMs: v })} />
          <Slider label="Song fade in" min={0} max={5000} step={100} value={info.fadeInMs} shown={`${(info.fadeInMs / 1000).toFixed(1)} s`} onChange={(v) => change({ fadeInMs: v })} />
        </div>
      )}
    </section>
  );
}
