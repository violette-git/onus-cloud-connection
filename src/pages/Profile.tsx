import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Mail, Music2, Pencil, UserX, Users, FileText } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { COLLAB_SELECT, DELIVERY_WITH_REQUEST_SELECT, REQUEST_LIST_SELECT } from "../lib/selects";
import type { CollabPost, Delivery, Profile, SongRequest } from "../lib/types";
import { displayName, formatDate } from "../lib/format";
import { sunoProfileUrl } from "../lib/suno";
import { useTitle } from "../hooks/useDocumentTitle";
import { Avatar } from "../components/Avatar";
import { CollabCard, RequestCard } from "../components/Cards";
import { ReportButton } from "../components/ReportButton";
import { EmptyState, ErrorState, PageLoading, SkeletonCards } from "../components/States";
import { SunoMedia } from "../components/SunoEmbed";
import { Tabs } from "../components/Tabs";
import { Badge, ButtonLink, Tag, buttonClass } from "../components/ui";

type TabKey = "songs" | "requests" | "collabs";

function DeliveredSongs({ profileId }: { profileId: string }) {
  const q = useQuery({
    queryKey: ["profile-deliveries", profileId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("deliveries")
        .select(DELIVERY_WITH_REQUEST_SELECT)
        .eq("creator_id", profileId)
        .order("created_at", { ascending: false })
        .limit(40);
      if (error) throw error;
      // Show the newest delivery per request only.
      const seen = new Set<string>();
      return ((data ?? []) as Delivery[]).filter((d) => (seen.has(d.request_id) ? false : (seen.add(d.request_id), true)));
    },
  });
  if (q.isLoading) return <div className="skeleton h-64 w-full" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data?.length) return <EmptyState icon={<Music2 className="h-5 w-5" aria-hidden />} title="No delivered songs yet" body="Songs made for requests on ONUS will appear here." />;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {q.data.map((d) => (
        <div key={d.id} className="min-w-0">
          <SunoMedia url={d.suno_url} songId={d.suno_song_id} title={d.request?.title} />
          <div className="mt-2.5 flex items-center justify-between gap-3 text-sm">
            {d.request ? (
              <Link to={`/requests/${d.request.id}`} className="min-w-0 truncate font-medium text-fg-soft hover:text-accent-text">
                {d.request.title}
              </Link>
            ) : (
              <span />
            )}
            <span className="shrink-0 text-xs text-fg-subtle">{formatDate(d.created_at)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function PostedRequests({ profileId }: { profileId: string }) {
  const q = useQuery({
    queryKey: ["profile-requests", profileId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("song_requests")
        .select(REQUEST_LIST_SELECT)
        .eq("requester_id", profileId)
        .neq("status", "cancelled")
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return (data ?? []) as SongRequest[];
    },
  });
  if (q.isLoading) return <SkeletonCards count={3} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data?.length) return <EmptyState icon={<FileText className="h-5 w-5" aria-hidden />} title="No requests posted" />;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {q.data.map((r) => (
        <RequestCard key={r.id} request={r} showStatus />
      ))}
    </div>
  );
}

function PostedCollabs({ profileId }: { profileId: string }) {
  const q = useQuery({
    queryKey: ["profile-collabs", profileId],
    queryFn: async () => {
      const { data, error } = await supabase.from("collab_posts").select(COLLAB_SELECT).eq("author_id", profileId).order("created_at", { ascending: false }).limit(30);
      if (error) throw error;
      return (data ?? []) as CollabPost[];
    },
  });
  if (q.isLoading) return <SkeletonCards count={3} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data?.length) return <EmptyState icon={<Users className="h-5 w-5" aria-hidden />} title="No collabs posted" />;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {q.data.map((c) => (
        <CollabCard key={c.id} post={c} />
      ))}
    </div>
  );
}

