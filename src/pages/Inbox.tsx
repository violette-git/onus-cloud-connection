import { Suspense, lazy, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { BellOff, Inbox as InboxIcon, Music2, UsersRound } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { MESSAGE_SELECT } from "../lib/selects";
import type { Message, ProfileMini } from "../lib/types";
import { displayName, timeAgo } from "../lib/format";
import { Count } from "../components/alerts/Count";
import { WaitingSwitch } from "../components/alerts/WaitingSwitch";
import { Avatar } from "../components/Avatar";
import { EmptyState, ErrorState } from "../components/States";
import { GroupFace } from "../components/together/GroupFace";
import { Button, ButtonLink, cx } from "../components/ui";
import { quietReads } from "../lib/features/messageActions";
import { groupKeys, groupLine, groupList, groupTitle, type GroupRow } from "../lib/features/groups";

const NewGroup = lazy(() => import("../components/together/NewGroup"));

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
    refetchOnMount: "always",
    queryFn: async () => {
      const me = user!.id;
      const { data, error } = await supabase
        .from("messages")
        .select(MESSAGE_SELECT)
        .or(`sender_id.eq.${me},recipient_id.eq.${me}`)
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      const rows = (data ?? []) as Message[];
      // Read with "Seen" off: the message stays unread for its sender, and only you know better.
      const quiet = rows.some((m) => m.recipient_id === me && !m.read_at) ? await quietReads() : null;
      const byOther = new Map<string, Conversation>();
      for (const m of rows) {
        const mine = m.sender_id === me;
        const otherId = mine ? m.recipient_id : m.sender_id;
        const other = mine ? m.recipient : m.sender;
        if (!other) continue;
        const existing = byOther.get(otherId);
        const isUnread = !mine && !m.read_at && !((quiet?.get(otherId) ?? 0) >= Date.parse(m.created_at)) ? 1 : 0;
        if (existing) existing.unread += isUnread;
        else byOther.set(otherId, { other, last: m, unread: isUnread });
      }
      return [...byOther.values()];
    },
  });
}

/** What was last said in a group, in one line. */
function lastLine(g: GroupRow, me: string | undefined): string {
  const l = g.last;
  if (!l) return "";
  if (l.what !== "say") return groupLine(l, me);
  const who = l.sender?.id === me ? "You" : displayName(l.sender);
  return `${who}: ${l.hidden ? "a message ONUS took away" : l.deleted ? "a deleted message" : [l.has_song ? "a song" : "", l.body].filter(Boolean).join(". ")}`;
}

/** One conversation: who, what was said last, when, and how many you haven't read. */
function Line({ to, face, name, text, at, unread, quiet, group }: { to: string; face: ReactNode; name: string; text: ReactNode; at: string; unread: number; quiet?: boolean; group?: boolean }) {
  const loud = unread > 0 && !quiet;
  return (
    <Link to={to} className="al-row" data-kind="messages" data-new={loud || undefined} data-testid={group ? "group-line" : "talk-line"}>
      {face}
      <span className="min-w-0 flex-1">
        <p className="truncate">
          <b>{name}</b>
        </p>
        <p className={cx("truncate text-[0.95rem]", loud && "font-semibold")}>{text}</p>
      </span>
      <span className="grid shrink-0 justify-items-end gap-1.5">
        <span className="al-when m-0 flex items-center gap-1.5">
          {quiet && <BellOff className="h-3 w-3" aria-label="Quiet" />}
          {timeAgo(at)}
        </span>
        {loud && (
          <>
            <Count n={unread} />
            <span className="sr-only">{unread} unread</span>
          </>
        )}
      </span>
    </Link>
  );
}

export default function InboxPage() {
  const { user } = useAuth();
  const q = useConversations();
  const groups = useQuery({ queryKey: groupKeys.list(user?.id), queryFn: groupList, enabled: Boolean(user), refetchInterval: 5000 });
  const [starting, setStarting] = useState(false);
  // People and groups in one list, the newest first.
  const rows = [
    ...(q.data ?? []).map((c) => ({ at: c.last.created_at, c, g: null })),
    ...(groups.data ?? []).map((g) => ({ at: g.at, c: null, g })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  return (
    <div className="container-onus py-8 sm:py-12">
      <div className="mx-auto max-w-2xl">
        <h1 className="sr-only">Messages</h1>
        <WaitingSwitch on="messages" />
        <div className="mt-4 flex justify-end">
          <Button variant="secondary" size="sm" onClick={() => setStarting(true)}>
            <UsersRound className="h-4 w-4" aria-hidden /> New group
          </Button>
        </div>
        {starting && (
          <Suspense fallback={null}>
            <NewGroup onClose={() => setStarting(false)} />
          </Suspense>
        )}
        <div className="mt-4">
          {q.isLoading || groups.isLoading ? (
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
          ) : q.isError || groups.isError ? (
            <ErrorState error={q.error ?? groups.error} onRetry={() => void (q.isError ? q.refetch() : groups.refetch())} />
          ) : !rows.length ? (
            <EmptyState
              icon={<InboxIcon className="h-5 w-5" aria-hidden />}
              title="No messages yet"
              body="Start a conversation from someone's profile, a pitch or a collab post."
              action={<ButtonLink to="/requests" variant="secondary">Browse requests</ButtonLink>}
            />
          ) : (
            <ul className="al-rows">
              {rows.map(({ c, g }) => {
                if (g)
                  return (
                    <li key={g.id}>
                      <Line group to={`/inbox/g/${g.id}`} face={<GroupFace people={g.people} />} name={groupTitle(g.name, g.people)} text={lastLine(g, user?.id)} at={g.at} unread={g.unread} quiet={g.quiet} />
                    </li>
                  );
                const text = (
                  <>
                    {c.last.sender_id === user?.id ? "You: " : ""}
                    {c.last.deleted_at ? "a deleted message" : null}
                    {c.last.has_song && !c.last.deleted_at && (
                      <>
                        <Music2 className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />
                        {c.last.song ? c.last.song.title : "A song"}
                        {c.last.body ? ". " : ""}
                      </>
                    )}
                    {c.last.body}
                  </>
                );
                return (
                  <li key={c.other.handle}>
                    <Line to={`/inbox/${c.other.handle}`} face={<Avatar profile={c.other} size="md" />} name={displayName(c.other)} text={text} at={c.last.created_at} unread={c.unread} />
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
