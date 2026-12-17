import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { BookOpen, Gift, Handshake, Music2, Repeat2 } from "lucide-react";
import { PageHeader } from "../components/Cards";

function Way({ to, icon, title, body, cta }: { to: string; icon: ReactNode; title: string; body: string; cta: string }) {
  return (
    <li className="card flex flex-col p-5 sm:p-6">
      <span className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-accent-soft text-accent-text">{icon}</span>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1.5 flex-1 text-sm text-fg-muted">{body}</p>
      <Link to={to} className="link mt-4 inline-flex min-h-[28px] items-center text-sm font-medium">
        {cta}
      </Link>
    </li>
  );
}

/** One place for the ways to make songs with other people. */
export default function MakePage() {
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader
        eyebrow="Make"
        title="Make songs with other people"
        description="Pick a way to start. Each one keeps track of who did what, so everyone gets credit."
      />
      <ul className="mt-10 grid gap-4 sm:grid-cols-2">
        <Way
          to="/recipes"
          icon={<BookOpen className="h-5 w-5" aria-hidden />}
          title="Prompt recipes"
          body="Share the style prompt and section tags behind a song. Others copy or fork it, and their songs credit you."
          cta="See prompt recipes"
        />
        <Way
          to="/relays"
          icon={<Repeat2 className="h-5 w-5" aria-hidden />}
          title="Prompt relays"
          body="A word game for 4 to 8 players. Each adds one piece, seeing only the piece before. The last player makes the song."
          cta="See prompt relays"
        />
        <Way
          to="/collabs"
          icon={<Handshake className="h-5 w-5" aria-hidden />}
          title="Collabs"
          body="Ask for help on a track, like vocals, lyrics or cover art, and find people to work with."
          cta="See collabs"
        />
        <Way
          to="/requests"
          icon={<Music2 className="h-5 w-5" aria-hidden />}
          title="Song requests"
          body="Ask a creator to make a custom song for you, or make songs for others. Turn on Chip-In to let friends pledge song tokens and memories toward one song."
          cta="See song requests"
        />
        <Way
          to="/seals"
          icon={<Gift className="h-5 w-5" aria-hidden />}
          title="Sealed songs"
          body="Give a song as a gift. It opens from a private link, on a day you pick, in three steps, and the person can send you a reaction."
          cta="Seal a song"
        />
      </ul>
      <p className="mt-8 text-sm text-fg-muted">
        Made a song from someone else's song? Open your song and use{" "}
        <Link to="/help#words" className="link">
          Name a parent song
        </Link>{" "}
        to add it to its family tree.
      </p>
    </div>
  );
}
