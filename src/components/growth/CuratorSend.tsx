/**
 * On a song page: "Picked by" for everyone, and for the owner the "Send to curators" box (3 free
 * sends a week, only for songs that can play on ONUS Radio).
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Headphones, Send } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { friendlyError } from "../../lib/errors";
import { timeAgo } from "../../lib/format";
import {
  CURATOR_WEEKLY_SENDS,
  curatorKeys,
  fetchSongPicks,
  fetchSongQueueItem,
  sendToCurators,
  sendsLeft,
  songRadioReady,
  withdrawFromCurators,
} from "../../lib/features/curators";
import { ConfirmDialog } from "../Dialog";
import { FormError, TextArea } from "../Field";
import { useToast } from "../Toast";
import { Button, cx } from "../ui";
import { GuideLink } from "../GuideLink";

export function sendsLeftText(n: number): string {
  return `${n} of ${CURATOR_WEEKLY_SENDS} sends left this week`;
}

/** "Picked by @a and @b for Curator Picks radio." Hidden when no curator picked it. */
export function SongPicks({ songId, className }: { songId: string; className?: string }) {
  const q = useQuery({ queryKey: curatorKeys.songPicks(songId), queryFn: () => fetchSongPicks(songId), retry: false, staleTime: 60_000 });
  const list = (q.data ?? []).filter((p) => p.curator);
  if (!list.length) return null;
  const shown = list.slice(0, 4);
  return (
    <p className={cx("flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-fg-soft", className)}>
      <Headphones className="h-4 w-4 text-accent-text" aria-hidden />
      <span>Picked by</span>
      {shown.map((p, i) => (
        <span key={p.curator_id}>
          <Link to={`/u/${p.curator!.handle}`} className="link font-medium">
            @{p.curator!.handle}
          </Link>
          {i < shown.length - 1 ? "," : ""}
        </span>
      ))}
      {list.length > shown.length && <span>and {list.length - shown.length} more</span>}
      <span>for Curator Picks radio.</span>
    </p>
  );
}

/** The owner's box on their song page. */
export function CuratorSendPanel({ songId }: { songId: string }) {
  const { user } = useAuth();
  const uid = user?.id ?? "";
  const qc = useQueryClient();
  const toast = useToast();
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);
  const ready = useQuery({ queryKey: curatorKeys.radioReady(songId), queryFn: () => songRadioReady(songId), enabled: Boolean(user), retry: false });
  const queued = useQuery({ queryKey: curatorKeys.songStatus(songId), queryFn: () => fetchSongQueueItem(songId), enabled: Boolean(user), retry: false });
  const left = useQuery({ queryKey: curatorKeys.sendsLeft(uid), queryFn: sendsLeft, enabled: Boolean(user) && ready.data === true, retry: false });
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: curatorKeys.songStatus(songId) });
    await qc.invalidateQueries({ queryKey: curatorKeys.sendsLeft(uid) });
    await qc.invalidateQueries({ queryKey: curatorKeys.mySends(uid) });
  };
  const send = useMutation({
    mutationFn: () => sendToCurators(songId, note.trim() || undefined),
    onSuccess: async () => {
      setError(null);
      setNote("");
      toast.success("Sent to the curators.");
      await refresh();
    },
    onError: (err) => setError(friendlyError(err)),
  });
  const withdraw = useMutation({
    mutationFn: () => withdrawFromCurators(queued.data!.id),
    onSuccess: async () => {
      setWithdrawing(false);
      toast.success("Taken back from the curators.");
      await refresh();
    },
    onError: (err) => setError(friendlyError(err)),
  });

  if (!user || ready.isLoading || queued.isLoading) return null;
  const item = queued.data;
  const n = left.data;

  return (
    <section aria-labelledby="curators-send-h" className="card space-y-3 p-5 sm:p-6">
      <h2 id="curators-send-h" className="flex items-center gap-2 text-lg font-[750]">
        <Headphones className="h-5 w-5 text-accent-text" aria-hidden /> Curators
      </h2>
      {item ? (
        <>
          <p className="text-sm text-fg-soft">
            <strong className="text-fg">With the curators.</strong> Sent {timeAgo(item.created_at)}. When a curator picks it, it plays on Curator Picks radio.{" "}
            <Link to="/curators" className="link">See what they said</Link>.
          </p>
          <Button variant="secondary" size="sm" onClick={() => setWithdrawing(true)}>
            Take it back
          </Button>
        </>
      ) : ready.data ? (
        <>
          <p className="text-sm text-fg-muted">
            Send this song to ONUS curators for free. If one picks it, it plays on Curator Picks radio. You can send {CURATOR_WEEKLY_SENDS} songs a week.
          </p>
          <TextArea label="A note for the curators" optional value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} showCount rows={2} />
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" onClick={() => send.mutate()} loading={send.isPending} disabled={n === 0}>
              <Send className="h-4 w-4" aria-hidden /> Send to curators
            </Button>
            {typeof n === "number" && <span className="font-mono text-xs text-fg-muted">{sendsLeftText(n)}</span>}
          </div>
          {n === 0 && <p className="text-sm text-fg-muted">You've used this week's sends. Each send frees up 7 days after you made it.</p>}
        </>
      ) : (
        <p className="text-sm text-fg-muted">
          Curators pick songs for Curator Picks radio, so a song has to be able to play on ONUS Radio first. Add this song's file above and confirm it, then you can send it here.{" "}
          <GuideLink to="song-on-the-radio">How a song gets on the radio</GuideLink>
        </p>
      )}
      <FormError message={error} />
      <ConfirmDialog
        open={withdrawing}
        onClose={() => setWithdrawing(false)}
        onConfirm={() => withdraw.mutate()}
        title="Take this song back from the curators?"
        description="It leaves the queue and Curator Picks radio. The send still counts toward this week's 3."
        confirmLabel="Take it back"
        danger
        loading={withdraw.isPending}
        error={error}
      />
    </section>
  );
}
