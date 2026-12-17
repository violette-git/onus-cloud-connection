import { useQuery } from "@tanstack/react-query";
import { ArrowRight, FileText, Handshake, MessageSquareQuote, MessagesSquare, Music2, PenLine, Rss, Sparkles, CheckCircle2, UserRound, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { COLLAB_SELECT, REQUEST_LIST_SELECT } from "../lib/selects";
import type { CollabPost, SongRequest } from "../lib/types";
import { useAuth } from "../auth/AuthProvider";
import { CollabCard, RequestCard } from "../components/Cards";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { LogoMark } from "../components/Logo";
import { ButtonLink, Badge } from "../components/ui";
import { LOOKING_FOR } from "../lib/constants";

const COMMUNITY = [
  {
    icon: UserRound,
    title: "Profiles",
    body: "A page for your music: banner, accent color, links, your Suno profile and a pinned song.",
    to: "/explore?tab=musicians",
    cta: "Meet musicians",
  },
  {
    icon: Music2,
    title: "Songs",
    body: "Add songs you made on Suno. They play with the official Suno player, and people can like, comment and save them to playlists.",
    to: "/explore",
    cta: "Explore songs",
  },
  {
    icon: Rss,
    title: "Feed",
    body: "Follow musicians and genres you love. Your home feed shows their posts and the songs they share.",
    to: "/auth?mode=signup",
    cta: "Start your feed",
  },
  {
    icon: MessagesSquare,
    title: "Forum",
    body: "Ask for feedback, trade prompt ideas, show off a song or get help from people who make music the same way.",
    to: "/forum",
    cta: "Visit the forum",
  },
];

const STEPS = [
  {
    icon: PenLine,
    title: "Describe the song",
    body: "Tell creators who it is for, the story, the genres and the mood. Add a token budget and a date if you have them.",
  },
  {
    icon: MessageSquareQuote,
    title: "Pick a creator",
    body: "Suno creators send you a short pitch with how many song tokens they ask for and a sample of their work. You choose the one that fits.",
  },
  {
    icon: CheckCircle2,
    title: "Get your song",
    body: "Your creator delivers a Suno link you can play right on the request. Approve it when it feels right.",
  },
];

function SectionHeading({ eyebrow, title, link, linkLabel }: { eyebrow: string; title: string; link: string; linkLabel: string }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="eyebrow mb-2">{eyebrow}</p>
        <h2 className="text-2xl font-semibold sm:text-3xl">{title}</h2>
      </div>
      <Link to={link} className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-text hover:underline">
        {linkLabel} <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
    </div>
  );
}

