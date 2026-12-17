import { useQuery } from "@tanstack/react-query";
import { ArrowRight, MessagesSquare, Music2, Rss, UserRound, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { COLLAB_SELECT, REQUEST_LIST_SELECT } from "../lib/selects";
import type { CollabPost, SongRequest } from "../lib/types";
import { useAuth } from "../auth/AuthProvider";
import { CollabCard, RequestCard } from "../components/Cards";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { FlyerWall, Ticker } from "../components/Broadcast";
import { ButtonLink } from "../components/ui";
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
    title: "Describe the song",
    body: "Tell creators who it is for, the story, the genres and the mood. Add a token budget and a date if you have them.",
  },
  {
    title: "Pick a creator",
    body: "Suno creators send you a short pitch with how many song tokens they ask for and a sample of their work. You choose the one that fits.",
  },
  {
    title: "Get your song",
    body: "Your creator delivers a Suno link you can play right on the request. Approve it when it feels right.",
  },
];

/** Broadcast section header: mono label, condensed h2, then a short paper tape rule. */
function SectionHead({ label, title, className }: { label: string; title: string; className?: string }) {
  return (
    <div className={className}>
      <p className="eyebrow mb-3">{label}</p>
      <h2 className="text-3xl font-[750] sm:text-[2.75rem] sm:leading-[1]">{title}</h2>
      <span className="tape-rule" aria-hidden />
    </div>
  );
}

