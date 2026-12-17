import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle, MessagesSquare, Pencil, Trash2 } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useDraft } from "../hooks/useDraft";
import { supabase } from "../lib/supabase";
import { FORUM_REPLY_SELECT, FORUM_TOPIC_DETAIL_SELECT } from "../lib/selects";
import type { ForumReply, ForumTopic as Topic } from "../lib/types";
import { FORUM_LABEL, LIMITS } from "../lib/constants";
import { displayName, formatDateTime, timeAgo } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { useTitle } from "../hooks/useDocumentTitle";
import { useSignInRedirect } from "../hooks/useSocial";
import { Avatar } from "../components/Avatar";
import { ConfirmDialog, Modal } from "../components/Dialog";
import { FormError, TextArea, TextField } from "../components/Field";
import { ReportButton } from "../components/ReportButton";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { SunoMedia } from "../components/SunoEmbed";
import { useToast } from "../components/Toast";
import { Badge, Button, ButtonLink } from "../components/ui";
import { Breadcrumbs } from "../components/Breadcrumbs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function EditTopic({ topic, onDone }: { topic: Topic; onDone: () => void }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState(topic.title);
  const [body, setBody] = useState(topic.body);
  const [errors, setErrors] = useState<{ title?: string; body?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (title.trim().length < LIMITS.topicTitle.min) next.title = "Use at least 3 characters.";
    if (!body.trim()) next.body = "The body cannot be empty.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    const { error } = await supabase.from("forum_topics").update({ title: title.trim(), body: body.trim() }).eq("id", topic.id);
    setBusy(false);
    if (error) {
      setServerError(friendlyError(error));
      return;
    }
    await qc.invalidateQueries({ queryKey: ["forum-topic", topic.id] });
    await qc.invalidateQueries({ queryKey: ["forum"] });
    onDone();
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <TextField label="Title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={LIMITS.topicTitle.max} showCount error={errors.title} />
      <TextArea label="Body" rows={7} value={body} onChange={(e) => setBody(e.target.value)} maxLength={LIMITS.topicBody.max} showCount error={errors.body} />
      <FormError message={serverError} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          Save topic
        </Button>
      </div>
    </form>
  );
}

function ReplyComposer({ topicId, onDone }: { topicId: string; onDone: () => void }) {
  const { user } = useAuth();
  const [body, setBody, draft] = useDraft(`forum-reply:${topicId}`, "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const b = body.trim();
    if (!b) {
      setError("Write a reply first.");
      return;
    }
    setBusy(true);
    setError(null);
    const { error: err } = await supabase.from("forum_replies").insert({ topic_id: topicId, author_id: user!.id, body: b });
    setBusy(false);
    if (err) setError(friendlyError(err));
    else {
      draft.clear();
      onDone();
    }
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <TextArea label="Your reply" rows={4} value={body} onChange={(e) => setBody(e.target.value)} maxLength={LIMITS.forumReply.max} showCount error={error} />
      <div className="flex justify-end">
        <Button type="submit" loading={busy}>
          <MessageCircle className="h-4 w-4" aria-hidden /> Post reply
        </Button>
      </div>
    </form>
  );
}