export default function Landing() {
  const { user } = useAuth();

  const requests = useQuery({
    queryKey: ["landing", "requests"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("song_requests")
        .select(REQUEST_LIST_SELECT)
        .eq("status", "open")
        .order("created_at", { ascending: false })
        .limit(6);
      if (error) throw error;
      return (data ?? []) as SongRequest[];
    },
  });

  const collabs = useQuery({
    queryKey: ["landing", "collabs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("collab_posts")
        .select(COLLAB_SELECT)
        .eq("status", "open")
        .order("created_at", { ascending: false })
        .limit(4);
      if (error) throw error;
      return (data ?? []) as CollabPost[];
    },
  });

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="container-onus pb-20 pt-16 sm:pb-28 sm:pt-24">
          <div className="grid items-center gap-14 lg:grid-cols-[1.15fr_0.85fr]">
            <div>
              <Badge tone="accent" className="mb-6">
                <Sparkles className="h-3.5 w-3.5" aria-hidden /> Made for the Suno community
              </Badge>
              <h1 className="text-[2.25rem] font-semibold leading-[1.06] sm:text-6xl">
                A custom song,
                <br />
                <span className="text-fg-muted">made by someone</span>
                <br />
                who gets it.
              </h1>
              <p className="mt-6 max-w-xl text-lg text-fg-muted">
                Ask Suno creators for a song for a birthday, a wedding, a team or just yourself. Or team up with other creators for vocals, lyrics and cover
                art.
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <ButtonLink to={user ? "/requests/new" : "/auth?mode=signup&next=%2Frequests%2Fnew"} size="lg">
                  Request a song <ArrowRight className="h-4 w-4" aria-hidden />
                </ButtonLink>
                <ButtonLink to="/requests" variant="secondary" size="lg">
                  Browse open requests
                </ButtonLink>
              </div>
            </div>

            {/* Visual: a request moving through its stages */}
            <div className="relative mx-auto w-full max-w-md lg:max-w-none" aria-hidden>
              <div className="absolute -inset-8 rounded-[32px] bg-[radial-gradient(closest-side,hsl(262_83%_62%/0.22),transparent)]" />
              <div className="relative rounded-2xl border border-ink-500 bg-ink-850/90 p-5 shadow-2xl backdrop-blur">
                <div className="flex items-center justify-between">
                  <span className="font-display text-xs font-semibold uppercase tracking-[0.18em] text-fg-subtle">How a request flows</span>
                  <LogoMark size={22} />
                </div>
                <div className="mt-5 space-y-3">
                  {[
                    { icon: FileText, label: "Request posted", sub: "Story, genres, mood, token budget" },
                    { icon: MessageSquareQuote, label: "Pitches arrive", sub: "Song tokens, message, Suno sample" },
                    { icon: Handshake, label: "Creator chosen", sub: "Work begins" },
                    { icon: Music2, label: "Song delivered", sub: "Plays right on the page" },
                  ].map((row, i) => (
                    <div key={row.label} className="flex items-center gap-3 rounded-xl border border-ink-600 bg-ink-900 px-3.5 py-3">
                      <span
                        className={
                          i === 3
                            ? "flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-white"
                            : "flex h-9 w-9 items-center justify-center rounded-lg bg-ink-700 text-fg-soft"
                        }
                      >
                        <row.icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-fg">{row.label}</span>
                        <span className="block truncate text-xs text-fg-subtle">{row.sub}</span>
                      </span>
                      <span className="ml-auto font-display text-xs text-fg-subtle">0{i + 1}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Community */}
      <section className="container-onus pb-20">
        <div className="max-w-2xl">
          <p className="eyebrow mb-2">Community</p>
          <h2 className="text-2xl font-semibold sm:text-3xl">A home for Suno musicians.</h2>
          <p className="mt-3 text-fg-muted">Share what you make, follow the people whose songs you love and talk shop in the forum.</p>
        </div>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {COMMUNITY.map((c) => (
            <li key={c.title} className="card flex flex-col p-6">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-soft text-accent-text">
                <c.icon className="h-5 w-5" aria-hidden />
              </span>
              <h3 className="mt-5 text-lg font-semibold">{c.title}</h3>
              <p className="mt-2 text-sm text-fg-muted">{c.body}</p>
              <Link to={c.to} className="mt-auto inline-flex items-center gap-1.5 pt-5 text-sm font-medium text-accent-text hover:underline">
                {c.cta} <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* How it works */}
      <section className="border-y border-ink-600 bg-ink-900/50">
        <div className="container-onus py-20">
          <p className="eyebrow mb-2">Song requests</p>
          <h2 className="max-w-2xl text-2xl font-semibold sm:text-3xl">Three steps from idea to a song you can share.</h2>
          <ol className="mt-10 grid gap-4 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="card p-6">
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-soft text-accent-text">
                    <s.icon className="h-5 w-5" aria-hidden />
                  </span>
                  <span className="font-display text-3xl font-semibold text-fg-subtle" aria-hidden>{i + 1}</span>
                </div>
                <h3 className="mt-5 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm text-fg-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Latest requests */}
      <section className="container-onus pt-20">
        <SectionHeading eyebrow="Open now" title="Latest song requests" link="/requests" linkLabel="See all requests" />
        <div className="mt-8">
          {requests.isLoading ? (
            <SkeletonCards count={3} />
          ) : requests.isError ? (
            <ErrorState error={requests.error} onRetry={() => requests.refetch()} />
          ) : requests.data && requests.data.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {requests.data.map((r) => (
                <RequestCard key={r.id} request={r} />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Music2 className="h-5 w-5" aria-hidden />}
              title="No open requests yet"
              body="Be the first. Describe the song you want and creators will pitch to make it."
              action={<ButtonLink to="/requests/new">Request a song</ButtonLink>}
            />
          )}
        </div>
      </section>

      {/* Collabs */}
      <section className="container-onus pt-24">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <p className="eyebrow mb-2">Collabs</p>
            <h2 className="text-2xl font-semibold sm:text-3xl">Find the missing piece of your track.</h2>
            <p className="mt-4 text-fg-muted">
              Post what you need, share a Suno link to your work in progress, and let other creators reply with theirs. Close the post when you have found
              your people.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {LOOKING_FOR.filter((l) => l !== "Other").map((l) => (
                <Link key={l} to={`/collabs?for=${encodeURIComponent(l)}`} className="rounded-full border border-ink-600 bg-ink-900 px-3 py-1 text-sm text-fg-muted hover:border-ink-500 hover:text-fg">
                  {l}
                </Link>
              ))}
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <ButtonLink to={user ? "/collabs/new" : "/auth?mode=signup&next=%2Fcollabs%2Fnew"} variant="secondary">
                <Users className="h-4 w-4" aria-hidden /> Start a collab
              </ButtonLink>
              <Link to="/collabs" className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-text hover:underline">
                Browse collabs <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </div>
          <div>
            {collabs.isLoading ? (
              <SkeletonCards count={2} className="lg:grid-cols-2" />
            ) : collabs.isError ? (
              <ErrorState compact error={collabs.error} onRetry={() => collabs.refetch()} />
            ) : collabs.data && collabs.data.length > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {collabs.data.map((c) => (
                  <CollabCard key={c.id} post={c} />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={<Users className="h-5 w-5" aria-hidden />}
                title="No open collabs yet"
                body="Need a voice, a verse or cover art? Post the first one."
                action={<ButtonLink to="/collabs/new" variant="secondary">Start a collab</ButtonLink>}
              />
            )}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="container-onus pt-24">
        <div className="relative overflow-hidden rounded-2xl border border-ink-500 bg-ink-850 px-6 py-14 text-center sm:px-12">
          <div className="absolute inset-0 bg-[radial-gradient(60%_90%_at_50%_0%,hsl(262_83%_62%/0.20),transparent)]" aria-hidden />
          <div className="relative">
            <h2 className="mx-auto max-w-2xl text-3xl font-semibold sm:text-4xl">Make songs people actually asked for.</h2>
            <p className="mx-auto mt-4 max-w-xl text-fg-muted">
              Creators: set up a profile, link your Suno page and switch on requests. Pitch on the songs you want to make.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <ButtonLink to={user ? "/settings" : "/auth?mode=signup"} size="lg">
                {user ? "Set up your profile" : "Create a free account"}
              </ButtonLink>
              <ButtonLink to="/requests" variant="secondary" size="lg">
                See what people want
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
