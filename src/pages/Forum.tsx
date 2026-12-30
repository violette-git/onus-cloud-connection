import { Fragment, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { MessagesSquare, Plus } from "lucide-react";
import { supabase } from "../lib/supabase";
import { FORUM_TOPIC_SELECT } from "../lib/selects";
import type { ForumCategory, ForumTopic } from "../lib/types";
import { FORUM_CATEGORIES, FORUM_LABEL } from "../lib/constants";
import { displayName, timeAgo } from "../lib/format";
import { Avatar } from "../components/Avatar";
import { PageHeader } from "../components/Cards";
import { EmptyState, ErrorState } from "../components/States";
import { PaidSpot } from "../components/PaidSpot";
import { Tabs } from "../components/Tabs";
import { Badge, Button, ButtonLink } from "../components/ui";

type CatKey = ForumCategory | "all";
const PAGE = 25;

export function TopicRow({ topic, showCategory = true }: { topic: ForumTopic; showCategory?: boolean }) {
  return (
    <Link
      to={`/forum/${topic.id}`}
      className="card card-hover flex items-center gap-4 p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring sm:p-5"
    >
      <Avatar profile={topic.author} size="md" className="hidden sm:inline-flex" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          {showCategory && <Badge tone="accent">{FORUM_LABEL[topic.category] ?? topic.category}</Badge>}
          <h3 className="min-w-0 truncate text-base font-semibold text-fg">{topic.title}</h3>
        </div>
        <p className="mt-1 truncate text-sm text-fg-subtle">
          {displayName(topic.author)} · started {timeAgo(topic.created_at)} · last activity {timeAgo(topic.last_activity_at)}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <span className="block font-display text-lg font-semibold tabular-nums text-fg">{topic.reply_count}</span>
        <span className="block text-xs text-fg-subtle">{topic.reply_count === 1 ? "reply" : "replies"}</span>
      </div>
    </Link>
  );
}

export default function Forum() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("category");
  const category: CatKey = FORUM_CATEGORIES.some((c) => c.key === raw) ? (raw as ForumCategory) : "all";
  const [limit, setLimit] = useState(PAGE);

  const q = useQuery({
    queryKey: ["forum", category, limit],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let req = supabase.from("forum_topics").select(FORUM_TOPIC_SELECT).order("last_activity_at", { ascending: false }).limit(limit + 1);
      if (category !== "all") req = req.eq("category", category);
      const { data, error } = await req;
      if (error) throw error;
      return (data ?? []) as ForumTopic[];
    },
  });

  const topics = q.data?.slice(0, limit) ?? [];
  const blurb = category === "all" ? null : FORUM_CATEGORIES.find((c) => c.key === category)?.blurb;
  const newLink = category === "all" ? "/forum/new" : `/forum/new?category=${category}`;

  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader
        eyebrow="Forum"
        title="Talk shop with AI musicians"
        description="Ask for feedback, swap prompt ideas, show off a song or get help."
        actions={
          <>
            <ButtonLink to="/chat" variant="secondary">
              Live chat
            </ButtonLink>
            <ButtonLink to={newLink}>
              <Plus className="h-4 w-4" aria-hidden /> New topic
            </ButtonLink>
          </>
        }
      />
      <div className="mt-10">
        <Tabs<CatKey>
          label="Forum categories"
          panelId="forum-panel"
          value={category}
          onChange={(k) => {
            setParams(k === "all" ? new URLSearchParams() : new URLSearchParams({ category: k }), { replace: true });
            setLimit(PAGE);
          }}
          tabs={[{ key: "all", label: "All" }, ...FORUM_CATEGORIES.map((c) => ({ key: c.key as CatKey, label: c.label }))]}
        />
        {blurb && <p className="mt-4 text-sm text-fg-muted">{blurb}</p>}
        <div className="mt-6" role="tabpanel" id="forum-panel" aria-labelledby={`forum-panel-tab-${category}`}>
          {q.isLoading ? (
            <div className="space-y-3" aria-busy="true" aria-label="Loading topics">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="skeleton h-[76px] w-full" />
              ))}
            </div>
          ) : q.isError ? (
            <ErrorState error={q.error} onRetry={() => q.refetch()} />
          ) : topics.length === 0 ? (
            <EmptyState
              icon={<MessagesSquare className="h-5 w-5" aria-hidden />}
              title={category === "all" ? "No topics yet" : `No ${FORUM_LABEL[category]} topics yet`}
              body="Start the first conversation."
              variant="flyer"
              kicker="Dead air"
              tabs={[{ label: "Start the first topic", to: newLink }]}
            />
          ) : (
            <>
              <ul className="space-y-3">
                {topics.map((t, n) => (
                  <Fragment key={t.id}>
                    <li>
                      <TopicRow topic={t} showCategory={category === "all"} />
                    </li>
                    {n === Math.min(4, topics.length - 1) && <PaidSpot wrap={(card) => <li>{card}</li>} />}
                  </Fragment>
                ))}
              </ul>
              {(q.data?.length ?? 0) > limit && (
                <div className="mt-8 flex justify-center">
                  <Button variant="secondary" onClick={() => setLimit((l) => l + PAGE)} loading={q.isFetching}>
                    Load more
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
