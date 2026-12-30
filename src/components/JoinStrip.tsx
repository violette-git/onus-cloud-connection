/**
 * For someone without an account who lands on an artist's page (onus.social/funk goes to one): what ONUS is, and a way in.
 * Also names the challenge that is open now, so there is something to do today.
 */
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { canEnterNow, challengeKeys, fetchChallenges, timeLeftText } from "../lib/features/challenges";
import { ButtonLink } from "./ui";

export function JoinStrip({ name }: { name: string }) {
  const q = useQuery({ queryKey: challengeKeys.list("current"), queryFn: () => fetchChallenges("current"), staleTime: 300_000, retry: false });
  const open = q.data?.find((c) => canEnterNow(c));
  return (
    <aside aria-label="Join ONUS" className="card mb-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="min-w-0">
        <p className="text-lg font-[750] leading-snug">ONUS is a free home for people who make music with AI. {name} is on it, and you can be too.</p>
        <p className="mt-1 text-sm text-fg-soft">Add your songs with just their links, on any plan and any tool.</p>
        {open && (
          <p className="mt-1 text-sm text-fg-soft">
            Open challenge:{" "}
            <Link to={`/challenges/${open.id}`} className="link font-semibold">
              {open.title}
            </Link>
            {timeLeftText(open.ends_at) ? `, ${timeLeftText(open.ends_at)}.` : "."}
          </p>
        )}
      </div>
      <ButtonLink to="/auth?mode=signup&next=%2Fsongs%2Fnew" size="lg" className="shrink-0">
        Join free
      </ButtonLink>
    </aside>
  );
}
