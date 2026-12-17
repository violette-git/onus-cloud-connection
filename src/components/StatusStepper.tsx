import { Check, XCircle } from "lucide-react";
import type { RequestStatus } from "../lib/types";
import { cx } from "./ui";

const STEPS: Array<{ key: Exclude<RequestStatus, "cancelled">; label: string }> = [
  { key: "open", label: "Open" },
  { key: "in_progress", label: "In progress" },
  { key: "delivered", label: "Delivered" },
  { key: "completed", label: "Completed" },
];

export function StatusStepper({ status }: { status: RequestStatus }) {
  if (status === "cancelled") {
    return (
      <div className="flex items-center gap-2 rounded-card border border-ink-600 bg-ink-900 px-4 py-3 text-sm text-fg-muted">
        <XCircle className="h-4 w-4 text-danger" aria-hidden /> This request was cancelled by the requester.
      </div>
    );
  }
  const current = STEPS.findIndex((s) => s.key === status);
  return (
    <ol className="grid grid-cols-4 gap-2" aria-label="Request progress">
      {STEPS.map((step, i) => {
        const done = i < current || status === "completed";
        const active = i === current && status !== "completed";
        return (
          <li key={step.key} className="min-w-0" aria-current={active ? "step" : undefined}>
            <div className={cx("h-1 rounded-full", done || active ? "bg-accent" : "bg-ink-600")} />
            <div className="mt-2.5 flex flex-col items-start gap-1.5 sm:flex-row sm:items-center">
              <span
                className={cx(
                  "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold",
                  done ? "border-accent bg-accent text-white" : active ? "border-accent text-accent-text" : "border-ink-500 text-fg-subtle",
                )}
              >
                {done ? <Check className="h-3 w-3" aria-hidden /> : i + 1}
              </span>
              <span className={cx("max-w-full truncate text-xs font-medium sm:text-sm", done || active ? "text-fg" : "text-fg-subtle")}>{step.label}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function StatusBadgeTone(status: RequestStatus): "accent" | "neutral" | "success" | "warn" | "danger" {
  switch (status) {
    case "open":
      return "accent";
    case "in_progress":
      return "warn";
    case "delivered":
      return "success";
    case "completed":
      return "neutral";
    case "cancelled":
      return "danger";
  }
}
