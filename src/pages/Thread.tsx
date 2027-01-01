import { useEffect, useRef } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { UserX } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { THREAD_SELECT } from "../lib/selects";
import { sendSong } from "../lib/features/sendSong";
import type { Message, Profile, Song } from "../lib/types";
import { displayName, formatDate, formatDateTime } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { useTitle } from "../hooks/useDocumentTitle";
import { Avatar } from "../components/Avatar";
import { ReportButton } from "../components/ReportButton";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { ButtonLink, cx } from "../components/ui";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { BlockButton } from "../components/CollabFinding";
import { MessageBox } from "../components/send/MessageBox";
import { SongInMessage } from "../components/send/SongInMessage";
import { MessageMenus } from "../components/talk/MessageMenu";
import { Marks, MessageRow, MoreButton, Quote, TalkHint } from "../components/talk/MessageRow";
import { SeenLine, SeenNews, useSeenOn } from "../components/talk/Seen";
import { TalkProvider, useTalk, type TalkItem } from "../components/talk/useTalk";
import { answerMessage, foldMarks } from "../lib/features/messageActions";
import { seenBetween } from "../lib/features/new/seen";

export default function ThreadPage() {
  const { handle = "" } = useParams();
  const { user } = useAuth();
  const qc = useQueryClient();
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
  const talk = useTalk("dm", Boolean(me), (what) => {
    if (what !== "react") void qc.invalidateQueries({ queryKey: ["inbox"] });
    return qc.invalidateQueries({ queryKey: ["thread", me, other?.id] });
  });
  const items = new Map(
    messages.map((m): [string, TalkItem] => [m.id, { id: m.id, body: m.body, mine: m.sender_id === me, name: displayName(m.sender_id === me ? null : other), hasSong: m.has_song, gone: Boolean(m.deleted_at), marks: foldMarks(m.reactions, me) }]),
  );
  const seenOn = useSeenOn();
  const seen = seenOn ? seenBetween(messages, me) : null;
  // The newest one, not just whether there is one: with "Seen" off, what you read keeps no time on it.
  const unreadFromOther = messages.filter((m) => m.sender_id === other?.id && !m.read_at).at(-1)?.id;

  // Mark as read on open and whenever new unread messages arrive.
  useEffect(() => {
    if (!other || !me || !unreadFromOther) return;
    supabase
      .rpc("mark_read", { p_other: other.id })
      .then(({ error }) => {
        if (!error) {
          void qc.invalidateQueries({ queryKey: ["waiting"] });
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

  const send = async (text: string, song: Song | null): Promise<string | null> => {
    if (!other || !me) return null;
    if (talk.replyTo) {
      await answerMessage("dm", other.id, text, song?.id ?? null, talk.replyTo.id);
    } else if (song) {
      const why = (await sendSong(song.id, [other.id], text)).refused[0]?.why;
      if (why) return why;
    } else {
      const { error } = await supabase.from("messages").insert({ sender_id: me, recipient_id: other.id, body: text });
      if (error) return friendlyError(error);
    }
    await qc.invalidateQueries({ queryKey: ["thread", me, other.id] });
    void qc.invalidateQueries({ queryKey: ["inbox"] });
    return null;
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
    <TalkProvider value={talk}>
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

          <div className="relative flex-1 overflow-y-auto overflow-x-hidden px-4 py-5 sm:px-5" aria-live="polite">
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
                  const item = items.get(m.id)!;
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
                      {m.deleted_at ? (
                        <p className={cx("py-1 text-sm italic text-fg-muted", mine && "text-right")} title={formatDateTime(m.created_at)}>
                          {mine ? "You deleted a message" : `${displayName(other)} deleted a message`}
                        </p>
                      ) : (
                        <MessageRow item={item} side={mine ? "end" : "start"}>
                          {m.has_song && <SongInMessage song={m.song} />}
                          <div className={cx("flex max-w-full items-center gap-1", mine && "flex-row-reverse")}>
                            {/* A song on its own needs no empty bubble, but its line for screen readers stays. */}
                            <div
                              title={formatDateTime(m.created_at)}
                              className={cx(
                                !m.body && !m.reply_to && "sr-only",
                                "min-w-0 max-w-[min(32rem,78vw)] whitespace-pre-line break-words rounded-2xl px-3.5 py-2 text-base leading-relaxed",
                                mine ? "rounded-br-md bg-paper text-accent-fg" : "rounded-bl-md border border-ink-600 bg-ink-800 text-fg",
                              )}
                            >
                              {m.reply_to && <Quote parent={items.get(m.reply_to)} />}
                              <span className="sr-only">{mine ? "You said" : `${displayName(other)} said`}, {formatDateTime(m.created_at)}: {m.has_song ? "a song. " : ""}</span>
                              {m.body}
                            </div>
                            <MoreButton item={item} />
                          </div>
                          {m.edited_at && <span className="text-xs text-fg-muted">Edited</span>}
                          <Marks item={item} />
                          {seen?.has(m.id) && <SeenLine at={seen.get(m.id) ?? null} />}
                        </MessageRow>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <div ref={bottomRef} />
          </div>

          <SeenNews show={seenOn && messages.length > 0} />
          <TalkHint show={messages.length > 0} />
          <MessageBox key={other.id} draftKey={`message:${handle.toLowerCase()}`} onSend={send} />
        </div>
      </div>
      <MessageMenus goneWords={`${displayName(other)} will see that you deleted a message, but not what it said.`} />
    </div>
    </TalkProvider>
  );
}