function SectionHeading({ eyebrow, title, link, linkLabel }: { eyebrow: string; title: string; link: string; linkLabel: string }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <SectionHead label={eyebrow} title={title} />
      <Link to={link} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-accent-text hover:underline">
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
      {/* Hero: a flyer headline, then the pitch beside a wall of abstract plates. */}
      <section className="relative overflow-hidden">
        <div className="container-onus pb-14 pt-12 sm:pb-20 sm:pt-20">
          <p className="label mb-6">For Suno musicians / Est. 2026</p>
          <h1 className="display misreg text-display-xl">
            A custom song,
            <br />
            made by someone
            <br />
            who <span className="highlighter">gets</span> it.
          </h1>
          {/* items-start keeps the intro and buttons right under the headline; the art sits beside them. */}
          <div className="mt-8 grid items-start gap-10 lg:mt-10 lg:grid-cols-[1fr_1fr] lg:gap-12">
            <div>
              <p className="max-w-[52ch] text-lg leading-relaxed text-fg-soft">
                Ask Suno creators for a song for a birthday, a wedding, a team or just yourself. Or team up with other creators for vocals, lyrics and cover
                art.
              </p>
              <div className="mt-8 flex flex-col gap-4 sm:flex-row">
                <ButtonLink to={user ? "/requests/new" : "/auth?mode=signup&next=%2Frequests%2Fnew"} size="lg">
                  Request a song <ArrowRight className="h-4 w-4" aria-hidden />
                </ButtonLink>
                <ButtonLink to="/requests" variant="secondary" size="lg">
                  Browse open requests
                </ButtonLink>
              </div>
            </div>
            <FlyerWall />
          </div>
        </div>
        <Ticker
          label="Things to do on ONUS"
          items={[
            { label: "Song requests", to: "/requests" },
            { label: "Collabs", to: "/collabs" },
            { label: "Take lineups", to: "/lineups" },
            { label: "Prompt detective", to: "/detective" },
            { label: "Happy accident vault", to: "/vault" },
            { label: "Prompt recipes", to: "/recipes" },
            { label: "Prompt relays", to: "/relays" },
            { label: "Sealed songs", to: "/seals" },
            { label: "Chip-In group songs", to: "/requests" },
            { label: "The forum", to: "/forum" },
          ]}
        />
      </section>

      {/* Community */}
      <section className="container-onus pb-20 pt-20">
        <div className="max-w-2xl">
          <SectionHead label="Community / 01" title="A home for Suno musicians." />
          <p className="mt-5 text-fg-soft">Share what you make, follow the people whose songs you love and talk shop in the forum.</p>
        </div>
        {/* Four flyers on paper stock: taped up, a stamp for the icon, and a perforated tear-off tab that is the link. */}
        <ul className="mt-12 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
          {COMMUNITY.map((c, i) => (
            <li key={c.title} className="stock-card flex flex-col" data-tilt={i % 2 ? "right" : "left"}>
              <div className="relative flex flex-1 flex-col px-5 pb-5 pt-7">
                <div className="flex items-center justify-between gap-3">
                  <span className="stamp stamp-ink">
                    <c.icon className="h-5 w-5" strokeWidth={2} aria-hidden />
                  </span>
                  <span className="font-mono text-label font-semibold text-ink-600" aria-hidden>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                </div>
                <h3 className="stock-title mt-5">{c.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">{c.body}</p>
              </div>
              <div className="flyer-tabs">
                <Link to={c.to} className="flyer-tab">
                  {c.cta} <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* How it works */}
      <section className="border-y border-ink-600 bg-ink-900">
        <div className="container-onus py-20">
          <SectionHead label="Song requests / 02" title="Three steps from idea to a song you can share." className="max-w-2xl" />
          {/* Numbered stamps on a run of tickets joined by a dashed line, like a printed running order. */}
          <ol className="step-run mt-14 grid gap-x-5 gap-y-12 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="step-ticket relative">
                <span className="step-stamp" aria-hidden>
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h3 className="mt-4 text-xl font-bold">{s.title}</h3>
                <p className="mt-2 text-sm text-fg-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Latest requests */}
      <section className="container-onus pt-20">
        <SectionHeading eyebrow="Open now / 03" title="Latest song requests" link="/requests" linkLabel="See all requests" />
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
              variant="flyer"
              headingLevel={3}
              title="No open requests yet"
              body="Be the first. Describe the song you want and creators will pitch to make it."
              tabs={[{ label: "Request a song", to: user ? "/requests/new" : "/auth?mode=signup&next=%2Frequests%2Fnew" }]}
            />
          )}
        </div>
      </section>

      {/* Collabs */}
      <section className="container-onus pt-24">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <SectionHead label="Collabs / 04" title="Find the missing piece of your track." />
            <p className="mt-5 text-fg-soft">
              Post what you need, share a Suno link to your work in progress, and let other creators reply with theirs. Close the post when you have found
              your people.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {LOOKING_FOR.filter((l) => l !== "Other").map((l) => (
                <Link key={l} to={`/collabs?for=${encodeURIComponent(l)}`} className="inline-flex min-h-8 items-center rounded-full border border-line px-3 font-mono text-[0.8125rem] text-fg-soft hover:border-fg hover:text-fg">
                  {l}
                </Link>
              ))}
            </div>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <ButtonLink to={user ? "/collabs/new" : "/auth?mode=signup&next=%2Fcollabs%2Fnew"} variant="secondary">
                <Users className="h-4 w-4" aria-hidden /> Start a collab
              </ButtonLink>
              <Link to="/collabs" className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-accent-text hover:underline">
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
                variant="flyer"
                headingLevel={3}
                className="lg:pt-2"
                title="No open collabs yet"
                body="Need a voice, a verse or cover art? Post the first one."
                tabs={[{ label: "Start a collab", to: user ? "/collabs/new" : "/auth?mode=signup&next=%2Fcollabs%2Fnew" }]}
              />
            )}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="container-onus pt-24">
        <div className="relative overflow-hidden rounded-cut border border-ink-600 bg-ink-900 px-6 py-14 text-center sm:px-12">
          <div className="cta-halftone halftone" aria-hidden />
          <div className="relative">
            <p className="label mb-4">Creators</p>
            <h2 className="display mx-auto max-w-3xl text-display-l">Make songs people actually asked for.</h2>
            <p className="mx-auto mt-5 max-w-xl text-fg-soft">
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
