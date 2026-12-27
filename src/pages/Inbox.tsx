import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Inbox as InboxIcon, Music2 } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { MESSAGE_SELECT } from "../lib/selects";
import type { Message, ProfileMini } from "../lib/types";
import { displayName, timeAgo } from "../lib/format";
import { Avatar } from "../components/Avatar";
import { PageHeader } from "../components/Cards";
import { EmptyState, ErrorState } from "../components/States";
import { ButtonLink, cx } from "../components/ui";

interface Conversation {
  other: ProfileMini;
  last: Message;
  unread: number;
}

export function useConversations() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["inbox", user?.id],
    enabled: Boolean(user),
    refetchInterval: 5000,
    queryFn: async () => {
      const me = user!.id;
      const { data, error } = await supabase
        .from("messages")
        .select(MESSAGE_SELECT)
        .or(`sender_id.eq.${me},recipient_id.eq.${me}`)
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      const byOther = new Map<string, Conversation>();
      for (const m of (data ?? []) as Message[]) {
        const mine = m.sender_id === me;
        const otherId = mine ? m.recipient_id : m.sender_id;
        const other = mine ? m.recipient : m.sender;
        if (!other) continue;
        const existing = byOther.get(otherId);
        const isUnread = !mine && !m.read_at ? 1 : 0;
        if (existing) existing.unread += isUnread;
        else byOther.set(otherId, { other, last: m, unread: isUnread });
      }
      return [...byOther.values()];
    },
  });
}

export default function InboxPage() {
  const { user } = useAuth();
  const q = useConversations();

  return (
    <div className="container-onus py-12 sm:py-16">
      <div className="mx-auto max-w-3xl">
        <PageHeader eyebrow="Inbox" title="Messages" description="Private conversations, and the songs you and your friends send each other." />
        <div className="mt-10">
          {q.isLoading ? (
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
          ) : q.isError ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : !q.data?.length ? (
            <EmptyState
              icon={<InboxIcon className="h-5 w-5" aria-hidden />}
              title="No messages yet"
              body="Start a conversation from someone's profile, a pitch or a collab post."
              action={<ButtonLink to="/requests" variant="secondary">Browse requests</ButtonLink>}
            />
          ) : (
            <ul className="card divide-y divide-ink-600 overflow-hidden">
              {q.data.map((c) => {
                const mine = c.last.sender_id === user?.id;
                return (
                  <li key={c.other.handle}>
                    <Link to={`/inbox/${c.other.handle}`} className="flex items-center gap-4 px-4 py-4 transition-colors hover:bg-ink-800 sm:px-5">
                      <div className="relative">
                        <Avatar profile={c.other} size="md" />
                        {c.unread > 0 && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-accent ring-2 ring-ink-850" aria-label="Unread" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <p className={cx("truncate", c.unread > 0 ? "font-semibold text-fg" : "font-medium text-fg-soft")}>{displayName(c.other)}</p>
                          <span className="shrink-0 text-xs text-fg-subtle">{timeAgo(c.last.created_at)}</span>
                        </div>
                        <p className={cx("mt-0.5 truncate text-sm", c.unread > 0 ? "text-fg-soft" : "text-fg-subtle")}>
                          {mine ? "You: " : ""}
                          {c.last.has_song && (
                            <>
                              <Music2 className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />
                              {c.last.song ? c.last.song.title : "A song"}
                              {c.last.body ? ". " : ""}
                            </>
                          )}
                          {c.last.body}
                        </p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
