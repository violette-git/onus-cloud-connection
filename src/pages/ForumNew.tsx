import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { useDraft } from "../hooks/useDraft";
import { supabase } from "../lib/supabase";
import type { ForumCategory } from "../lib/types";
import { FORUM_CATEGORIES, LIMITS } from "../lib/constants";
import { friendlyError } from "../lib/errors";
import { PageHeader } from "../components/Cards";
import { DraftNote, FormError, RequiredNote, TextArea, TextField, focusFirstInvalid } from "../components/Field";
import { SongPicker } from "../components/SongPicker";
import { Button, Chip } from "../components/ui";

export default function ForumNew() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const initial = FORUM_CATEGORIES.find((c) => c.key === params.get("category"))?.key ?? "general";
  const [v, setV, draft] = useDraft("forum-topic", { category: initial as ForumCategory, title: "", body: "", songId: "" });
  const { category, title, body, songId } = v;
  const setCategory = (x: ForumCategory) => setV((p) => ({ ...p, category: x }));
  const setTitle = (x: string) => setV((p) => ({ ...p, title: x }));
  const setBody = (x: string) => setV((p) => ({ ...p, body: x }));
  const setSongId = (x: string) => setV((p) => ({ ...p, songId: x }));
  const [errors, setErrors] = useState<{ title?: string; body?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    const t = title.trim();
    const b = body.trim();
    const next: typeof errors = {};
    if (t.length < LIMITS.topicTitle.min) next.title = "Write a title of at least 3 characters.";
    if (b.length < LIMITS.topicBody.min) next.body = "Write your question or idea here.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formEl);
      return;
    }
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
    draft.clear();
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
          <div className="space-y-3">
            <RequiredNote />
            <DraftNote draft={draft} />
          </div>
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
            <TextField
              label="Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={LIMITS.topicTitle.max}
              showCount
              placeholder="How do I get a cleaner vocal on ballads?"
              hint="One line that says what the topic is about."
              error={errors.title}
            />
            <TextArea
              label="Your message"
              rows={8}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={LIMITS.topicBody.max}
              showCount
              hint="Say what you tried and what you want to know or share."
              error={errors.body}
            />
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
