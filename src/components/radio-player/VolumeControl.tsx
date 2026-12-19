import { Volume1, Volume2, VolumeX } from "lucide-react";
import { cx } from "../ui";

/** The radio's volume slider (0 to 100 in steps of 5). Used on the Radio page and in the mini player. */
export function VolumeControl({ value, onChange, className, sliderClassName = "w-32" }: { value: number; onChange: (v: number) => void; className?: string; sliderClassName?: string }) {
  const Icon = value === 0 ? VolumeX : value < 50 ? Volume1 : Volume2;
  return (
    <label className={cx("flex min-h-11 items-center gap-2 text-sm text-fg-soft", className)}>
      <Icon className="h-5 w-5 shrink-0" aria-hidden />
      <span className="sr-only">Volume</span>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={`${value} percent`}
        className={cx("radio-volume", sliderClassName)}
      />
    </label>
  );
}
