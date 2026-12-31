import { useQuery } from "@tanstack/react-query";
import { ArrowRight, MessagesSquare, Music2, Radio as RadioIcon, Rss, Send, UserRound, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { COLLAB_SELECT, REQUEST_LIST_SELECT } from "../lib/selects";
import type { CollabPost, SongRequest } from "../lib/types";
import { useAuth } from "../auth/AuthProvider";
import { useAdsOn } from "../lib/features/paidSpot";
import { CollabCard, RequestCard } from "../components/Cards";
import { EmptyState, ErrorState, SkeletonCards } from "../components/States";
import { Ticker } from "../components/Broadcast";
import { HeroPlayer } from "../components/radio-player/HeroPlayer";
import { ChallengeStrip } from "../components/growth/ChallengeHome";
import { FoundingLeft } from "../components/growth/Founding";
import { ButtonLink } from "../components/ui";
import { LOOKING_FOR } from "../lib/constants";

const COMMUNITY = [
  {
    icon: Music2,
    title: "Songs",
    body: "Add songs you made with Suno, Treblo, Google Flow Music, Eleven Music, Udio or another tool. People can like, comment and save them to playlists.",
    to: "/explore",
    cta: "Explore songs",
  },
  {
    icon: UserRound,
    title: "Profiles",
    body: "A page for your music: banner, accent color, links to where you make music and a pinned song.",
    to: "/explore?tab=musicians",
    cta: "Meet musicians",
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
    title: "Chat and forum",
    body: "Ask for feedback, trade prompt ideas, show off a song or get help from people who make music the same way.",
    to: "/forum",
    cta: "Visit the forum",
  },
];

/** How a song gets on the air. Matches the Radio page: songs join the shuffle and the host introduces them. */
const RADIO_STEPS = [
  {
    title: "Make a song",
    body: "Use any AI music tool you like. Download the audio file of the finished song.",
  },
  {
    title: "Send it in",
    body: "Put the file in the box. ONUS reads its title, link and cover for you. It is free.",
  },
  {
    title: "Hear it on air",
    body: "It joins the shuffle for everyone listening, the host introduces it, and listeners vote and comment.",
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

export default function Landing() {
  const ads = useAdsOn();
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

  // Someone new has no song on ONUS to pick on the Radio page, so this goes to the box that adds one, file and all.
  const sendTo = user ? "/songs/new" : "/auth?mode=signup&next=%2Fsongs%2Fnew";

  return (
    <>
      <ChallengeStrip />
      {/* Hero: the radio first. Headline, one line, the live player, then the two actions (phone order). */}
      <section className="relative overflow-hidden">
        <div className="container-onus pb-14 pt-10 sm:pb-20 sm:pt-16">
          <p className="label mb-5 flex items-center gap-2 sm:mb-6">
            <span className="inline-block h-2 w-2 rounded-full bg-flare" aria-hidden />
            <span className="text-flare-text">ONUS Radio</span>
            <span>/ Free / On air 24/7</span>
          </p>
          <h1 className="display misreg text-display-xl">
            Get your song
            <br />
            on the radio
            <br />
            <span className="highlighter">tonight</span>.
          </h1>
          <div className="mt-8 grid items-start gap-8 lg:mt-10 lg:grid-cols-[1fr_1fr] lg:gap-x-12 lg:gap-y-8">
            <p className="max-w-[52ch] text-lg leading-relaxed text-fg-soft lg:col-start-1 lg:row-start-1">
              ONUS is a free 24/7 radio and a home for AI musicians on any tool. Send in a song you made and it plays for everyone listening. Then find
              collaborators and talk shop with people who make music the same way.
            </p>
            <HeroPlayer className="lg:col-start-2 lg:row-span-2 lg:row-start-1" />
            <div className="lg:col-start-1 lg:row-start-2">
              <div className="flex flex-col gap-3 sm:flex-row sm:gap-4">
                <ButtonLink to={sendTo} size="lg">
                  <Send className="h-4 w-4" aria-hidden /> Send your song
                </ButtonLink>
                <ButtonLink to="/radio" variant="secondary" size="lg">
                  <RadioIcon className="h-4 w-4" aria-hidden /> Listen now
                </ButtonLink>
              </div>
              <p className="mt-4 text-sm text-fg-muted">Works with Suno, Treblo, Google Flow Music, Eleven Music and more. {ads.known && !ads.on ? "No money changes hands." : "Free to join."}</p>
              {/* The room is kept while the number loads, so nothing below moves. */}
              <div className="mt-3 min-h-10">
                <FoundingLeft />
              </div>
            </div>
          </div>
        </div>
        <Ticker
          label="Things to do on ONUS"
          items={[
            { label: "ONUS Radio", to: "/radio" },
            { label: "Collabs", to: "/collabs" },
            { label: "Find people", to: "/find" },
            { label: "Chat", to: "/chat" },
            { label: "The forum", to: "/forum" },
            { label: "Challenges", to: "/challenges" },
            { label: "Take lineups", to: "/lineups" },
            { label: "Prompt detective", to: "/detective" },
            { label: "Prompt recipes", to: "/recipes" },
            { label: "Song requests", to: "/requests" },
          ]}
        />
      </section>

      {/* How the radio works */}
      <section className="border-b border-ink-600 bg-ink-900">
        <div className="container-onus py-16 sm:py-20">
          <SectionHead label="ONUS Radio / 01" title="Three steps from your laptop to the air." className="max-w-2xl" />
          {/* Numbered stamps on a run of tickets joined by a dashed line, like a printed running order. */}
          <ol className="step-run mt-12 grid gap-x-5 gap-y-12 md:grid-cols-3">
            {RADIO_STEPS.map((s, i) => (
              <li key={s.title} className="step-ticket relative">
                <span className="step-stamp" aria-hidden>
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h3 className="mt-4 text-xl font-bold">{s.title}</h3>
                <p className="mt-2 text-sm text-fg-muted">{s.body}</p>
              </li>
            ))}
          </ol>
          <div className="mt-12 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
            <ButtonLink to={sendTo}>
              <Send className="h-4 w-4" aria-hidden /> Send your song
            </ButtonLink>
            <Link to="/radio" className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-accent-text hover:underline">
              See the channels and schedule <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>
      </section>

      {/* Community */}
      <section className="container-onus pb-4 pt-20">
        <div className="max-w-2xl">
          <SectionHead label="Community / 02" title="A home for AI musicians." />
          <p className="mt-5 text-fg-soft">Share what you make, follow the people whose songs you love and talk shop in the chat and the forum.</p>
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

      {/* Collabs */}
      <section className="container-onus pt-24">
        <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <SectionHead label="Collabs / 03" title="Find the missing piece of your track." />
            <p className="mt-5 text-fg-soft">
              Post what you need, share a link to your work in progress, and let other creators reply with theirs. Close the post when you have found your
              people.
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

      {/* Song requests: one more way in, below the radio and the community. */}
      <section className="container-onus pt-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <SectionHead label="Song requests / 04" title="Make a song someone asked for." />
            <p className="mt-5 text-fg-soft">
              Fans post the songs they would love to hear. Claim one with a short note and a sample, and if they pick you, deliver a link to the finished
              song.
            </p>
          </div>
          <Link to="/requests" className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-accent-text hover:underline">
            See all requests <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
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
              body="Want a song made for you? Describe it and artists can claim it."
              tabs={[{ label: "Request a song", to: user ? "/requests/new" : "/auth?mode=signup&next=%2Frequests%2Fnew" }]}
            />
          )}
        </div>
      </section>

      {/* CTA */}
      <section className="container-onus pt-24">
        <div className="relative overflow-hidden rounded-cut border border-ink-600 bg-ink-900 px-6 py-14 text-center sm:px-12">
          <div className="cta-halftone halftone" aria-hidden />
          <div className="relative">
            <p className="label mb-4">ONUS Radio</p>
            <h2 className="display mx-auto max-w-3xl text-display-l">Your song could be next on air.</h2>
            <p className="mx-auto mt-5 max-w-xl text-fg-soft">Make a free account, add a song you made with any AI music tool and it plays on the radio.</p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <ButtonLink to={sendTo} size="lg">
                <Send className="h-4 w-4" aria-hidden /> Send your song
              </ButtonLink>
              <ButtonLink to="/radio" variant="secondary" size="lg">
                <RadioIcon className="h-4 w-4" aria-hidden /> Listen now
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
