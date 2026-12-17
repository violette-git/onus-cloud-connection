import { Check, XCircle } from "lucide-react";
import type { RequestStatus } from "../lib/types";
import { cx } from "./ui";

const STEPS: Array<{
  key: Exclude<RequestStatus, "cancelled">;
  label: string;
  means: string;
}> = [
  {
    key: "open",
    label: "Open",
    means: "Creators can send pitches (offers to make the song).",
  },
  {
    key: "in_progress",
    label: "In progress",
    means: "The requester picked one creator, who is making the song.",
  },
  {
    key: "delivered",
    label: "Delivered",
    means: "The creator shared the song. The requester listens and checks it.",
  },
  {
    key: "completed",
    label: "Completed",
    means: "The requester approved the song. The request is finished.",
  },
];

export type StepperRole = "requester" | "creator" | "visitor";

/** One plain sentence on what happens next, for the person looking at the page. */
function nextStep(status: RequestStatus, role: StepperRole): string {
  switch (status) {
    case "open":
      return role === "requester"
        ? "Next: read the pitches below and pick the creator you like best."
        : "Next: creators send pitches. The requester picks one.";
    case "in_progress":
      return role === "creator"
        ? "Next: make the song, then share its Suno link with the Deliver form."
        : role === "requester"
          ? "Next: wait for the creator to deliver. You can message them any time."
          : "Next: the chosen creator delivers the song.";
    case "delivered":
      return role === "requester"
        ? "Next: listen to the song. Approve it to finish, or ask for changes."
        : "Next: the requester listens, then approves it or asks for changes.";
    case "completed":
      return "Nothing else needs to happen.";
    case "cancelled":
      return "";
  }
}

export function StatusStepper({
  status,
  role = "visitor",
}: {
  status: RequestStatus;
  role?: StepperRole;
}) {
  if (status === "cancelled") {
    return (
      <div className="flex items-center gap-2 rounded-card border border-ink-600 bg-ink-900 px-4 py-3 text-sm text-fg-muted">
        <XCircle className="h-4 w-4 text-danger" aria-hidden /> This request was
        cancelled by the requester.
      </div>
    );
  }
  const current = STEPS.findIndex((s) => s.key === status);
  const step = STEPS[current];
  return (
    <div>
      <ol className="grid grid-cols-4 gap-2" aria-label="Request progress">
        {STEPS.map((step, i) => {
          const done = i < current || status === "completed";
          const active = i === current && status !== "completed";
          return (
            <li
              key={step.key}
              className="min-w-0"
              aria-current={active ? "step" : undefined}
            >
              <div
                className={cx(
                  "h-1 rounded-full",
                  done || active ? "bg-accent" : "bg-ink-600",
                )}
              />
              <div className="mt-2.5 flex flex-col items-start gap-1.5 sm:flex-row sm:items-center">
                <span
                  className={cx(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-semibold",
                    done
                      ? "border-accent bg-accent text-accent-fg"
                      : active
                        ? "border-accent text-accent-text"
                        : "border-ink-500 text-fg-subtle",
                  )}
                >
                  {done ? <Check className="h-3 w-3" aria-hidden /> : i + 1}
                </span>
                <span
                  className={cx(
                    "max-w-full truncate text-xs font-medium sm:text-sm",
                    done || active ? "text-fg" : "text-fg-subtle",
                  )}
                >
                  {step.label}
                  {done && <span className="sr-only"> (done)</span>}
                  {active && <span className="sr-only"> (now)</span>}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
      {step && (
        <p className="mt-3 text-sm text-fg-muted">
          <span className="font-medium text-fg">
            Step {current + 1} of {STEPS.length}: {step.label}.
          </span>{" "}
          {step.means} {nextStep(status, role)}
        </p>
      )}
    </div>
  );
}

export function StatusBadgeTone(
  status: RequestStatus,
): "accent" | "neutral" | "success" | "warn" | "danger" {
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
