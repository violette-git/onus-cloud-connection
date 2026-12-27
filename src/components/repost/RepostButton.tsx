import { Suspense, lazy, useCallback, useState } from "react";
import { Repeat2 } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { useSignInRedirect } from "../../hooks/useSocial";
import { Modal } from "../Dialog";
import type { SongToSend } from "../send/SendSongButton";
import { buttonClass, cx } from "../ui";

/** Loaded on the first press, so no page waits for it. */
const RepostPanel = lazy(() => import("./Repost"));

export function RepostLazy(props: { song: SongToSend; onDone: () => void }) {
  return (
    <Suspense fallback={<div className="skeleton h-56 w-full" aria-busy="true" />}>
      <RepostPanel {...props} />
    </Suspense>
  );
}

/** Opens the repost box. Not drawn on your own songs: those you post yourself. */
export function RepostButton({ song, ownerId, iconOnly = false, className }: { song: SongToSend; ownerId?: string | null; iconOnly?: boolean; className?: string }) {
  const { user } = useAuth();
  const toSignIn = useSignInRedirect();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  if (user && ownerId === user.id) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => (user ? setOpen(true) : toSignIn())}
        aria-label={iconOnly ? `Repost ${song.title}` : undefined}
        data-tip={iconOnly ? "Repost" : undefined}
        data-tip-align={iconOnly ? "end" : undefined}
        className={
          iconOnly
            ? cx("inline-flex h-9 w-9 items-center justify-center rounded border-[1.5px] border-line text-fg-muted transition-colors hover:border-fg hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring", className)
            : buttonClass("secondary", "sm", className)
        }
      >
        <Repeat2 className="h-4 w-4" aria-hidden /> {iconOnly ? null : "Repost"}
      </button>
      {open && (
        <Modal open onClose={close} title="Repost this song">
          <RepostLazy song={song} onDone={close} />
        </Modal>
      )}
    </>
  );
}
