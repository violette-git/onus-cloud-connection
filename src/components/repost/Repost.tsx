import { useCallback, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Repeat2 } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { useSignInRedirect } from "../../hooks/useSocial";
import { friendlyError } from "../../lib/errors";
import { REPOST_WORDS, changeRepost, repost, repostKey, repostLook, takeRepostBack } from "../../lib/features/feed";
import { formatDate } from "../../lib/format";
import { track } from "../../lib/track";
import { SongCoverPlate } from "../CoverPlate";
import { Modal } from "../Dialog";
import { FormError } from "../Field";
import { GuideLink } from "../GuideLink";
import type { SongToSend } from "../send/SendSong";
import { ErrorState } from "../States";
import { useToast } from "../Toast";
import { Button, buttonClass, cx } from "../ui";

/** Pass a song on to your followers, with a line of your own or without. In a dialog on the website, in a sheet in the app. */
export function RepostPanel({ song, onDone }: { song: SongToSend; onDone: () => void }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: repostKey(song.id), queryFn: () => repostLook(song.id), enabled: Boolean(user), staleTime: 0 });
  const mine = q.data?.mine ?? null;
  const [typed, setTyped] = useState<string | null>(null);
  const words = typed ?? mine?.body ?? "";
  const [busy, setBusy] = useState<"save" | "back" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (what: "save" | "back", work: () => Promise<void>, said: string) => {
    setBusy(what);
    setError(null);
    try {
      await work();
      toast.success(said);
      void qc.invalidateQueries({ queryKey: ["home-feed"] });
      void qc.invalidateQueries({ queryKey: ["profile-posts"] });
      void qc.invalidateQueries({ queryKey: repostKey(song.id) });
      onDone();
    } catch (err) {
      setError(friendlyError(err, "ONUS could not do that just now. Try again."));
      setBusy(null);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy || !user || !q.data) return;
    if (mine) void run("save", () => changeRepost(mine.id, words), "Saved.");
    else
      void run(
        "save",
        async () => {
          await repost(user.id, song.id, words);
          track("share", { props: { via: "repost" } });
        },
        "Reposted to your followers.",
      );
  };
  const others = (q.data?.count ?? 0) - (mine ? 1 : 0);

  if (q.isError) return <ErrorState compact error={q.error} onRetry={() => void q.refetch()} />;
  return (
    <form onSubmit={submit} noValidate className="space-y-4" data-testid="repost" aria-busy={q.isLoading}>
      <div className="flex items-center gap-3">
        <SongCoverPlate song={song} title={song.title} tags={false} className="w-14" />
        <span className="min-w-0">
          <span className="block truncate font-semibold text-fg">{song.title}</span>
          {song.owner && <span className="block truncate text-sm text-fg-muted">@{song.owner.handle}</span>}
        </span>
      </div>
      <div>
        <label htmlFor="repost-words" className="field-label">
          Say why <span className="ml-1 font-normal text-fg-subtle">(optional)</span>
        </label>
        <textarea id="repost-words" rows={3} maxLength={REPOST_WORDS} value={words} onChange={(e) => setTyped(e.target.value)} placeholder="The chorus has been in my head all week" className="input min-h-[84px] resize-y" />
      </div>
      <FormError message={error} />
      {mine ? (
        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <Button type="submit" className="flex-1" loading={busy === "save"} disabled={busy !== null || words.trim() === mine.body}>
            Save the words
          </Button>
          <Button variant="secondary" className="flex-1" loading={busy === "back"} disabled={busy !== null} onClick={() => void run("back", () => takeRepostBack(mine.id), "Your repost is gone.")}>
            Take it back
          </Button>
        </div>
      ) : (
        <Button type="submit" className="w-full" loading={busy === "save"} disabled={!q.data}>
          {busy !== "save" && <Repeat2 className="h-4 w-4" aria-hidden />} Repost
        </Button>
      )}
      <p className="text-center text-xs text-fg-muted">
        {mine ? `You reposted this on ${formatDate(mine.created_at)}. ` : "It shows in your followers' feeds and on your profile. "}
        {others > 0 && `${others} ${others === 1 ? "other person" : "other people"} reposted it. `}
        <GuideLink to="repost-a-song">How reposts work</GuideLink>
      </p>
    </form>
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
          <RepostPanel song={song} onDone={close} />
        </Modal>
      )}
    </>
  );
}
