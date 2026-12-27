import { Suspense, lazy, useCallback, useState } from "react";
import { Send } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { useSignInRedirect } from "../../hooks/useSocial";
import type { Song } from "../../lib/types";
import { Modal } from "../Dialog";
import { buttonClass, cx } from "../ui";

export type SongToSend = Pick<Song, "id" | "title"> & Partial<Pick<Song, "cover_url" | "made_with" | "model_version" | "ai_level" | "owner">>;

/** Loaded on the first press, so no page waits for it. */
const SendSongPanel = lazy(() => import("./SendSong"));

export function SendSongLazy(props: { song: SongToSend; onDone: () => void }) {
  return (
    <Suspense fallback={<div className="skeleton h-72 w-full" aria-busy="true" />}>
      <SendSongPanel {...props} />
    </Suspense>
  );
}

/** Opens the picker for a song, or sign-in for someone who isn't. */
export function SendSongButton({ song, iconOnly = false, className }: { song: SongToSend; iconOnly?: boolean; className?: string }) {
  const { user } = useAuth();
  const toSignIn = useSignInRedirect();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button
        type="button"
        onClick={() => (user ? setOpen(true) : toSignIn())}
        aria-label={iconOnly ? `Send ${song.title} to a friend` : undefined}
        data-tip={iconOnly ? "Send to a friend" : undefined}
        data-tip-align={iconOnly ? "end" : undefined}
        className={
          iconOnly
            ? cx("inline-flex h-9 w-9 items-center justify-center rounded border-[1.5px] border-line text-fg-muted transition-colors hover:border-fg hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring", className)
            : buttonClass("secondary", "sm", className)
        }
      >
        <Send className="h-4 w-4" aria-hidden /> {iconOnly ? null : "Send to a friend"}
      </button>
      {open && (
        <Modal open onClose={close} title="Send to a friend">
          <SendSongLazy song={song} onDone={close} />
        </Modal>
      )}
    </>
  );
}
