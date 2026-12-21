/**
 * Confirm an admin action, with an optional note for the audit log, and (for bans) a typed handle
 * that must match before the button works. Built on the site's Modal.
 */
import { useEffect, useId, useState, type ReactNode } from "react";
import { Modal } from "../../components/Dialog";
import { Button } from "../../components/ui";
import { friendlyError } from "../../lib/errors";

export interface ActionDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  /** Show a note box (saved with the action in the audit log). */
  note?: boolean;
  noteLabel?: string;
  /** When set, the person must type this exact text (a handle) before confirming. */
  typeToConfirm?: string;
  children?: ReactNode;
  onConfirm: (note: string | null) => Promise<unknown>;
}

export function ActionDialog({ open, onClose, title, description, confirmLabel, danger, note, noteLabel = "Note for the audit log (optional)", typeToConfirm, children, onConfirm }: ActionDialogProps) {
  const [text, setText] = useState("");
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const noteId = useId();
  const typeId = useId();

  useEffect(() => {
    if (!open) {
      setText("");
      setTyped("");
      setError(null);
      setBusy(false);
    }
  }, [open]);

  const matches = !typeToConfirm || typed.trim().replace(/^@/, "").toLowerCase() === typeToConfirm.toLowerCase();

  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button variant={danger ? "secondary" : "ghost"} onClick={onClose} disabled={busy} data-autofocus={danger && !note && !typeToConfirm ? true : undefined}>
            {danger ? "No, keep it" : "Not now"}
          </Button>
          <Button
            variant={danger ? "danger" : "primary"}
            loading={busy}
            disabled={!matches}
            onClick={() => {
              setBusy(true);
              setError(null);
              onConfirm(text.trim() || null)
                .then(() => onClose())
                .catch((err) => setError(friendlyError(err)))
                .finally(() => setBusy(false));
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {children}
        {note && (
          <div>
            <label htmlFor={noteId} className="field-label">
              {noteLabel}
            </label>
            <textarea id={noteId} className="input min-h-[84px]" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
          </div>
        )}
        {typeToConfirm && (
          <div>
            <label htmlFor={typeId} className="field-label">
              Type <span className="font-mono text-fg">{typeToConfirm}</span> to confirm
            </label>
            <input id={typeId} className="input font-mono" autoComplete="off" spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} />
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
