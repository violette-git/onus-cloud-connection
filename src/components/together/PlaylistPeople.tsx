import { useCallback, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { UserPlus, X } from "lucide-react";
import { Link } from "react-router-dom";
import { friendlyError } from "../../lib/errors";
import { playlistAnswer, playlistAsk, playlistFriends, playlistFriendsKey, playlistLeave } from "../../lib/features/sharedPlaylists";
import { displayName } from "../../lib/format";
import type { Playlist, ProfileMini } from "../../lib/types";
import { Avatar } from "../Avatar";
import { ConfirmDialog, Modal } from "../Dialog";
import { GuideLink } from "../GuideLink";
import { nameList } from "../../lib/features/sendSong";
import { useToast } from "../Toast";
import { Button, cx } from "../ui";
import { PickFriends } from "./PickFriends";

/** What a playlist's page and the lists of playlists show again after someone joined, left or was asked. */
export function useRefreshPlaylist(id: string) {
  const qc = useQueryClient();
  return useCallback(
    () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: ["playlist", id] }),
        qc.invalidateQueries({ queryKey: ["my-playlists"] }),
        qc.invalidateQueries({ queryKey: playlistFriendsKey(id) }),
        qc.invalidateQueries({ queryKey: ["notif-count"] }),
      ]),
    [qc, id],
  );
}

/** Under a playlist's name: who builds it, and for each viewer what they can do about it. */
export function PlaylistPeople({ playlist, viewer }: { playlist: Playlist; viewer: string | undefined }) {
  const toast = useToast();
  const refresh = useRefreshPlaylist(playlist.id);
  const [asking, setAsking] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [off, setOff] = useState<ProfileMini | null>(null);
  const [busy, setBusy] = useState(false);
  const isOwner = viewer === playlist.owner_id;
  const people = (playlist.people ?? []).filter((p): p is { state: "asked" | "in"; user: ProfileMini } => Boolean(p.user) && p.state !== "no");
  const inside = people.filter((p) => p.state === "in");
  const mine = people.find((p) => p.user.id === viewer)?.state;
  const closeAsk = useCallback(() => setAsking(false), []);

  const run = async (work: () => Promise<void>, said: string) => {
    setBusy(true);
    try {
      await work();
      toast.success(said);
      await refresh();
    } catch (err) {
      toast.error(friendlyError(err));
    }
    setBusy(false);
    setLeaving(false);
    setOff(null);
  };

  if (playlist.kind === "album" || (!isOwner && !people.length)) return null;
  return (
    <section className="mt-6" aria-label="Who builds this playlist" data-testid="playlist-people">
      {mine === "asked" && (
        <div className="mb-4 rounded-card border border-accent/50 bg-accent-soft p-4">
          <p className="text-sm font-medium text-fg">{displayName(playlist.owner)} wants you to build this playlist together.</p>
          <p className="mt-1 text-sm text-fg-soft">You can add songs and take your own out again. Your name shows on the playlist.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button loading={busy} onClick={() => void run(() => playlistAnswer(playlist.id, true), "You're in. Add your first song.")}>
              Join
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => void run(() => playlistAnswer(playlist.id, false), "Okay, you said no to this one.")}>
              No thanks
            </Button>
          </div>
        </div>
      )}
      {(people.length > 0 || isOwner) && (
        <div className="flex flex-wrap items-center gap-2">
          {inside.length > 0 && <span className="mr-1 text-sm text-fg-muted">Built with</span>}
          {people
            .filter((p) => p.state === "in" || isOwner)
            .map((p) => (
              <span key={p.user.id} className={cx("inline-flex max-w-full items-center rounded-full border bg-ink-900", p.state === "in" ? "border-ink-600" : "border-dashed border-line")}>
                <Link to={`/u/${p.user.handle}`} className="flex min-h-9 min-w-0 items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm font-medium text-fg-soft hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
                  <Avatar profile={p.user} size="xs" />
                  <span className="truncate">{displayName(p.user)}</span>
                  {p.state === "asked" && <span className="shrink-0 text-xs font-normal text-fg-muted">asked</span>}
                </Link>
                {isOwner && (
                  <button type="button" onClick={() => setOff(p.user)} aria-label={`${p.state === "in" ? "Take off" : "Take back the invite for"} ${displayName(p.user)}`} className="-ml-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-fg-muted hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                )}
              </span>
            ))}
          {isOwner && (
            <Button variant="secondary" size="sm" onClick={() => setAsking(true)}>
              <UserPlus className="h-4 w-4" aria-hidden /> Build it with friends
            </Button>
          )}
          {mine === "in" && (
            <Button variant="ghost" size="sm" onClick={() => setLeaving(true)}>
              Leave this playlist
            </Button>
          )}
        </div>
      )}
      {asking && (
        <Modal open onClose={closeAsk} title="Build it with friends" description="They get an invite. Once they say yes, they can add songs and take their own out again.">
          <PickFriends
            queryKey={playlistFriendsKey(playlist.id)}
            load={() => playlistFriends(playlist.id)}
            standing={(f) => (f.state === "in" ? "Builds it with you" : f.state === "asked" ? "Has your invite" : f.state === "no" ? "Said no for now" : null)}
            most={20}
            action={(n) => (n > 1 ? `Ask ${n} friends` : "Ask")}
            go={async (who) => {
              const r = await playlistAsk(playlist.id, who);
              if (r.done.length) await refresh();
              return r;
            }}
            onDone={(names) => {
              toast.success(`Asked ${nameList(names)}.`);
              setAsking(false);
            }}
            foot={<GuideLink to="build-a-playlist-together">How it works</GuideLink>}
          />
        </Modal>
      )}
      <ConfirmDialog
        open={leaving}
        onClose={() => setLeaving(false)}
        onConfirm={() => void run(() => playlistLeave(playlist.id), "You left the playlist.")}
        title="Leave this playlist?"
        description="The songs you added stay. You can't add more, and you can be asked in again after a month."
        confirmLabel="Leave"
        cancelLabel="Stay"
        danger
        loading={busy}
      />
      <ConfirmDialog
        open={Boolean(off)}
        onClose={() => setOff(null)}
        onConfirm={() => off && void run(() => playlistLeave(playlist.id, off.id!), `${displayName(off)} is off this playlist.`)}
        title={`Take ${displayName(off)} off?`}
        description="The songs they added stay until you take them out."
        confirmLabel="Take off"
        danger
        loading={busy}
      />
    </section>
  );
}
