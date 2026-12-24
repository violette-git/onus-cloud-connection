/**
 * Car settings, shown only inside the ONUS Android app. Renders nothing on the website.
 * The switch is kept on the phone: test builds start with it on, the Play Store build with it off.
 * Not on iPhone: there is no Android Auto there, and CarPlay needs Apple's permission first.
 */
import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Toggle } from "./Field";
import { hasNativePlayer, nativePlayer } from "../native/onusPlayer";

const hasCar = () => Capacitor.getPlatform() === "android";

export function CarSettingsPanel() {
  const [autoplay, setAutoplay] = useState<boolean | null>(null);

  useEffect(() => {
    if (!hasCar() || !hasNativePlayer()) return;
    let live = true;
    void nativePlayer.getCarSettings().then((s) => {
      if (live && s) setAutoplay(s.autoplay);
    });
    return () => {
      live = false;
    };
  }, []);

  if (!hasCar() || autoplay === null) return null;

  const change = (on: boolean) => {
    setAutoplay(on);
    void nativePlayer.setCarSettings(on);
  };

  return (
    <section className="card mt-8 p-6 sm:p-8" aria-labelledby="car-h">
      <h2 id="car-h" className="text-lg font-[750]">
        In the car
      </h2>
      <p className="mb-6 mt-1 text-sm text-fg-muted">This setting stays on this phone.</p>
      <Toggle
        checked={autoplay}
        onChange={change}
        label="Start the radio when Android Auto connects"
        description="When your phone connects to the car and nothing is playing, ONUS Radio starts on its own."
      />
    </section>
  );
}
