import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DoorOpen, Lock, Mail, MessageCircle, Music2, Pencil, Trash2, Unlock, Users } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useDraft } from "../hooks/useDraft";
import { supabase } from "../lib/supabase";
import { COLLAB_SELECT, REPLY_SELECT } from "../lib/selects";
import type { CollabPost, CollabReply } from "../lib/types";
import { LIMITS } from "../lib/constants";
import { displayName, formatDate, timeAgo } from "../lib/format";
import { friendlyError } from "../lib/errors";
import { isSunoUrl } from "../lib/suno";
import { settleSunoLink } from "../lib/features/sunoLink";
import { SunoLinkField } from "../components/SunoLinkField";
import { useTitle } from "../hooks/useDocumentTitle";
import { Avatar } from "../components/Avatar";
import { PersonLine, TagList } from "../components/Cards";
import { ConfirmDialog } from "../components/Dialog";
import { FormError, TextArea, focusFirstInvalid } from "../components/Field";
import { ReportButton } from "../components/ReportButton";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { SunoMedia } from "../components/SunoEmbed";
import { Badge, Button, ButtonLink } from "../components/ui";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { AskAllMatches, LookingForFacts } from "../components/CollabFinding";
import type { CollabPostLookingFor } from "../lib/types";

function ReplyForm({ postId, userId, onDone }: { postId: string; userId: string; onDone: () => void }) {
  const [v, setV, draft] = useDraft(`collab-reply:${postId}`, { message: "", url: "" });
  const { message, url } = v;
  const setMessage = (x: string) => setV((p) => ({ ...p, message: x }));
  const setUrl = (x: string) => setV((p) => ({ ...p, url: x }));
  const [errors, setErrors] = useState<{ message?: string; url?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const next: typeof errors = {};
    const m = message.trim();
    const u = (await settleSunoLink(url, setBusy)).url;
    if (m.length < LIMITS.replyMessage.min) next.message = "Write a reply, at least 2 characters.";
    if (u && !isSunoUrl(u)) next.url = "Use a link that starts with https://suno.com/";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formEl);
      return;
    }
    setBusy(true);
    setServerError(null);
    const { error } = await supabase.from("collab_replies").insert({ post_id: postId, author_id: userId, message: m, suno_url: u || null });
    setBusy(false);
    if (error) setServerError(friendlyError(error));
    else {
      draft.clear();
      onDone();
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <TextArea
        label="Your reply"
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        maxLength={LIMITS.replyMessage.max}
        showCount
        rows={4}
        placeholder="What you could bring to this track."
        error={errors.message}
      />
      <SunoLinkField
        label="Suno link"
        optional
        anyLink
        value={url}
        onChange={(x) => {
          setUrl(x);
          setErrors((p) => ({ ...p, url: undefined }));
        }}
        hint="A song that shows your style."
        error={errors.url}
      />
      <FormError message={serverError} />
      <div className="flex justify-end">
        <Button type="submit" loading={busy}>
          <MessageCircle className="h-4 w-4" aria-hidden /> Post reply
        </Button>
      </div>
    </form>
  );
}

