import { Ear, ListMusic, MapPin, PartyPopper, Radio, Search, Smile, Sparkles } from "lucide-react";
import { HubCard, PageHeader } from "../components/Cards";
import { SomeHidden } from "../components/MyOnus";

/** Entry point for the listening games, so the main menu stays short. */
export default function Play() {
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader eyebrow="Play" title="Listen, vote and guess" description="Small ways to take part, even if you don't make songs yourself. Pick one to start." />
      <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <HubCard
          to="/radio"
          icon={<Radio className="h-5 w-5" aria-hidden />}
          title="ONUS Radio"
          body="One station for everyone, on all day and all night, with a host between songs and a few channels to pick from. Tune in and hear the same song, at the same second, as everyone else on your channel."
          cta="Tune in"
        />
        <HubCard
          to="/guess"
          icon={<Ear className="h-5 w-5" aria-hidden />}
          title="ONUS Guess"
          body="Hear a short clip and call its label: AI, AI+Human, Human+AI or Human. Five a day, every day you play adds up, and the answer only after you guess."
          cta="Play today's five"
        />
        <HubCard
          to="/mood"
          icon={<Smile className="h-5 w-5" aria-hidden />}
          title="Mood radio"
          body="Pick a feeling or what you're doing. ONUS plays the songs that sound like it."
          cta="Pick a mood"
        />
        <HubCard
          to="/parties"
          icon={<PartyPopper className="h-5 w-5" aria-hidden />}
          title="Listening parties"
          body="Everyone hears the same song at the same second, and talks while it plays."
          cta="See the parties"
        />
        <HubCard
          to="/scenes"
          icon={<MapPin className="h-5 w-5" aria-hidden />}
          title="City scenes"
          body="The top 10 of a city, by the artists who stand for it."
          cta="See the cities"
        />
        <HubCard
          to="/lineups"
          icon={<ListMusic className="h-5 w-5" aria-hidden />}
          title="Take Lineups"
          body="A creator made a few takes of the same prompt. Listen without knowing which is which, and vote for the one to keep."
          cta="Vote on a lineup"
        />
        <HubCard
          to="/detective"
          icon={<Search className="h-5 w-5" aria-hidden />}
          title="Prompt Detective"
          body="Listen to a song with a hidden prompt and guess its style tags. Scores and the real prompt show at the reveal."
          cta="Solve a case"
        />
        <HubCard
          to="/vault"
          icon={<Sparkles className="h-5 w-5" aria-hidden />}
          title="Happy Accident Vault"
          body="The best moments where the AI did something nobody asked for, marked by listeners on song pages."
          cta="Browse the vault"
        />
      </ul>
      <SomeHidden />
    </div>
  );
}
