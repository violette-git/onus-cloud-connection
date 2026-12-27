import { useCallback, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Search, Send, Users } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { useSignInRedirect } from "../../hooks/useSocial";
import { friendlyError } from "../../lib/errors";
import { MOST_PEOPLE, MOST_WORDS, sendKeys, sendSong, songFriends } from "../../lib/features/sendSong";
import { displayName } from "../../lib/format";
import { track } from "../../lib/track";
import type { Song } from "../../lib/types";
import { Avatar } from "../Avatar";
import { SongCoverPlate } from "../CoverPlate";
import { Modal } from "../Dialog";
import { FormError } from "../Field";
import { GuideLink } from "../GuideLink";
import { EmptyState, ErrorState } from "../States";
import { useToast } from "../Toast";
import { Button, ButtonLink, buttonClass, cx } from "../ui";

export type SongToSend = Pick<Song, "id" | "title"> & Partial<Pick<Song, "cover_url" | "made_with" | "model_version" | "ai_level" | "owner">>;

/** "Ann", "Ann and Bob", "Ann, Bob and 3 more". */
export function nameList(names: string[]): string {
  if (names.length <= 2) return names.join(" and ");
  return names.length === 3 ? `${names[0]}, ${names[1]} and ${names[2]}` : `${names[0]}, ${names[1]} and ${names.length - 2} more`;
}

/** Pick friends, add a few words, send. Sits in a dialog on the website and in a sheet in the app. */
export function SendSongPanel({ song, onDone }: { song: SongToSend; onDone: () => void }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [picked, setPicked] = useState<string[]>([]);
  const [find, setFind] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refused, setRefused] = useState<Map<string, string>>(new Map());
  const key = sendKeys.friends(user?.id ?? "", song.id);
  const q = useQuery({ queryKey: key, queryFn: () => songFriends(song.id), enabled: Boolean(user), staleTime: 0 });
  const all = q.data ?? [];
  const want = find.trim().toLowerCase().replace(/^@/, "");
  const list = want ? all.filter((p) => p.handle.toLowerCase().includes(want) || (p.display_name ?? "").toLowerCase().includes(want)) : all;
  const full = picked.length >= MOST_PEOPLE;

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!picked.length) return setError("Pick who gets the song.");
    setBusy(true);
    setError(null);
    try {
      const r = await sendSong(song.id, picked, note);
      const name = (id: string) => displayName(all.find((p) => p.id === id));
      if (r.sent.length) {
        track("share", { props: { via: "friend" } });
        toast.success(`Sent to ${nameList(r.sent.map(name))}.`);
        void qc.invalidateQueries({ queryKey: ["inbox"] });
        void qc.invalidateQueries({ queryKey: ["thread"] });
      }
      if (!r.refused.length) return onDone();
      setRefused(new Map(r.refused.map((x) => [x.id, x.why])));
      setPicked([]);
      await qc.invalidateQueries({ queryKey: key });
    } catch (err) {
      setError(friendlyError(err, "ONUS could not send it just now. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={send} noValidate className="space-y-4" data-testid="send-song">
      <div className="flex items-center gap-3">
        <SongCoverPlate song={song} title={song.title} tags={false} className="w-12" />
        <span className="min-w-0">
          <span className="block truncate font-semibold text-fg">{song.title}</span>
          {song.owner && <span className="block truncate text-sm text-fg-muted">@{song.owner.handle}</span>}
        </span>
      </div>
      {q.isLoading ? (
        <div className="space-y-2" aria-busy="true" aria-label="Loading your friends">
          <div className="skeleton h-12 w-full" />
          <div className="skeleton h-12 w-full" />
        </div>
      ) : q.isError ? (
        <ErrorState compact error={q.error} onRetry={() => void q.refetch()} />
      ) : all.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" aria-hidden />}
          title="Nobody here yet"
          body="When you follow someone and they follow you back, you can send each other songs."
          action={<ButtonLink to="/explore?tab=musicians">Find musicians</ButtonLink>}
        />
      ) : (
        <>
          {all.length > 6 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted" aria-hidden />
              <input type="search" aria-label="Find a friend" placeholder="Find a friend" value={find} onChange={(e) => setFind(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} className="input pl-9" />
            </div>
          )}
          <fieldset className="min-w-0">
            <legend className="field-label">Send it to</legend>
            <ul className="relative -mx-2 max-h-[min(18rem,40dvh)] overflow-y-auto overscroll-contain">
              {list.map((p) => {
                const on = picked.includes(p.id);
                const off = p.sent || (full && !on);
                return (
                  <li key={p.id}>
                    <label
                      className={cx(
                        "flex min-h-[52px] items-center gap-3 rounded-md px-2 py-1.5 focus-within:ring-2 focus-within:ring-inset focus-within:ring-accent-ring",
                        on ? "bg-accent-soft" : off ? "" : "hover:bg-ink-800",
                        off ? "cursor-default" : "cursor-pointer",
                      )}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={on}
                        disabled={off}
                        onChange={() => {
                          setError(null);
                          setPicked((l) => (on ? l.filter((x) => x !== p.id) : [...l, p.id]));
                        }}
                      />
                      <Avatar profile={p} size="md" className={off ? "opacity-60" : undefined} />
                      <span className="min-w-0 flex-1">
                        <span className={cx("block truncate font-medium", off ? "text-fg-muted" : "text-fg")}>{displayName(p)}</span>
                        <span className={cx("block text-xs", refused.has(p.id) ? "text-warn" : "truncate text-fg-muted")}>{refused.get(p.id) ?? (p.sent ? "Has it from you already" : `@${p.handle}`)}</span>
                      </span>
                      <span className={cx("flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-[1.5px]", on ? "border-accent bg-accent text-accent-fg" : off ? "border-ink-600 text-fg-muted" : "border-line")} aria-hidden>
                        {(on || p.sent) && <Check className="h-4 w-4" />}
                      </span>
                    </label>
                  </li>
                );
              })}
              {!list.length && <li className="px-2 py-3 text-sm text-fg-muted">No friend by that name.</li>}
            </ul>
            {full && <p className="mt-1 text-xs text-fg-muted">{MOST_PEOPLE} people at a time.</p>}
          </fieldset>
          <div>
            <label htmlFor="send-song-note" className="field-label">
              Add a few words <span className="ml-1 font-normal text-fg-subtle">(optional)</span>
            </label>
            <textarea id="send-song-note" rows={2} maxLength={MOST_WORDS} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Listen to the second verse" className="input min-h-[64px] resize-y" />
          </div>
          <FormError message={error} />
          <Button type="submit" className="w-full" loading={busy}>
            {!busy && <Send className="h-4 w-4" aria-hidden />} {picked.length > 1 ? `Send to ${picked.length} people` : "Send"}
          </Button>
          <p className="text-center text-xs text-fg-muted">
            It goes to your private messages with them. <GuideLink to="send-a-song">Who can I send to?</GuideLink>
          </p>
        </>
      )}
    </form>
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
          <SendSongPanel song={song} onDone={close} />
        </Modal>
      )}
    </>
  );
}
