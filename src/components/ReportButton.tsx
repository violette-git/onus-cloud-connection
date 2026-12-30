import { useState } from "react";
import { Flag } from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import type { ReportTarget } from "../lib/types";
import { LIMITS } from "../lib/constants";
import { friendlyError } from "../lib/errors";
import { Modal } from "./Dialog";
import { TextArea } from "./Field";
import { Button, cx } from "./ui";

/**
 * `onSend` sends the report somewhere else than the site-wide reports table (chat messages use chat_report);
 * targetType and targetId are then not needed.
 */
export function ReportButton({
  targetType,
  targetId,
  label = "Report",
  className,
  onSend,
  quick,
  iconOnly = false,
  opened,
}: {
  targetType?: ReportTarget;
  targetId?: string;
  label?: string;
  className?: string;
  onSend?: (reason: string) => Promise<void>;
  /** What people report here most: a press is reason enough, words are extra. */
  quick?: string[];
  /** Only the flag, with the label for screen readers. */
  iconOnly?: boolean;
  /** Opened from a menu: there is no button here, and this is called when the window closes. */
  opened?: () => void;
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(Boolean(opened));
  const [reason, setReason] = useState("");
  const [about, setAbout] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const start = () => {
    if (!user) {
      navigate(`/auth?next=${encodeURIComponent(location.pathname)}`);
      return;
    }
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    setError(null);
    opened?.();
    if (sent) {
      setReason("");
      setAbout("");
      setSent(false);
    }
  };

  const submit = async () => {
    const r = [about, reason.trim()].filter(Boolean).join(": ").slice(0, LIMITS.reportReason.max);
    if (r.length < LIMITS.reportReason.min) {
      setError("Tell us a little more, at least 3 characters.");
      return;
    }
    setBusy(true);
    setError(null);
    let err: unknown = null;
    if (onSend) {
      try {
        await onSend(r);
      } catch (e) {
        err = e;
      }
    } else if (targetType && targetId) {
      err = (await supabase.from("reports").insert({ reporter_id: user!.id, target_type: targetType, target_id: targetId, reason: r })).error;
    }
    setBusy(false);
    if (err) setError(friendlyError(err));
    else setSent(true);
  };

  return (
    <>
      {!opened && <button
        type="button"
        onClick={start}
        aria-label={iconOnly ? label : undefined}
        className={cx(iconOnly ? "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-fg-muted hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring" : "btn-quiet", className)}
      >
        <Flag className="h-3.5 w-3.5" aria-hidden /> {iconOnly ? null : label}
      </button>}
      <Modal
        open={open}
        onClose={close}
        title={sent ? "Thanks for the report" : "Report this"}
        description={sent ? "We will review it. You can close this window." : "Reports are private. Tell us what is wrong so we can review it."}
        footer={
          sent ? (
            <Button onClick={close}>Done</Button>
          ) : (
            <>
              <Button variant="ghost" onClick={close}>
                Cancel
              </Button>
              <Button onClick={submit} loading={busy}>
                Send report
              </Button>
            </>
          )
        }
      >
        {!sent && quick && (
          <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="What is it about?">
            {quick.map((q) => (
              <button
                key={q}
                type="button"
                aria-pressed={about === q}
                onClick={() => setAbout(about === q ? "" : q)}
                className={cx(
                  "inline-flex min-h-[44px] items-center rounded-full border px-4 text-sm",
                  about === q ? "border-accent bg-accent-soft text-accent-text" : "border-line text-fg-soft hover:border-fg hover:text-fg",
                )}
              >
                {q}
              </button>
            ))}
          </div>
        )}
        {!sent && (
          <TextArea
            label="What is the problem?"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={LIMITS.reportReason.max}
            showCount
            rows={4}
            error={error}
            placeholder="Spam, harassment, stolen work, broken link..."
          />
        )}
      </Modal>
    </>
  );
}
