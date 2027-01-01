import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BellOff, Users } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { MessageBox } from "../components/send/MessageBox";
import { SongInMessage } from "../components/send/SongInMessage";
import { MessageMenus } from "../components/talk/MessageMenu";
import { Marks, MessageRow, MoreButton, Quote, TalkHint } from "../components/talk/MessageRow";
import { SeenByLine, SeenNews, useSeenOn } from "../components/talk/Seen";
import { TalkProvider, useTalk, type TalkItem } from "../components/talk/useTalk";
import { GroupFace } from "../components/together/GroupFace";
import { GroupSettings } from "../components/together/GroupSettings";
import { Button, ButtonLink, cx } from "../components/ui";
import { useTitle } from "../hooks/useDocumentTitle";
import { groupKeys, groupLine, groupLook, groupReport, groupSay, groupTitle, mergeTalk, type GroupTalk } from "../lib/features/groups";
import { answerMessage } from "../lib/features/messageActions";
import { seenInGroup } from "../lib/features/new/seen";
import { displayName, formatDate, formatDateTime } from "../lib/format";

/** One group: what everyone said, and who is in it. */
export default function GroupChatPage() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const me = user?.id;
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastOne = useRef<string | null>(null);
  const key = groupKeys.talk(me, id);
  const real = /^[0-9a-f-]{36}$/i.test(id);

  const q = useQuery({
    queryKey: key,
    enabled: Boolean(me && real),
    refetchInterval: (x) => (x.state.error ? false : 5000),
    retry: 1,
    queryFn: async () => {
      const was = qc.getQueryData<GroupTalk>(key);
      const now = mergeTalk(was, await groupLook(id, was?.messages.at(-1)?.created_at ?? null));
      const newest = now.messages.at(-1)?.id;
      if (newest !== was?.messages.at(-1)?.id) {
        // Looking marked it as seen: the number and the inbox follow.
        void qc.invalidateQueries({ queryKey: ["waiting"] });
        void qc.invalidateQueries({ queryKey: ["groups"] });
      }
      return now;
    },
  });
  const talk = q.data;
  const others = (talk?.people ?? []).filter((p) => p.id !== me);
  const title = talk ? groupTitle(talk.group.name, others) : null;
  useTitle(title);
  const messages = talk?.messages ?? [];
  const newest = messages.at(-1)?.id ?? null;

  // Keep the newest message in view.
  useEffect(() => {
    if (!newest || newest === lastOne.current) return;
    bottomRef.current?.scrollIntoView({ block: "end", behavior: lastOne.current ? "smooth" : "auto" });
    lastOne.current = newest;
  }, [newest]);

  const refresh = useCallback(() => qc.invalidateQueries({ queryKey: ["group"] }), [qc]);
  const gone = useCallback(() => {
    navigate("/inbox", { replace: true });
    qc.removeQueries({ queryKey: ["group"] });
    void qc.invalidateQueries({ queryKey: ["groups"] });
    void qc.invalidateQueries({ queryKey: ["waiting"] });
  }, [navigate, qc]);

  const acts = useTalk("group", Boolean(me), (what) => {
    if (what !== "react") void qc.invalidateQueries({ queryKey: ["groups"] });
    return refresh();
  });
  const items = new Map(
    messages.filter((m) => m.what === "say" && !m.hidden).map((m): [string, TalkItem] => [m.id, { id: m.id, body: m.body, mine: m.sender?.id === me, name: displayName(m.sender), hasSong: m.has_song, gone: m.deleted, marks: m.marks ?? [] }]),
  );

  const seenOn = useSeenOn();
  const mineNow = seenOn ? messages.filter((m) => m.what === "say" && m.sender?.id === me && !m.hidden && !m.deleted).at(-1) : undefined;
  const seen = mineNow && talk ? seenInGroup(talk.people, me, mineNow.created_at) : null;

  const back = <Breadcrumbs trail={[{ to: "/inbox", label: "Inbox" }]} current={title ?? undefined} />;
  if (q.isLoading) return <PageLoading />;
  if (!talk) {
    const out = !real || /not in this group/i.test((q.error as { message?: string } | null)?.message ?? "");
    return (
      <div className="container-onus py-12">
        {back}
        {out ? (
          <EmptyState className="mt-6" icon={<Users className="h-5 w-5" aria-hidden />} title="You're not in this group" body="The group is gone, or you're not one of its people." action={<ButtonLink to="/inbox">Back to inbox</ButtonLink>} />
        ) : (
          <ErrorState className="mt-6" error={q.error} onRetry={() => void q.refetch()} />
        )}
      </div>
    );
  }

  let lastDay = "";
  let lastSender: string | null = null;
  return (
    <TalkProvider value={acts}>
    <div className="container-onus py-8 sm:py-12">
      <div className="mx-auto flex max-w-3xl flex-col">
        {back}
        <div data-chatbox="" data-testid="group" className="card mt-4 flex h-[calc(100dvh-13rem)] min-h-[420px] flex-col overflow-hidden">
          <header className="flex items-center justify-between gap-3 border-b border-ink-600 px-4 py-3 sm:px-5">
            <span className="flex min-w-0 items-center gap-3">
              <GroupFace people={others} />
              <span className="min-w-0">
                <h1 className="flex items-center gap-2 font-medium text-fg">
                  <span className="truncate">{title}</span>
                  {talk.group.quiet && <BellOff className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-label="Quiet" />}
                </h1>
                <span className="block truncate text-xs text-fg-muted">
                  {talk.people.length} {talk.people.length === 1 ? "person" : "people"}
                </span>
              </span>
            </span>
            <Button variant="secondary" size="sm" className="shrink-0" onClick={() => setOpen(true)}>
              <Users className="h-4 w-4" aria-hidden /> People
            </Button>
          </header>

          <div className="relative flex-1 overflow-y-auto overflow-x-hidden px-4 py-5 sm:px-5" aria-live="polite">
            {talk.group.blocked && (
              <p className="mb-4 rounded-card border border-ink-600 bg-ink-900 px-3 py-2 text-sm text-fg-muted">Someone in this group and you have a block between you. You don't see each other's messages here.</p>
            )}
            <ul className="space-y-2">
              {messages.map((m) => {
                const mine = m.sender?.id === me;
                const item = items.get(m.id);
                const day = formatDate(m.created_at);
                const divider = day !== lastDay;
                const named = !mine && m.what === "say" && (divider || lastSender !== m.sender?.id);
                lastDay = day;
                lastSender = m.what === "say" ? m.sender?.id ?? null : null;
                return (
                  <li key={m.id}>
                    {divider && (
                      <div className="my-4 flex items-center gap-3 text-xs text-fg-subtle">
                        <span className="h-px flex-1 bg-ink-600" />
                        {day}
                        <span className="h-px flex-1 bg-ink-600" />
                      </div>
                    )}
                    {m.what !== "say" ? (
                      <p className="break-words px-4 py-1 text-center text-xs text-fg-muted">{groupLine(m, me)}</p>
                    ) : (
                      <MessageRow item={item ?? { id: m.id, body: "", mine: true, name: "", gone: true, marks: [] }} side={mine ? "end" : "start"} className={cx(named && "pt-1.5")}>
                        {named && m.sender && (
                          <Link to={`/u/${m.sender.handle}`} className="max-w-full truncate text-xs font-medium text-fg-muted hover:text-fg">
                            {displayName(m.sender)}
                          </Link>
                        )}
                        {m.has_song && <SongInMessage song={m.song} />}
                        <div className={cx("flex max-w-full items-center gap-1", mine && "flex-row-reverse")}>
                          <div
                            title={formatDateTime(m.created_at)}
                            className={cx(
                              !m.body && !m.hidden && !m.deleted && !m.reply && "sr-only",
                              "min-w-0 max-w-[min(32rem,80vw)] whitespace-pre-line break-words rounded-2xl px-3.5 py-2 text-base leading-relaxed",
                              m.hidden || m.deleted ? "border border-dashed border-line text-fg-muted" : mine ? "rounded-br-md bg-paper text-accent-fg" : "rounded-bl-md border border-ink-600 bg-ink-800 text-fg",
                            )}
                          >
                            {m.reply && !m.hidden && !m.deleted && <Quote parent={items.get(m.reply)} />}
                            <span className="sr-only">
                              {mine ? "You said" : `${displayName(m.sender)} said`}, {formatDateTime(m.created_at)}: {m.has_song ? "a song. " : ""}
                            </span>
                            {m.hidden ? "ONUS took this message away." : m.deleted ? (mine ? "You deleted this message." : "This message was deleted.") : m.body}
                          </div>
                          {item && <MoreButton item={item} />}
                        </div>
                        {m.edited && <span className="text-xs text-fg-muted">Edited</span>}
                        {item && !item.gone && <Marks item={item} />}
                        {seen && m.id === mineNow?.id && <SeenByLine seen={seen} />}
                      </MessageRow>
                    )}
                  </li>
                );
              })}
            </ul>
            <div ref={bottomRef} />
          </div>

          <SeenNews show={seenOn && items.size > 0} />
          <TalkHint show={items.size > 0} />
          <MessageBox
            key={id}
            draftKey={`group:${id}`}
            onSend={async (text, song) => {
              if (acts.replyTo) await answerMessage("group", id, text, song?.id ?? null, acts.replyTo.id);
              else await groupSay(id, text, song?.id ?? null);
              await refresh();
              return null;
            }}
          />
        </div>
      </div>
      {open && <GroupSettings talk={talk} me={me} onClose={() => setOpen(false)} onChanged={refresh} onLeft={gone} />}
      <MessageMenus goneWords="Everyone in the group will see that you deleted a message, but not what it said." onReport={(m, why) => groupReport(m, why).then(() => undefined)} />
    </div>
    </TalkProvider>
  );
}
