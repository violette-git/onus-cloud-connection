import { Link } from "react-router-dom";
import { ListMusic, Search, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { PageHeader } from "../components/Cards";

const ITEMS: Array<{ to: string; title: string; body: string; action: string; icon: ReactNode }> = [
  {
    to: "/lineups",
    title: "Take Lineups",
    body: "A creator made a few takes of the same prompt. Listen without knowing which is which, and vote for the one to keep.",
    action: "Vote on a lineup",
    icon: <ListMusic className="h-5 w-5" aria-hidden />,
  },
  {
    to: "/detective",
    title: "Prompt Detective",
    body: "Listen to a song with a hidden prompt and guess its style tags. Scores and the real prompt show at the reveal.",
    action: "Solve a case",
    icon: <Search className="h-5 w-5" aria-hidden />,
  },
  {
    to: "/vault",
    title: "Happy Accident Vault",
    body: "The best moments where the AI did something nobody asked for, marked by listeners on song pages.",
    action: "Browse the vault",
    icon: <Sparkles className="h-5 w-5" aria-hidden />,
  },
];

/** Entry point for the listening games, so the main menu stays short. */
export default function Play() {
  return (
    <div className="container-onus py-12 sm:py-16">
      <PageHeader eyebrow="Play" title="Listen, vote and guess" description="Small ways to take part, even if you don't make songs yourself. Pick one to start." />
      <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ITEMS.map((i) => (
          <li key={i.to}>
            <Link to={i.to} className="card flex h-full flex-col p-6 transition-colors hover:border-ink-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-soft text-accent-text">{i.icon}</span>
              <h2 className="mt-4 text-lg font-semibold">{i.title}</h2>
              <p className="mt-2 text-sm text-fg-muted">{i.body}</p>
              <span className="mt-auto pt-5 text-sm font-medium text-accent-text underline underline-offset-4">{i.action}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
