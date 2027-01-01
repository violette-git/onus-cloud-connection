/** The owner's box on their song page: put this song in line for three reviews (/swap). */
import { ArrowLeftRight } from "lucide-react";
import { ButtonLink } from "../ui";

export function SwapSongPanel({ songId }: { songId: string }) {
  return (
    <section aria-labelledby="swap-song-panel-h" className="card space-y-3 p-5 sm:p-6">
      <h2 id="swap-song-panel-h" className="flex items-center gap-2 text-lg font-[750]">
        <ArrowLeftRight className="h-5 w-5 text-accent-text" aria-hidden /> Review swap
      </h2>
      <p className="text-sm text-fg-muted">Three artists listen and tell you what works and what they would change. Only you read it. Your first song goes in on trust, then you review three for each one you send.</p>
      <ButtonLink to={`/swap?song=${songId}`} variant="secondary" size="sm" className="!min-h-[44px]">
        Get three reviews
      </ButtonLink>
    </section>
  );
}
