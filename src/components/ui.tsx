import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Check, Loader2 } from "lucide-react";

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded font-display font-semibold uppercase tracking-[0.04em] stretch-87 transition duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950 disabled:pointer-events-none disabled:opacity-50 simple:normal-case simple:tracking-normal simple:stretch-100";

/*
 * Primary is the acid ink with ink text (white on acid fails contrast). In the bold look it sits on a
 * flare offset shadow like a misregistered print; the shift on hover and press only happens when motion is allowed.
 */
const variants: Record<Variant, string> = {
  primary:
    "bg-accent text-accent-fg hover:bg-accent-hover bold:shadow-print moving:bold:hover:-translate-x-px moving:bold:hover:-translate-y-px moving:bold:hover:shadow-print-lg moving:bold:active:translate-x-[3px] moving:bold:active:translate-y-[3px] moving:bold:active:shadow-none simple:border-2 simple:border-accent",
  secondary: "border-[1.5px] border-line bg-transparent text-fg hover:border-fg hover:bg-ink-800",
  ghost: "text-fg-soft hover:bg-ink-800 hover:text-fg",
  danger: "border-[1.5px] border-danger/60 bg-danger/10 text-danger hover:bg-danger/20",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-3 text-sm",
  md: "h-11 px-5 text-sm",
  lg: "h-14 px-7 text-base",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra?: string): string {
  return cx(base, variants[variant], sizes[size], extra);
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading = false, className, children, disabled, type = "button", ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} className={buttonClass(variant, size, className)} disabled={disabled || loading} {...rest}>
      {loading && <Loader2 className="h-4 w-4 moving:animate-spin" aria-hidden />}
      {children}
    </button>
  );
});

interface ButtonLinkProps {
  to: string;
  variant?: Variant;
  size?: Size;
  className?: string;
  children: ReactNode;
}

export function ButtonLink({ to, variant = "primary", size = "md", className, children }: ButtonLinkProps) {
  return (
    <Link to={to} className={buttonClass(variant, size, className)}>
      {children}
    </Link>
  );
}

type Tone = "neutral" | "accent" | "success" | "warn" | "danger";
const tones: Record<Tone, string> = {
  neutral: "border-line/70 bg-ink-800 text-fg-soft",
  accent: "border-accent/50 bg-accent-soft text-accent-text",
  success: "border-success/40 bg-success/10 text-success",
  warn: "border-warn/40 bg-warn/10 text-warn",
  danger: "border-danger/40 bg-danger/10 text-danger",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-mono text-xs font-medium leading-5", tones[tone], className)}>
      {children}
    </span>
  );
}

export function Tag({ children }: { children: ReactNode }) {
  return <span className="inline-flex items-center rounded-full border border-line/70 px-2.5 py-0.5 font-mono text-xs text-fg-soft">{children}</span>;
}

interface ChipProps {
  selected?: boolean;
  onClick?: () => void;
  children: ReactNode;
  className?: string;
  /** Show a check mark on selected chips, so the state does not rely on color alone. */
  check?: boolean;
}

export function Chip({ selected = false, onClick, children, className, check = true }: ChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cx(
        "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 font-mono text-[0.8125rem] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950",
        selected
          ? "border-accent bg-accent font-semibold text-accent-fg"
          : "border-line bg-transparent text-fg-soft hover:border-fg hover:text-fg",
        className,
      )}
    >
      {selected && check && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden />}
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx("h-5 w-5 text-fg-subtle moving:animate-spin", className)} aria-label="Loading" />;
}

export function Divider({ className }: { className?: string }) {
  return <hr className={cx("border-0 border-t border-ink-600", className)} />;
}
