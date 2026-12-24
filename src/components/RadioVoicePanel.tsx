/**
 * Radio voice settings, shown only inside the ONUS Android app.
 * Vesper speaks with the phone's own text to speech; nothing is sent to any voice service.
 */
import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Toggle } from "./Field";
import { Button } from "./ui";
import { hasNativePlayer, nativePlayer, type VoiceInfo, type VoiceSettings } from "../native/onusPlayer";

const SAMPLE = "This is Vesper on ONUS Late Night Radio. Stay up with me, the next song is a good one.";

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
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    // The iPhone app has no host voice yet, so it has nothing to set.
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() === "ios" || !hasNativePlayer()) return;
    let live = true;
    void nativePlayer.getVoiceSettings().then((v) => {
      if (live) setInfo(v);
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

  const preview = async () => {
    const ok = await nativePlayer.previewVoice(SAMPLE);
    setNote(ok ? null : "Your phone's voice is not ready. Check that text to speech is turned on in your phone's settings.");
  };

  return (
    <section aria-label="Radio voice" className="mt-10 rounded-lg border border-line p-4">
      <h2 className="text-base font-semibold">Radio voice</h2>
      <p className="mt-1 text-sm text-fg-muted">Vesper talks between songs using your phone's own voice. These settings stay on this phone.</p>
      {!info.available && <p className="mt-2 text-sm text-warn">Your phone's voice is not available, so the breaks stay quiet.</p>}
      <div className="mt-4 space-y-4">
        <Toggle checked={info.enabled} onChange={(on: boolean) => change({ enabled: on })} label="Host voice" description="Vesper reads the lines out loud between songs." />
        <label className="block text-sm">
          <span className="text-fg-soft">Voice</span>
          <select
            className="mt-1 w-full rounded border border-line bg-transparent p-2"
            value={info.voiceName}
            onChange={(e) => change({ voiceName: e.target.value })}
          >
            <option value="">Phone default</option>
            {info.voices.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <Slider label="Speed" min={0.5} max={2} step={0.05} value={info.speed} shown={`${info.speed.toFixed(2)}x`} onChange={(v) => change({ speed: v })} />
        <Slider label="Pitch" min={0.5} max={2} step={0.05} value={info.pitch} shown={info.pitch.toFixed(2)} onChange={(v) => change({ pitch: v })} />
        <Slider label="Song fade out" min={0} max={5000} step={100} value={info.fadeOutMs} shown={`${(info.fadeOutMs / 1000).toFixed(1)} s`} onChange={(v) => change({ fadeOutMs: v })} />
        <Slider label="Song fade in" min={0} max={5000} step={100} value={info.fadeInMs} shown={`${(info.fadeInMs / 1000).toFixed(1)} s`} onChange={(v) => change({ fadeInMs: v })} />
        <Slider label="Music under the voice" min={0} max={1} step={0.05} value={info.duckLevel} shown={`${Math.round(info.duckLevel * 100)}%`} onChange={(v) => change({ duckLevel: v })} />
        <Button type="button" onClick={() => void preview()}>
          Preview voice
        </Button>
        {note && <p role="status" className="text-sm text-warn">{note}</p>}
      </div>
    </section>
  );
}