export default function ForumTopicPage() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const toSignIn = useSignInRedirect();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<{ kind: "topic" } | { kind: "reply"; reply: ForumReply } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const valid = UUID.test(id);

  const q = useQuery({
    queryKey: ["forum-topic", id],
    enabled: valid,
    queryFn: async () => {
      const { data, error } = await supabase.from("forum_topics").select(FORUM_TOPIC_DETAIL_SELECT).eq("id", id).maybeSingle();
      if (error) throw error;
      return data as Topic | null;
    },
  });
  const topic = q.data;
  useTitle(topic?.title);

  const replies = useQuery({
    queryKey: ["forum-replies", id],
    enabled: valid && Boolean(topic),
    queryFn: async () => {
      const { data, error } = await supabase.from("forum_replies").select(FORUM_REPLY_SELECT).eq("topic_id", id).limit(1000);
      if (error) throw error;
      const list = (data ?? []) as ForumReply[];
      return list.every((r) => r.created_at) ? [...list].sort((a, b) => a.created_at!.localeCompare(b.created_at!)) : list;
    },
  });

  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["forum-replies", id] }),
      qc.invalidateQueries({ queryKey: ["forum-topic", id] }),
      qc.invalidateQueries({ queryKey: ["forum"] }),
    ]);

  if (!valid) return <Missing />;
  if (q.isLoading) return <PageLoading />;
  if (q.isError)
    return (
      <div className="container-onus py-16">
        <BackLink />
        <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />
      </div>
    );
  if (!topic) return <Missing />;
  const isAuthor = user?.id === topic.author_id;
  const list = replies.data ?? [];

  const doConfirm = async () => {
    if (!confirm) return;
    setBusy(true);
    setConfirmError(null);
    const { error } =
      confirm.kind === "topic"
        ? await supabase.from("forum_topics").delete().eq("id", topic.id)
        : await supabase.from("forum_replies").delete().eq("id", confirm.reply.id);
    setBusy(false);
    if (error) {
      setConfirmError(friendlyError(error));
      return;
    }
    if (confirm.kind === "topic") {
      toast.success("Topic deleted.");
      await qc.invalidateQueries({ queryKey: ["forum"] });
      navigate("/forum");
    } else {
      setConfirm(null);
      toast.success("Reply deleted.");
      await refresh();
    }
  };

  return (
    <div className="container-onus py-10 sm:py-14">
      <div className="mx-auto max-w-3xl">
        <BackLink category={topic.category} current={topic.title} />
        <article className="mt-6">
          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/forum?category=${topic.category}`}>
              <Badge tone="accent">{FORUM_LABEL[topic.category] ?? topic.category}</Badge>
            </Link>
            <span className="text-sm text-fg-subtle">
              {topic.reply_count} {topic.reply_count === 1 ? "reply" : "replies"} · last activity {timeAgo(topic.last_activity_at)}
            </span>
          </div>
          <h1 className="normal-case mt-3 break-words text-3xl font-extrabold leading-tight sm:text-4xl">{topic.title}</h1>
          <div className="card mt-6 p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <Link to={topic.author ? `/u/${topic.author.handle}` : "#"} aria-label={displayName(topic.author)}>
                <Avatar profile={topic.author} size="md" />
              </Link>
              <div className="min-w-0">
                {topic.author ? (
                  <Link to={`/u/${topic.author.handle}`} className="block truncate font-medium text-fg hover:text-accent-text">
                    {displayName(topic.author)}
                  </Link>
                ) : (
                  <span className="font-medium">Unknown</span>
                )}
                <time dateTime={topic.created_at} className="block text-xs text-fg-subtle">
                  {formatDateTime(topic.created_at)}
                </time>
              </div>
            </div>
            <p className="mt-4 whitespace-pre-line break-words text-base leading-relaxed text-fg-soft">{topic.body}</p>
            {topic.song && (
              <div className="mt-5">
                <SunoMedia url={topic.song.suno_url} songId={topic.song.suno_song_id} title={topic.song.title} onAir={{ id: topic.song.id, title: topic.song.title, href: `/songs/${topic.song.id}` }} />
                <Link to={`/songs/${topic.song.id}`} className="mt-2 inline-block text-sm font-medium text-fg-soft hover:text-accent-text">
                  {topic.song.title}
                </Link>
              </div>
            )}
            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-ink-600 pt-4">
              {isAuthor ? (
                <>
                  <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                    <Pencil className="h-4 w-4" aria-hidden /> Edit
                  </Button>
                  <Button variant="ghost" size="sm" className="text-danger hover:bg-danger/10 hover:text-danger" onClick={() => setConfirm({ kind: "topic" })}>
                    <Trash2 className="h-4 w-4" aria-hidden /> Delete
                  </Button>
                </>
              ) : (
                <ReportButton targetType="forum_topic" targetId={topic.id} label="Report topic" />
              )}
            </div>
          </div>
        </article>

        <section className="mt-10" aria-labelledby="replies-heading">
          <h2 id="replies-heading" className="text-lg font-[750]">
            Replies
          </h2>
          <div className="mt-4">
            {replies.isLoading ? (
              <div className="skeleton h-24 w-full" />
            ) : replies.isError ? (
              <ErrorState compact error={replies.error} onRetry={() => replies.refetch()} />
            ) : list.length === 0 ? (
              <EmptyState icon={<MessageCircle className="h-5 w-5" aria-hidden />} title="No replies yet" body="Be the first to answer." />
            ) : (
              <ol className="space-y-3">
                {list.map((r) => (
                  <li key={r.id} className="rounded-card border border-ink-600 bg-ink-900 p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <Link to={r.author ? `/u/${r.author.handle}` : "#"} className="flex min-w-0 items-center gap-2.5 rounded-md hover:opacity-90">
                        <Avatar profile={r.author} size="sm" />
                        <span className="min-w-0 truncate text-sm">
                          <span className="font-medium text-fg-soft">{displayName(r.author)}</span>
                          {r.created_at && <span className="text-fg-subtle"> · {timeAgo(r.created_at)}</span>}
                        </span>
                      </Link>
                      <div className="flex shrink-0 items-center gap-1">
                        {user?.id === r.author_id ? (
                          <button
                            type="button"
                            onClick={() => setConfirm({ kind: "reply", reply: r })}
                            className="btn-quiet btn-quiet-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete
                          </button>
                        ) : (
                          <ReportButton targetType="forum_reply" targetId={r.id} />
                        )}
                      </div>
                    </div>
                    <p className="mt-3 whitespace-pre-line break-words text-sm leading-relaxed text-fg-soft">{r.body}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>
          <div className="card mt-6 p-5 sm:p-6">
            {user ? (
              <ReplyComposer topicId={topic.id} onDone={() => void refresh()} />
            ) : (
              <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-fg-muted">Sign in to reply to this topic.</p>
                <Button size="sm" onClick={toSignIn}>
                  Sign in to reply
                </Button>
              </div>
            )}
          </div>
        </section>
      </div>

      <Modal open={editing} onClose={() => setEditing(false)} title="Edit topic">
        <EditTopic topic={topic} onDone={() => setEditing(false)} />
      </Modal>
      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => {
          setConfirm(null);
          setConfirmError(null);
        }}
        onConfirm={() => void doConfirm()}
        title={confirm?.kind === "topic" ? "Delete this topic?" : "Delete your reply?"}
        description="This cannot be undone."
        confirmLabel={confirm?.kind === "topic" ? "Delete topic" : "Delete reply"}
        danger
        loading={busy}
        error={confirmError}
      />
    </div>
  );
}

function BackLink({ category, current }: { category?: string; current?: string }) {
  const trail = [{ to: "/forum", label: "Forum" }];
  if (category) trail.push({ to: `/forum?category=${category}`, label: FORUM_LABEL[category as keyof typeof FORUM_LABEL] ?? category });
  return <Breadcrumbs trail={trail} current={current} />;
}

function Missing() {
  return (
    <div className="container-onus py-16">
      <BackLink />
      <EmptyState
        className="mt-6"
        icon={<MessagesSquare className="h-5 w-5" aria-hidden />}
        title="Topic not found"
        body="It may have been deleted, or the link is wrong."
        action={<ButtonLink to="/forum">Back to the forum</ButtonLink>}
      />
    </div>
  );
}
