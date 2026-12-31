import { Link } from "react-router-dom";
import { Baby, ArrowLeftRight, BookOpen, CalendarDays, Gift, Handshake, LifeBuoy, Music2, Radio, Repeat2, SplitSquareHorizontal, Users } from "lucide-react";
import { HubCard, PageHeader } from "../components/Cards";
import { SomeHidden } from "../components/MyOnus";

/** One place for the ways to make songs with other people. */
export default function MakePage() {
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader
        eyebrow="Make"
        title="Make songs with other people"
        description="Pick a way to start. Each one keeps track of who did what, so everyone gets credit."
      />
      <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <HubCard
          to="/recipes"
          icon={<BookOpen className="h-5 w-5" aria-hidden />}
          title="Prompt recipes"
          body="Share the style prompt and section tags behind a song. Others copy or fork it, and their songs credit you."
          cta="See prompt recipes"
        />
        <HubCard
          to="/relays"
          icon={<Repeat2 className="h-5 w-5" aria-hidden />}
          title="Prompt relays"
          body="A word game for 4 to 8 players. Each adds one piece, seeing only the piece before. The last player makes the song."
          cta="See prompt relays"
        />
        <HubCard
          to="/collabs"
          icon={<Handshake className="h-5 w-5" aria-hidden />}
          title="Collabs"
          body="Ask for help on a track, like vocals, lyrics or cover art, and find people to work with."
          cta="See collabs"
        />
        <HubCard
          to="/swap"
          icon={<ArrowLeftRight className="h-5 w-5" aria-hidden />}
          title="Review swap"
          body="Put your song in line and three artists tell you what works and what they would change. Then review three back."
          cta="Get three reviews"
        />
        <HubCard
          to="/versions"
          icon={<SplitSquareHorizontal className="h-5 w-5" aria-hidden />}
          title="Two versions"
          body="Can't decide between two versions of a song? Listeners hear both without names and pick one. You see which won, and why."
          cta="Try two versions"
        />
        <HubCard
          to="/releases"
          icon={<CalendarDays className="h-5 w-5" aria-hidden />}
          title="Release planner"
          body="Pick the day your song comes out and get the steps up to it, each with its own day."
          cta="Plan a release"
        />
        <HubCard
          to="/radio-hours"
          icon={<Radio className="h-5 w-5" aria-hidden />}
          title="Book the radio"
          body="Pick the hour a new song plays for the first time, or fill an hour of ONUS Radio with songs you choose."
          cta="Book an hour"
        />
        <HubCard
          to="/requests"
          icon={<Music2 className="h-5 w-5" aria-hidden />}
          title="Request board"
          body="Post a song you want to hear, or claim a request and make it. Friends can back a request by promising to stream or share it."
          cta="See the request board"
        />
        <HubCard
          to="/kids-songs"
          icon={<Baby className="h-5 w-5" aria-hidden />}
          title="Songs for kids"
          body="Offer songs of yours, or a kids' version, for ONUS Kids. A person checks each one before a child hears it."
          cta="Pick songs"
        />
        <HubCard
          to="/seals"
          icon={<Gift className="h-5 w-5" aria-hidden />}
          title="Sealed songs"
          body="Give a song as a gift. It opens from a private link, on a day you pick, in three steps, and the person can send you a reaction."
          cta="See sealed songs"
        />
        <HubCard
          to="/crews"
          icon={<Users className="h-5 w-5" aria-hidden />}
          title="Crews"
          body="Up to 12 artists under one name, with a chart of only their songs."
          cta="See the crews"
        />
        <HubCard
          to="/mentors"
          icon={<LifeBuoy className="h-5 w-5" aria-hidden />}
          title="Mentors"
          body="Artists who have done it a while help the ones who just started, one question at a time."
          cta="Find a mentor"
        />
      </ul>
      <SomeHidden />
      <p className="mt-8 text-sm text-fg-muted">
        Made a song from someone else's song? Open your song page and press Name a parent song. It joins that song's{" "}
        <Link to="/help/family-tree-and-recipes" className="link">
          family tree
        </Link>
        , and both creators get credit.
      </p>
    </div>
  );
}