export default function CollabDetail() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState<"close" | "delete" | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const validId = /^[0-9a-f-]{36}$/i.test(id);

  const postQ = useQuery({
    queryKey: ["collab", id],
    enabled: validId,
    queryFn: async () => {
      const { data, error } = await supabase.from("collab_posts").select(COLLAB_SELECT).eq("id", id).maybeSingle();
      if (error) throw error;
      return data as (CollabPost & CollabPostLookingFor) | null;
    },
  });
  const post = postQ.data;
  useTitle(post?.title);

  const repliesQ = useQuery({
    queryKey: ["collab-replies", id],
    enabled: validId && Boolean(post),
    queryFn: async () => {
      const { data, error } = await supabase.from("collab_replies").select(REPLY_SELECT).eq("post_id", id).order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as CollabReply[];
    },
  });

  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["collab", id] }),
      qc.invalidateQueries({ queryKey: ["collab-replies", id] }),
      qc.invalidateQueries({ queryKey: ["collabs"] }),
      qc.invalidateQueries({ queryKey: ["landing"] }),
    ]);

  const setStatus = useMutation({
    mutationFn: async (status: "open" | "closed") => {
      const { error } = await supabase.from("collab_posts").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => {
      setConfirm(null);
      setConfirmError(null);
      await refresh();
    },
    onError: (err) => setConfirmError(friendlyError(err)),
  });

  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("collab_posts").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["collabs"] });
      await qc.invalidateQueries({ queryKey: ["landing"] });
      navigate("/collabs");
    },
    onError: (err) => setConfirmError(friendlyError(err)),
  });

  if (!validId) return <NotFoundBlock />;
  if (postQ.isLoading) return <PageLoading />;
  if (postQ.isError)
    return (
      <div className="container-onus py-16">
        <BackLink />
        <ErrorState className="mt-6" error={postQ.error} onRetry={() => postQ.refetch()} />
      </div>
    );
  if (!post) return <NotFoundBlock />;

  const isAuthor = user?.id === post.author_id;
  const replies = repliesQ.data ?? [];

  return (
    <div className="container-onus py-10 sm:py-14">
      <BackLink current={post.title} />
      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-8">
          <header>
            <div className="flex flex-wrap items-center gap-2">
              {post.status === "open" ? <Badge tone="accent">Open</Badge> : <Badge>Closed</Badge>}
              <span className="text-sm text-fg-subtle">Posted {formatDate(post.created_at)}</span>
            </div>
            <h1 className="normal-case mt-3 break-words text-3xl font-extrabold leading-tight sm:text-4xl">{post.title}</h1>
          </header>

          <section className="card p-5 sm:p-6">
            {(post.looking_for?.length ?? 0) > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-b border-ink-600 pb-5">
                <span className="mr-1 label">Looking for</span>
                {post.looking_for!.map((l) => (
                  <Badge key={l} tone="accent">
                    {l}
                  </Badge>
                ))}
              </div>
            )}
            {(post.roles_wanted?.length ?? 0) > 0 && (
              <div className="mt-5">
                <LookingForFacts post={post} />
              </div>
            )}
            <p className="mt-5 whitespace-pre-line break-words text-base leading-relaxed text-fg-soft">{post.description}</p>
            {post.song_id && (
              <Link to={`/songs/${post.song_id}`} className="link mt-4 inline-flex items-center gap-1.5 text-sm">
                <Music2 className="h-4 w-4" aria-hidden /> Hear the song this is about
              </Link>
            )}
            {(post.genres?.length ?? 0) > 0 && (
              <div className="mt-5">
                <TagList tags={post.genres} max={8} />
              </div>
            )}
          </section>

          {post.suno_url && (
            <section>
              <h2 className="mb-3 label">Work in progress</h2>
              <SunoMedia url={post.suno_url} title={post.title} label="Listen to the work in progress" />
            </section>
          )}

          <section>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="text-lg font-[750]">Replies</h2>
              {replies.length > 0 && <span className="text-sm text-fg-subtle">{replies.length}</span>}
            </div>
            <div className="mt-4">
              {repliesQ.isLoading ? (
                <div className="skeleton h-28 w-full" />
              ) : repliesQ.isError ? (
                <ErrorState compact error={repliesQ.error} onRetry={() => repliesQ.refetch()} />
              ) : replies.length === 0 ? (
                <EmptyState icon={<MessageCircle className="h-5 w-5" aria-hidden />} title="No replies yet" body={post.status === "open" ? "Be the first to offer a hand." : undefined} />
              ) : (
                <ul className="space-y-3">
                  {replies.map((r) => (
                    <li key={r.id} className="rounded-card border border-ink-600 bg-ink-900 p-4 sm:p-5">
                      <div className="flex items-start justify-between gap-3">
                        <Link to={r.author ? `/u/${r.author.handle}` : "#"} className="min-w-0 rounded-md hover:opacity-90">
                          <PersonLine profile={r.author} suffix={timeAgo(r.created_at)} size="sm" />
                        </Link>
                        <div className="flex shrink-0 items-center gap-1">
                          {isAuthor && r.author && r.author_id !== user?.id && (
                            <Link to={`/inbox/${r.author.handle}`} className="btn-quiet">
                              <Mail className="h-3.5 w-3.5" aria-hidden /> Message
                            </Link>
                          )}
                          <ReportButton targetType="reply" targetId={r.id} />
                        </div>
                      </div>
                      <p className="mt-3 whitespace-pre-line break-words text-sm text-fg-soft">{r.message}</p>
                      {r.suno_url && (
                        <div className="mt-4">
                          <SunoMedia url={r.suno_url} title={`Reply from ${displayName(r.author)}`} />
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {post.status === "open" && (
              <div className="card mt-6 p-5 sm:p-6">
                {user ? (
                  <ReplyForm postId={post.id} userId={user.id} onDone={() => void refresh()} />
                ) : (
                  <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-fg-muted">Sign in to reply with your idea and a Suno link.</p>
                    <ButtonLink to={`/auth?next=${encodeURIComponent(location.pathname)}`} size="sm">
                      Sign in to reply
                    </ButtonLink>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        <aside className="min-w-0 space-y-4 lg:sticky lg:top-24 lg:self-start">
          <section className="card p-5">
            <p className="label">Posted by</p>
            <Link to={post.author ? `/u/${post.author.handle}` : "#"} className="mt-3 flex items-center gap-3 rounded-md hover:opacity-90">
              <Avatar profile={post.author} size="md" />
              <span className="min-w-0">
                <span className="block truncate font-medium text-fg">{displayName(post.author)}</span>
                {post.author && <span className="block truncate text-xs text-fg-subtle">@{post.author.handle}</span>}
              </span>
            </Link>
            <div className="mt-5 flex flex-col gap-2">
              {isAuthor ? (
                <>
                  <AskAllMatches postId={post.id} />
                  <ButtonLink to={`/rooms/new?post=${post.id}`} variant="secondary">
                    <DoorOpen className="h-4 w-4" aria-hidden /> Open a room for this post
                  </ButtonLink>
                  <ButtonLink to={`/collabs/${post.id}/edit`} variant="secondary">
                    <Pencil className="h-4 w-4" aria-hidden /> Edit post
                  </ButtonLink>
                  {post.status === "open" ? (
                    <Button variant="secondary" onClick={() => setConfirm("close")}>
                      <Lock className="h-4 w-4" aria-hidden /> Close collab
                    </Button>
                  ) : (
                    <Button variant="secondary" onClick={() => setStatus.mutate("open")} loading={setStatus.isPending}>
                      <Unlock className="h-4 w-4" aria-hidden /> Reopen collab
                    </Button>
                  )}
                  <Button variant="ghost" className="text-danger hover:bg-danger/10 hover:text-danger" onClick={() => setConfirm("delete")}>
                    <Trash2 className="h-4 w-4" aria-hidden /> Delete post
                  </Button>
                </>
              ) : (
                post.author &&
                user && (
                  <ButtonLink to={`/inbox/${post.author.handle}`} variant="secondary">
                    <Mail className="h-4 w-4" aria-hidden /> Message {displayName(post.author)}
                  </ButtonLink>
                )
              )}
            </div>
            <div className="mt-4 border-t border-ink-600 pt-3">
              <ReportButton targetType="collab" targetId={post.id} label="Report post" />
            </div>
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={confirm === "close"}
        onClose={() => {
          setConfirm(null);
          setConfirmError(null);
        }}
        onConfirm={() => setStatus.mutate("closed")}
        title="Close this collab?"
        description="It will stop taking replies and move to the closed list. You can reopen it later."
        confirmLabel="Close collab"
        loading={setStatus.isPending}
        error={confirmError}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onClose={() => {
          setConfirm(null);
          setConfirmError(null);
        }}
        onConfirm={() => remove.mutate()}
        title="Delete this post?"
        description="The post will be removed for everyone. This cannot be undone."
        confirmLabel="Delete post"
        danger
        loading={remove.isPending}
        error={confirmError}
      />
    </div>
  );
}

function BackLink({ current }: { current?: string }) {
  return <Breadcrumbs trail={[{ to: "/collabs", label: "Collabs" }]} current={current} />;
}

function NotFoundBlock() {
  return (
    <div className="container-onus py-16">
      <BackLink />
      <EmptyState
        className="mt-6"
        icon={<Users className="h-5 w-5" aria-hidden />}
        title="Collab not found"
        body="It may have been deleted, or the link is wrong."
        action={<ButtonLink to="/collabs">Browse collabs</ButtonLink>}
      />
    </div>
  );
}
