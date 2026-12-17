import { cx } from "./ui";

/** Original mark: a solid core offset inside a ring, with a fading outer ripple. */
export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" className={className} aria-hidden>
      <path d="M24 4.5a19.5 19.5 0 0 1 19.5 19.5" stroke="#8d8a97" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
      <path d="M24 43.5A19.5 19.5 0 0 1 4.5 24" stroke="#8d8a97" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
      <circle cx="26" cy="24" r="12.5" stroke="hsl(262 83% 62%)" strokeWidth="3.5" />
      <circle cx="21.5" cy="24" r="6.5" fill="#f2f1f5" />
    </svg>
  );
}

const lockupSizes = {
  sm: { mark: 24, text: "text-[11px]", gap: "gap-1" },
  md: { mark: 36, text: "text-sm", gap: "gap-1.5" },
  lg: { mark: 64, text: "text-xl", gap: "gap-3" },
} as const;

/** Mark stacked above the wide-tracked wordmark. */
export function LogoLockup({ size = "sm", className }: { size?: keyof typeof lockupSizes; className?: string }) {
  const s = lockupSizes[size];
  return (
    <span className={cx("inline-flex flex-col items-center", s.gap, className)}>
      <LogoMark size={s.mark} />
      <span className={cx("wordmark", s.text)} data-text="ONUS">
        ONUS
      </span>
    </span>
  );
}
