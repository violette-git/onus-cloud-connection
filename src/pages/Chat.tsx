import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Hash, MessagesSquare } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { timeAgo } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { chatKeys, lastMessages, linkChatRoom, listChatRooms, type ChatRoom } from "../lib/features/chat";
import { messageAuthor, parseChannelInput, snippet } from "../lib/features/chatLogic";
import { fetchIsRadioAdmin } from "../lib/features/radioStream";
import { DISCORD_INVITE, fetchDiscordWidget, onlineLabel } from "../lib/features/discordWidget";
import { useFlag } from "../lib/flags";
import { PageHeader } from "../components/Cards";
import { EmptyState, ErrorState } from "../components/States";
import { Badge, Button, buttonClass } from "../components/ui";

/** /chat: the chat rooms, each with its newest message. Admins also link rooms to Discord channels here. */
export default function ChatPage() {
  const { user } = useAuth();
  // The owner's "Discord link" switch (feature_flags.discord_link): off hides the "Also on Discord" marks.
  const discordOn = useFlag("discord_link");
  const roomsQ = useQuery({ queryKey: chatKeys.rooms(), queryFn: listChatRooms });
  const rooms = (roomsQ.data ?? []).filter((r) => r.enabled);
  const lastQ = useQuery({
    queryKey: chatKeys.last(rooms.map((r) => r.id).join(",")),
    enabled: rooms.length > 0,
    refetchInterval: 15000,
    queryFn: () => lastMessages(rooms),
  });
  const adminQ = useQuery({ queryKey: ["radio-admin", user?.id], enabled: Boolean(user), queryFn: fetchIsRadioAdmin });

  return (
    <div className="container-onus py-12 sm:py-16">
      <div className="mx-auto max-w-3xl">
        <PageHeader
          eyebrow="Chat"
          title="Chat rooms"
          description="Talk with other AI musicians right here: find collaborators, ask for feedback or just say hi."
        />
        <div className="mt-10">
          {roomsQ.isLoading ? (
            <div className="card divide-y divide-ink-600" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center gap-4 p-4">
                  <div className="skeleton h-10 w-10 rounded-full" />
                  <div className="flex-1">
                    <div className="skeleton h-4 w-1/3" />
                    <div className="skeleton mt-2 h-3 w-2/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : roomsQ.isError ? (
            <ErrorState error={roomsQ.error} onRetry={() => roomsQ.refetch()} />
          ) : rooms.length === 0 ? (
            <EmptyState icon={<MessagesSquare className="h-5 w-5" aria-hidden />} title="No chat rooms yet" body="Rooms will show up here soon." />
          ) : (
            <ul className="card divide-y divide-ink-600 overflow-hidden">
              {rooms.map((r) => {
                const last = lastQ.data?.[r.id] ?? null;
                const who = last ? messageAuthor(last) : null;
                return (
                  <li key={r.id}>
                    <Link to={`/chat/${r.slug}`} className="flex items-center gap-4 px-4 py-4 transition-colors hover:bg-ink-800 sm:px-5">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-ink-500 bg-ink-800 text-fg-soft" aria-hidden>
                        <Hash className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="truncate font-semibold text-fg">
                            {r.name}
                            {discordOn && r.discord_channel_id && (
                              <Badge className="ml-2 align-middle">Also on Discord</Badge>
                            )}
                          </p>
                          {last && <span className="shrink-0 text-xs text-fg-subtle">{timeAgo(last.created_at)}</span>}
                        </div>
                        <p className="mt-0.5 truncate text-sm text-fg-subtle">
                          {last && who ? `${who.name}: ${snippet(last.body, 120)}` : r.about ?? "No messages yet. Say hi."}
                        </p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {!user && rooms.length > 0 && <p className="mt-4 text-sm text-fg-muted">Anyone can read. Sign in to write.</p>}
        </div>
        {discordOn && <p className="mt-6 text-sm text-fg-muted">
          General, Collabs and Feedback on songs are linked with the ONUS Discord, so you can talk from either side.{" "}
          <a href={DISCORD_INVITE} target="_blank" rel="noopener noreferrer" className="font-semibold text-fg underline underline-offset-4 hover:text-accent-text">
            Join the ONUS Discord
          </a>
        </p>}
        {discordOn && <DiscordWidgetCard />}
        {adminQ.data === true && roomsQ.data && <DiscordLinks rooms={roomsQ.data} />}
      </div>
    </div>
  );
}

/**
 * A small live card for the ONUS Discord: people online now and a Join button, read from Discord's
 * public widget.json. Shows nothing when the widget is off or Discord does not answer (the link above stays).
 */
function DiscordWidgetCard() {
  const q = useQuery({ queryKey: ["discord-widget"], queryFn: ({ signal }) => fetchDiscordWidget(signal), staleTime: 60_000, refetchInterval: 120_000, retry: false });
  const w = q.data;
  if (!w) return null;
  return (
    <div className="card mt-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5" data-testid="discord-widget">
      <div className="flex min-w-0 items-center gap-3">
        <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden>
          <span className="absolute inline-flex h-full w-full rounded-full bg-success opacity-60 moving:animate-ping" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-success" />
        </span>
        <p className="min-w-0 truncate text-sm">
          <span className="font-semibold text-fg">{w.name ?? "ONUS Discord"}</span>
          <span className="text-fg-muted"> · {onlineLabel(w.online)}</span>
        </p>
      </div>
      <a href={DISCORD_INVITE} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "sm")}>
        Join
      </a>
    </div>
  );
}

/** Admins only: which Discord channel each room is linked to. */
function DiscordLinks({ rooms }: { rooms: ChatRoom[] }) {
  return (
    <section className="card mt-10 p-5" aria-labelledby="chat-discord-links">
      <h2 id="chat-discord-links" className="text-lg font-bold">
        Discord links (admins)
      </h2>
      <p className="mt-1 text-sm text-fg-muted">
        Paste a channel id from the ONUS Discord server to link a room. Messages then show on both sides. Leave it empty and save to unlink. Setup steps are in
        CHAT-BRIDGE-SETUP.md.
      </p>
      <ul className="mt-4 space-y-4">
        {rooms.map((r) => (
          <LinkRow key={r.id} room={r} />
        ))}
      </ul>
    </section>
  );
}

function LinkRow({ room }: { room: ChatRoom }) {
  const qc = useQueryClient();
  const [value, setValue] = useState(room.discord_channel_id ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const id = `chat-link-${room.slug}`;

  const save = async () => {
    const parsed = parseChannelInput(value);
    if (!parsed.ok) {
      setMsg({ ok: false, text: parsed.error });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      await linkChatRoom(room.id, parsed.value);
      setMsg({ ok: true, text: parsed.value ? "Linked." : "Unlinked." });
      await qc.invalidateQueries({ queryKey: ["chat"] });
    } catch (e) {
      setMsg({ ok: false, text: friendlyError(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <li>
      <label htmlFor={id} className="text-sm font-medium text-fg">
        {room.name}
      </label>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Discord channel id"
          className="input min-w-0 flex-1"
        />
        <Button size="sm" onClick={save} loading={busy}>
          Save
        </Button>
      </div>
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={msg.ok ? "mt-1 text-xs text-fg-muted" : "mt-1 text-xs text-danger"}>
          {msg.text}
        </p>
      )}
    </li>
  );
}
