import { useState } from "react";
import type { ProfileMini } from "../lib/types";
import { initials } from "../lib/format";
import { cx } from "./ui";

const sizes = {
  xs: "h-6 w-6 text-xs",
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-16 w-16 text-lg",
  xl: "h-24 w-24 text-2xl",
} as const;

export function Avatar({ profile, size = "md", className }: { profile: ProfileMini | null | undefined; size?: keyof typeof sizes; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null); // the address that didn't load, so a new one is tried
  const url = profile?.avatar_url;
  const showImage = Boolean(url) && failed !== url && url!.startsWith("https://");
  return (
    <span
      className={cx(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-ink-500 bg-gradient-to-br from-ink-600 to-ink-800 font-display font-semibold text-fg-soft",
        sizes[size],
        className,
      )}
      aria-hidden
    >
      {showImage ? (
        <img src={url!} alt="" className="h-full w-full object-cover" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(url!)} />
      ) : (
        initials(profile)
      )}
    </span>
  );
}