export default function ProfilePage() {
  const { handle = "" } = useParams();
  const { user } = useAuth();
  const [tab, setTab] = useState<TabKey>("songs");
  const validHandle = /^[A-Za-z0-9_]{1,40}$/.test(handle);

  const q = useQuery({
    queryKey: ["profile", handle.toLowerCase()],
    enabled: validHandle,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("handle", handle).maybeSingle();
      if (error) throw error;
      return data as Profile | null;
    },
  });
  const profile = q.data;
  useTitle(profile ? `${displayName(profile)} (@${profile.handle})` : null);

  if (q.isLoading) return <PageLoading />;
  if (q.isError)
    return (
      <div className="container-onus py-16">
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      </div>
    );
  if (!validHandle || !profile)
    return (
      <div className="container-onus py-16">
        <EmptyState
          icon={<UserX className="h-5 w-5" aria-hidden />}
          title="No one goes by that handle"
          body={validHandle ? `We could not find @${handle}.` : "That is not a valid handle."}
          action={<ButtonLink to="/">Go home</ButtonLink>}
        />
      </div>
    );

  const isMe = user?.id === profile.id;

  return (
    <div className="container-onus py-12 sm:py-16">
      <section className="card relative overflow-hidden p-6 sm:p-8">
        <div className="absolute inset-x-0 top-0 h-24 bg-[radial-gradient(80%_100%_at_20%_0%,hsl(262_83%_62%/0.18),transparent)]" aria-hidden />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-start">
          <Avatar profile={profile} size="xl" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <h1 className="break-words text-2xl font-semibold sm:text-3xl">{displayName(profile)}</h1>
                <p className="mt-0.5 text-fg-subtle">@{profile.handle}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {isMe ? (
                  <ButtonLink to="/settings" variant="secondary" size="sm">
                    <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit profile
                  </ButtonLink>
                ) : (
                  <ButtonLink to={user ? `/inbox/${profile.handle}` : `/auth?next=${encodeURIComponent(`/inbox/${profile.handle}`)}`} size="sm">
                    <Mail className="h-3.5 w-3.5" aria-hidden /> Message
                  </ButtonLink>
                )}
                {profile.suno_handle && (
                  <a href={sunoProfileUrl(profile.suno_handle)} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "sm")}>
                    @{profile.suno_handle} on Suno <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  </a>
                )}
              </div>
            </div>
            {(profile.open_to_requests || profile.open_to_collabs) && (
              <div className="mt-4 flex flex-wrap gap-2">
                {profile.open_to_requests && <Badge tone="success">Taking requests</Badge>}
                {profile.open_to_collabs && <Badge tone="accent">Open to collabs</Badge>}
              </div>
            )}
            {profile.bio ? (
              <p className="mt-4 max-w-2xl whitespace-pre-line break-words text-fg-soft">{profile.bio}</p>
            ) : (
              isMe && (
                <p className="mt-4 text-sm text-fg-subtle">
                  Your bio is empty. <Link to="/settings" className="link">Add one</Link> so people know what you make.
                </p>
              )
            )}
            {((profile.genres?.length ?? 0) > 0 || (profile.skills?.length ?? 0) > 0) && (
              <dl className="mt-5 grid gap-4 sm:grid-cols-2">
                {(profile.genres?.length ?? 0) > 0 && (
                  <div>
                    <dt className="mb-2 text-xs uppercase tracking-wide text-fg-subtle">Genres</dt>
                    <dd className="flex flex-wrap gap-1.5">
                      {profile.genres!.map((g) => (
                        <Tag key={g}>{g}</Tag>
                      ))}
                    </dd>
                  </div>
                )}
                {(profile.skills?.length ?? 0) > 0 && (
                  <div>
                    <dt className="mb-2 text-xs uppercase tracking-wide text-fg-subtle">Skills</dt>
                    <dd className="flex flex-wrap gap-1.5">
                      {profile.skills!.map((s) => (
                        <Tag key={s}>{s}</Tag>
                      ))}
                    </dd>
                  </div>
                )}
              </dl>
            )}
            <div className="mt-5 flex items-center justify-between gap-3 text-xs text-fg-subtle">
              <span>Joined {formatDate(profile.created_at)}</span>
              {!isMe && <ReportButton targetType="profile" targetId={profile.id} />}
            </div>
          </div>
        </div>
      </section>

      <div className="mt-10">
        <Tabs<TabKey>
          label="Profile sections"
          value={tab}
          onChange={setTab}
          tabs={[
            { key: "songs", label: "Delivered songs" },
            { key: "requests", label: "Requests posted" },
            { key: "collabs", label: "Collabs" },
          ]}
        />
        <div className="mt-6" role="tabpanel">
          {tab === "songs" && <DeliveredSongs profileId={profile.id} />}
          {tab === "requests" && <PostedRequests profileId={profile.id} />}
          {tab === "collabs" && <PostedCollabs profileId={profile.id} />}
        </div>
      </div>
    </div>
  );
}
