import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Music2, Send, UserX, X } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useDraft } from "../hooks/useDraft";
import { supabase } from "../lib/supabase";
import { THREAD_SELECT } from "../lib/selects";
import { sendSong } from "../lib/features/sendSong";
import type { Message, Profile, Song } from "../lib/types";
import { LIMITS } from "../lib/constants";
import { displayName, formatDate, formatDateTime } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { useTitle } from "../hooks/useDocumentTitle";
import { Avatar } from "../components/Avatar";
import { ReportButton } from "../components/ReportButton";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { Button, ButtonLink, cx } from "../components/ui";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { BlockButton } from "../components/CollabFinding";
import { SongChooser } from "../components/send/SongChooser";
import { SongInMessage } from "../components/send/SongInMessage";

export default function ThreadPage() {
  const { handle = "" } = useParams();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [body, setBody, draft] = useDraft(`message:${handle.toLowerCase()}`, "");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  /** A song that goes with the next message. */
  const [song, setSong] = useState<Song | null>(null);
  const [choosing, setChoosing] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastCount = useRef(0);

  const otherQ = useQuery({
    queryKey: ["profile", handle.toLowerCase()],
    enabled: /^[A-Za-z0-9_]{1,40}$/.test(handle),
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("handle", handle).maybeSingle();
      if (error) throw error;
      return data as Profile | null;
    },
  });
  const other = otherQ.data;
  useTitle(other ? `Messages with ${displayName(other)}` : null);
  const me = user?.id;

  const threadQ = useQuery({
    queryKey: ["thread", me, other?.id],
    enabled: Boolean(me && other && other.id !== me),
    refetchInterval: 5000,
    queryFn: async () => {
      const o = other!.id;
      const { data, error } = await supabase
        .from("messages")
        .select(THREAD_SELECT)
        .or(`and(sender_id.eq.${me},recipient_id.eq.${o}),and(sender_id.eq.${o},recipient_id.eq.${me})`)
        .order("created_at", { ascending: true })
        .limit(500);
      if (error) throw error;
      return (data ?? []) as unknown as Message[];
    },
  });
  const messages = threadQ.data ?? [];
  const unreadFromOther = messages.some((m) => m.sender_id === other?.id && !m.read_at);

  // Mark as read on open and whenever new unread messages arrive.
  useEffect(() => {
    if (!other || !me || !unreadFromOther) return;
    supabase
      .rpc("mark_read", { p_other: other.id })
      .then(({ error }) => {
        if (!error) {
          void qc.invalidateQueries({ queryKey: ["unread"] });
          void qc.invalidateQueries({ queryKey: ["inbox"] });
        }
      });
  }, [other, me, unreadFromOther, qc]);

  // Keep the newest message in view.
  useEffect(() => {
    if (messages.length !== lastCount.current) {
      bottomRef.current?.scrollIntoView({ block: "end", behavior: lastCount.current === 0 ? "auto" : "smooth" });
      lastCount.current = messages.length;
    }
  }, [messages.length]);

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    const text = body.trim();
    if ((!text && !song) || !other || !me) return;
    if (text.length > LIMITS.messageBody.max) {
      setSendError(`Keep messages under ${LIMITS.messageBody.max} characters.`);
      return;
    }
    setSending(true);
    setSendError(null);
    let trouble: string | null = null;
    if (song) {
      try {
        trouble = (await sendSong(song.id, [other.id], text)).refused[0]?.why ?? null;
      } catch (err) {
        trouble = friendlyError(err);
      }
    } else {
      const { error } = await supabase.from("messages").insert({ sender_id: me, recipient_id: other.id, body: text });
      if (error) trouble = friendlyError(error);
    }
    setSending(false);
    if (trouble) {
      setSendError(trouble);
      return;
    }
    setSong(null);
    draft.clear();
    await qc.invalidateQueries({ queryKey: ["thread", me, other.id] });
    void qc.invalidateQueries({ queryKey: ["inbox"] });
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  };

  const back = <Breadcrumbs trail={[{ to: "/inbox", label: "Inbox" }]} current={other ? `Messages with ${displayName(other)}` : undefined} />;

  if (otherQ.isLoading) return <PageLoading />;
  if (otherQ.isError)
    return (
      <div className="container-onus py-12">
        {back}
        <ErrorState className="mt-6" error={otherQ.error} onRetry={() => otherQ.refetch()} />
      </div>
    );
  if (!other)
    return (
      <div className="container-onus py-12">
        {back}
        <EmptyState className="mt-6" icon={<UserX className="h-5 w-5" aria-hidden />} title="No one goes by that handle" action={<ButtonLink to="/inbox">Back to inbox</ButtonLink>} />
      </div>
    );
  if (other.id === me)
    return (
      <div className="container-onus py-12">
        {back}
        <EmptyState className="mt-6" icon={<UserX className="h-5 w-5" aria-hidden />} title="That is you" body="You cannot message yourself." action={<ButtonLink to="/inbox">Back to inbox</ButtonLink>} />
      </div>
    );

  // Group by day for date dividers.
  let lastDay = "";

  return (
    <div className="container-onus py-8 sm:py-12">
      <div className="mx-auto flex max-w-3xl flex-col">
        {back}
        <div data-chatbox="" className="card mt-4 flex h-[calc(100dvh-13rem)] min-h-[420px] flex-col overflow-hidden">
          <header className="flex items-center justify-between gap-3 border-b border-ink-600 px-4 py-3 sm:px-5">
            <Link to={`/u/${other.handle}`} className="flex min-w-0 items-center gap-3 rounded-md hover:opacity-90">
              <Avatar profile={other} size="md" />
              <span className="min-w-0">
                <span className="block truncate font-medium text-fg">{displayName(other)}</span>
                <span className="block truncate text-xs text-fg-subtle">@{other.handle}</span>
              </span>
            </Link>
            <span className="-mr-2 flex shrink-0 items-center sm:gap-2">
              {me && <BlockButton userId={me} otherId={other.id} name={displayName(other)} />}
              <ReportButton targetType="profile" targetId={other.id} />
            </span>
          </header>

          <div className="relative flex-1 overflow-y-auto px-4 py-5 sm:px-5" aria-live="polite">
            {threadQ.isLoading ? (
              <div className="space-y-3">
                <div className="skeleton h-10 w-2/3" />
                <div className="skeleton ml-auto h-10 w-1/2" />
              </div>
            ) : threadQ.isError ? (
              <ErrorState compact error={threadQ.error} onRetry={() => threadQ.refetch()} />
            ) : messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <Avatar profile={other} size="lg" />
                <p className="mt-4 font-medium">Start a conversation with {displayName(other)}</p>
                <p className="mt-1 max-w-sm text-sm text-fg-muted">Say hello, share an idea or ask about a song. Be kind, and keep it about the music.</p>
              </div>
            ) : (
              <ul className="space-y-2">
                {messages.map((m) => {
                  const mine = m.sender_id === me;
                  const day = formatDate(m.created_at);
                  const divider = day !== lastDay;
                  lastDay = day;
                  return (
                    <li key={m.id}>
                      {divider && (
                        <div className="my-4 flex items-center gap-3 text-xs text-fg-subtle">
                          <span className="h-px flex-1 bg-ink-600" />
                          {day}
                          <span className="h-px flex-1 bg-ink-600" />
                        </div>
                      )}
                      <div className={cx("flex flex-col gap-1.5", mine ? "items-end" : "items-start")}>
                        {m.has_song && <SongInMessage song={m.song} />}
                        {/* A song on its own needs no empty bubble, but its line for screen readers stays. */}
                        <div
                          title={formatDateTime(m.created_at)}
                          className={cx(
                            !m.body && "sr-only",
                            "max-w-[85%] whitespace-pre-line break-words rounded-2xl px-3.5 py-2 text-base leading-relaxed sm:max-w-[75%]",
                            mine ? "rounded-br-md bg-paper text-accent-fg" : "rounded-bl-md border border-ink-600 bg-ink-800 text-fg",
                          )}
                        >
                          <span className="sr-only">{mine ? "You said" : `${displayName(other)} said`}, {formatDateTime(m.created_at)}: {m.has_song ? "a song. " : ""}</span>
                          {m.body}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <div ref={bottomRef} />
          </div>

          <form onSubmit={send} className="border-t border-ink-600 p-3 sm:p-4">
            {sendError && (
              <p role="alert" className="mb-2 text-xs text-danger">
                {sendError}
              </p>
            )}
            {song && (
              <div className="mb-2 flex items-center gap-2 rounded-card border border-accent/50 bg-accent-soft py-1 pl-3 pr-1 text-sm" data-testid="song-to-go">
                <Music2 className="h-4 w-4 shrink-0 text-accent-text" aria-hidden />
                <span className="min-w-0 flex-1 truncate font-medium text-fg">{song.title}</span>
                <button type="button" onClick={() => setSong(null)} aria-label={`Leave out ${song.title}`} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-fg-muted hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </div>
            )}
            <div className="flex items-end gap-2">
              <Button variant="secondary" className="h-11 w-11 shrink-0 !px-0" onClick={() => setChoosing(true)} aria-label="Add a song" data-tip="Add a song" data-tip-align="start">
                <Music2 className="h-5 w-5" aria-hidden />
              </Button>
              <label htmlFor="message-body" className="sr-only">
                Message
              </label>
              <textarea
                id="message-body"
                rows={1}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                onKeyDown={onKey}
                maxLength={LIMITS.messageBody.max}
                placeholder="Write a message"
                className="input max-h-40 min-h-[44px] min-w-0 flex-1 resize-none py-2.5"
              />
              <Button type="submit" className="relative h-11 shrink-0" disabled={!body.trim() && !song} loading={sending}>
                {!sending && <Send className="h-4 w-4" aria-hidden />}
                {/* On a narrow phone the room goes to the words. */}
                <span className="max-[420px]:sr-only">Send</span>
              </Button>
            </div>
            <p className="mt-1.5 hidden text-xs text-fg-subtle sm:block">Enter to send, Shift and Enter for a new line.</p>
          </form>
          {choosing && (
            <SongChooser
              onClose={() => setChoosing(false)}
              onPick={(s) => {
                setSong(s);
                setSendError(null);
                setChoosing(false);
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
