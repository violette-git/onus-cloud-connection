import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import type { ForumCategory } from "../lib/types";
import { FORUM_CATEGORIES, LIMITS } from "../lib/constants";
import { friendlyError } from "../lib/errors";
import { PageHeader } from "../components/Cards";
import { FormError, TextArea, TextField } from "../components/Field";
import { SongPicker } from "../components/SongPicker";
import { Button, Chip } from "../components/ui";

export default function ForumNew() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const initial = FORUM_CATEGORIES.find((c) => c.key === params.get("category"))?.key ?? "general";
  const [category, setCategory] = useState<ForumCategory>(initial);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [songId, setSongId] = useState("");
  const [errors, setErrors] = useState<{ title?: string; body?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const t = title.trim();
    const b = body.trim();
    const next: typeof errors = {};
    if (t.length < LIMITS.topicTitle.min) next.title = "Use at least 3 characters.";
    if (b.length < LIMITS.topicBody.min) next.body = "Say a little about it.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    setServerError(null);
    const { data, error } = await supabase
      .from("forum_topics")
      .insert({ author_id: user!.id, category, title: t, body: b, song_id: songId || null })
      .select("id")
      .single();
    setBusy(false);
    if (error || !data) {
      setServerError(friendlyError(error));
      return;
    }
    await qc.invalidateQueries({ queryKey: ["forum"] });
    navigate(`/forum/${(data as { id: string }).id}`);
  };

  return (
    <div className="container-onus py-12 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <Link to="/forum" className="inline-flex items-center gap-1.5 text-sm text-fg-muted hover:text-fg">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Forum
        </Link>
        <div className="mt-6">
          <PageHeader eyebrow="Forum" title="Start a topic" description="Be specific. A clear title gets better answers." />
        </div>
        <form onSubmit={submit} noValidate className="mt-10 space-y-8">
          <section className="card space-y-6 p-6 sm:p-8">
            <fieldset>
              <legend className="field-label">Category</legend>
              <div className="flex flex-wrap gap-2">
                {FORUM_CATEGORIES.map((c) => (
                  <Chip key={c.key} selected={category === c.key} onClick={() => setCategory(c.key)}>
                    {c.label}
                  </Chip>
                ))}
              </div>
              <p className="field-hint">{FORUM_CATEGORIES.find((c) => c.key === category)?.blurb}</p>
            </fieldset>
            <TextField label="Title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={LIMITS.topicTitle.max} showCount error={errors.title} />
            <TextArea label="Body" rows={8} value={body} onChange={(e) => setBody(e.target.value)} maxLength={LIMITS.topicBody.max} showCount error={errors.body} />
            <SongPicker value={songId} onChange={setSongId} />
          </section>
          <FormError message={serverError} />
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="ghost" size="lg" onClick={() => navigate("/forum")}>
              Cancel
            </Button>
            <Button type="submit" size="lg" loading={busy}>
              Post topic
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
