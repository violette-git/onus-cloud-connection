import { useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquare, Pencil, Trash2 } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { POST_SELECT } from "../lib/selects";
import type { Post, ProfileMini } from "../lib/types";
import { LIMITS } from "../lib/constants";
import { displayName } from "../lib/format";
import { REPOST_WORDS } from "../lib/features/feed";
import { friendlyError } from "../lib/errors";
import { useTitle } from "../hooks/useDocumentTitle";
import { useLikedSet, usePostStats } from "../hooks/useSocial";
import { Comments } from "../components/Comments";
import { ConfirmDialog, Modal } from "../components/Dialog";
import { FormError, TextArea } from "../components/Field";
import { PostCard } from "../components/Posts";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { useToast } from "../components/Toast";
import { Button, ButtonLink } from "../components/ui";
import { Breadcrumbs } from "../components/Breadcrumbs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function EditPost({ post, onDone }: { post: Post; onDone: () => void }) {
  const qc = useQueryClient();
  const [body, setBody] = useState(post.body);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const b = body.trim();
    if (!b && !post.is_repost) {
      setError("A post cannot be empty.");
      return;
    }
    setBusy(true);
    const { error: err } = await supabase.from("posts").update({ body: b, edited_at: new Date().toISOString() }).eq("id", post.id);
    setBusy(false);
    if (err) {
      setError(friendlyError(err));
      return;
    }
    await qc.invalidateQueries({ queryKey: ["post", post.id] });
    await qc.invalidateQueries({ queryKey: ["home-feed"] });
    onDone();
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <TextArea label={post.is_repost ? "Your words" : "Post"} optional={post.is_repost} rows={6} value={body} onChange={(e) => setBody(e.target.value)} maxLength={post.is_repost ? REPOST_WORDS : LIMITS.postBody.max} showCount />
      <FormError message={error} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          Save
        </Button>
      </div>
    </form>
  );
}

export default function PostDetail() {
  const { id = "" } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const valid = UUID.test(id);

  const q = useQuery({
    queryKey: ["post", id],
    enabled: valid,
    queryFn: async () => {
      const { data, error } = await supabase.from("posts").select(POST_SELECT).eq("id", id).maybeSingle();
      if (error) throw error;
      return data as Post | null;
    },
  });
  const post = q.data;
  useTitle(post ? `Post by ${displayName(post.author)}` : null);
  const stats = usePostStats(post ? [post.id] : []);
  const liked = useLikedSet("post", post ? [post.id] : []);

  if (!valid) return <Missing />;
  if (q.isLoading) return <PageLoading />;
  if (q.isError)
    return (
      <div className="container-onus py-16">
        <BackLink />
        <ErrorState className="mt-6" error={q.error} onRetry={() => q.refetch()} />
      </div>
    );
  if (!post) return <Missing />;
  const isAuthor = user?.id === post.author_id;

  const remove = async () => {
    setBusy(true);
    setDeleteError(null);
    const { error } = await supabase.from("posts").delete().eq("id", post.id);
    setBusy(false);
    if (error) {
      setDeleteError(friendlyError(error));
      return;
    }
    toast.success(post.is_repost ? "Your repost is gone." : "Post deleted.");
    if (post.song_id) void qc.invalidateQueries({ queryKey: ["repost", post.song_id] });
    await qc.invalidateQueries({ queryKey: ["home-feed"] });
    await qc.invalidateQueries({ queryKey: ["profile-posts"] });
    navigate("/");
  };

  return (
    <div className="container-onus py-10 sm:py-14">
      <div data-pair="" className="mx-auto max-w-2xl">
        <BackLink author={post.author} />
        <div className="mt-6">
          <PostCard post={post} stats={stats.data?.get(post.id)} liked={liked.data?.has(post.id)} linkToPage={false} />
        </div>
        {isAuthor && (
          <div className="mt-3 flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
              <Pencil className="h-4 w-4" aria-hidden /> Edit
            </Button>
            <Button variant="ghost" size="sm" className="text-danger hover:bg-danger/10 hover:text-danger" onClick={() => setDeleting(true)}>
              <Trash2 className="h-4 w-4" aria-hidden /> Delete
            </Button>
          </div>
        )}
        <div className="mt-10">
          <Comments target={{ kind: "post", id: post.id, ownerId: post.author_id }} />
        </div>
      </div>
      <Modal open={editing} onClose={() => setEditing(false)} title="Edit post">
        <EditPost post={post} onDone={() => setEditing(false)} />
      </Modal>
      <ConfirmDialog
        open={deleting}
        onClose={() => {
          setDeleting(false);
          setDeleteError(null);
        }}
        onConfirm={() => void remove()}
        title={post.is_repost ? "Take this repost back?" : "Delete this post?"}
        description={post.is_repost ? "The song stays. Your words and the comments under them go." : "It will be removed for everyone. This cannot be undone."}
        confirmLabel={post.is_repost ? "Take it back" : "Delete post"}
        danger
        loading={busy}
        error={deleteError}
      />
    </div>
  );
}

function BackLink({ author }: { author?: ProfileMini | null }) {
  const trail = author ? [{ to: `/u/${author.handle}?tab=posts`, label: `${displayName(author)}'s posts` }] : [{ to: "/", label: "Home" }];
  return <Breadcrumbs trail={trail} current="Post" />;
}

function Missing() {
  return (
    <div className="container-onus py-16">
      <BackLink />
      <EmptyState
        className="mt-6"
        icon={<MessageSquare className="h-5 w-5" aria-hidden />}
        title="Post not found"
        body="It may have been deleted, or the link is wrong."
        action={<ButtonLink to="/explore">Explore ONUS</ButtonLink>}
      />
    </div>
  );
}
