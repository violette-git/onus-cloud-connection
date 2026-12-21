import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { createSeal, sealKeys } from "../lib/features/seals";
import type { Delivery, Song, SongRequest } from "../lib/types";
import { friendlyError } from "../lib/errors";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { PageHeader } from "../components/Cards";
import { ErrorState, PageLoading } from "../components/States";
import { useToast } from "../components/Toast";
import { EMPTY_SEAL, SealForm, dateInputToIso, fullSongUrl, type SealFormValues } from "../components/Seals";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Source {
  initial: SealFormValues;
  requestId: string | null;
  note: string | null;
}

/** Fills the form from a delivered request (you are its creator) or from one of your songs. */
async function loadSource(userId: string, requestId: string | null, songId: string | null): Promise<Source> {
  if (requestId) {
    const { data: req, error } = await supabase.from("song_requests").select("id, title, creator_id, status").eq("id", requestId).maybeSingle();
    if (error) throw error;
    const r = req as Pick<SongRequest, "id" | "title" | "creator_id" | "status"> | null;
    if (r && r.creator_id === userId) {
      const { data: dels, error: dErr } = await supabase.from("deliveries").select("suno_url, suno_song_id").eq("request_id", r.id).order("created_at", { ascending: false }).limit(1);
      if (dErr) throw dErr;
      const latest = (dels ?? [])[0] as Pick<Delivery, "suno_url" | "suno_song_id"> | undefined;
      return {
        initial: { ...EMPTY_SEAL, title: r.title, sunoUrl: fullSongUrl(latest?.suno_url, latest?.suno_song_id) ?? "" },
        requestId: r.id,
        note: `From the request "${r.title}". The person who asked for the song can share the private link, or you can send it yourself.`,
      };
    }
    return { initial: EMPTY_SEAL, requestId: null, note: "That request is not one you are making, so the form starts empty." };
  }
  if (songId) {
    const { data, error } = await supabase.from("songs").select("id, owner_id, title, suno_url, suno_song_id").eq("id", songId).maybeSingle();
    if (error) throw error;
    const s = data as Pick<Song, "id" | "owner_id" | "title" | "suno_url" | "suno_song_id"> | null;
    if (s && s.owner_id === userId && !s.suno_url) {
      return {
        initial: { ...EMPTY_SEAL, title: s.title },
        requestId: null,
        note: `Seals open a Suno song on its unlock day, so they need a Suno song link. ${s.title} was made with another tool, so paste a Suno link below if you have one.`,
      };
    }
    if (s && s.owner_id === userId) {
      return {
        initial: { ...EMPTY_SEAL, title: s.title, sunoUrl: fullSongUrl(s.suno_url, s.suno_song_id) ?? "" },
        requestId: null,
        note: `From your song ${s.title}.`,
      };
    }
    return { initial: EMPTY_SEAL, requestId: null, note: "You can only seal your own songs, so the form starts empty." };
  }
  return { initial: EMPTY_SEAL, requestId: null, note: null };
}

export default function SealNew() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const [params] = useSearchParams();
  const rawRequest = params.get("request");
  const rawSong = params.get("song");
  const requestId = rawRequest && UUID.test(rawRequest) ? rawRequest : null;
  const songId = !requestId && rawSong && UUID.test(rawSong) ? rawSong : null;

  const sourceQ = useQuery({
    queryKey: ["seal-source", user?.id, requestId, songId],
    enabled: Boolean(user),
    queryFn: () => loadSource(user!.id, requestId, songId),
  });

  return (
    <div className="container-onus py-12 sm:py-16">
      <div className="mx-auto max-w-2xl">
        <Breadcrumbs trail={[{ to: "/make", label: "Make" }, { to: "/seals", label: "Sealed songs" }]} current="Seal a song" />
        <div className="mt-6">
          <PageHeader
            eyebrow="Sealed song"
            title="Seal a song as a gift"
            description="Wrap a song in a private page. The person opens it in three steps: the title and your message, then one line from the song, then the song itself."
          />
        </div>
        <div className="mt-10">
          {sourceQ.isLoading ? (
            <PageLoading />
          ) : sourceQ.isError ? (
            <ErrorState error={sourceQ.error} onRetry={() => sourceQ.refetch()} />
          ) : sourceQ.data ? (
            <SealForm
              initial={sourceQ.data.initial}
              draftName={`seal:${requestId ?? songId ?? "new"}`}
              sourceNote={sourceQ.data.note}
              submitLabel="Seal the song"
              onCancel={() => navigate(-1)}
              onSubmit={async (v, clearDraft) => {
                try {
                  const seal = await createSeal(user!.id, {
                    recipientName: v.recipientName,
                    title: v.title,
                    sunoUrl: v.sunoUrl,
                    lyricLine: v.lyricLine,
                    message: v.message,
                    unlockAt: dateInputToIso(v.unlockDate),
                    requestId: sourceQ.data?.requestId ?? null,
                  });
                  clearDraft();
                  await qc.invalidateQueries({ queryKey: sealKeys.all });
                  toast.success(`Sealed. Copy the private link and send it to ${seal.recipient_name}.`);
                  navigate("/seals", { state: { created: seal.id } });
                  return null;
                } catch (err) {
                  return friendlyError(err);
                }
              }}
            />
          ) : null}
        </div>
        <p className="mt-8 text-sm text-fg-muted">What happens next: you get a private link to send. Nobody else can find the page on ONUS.</p>
      </div>
    </div>
  );
}
