import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CornerUpLeft, EyeOff, Hash, Send, Trash2, X } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useDraft } from "../hooks/useDraft";
import { useTitle } from "../hooks/useDocumentTitle";
import { supabase } from "../lib/supabase";
import { formatDate, formatDateTime, timeAgo } from "../lib/format";
import { friendlyError } from "../lib/errors";
import {
  chatKeys,
  deleteChatMessage,
  getChatRoom,
  hideChatMessage,
  listChatMessages,
  pokeChatBridge,
  reportChatMessage,
  sendChatMessage,
  type ChatMessage,
} from "../lib/features/chat";
import { CHAT_MAX, CHAT_SYNC_MS, composerError, enterSends, messageAuthor, snippet, visibleMessages } from "../lib/features/chatLogic";
import { fetchIsRadioAdmin } from "../lib/features/radioStream";
import { useFlag } from "../lib/flags";
import { CHAT_THEMES, bubbleColor, nameColor, useChatTheme } from "../lib/features/chatThemes";
import { listBlocks } from "../lib/features/collabFinding";
import { Avatar } from "../components/Avatar";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { ConfirmDialog } from "../components/Dialog";
import { ReportButton } from "../components/ReportButton";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { Button, ButtonLink } from "../components/ui";

/** Keep the room fresh: realtime for new and edited messages, and a sync with Discord every 10 s while visible. */
function useRoomLive(roomId: string | undefined, slug: string, onChange: () => void) {
  const cb = useRef(onChange);
  cb.current = onChange;

  useEffect(() => {
    if (!roomId || typeof window === "undefined") return;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    try {
      channel = supabase.channel(`chat-${roomId}-${Date.now()}`);
      const handler = () => cb.current();
      channel.on("postgres_changes" as never, { event: "INSERT", schema: "public", table: "chat_messages", filter: `room_id=eq.${roomId}` } as never, handler as never);
      channel.on("postgres_changes" as never, { event: "UPDATE", schema: "public", table: "chat_messages", filter: `room_id=eq.${roomId}` } as never, handler as never);
      channel.subscribe();
    } catch {
      channel = null;
    }
    // A removed message stops being visible, so the subscription above never reports it: the database sends this note.
    let gone: ReturnType<typeof supabase.channel> | null = null;
    try {
      gone = supabase.channel(`chat-room-${roomId}`);
      gone.on("broadcast", { event: "gone" }, () => cb.current()).subscribe();
    } catch {
      gone = null;
    }
    return () => {
      for (const c of [channel, gone]) if (c) void supabase.removeChannel(c).catch(() => undefined);
    };
  }, [roomId]);

  useEffect(() => {
    if (!roomId || typeof window === "undefined") return;
    let stopped = false;
    const tick = async () => {
      if (document.visibilityState !== "visible") return;
      await pokeChatBridge(slug);
      if (!stopped) cb.current();
    };
    void tick();
    const timer = window.setInterval(() => void tick(), CHAT_SYNC_MS);
    const onVisible = () => document.visibilityState === "visible" && void tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [roomId, slug]);
}

export default function ChatRoomPage() {
  const { slug = "" } = useParams();
  const { user } = useAuth();
  // The owner's "Discord link" switch (feature_flags.discord_link): off hides the Discord bridge mentions here.
  const discordOn = useFlag("discord_link");
  const location = useLocation();
  const qc = useQueryClient();
  const validSlug = /^[a-z0-9][a-z0-9-]{1,39}$/.test(slug);

  const roomQ = useQuery({ queryKey: chatKeys.room(slug), enabled: validSlug, queryFn: () => getChatRoom(slug) });
  const room = roomQ.data;
  useTitle(room ? `${room.name} chat` : null);
  const msgsQ = useQuery({
    queryKey: chatKeys.messages(room?.id),
    enabled: Boolean(room?.id),
    refetchInterval: 30000,
    queryFn: () => listChatMessages(room!.id),
  });
  const blocksQ = useQuery({ queryKey: ["collab-find", "blocks", user?.id], enabled: Boolean(user), queryFn: () => listBlocks(user!.id) });
  const adminQ = useQuery({ queryKey: ["radio-admin", user?.id], enabled: Boolean(user), queryFn: fetchIsRadioAdmin });
  const isAdmin = adminQ.data === true;

  const refresh = () => void qc.invalidateQueries({ queryKey: chatKeys.messages(room?.id) });
  useRoomLive(room?.id, slug, refresh);

  const blocked = useMemo(() => new Set((blocksQ.data ?? []).map((b) => b.blocked_id)), [blocksQ.data]);
  const messages = useMemo(() => visibleMessages(msgsQ.data ?? [], blocked), [msgsQ.data, blocked]);
  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);

  const [body, setBody, draft] = useDraft(`chat:${slug}`, "");
  const [theme, setTheme] = useChatTheme();
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<ChatMessage | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const lastCount = useRef(0);

  // Keep the newest message in view.
  useEffect(() => {
    if (messages.length !== lastCount.current) {
      bottomRef.current?.scrollIntoView({ block: "end", behavior: lastCount.current === 0 ? "auto" : "smooth" });
      lastCount.current = messages.length;
    }
  }, [messages.length]);

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!room || !user) return;
    const problem = composerError(body);
    if (problem) {
      setSendError(problem);
      return;
    }
    setSending(true);
    setSendError(null);
    try {
      await sendChatMessage(room.id, user.id, body, replyTo?.id ?? null);
      if (room.discord_channel_id) void pokeChatBridge(room.slug, true);
      draft.clear();
      setReplyTo(null);
      await qc.invalidateQueries({ queryKey: chatKeys.messages(room.id) });
      void qc.invalidateQueries({ queryKey: ["chat", "last"] });
    } catch (err) {
      setSendError(friendlyError(err));
    } finally {
      setSending(false);
    }
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (enterSends({ key: e.key, shiftKey: e.shiftKey, isComposing: e.nativeEvent.isComposing })) {
      e.preventDefault();
      void send();
    }
  };

  const confirmRemove = async () => {
    if (!removing) return;
    setRemoveBusy(true);
    setRemoveError(null);
    try {
      await deleteChatMessage(removing.id);
      if (room?.discord_channel_id) void pokeChatBridge(room.slug, true);
      setRemoving(null);
      refresh();
    } catch (err) {
      setRemoveError(friendlyError(err));
    } finally {
      setRemoveBusy(false);
    }
  };

  const hide = async (m: ChatMessage) => {
    try {
      await hideChatMessage(m.id, true);
      if (room?.discord_channel_id) void pokeChatBridge(room.slug, true);
      refresh();
    } catch {
      /* the message stays; an admin can try again */
    }
  };

  const back = <Breadcrumbs trail={[{ to: "/chat", label: "Chat" }]} current={room?.name} />;

  if (roomQ.isLoading) return <PageLoading />;
  if (roomQ.isError)
    return (
      <div className="container-onus py-12">
        {back}
        <ErrorState className="mt-6" error={roomQ.error} onRetry={() => roomQ.refetch()} />
      </div>
    );
  if (!room || !room.enabled)
    return (
      <div className="container-onus py-12">
        {back}
        <EmptyState className="mt-6" icon={<Hash className="h-5 w-5" aria-hidden />} title="That chat room was not found" action={<ButtonLink to="/chat">All chat rooms</ButtonLink>} />
      </div>
    );

  let lastDay = "";

  return (
    <div className="container-onus py-6 sm:py-10">
      <div className="mx-auto flex max-w-3xl flex-col">
        {back}
        <div data-chatbox="" className="card mt-4 flex h-[calc(100dvh-11rem)] min-h-[360px] flex-col overflow-hidden sm:h-[calc(100dvh-13rem)]">
          <header className="border-b border-ink-600 px-4 py-3 sm:px-5">
            <h1 className="flex items-center gap-2 text-lg font-bold">
              <Hash className="h-5 w-5 text-fg-subtle" aria-hidden /> {room.name}
            </h1>
            {room.about && <p className="mt-0.5 text-sm text-fg-muted">{room.about}</p>}
            {discordOn && room.discord_channel_id && (
              <p className="mt-1 text-xs text-fg-subtle">This room is linked to the ONUS Discord server. Messages here also show on Discord.</p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label="Chat colors">
              <span className="text-xs text-fg-subtle">Colors</span>
              {CHAT_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTheme(t.id)}
                  aria-pressed={theme.id === t.id}
                  className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring ${
                    theme.id === t.id ? "border-accent text-fg" : "border-ink-500 text-fg-muted hover:text-fg"
                  }`}
                >
                  <span className="flex h-4 w-4 overflow-hidden rounded-full border border-ink-500" aria-hidden>
                    <span className="h-full w-1/2" style={{ background: t.bubble }} />
                    <span className="h-full w-1/2" style={{ background: t.names[0] }} />
                  </span>
                  {t.label}
                </button>
              ))}
            </div>
          </header>

          <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5" aria-live="polite" style={{ background: theme.bg, color: theme.text }}>
            {msgsQ.isLoading ? (
              <div className="space-y-3" aria-busy="true">
                <div className="skeleton h-10 w-2/3" />
                <div className="skeleton h-10 w-1/2" />
              </div>
            ) : msgsQ.isError ? (
              <ErrorState compact error={msgsQ.error} onRetry={() => msgsQ.refetch()} />
            ) : messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <p className="font-medium">No messages yet</p>
                <p className="mt-1 max-w-sm text-sm" style={{ color: theme.muted }}>Start the conversation. Be kind, and keep it about the music.</p>
              </div>
            ) : (
              <ul className="space-y-3">
                {messages.map((m) => {
                  const who = messageAuthor(m);
                  const mine = Boolean(user && m.source === "onus" && m.author_id === user.id);
                  const color = nameColor(theme, who.profileHandle ?? `discord:${who.name}`);
                  const edge = mine ? theme.mineEdge : who.fromDiscord ? theme.discord : color;
                  const parent = m.reply_to ? byId.get(m.reply_to) : undefined;
                  const day = formatDate(m.created_at);
                  const divider = day !== lastDay;
                  lastDay = day;
                  return (
                    <li key={m.id}>
                      {divider && (
                        <div className="my-3 flex items-center gap-3 text-xs" style={{ color: theme.muted }}>
                          <span className="h-px flex-1" style={{ background: theme.border }} />
                          {day}
                          <span className="h-px flex-1" style={{ background: theme.border }} />
                        </div>
                      )}
                      <div className="group flex gap-3">
                        {who.profileHandle ? (
                          <Link to={`/u/${who.profileHandle}`} className="shrink-0 rounded-full" tabIndex={-1} aria-hidden>
                            <Avatar profile={who.avatar} size="sm" />
                          </Link>
                        ) : (
                          <Avatar profile={who.avatar} size="sm" />
                        )}
                        <div
                          className="min-w-0 flex-1 rounded-lg border border-l-4 px-3 py-2"
                          style={{ background: bubbleColor(theme, mine, color), borderColor: theme.border, borderLeftColor: edge }}
                        >
                          {parent && (
                            <p className="mb-0.5 truncate text-xs" style={{ color: theme.muted }}>
                              <CornerUpLeft className="mr-1 inline h-3 w-3" aria-hidden />
                              Replying to {messageAuthor(parent).name}: {snippet(parent.body, 60)}
                            </p>
                          )}
                          <div className="flex flex-wrap items-baseline gap-x-2">
                            {who.profileHandle ? (
                              <Link to={`/u/${who.profileHandle}`} className="font-semibold hover:underline" style={{ color }}>
                                {who.name}
                              </Link>
                            ) : (
                              <span className="font-semibold" style={{ color }}>{who.name}</span>
                            )}
                            {mine && (
                              <span className="font-mono text-[10px] font-semibold uppercase tracking-wide" style={{ color: theme.muted }}>
                                You
                              </span>
                            )}
                            {discordOn && who.fromDiscord && (
                              <span className="rounded-sm border px-1.5 font-mono text-[10px] font-semibold leading-4" style={{ color: theme.discord, borderColor: theme.discord }}>
                                Discord
                              </span>
                            )}
                            <time dateTime={m.created_at} title={formatDateTime(m.created_at)} className="text-xs" style={{ color: theme.muted }}>
                              {timeAgo(m.created_at)}
                            </time>
                            {m.edited_at && <span className="text-xs" style={{ color: theme.muted }}>(edited)</span>}
                          </div>
                          <p className="whitespace-pre-line break-words text-base leading-relaxed" style={{ color: theme.text }}>{m.body}</p>
                          {user && (
                            <div className="chat-actions -mx-2 mt-1 flex flex-wrap gap-1 text-xs" style={{ color: theme.muted }}>
                              <button type="button" className="btn-quiet" onClick={() => {
                                setReplyTo(m);
                                inputRef.current?.focus();
                              }}>
                                <CornerUpLeft className="h-3.5 w-3.5" aria-hidden /> Reply
                              </button>
                              {mine ? (
                                <button type="button" className="btn-quiet" onClick={() => setRemoving(m)}>
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete
                                </button>
                              ) : (
                                <ReportButton onSend={(reason) => reportChatMessage(m.id, reason)} />
                              )}
                              {isAdmin && !mine && (
                                <button type="button" className="btn-quiet" onClick={() => void hide(m)}>
                                  <EyeOff className="h-3.5 w-3.5" aria-hidden /> Hide
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <div ref={bottomRef} />
          </div>

          {user ? (
            <form onSubmit={send} className="border-t border-ink-600 p-3 sm:p-4">
              {replyTo && (
                <div className="mb-2 flex items-center justify-between gap-2 rounded-md bg-ink-800 px-3 py-1.5 text-xs text-fg-muted">
                  <span className="truncate">
                    Replying to {messageAuthor(replyTo).name}: {snippet(replyTo.body, 60)}
                  </span>
                  <button type="button" className="btn-quiet" onClick={() => setReplyTo(null)} aria-label="Cancel reply">
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </div>
              )}
              {sendError && (
                <p role="alert" className="mb-2 text-xs text-danger">
                  {sendError}
                </p>
              )}
              <div className="flex items-end gap-2">
                <label htmlFor="chat-body" className="sr-only">
                  Message
                </label>
                <textarea
                  id="chat-body"
                  ref={inputRef}
                  rows={1}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  onKeyDown={onKey}
                  onFocus={() => window.setTimeout(() => inputRef.current?.scrollIntoView({ block: "nearest" }), 300)}
                  maxLength={CHAT_MAX}
                  enterKeyHint="send"
                  placeholder={`Message ${room.name}`}
                  className="input max-h-40 min-h-[44px] flex-1 resize-none py-2.5"
                />
                <Button type="submit" className="h-11 shrink-0" disabled={!body.trim()} loading={sending}>
                  {!sending && <Send className="h-4 w-4" aria-hidden />} Send
                </Button>
              </div>
              <p className="mt-1.5 hidden text-xs text-fg-subtle sm:block">Enter to send, Shift and Enter for a new line.</p>
            </form>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ink-600 p-3 sm:p-4">
              <p className="text-sm text-fg-muted">Sign in to join the conversation.</p>
              <ButtonLink to={`/auth?next=${encodeURIComponent(location.pathname)}`} size="sm">
                Sign in
              </ButtonLink>
            </div>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={Boolean(removing)}
        onClose={() => {
          setRemoving(null);
          setRemoveError(null);
        }}
        onConfirm={() => void confirmRemove()}
        title="Delete this message?"
        description={discordOn && room.discord_channel_id ? "It goes away here and on Discord." : "It goes away for everyone."}
        confirmLabel="Delete"
        danger
        loading={removeBusy}
        error={removeError}
      />
    </div>
  );
}
