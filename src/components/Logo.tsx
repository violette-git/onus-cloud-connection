import { cx } from "./ui";

/** The ONUS mark (white version, for the dark app). Source aspect is 620 x 667. */
const MARK_RATIO = 620 / 667;

export function LogoMark({ size = 28, className, alt = "" }: { size?: number; className?: string; alt?: string }) {
  return (
    <img
      src="/brand/onus-mark-white.png"
      width={Math.round(size * MARK_RATIO)}
      height={size}
      alt={alt}
      aria-hidden={alt ? undefined : true}
      draggable={false}
      decoding="async"
      className={cx("block shrink-0 select-none object-contain", className)}
    />
  );
}

const lockupSizes = {
  sm: { mark: 22, text: "text-[12px] wordmark-plain", gap: "gap-1.5" },
  md: { mark: 34, text: "text-sm wordmark-plain", gap: "gap-2" },
  lg: { mark: 60, text: "text-xl", gap: "gap-3" },
} as const;

/**
 * Mark stacked above the wide-tracked wordmark. Only the large size keeps the slanted
 * violet echo; at small sizes it made the letters look blurry.
 */
export function LogoLockup({ size = "sm", className }: { size?: keyof typeof lockupSizes; className?: string }) {
  const s = lockupSizes[size];
  return (
    <span className={cx("inline-flex flex-col items-center", s.gap, className)}>
      <LogoMark size={s.mark} alt="ONUS" />
      <span className={cx("wordmark", s.text)} data-text="ONUS" aria-hidden>
        ONUS
      </span>
    </span>
  );
}
