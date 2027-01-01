/**
 * The small player for a song with no file on ONUS: the other site's own player, at the bottom of every page.
 * It is drawn in the app's frame, not on a page, because a frame that leaves the page goes silent and one
 * that is moved starts over. So it keeps this one place until it is closed or another player starts.
 */
import { Link } from "react-router-dom";
import { Info, X } from "lucide-react";
import type { EmbedPlay } from "./embed";

export function EmbedDock({ embed, onClose }: { embed: EmbedPlay; onClose: () => void }) {
  return (
    <section className="oa-dock" tabIndex={-1} aria-label={`${embed.site}'s player: ${embed.title}`}>
      {/* Seen through the frame until the player has drawn itself, which can take a few seconds. */}
      <p className="oa-dockwait" role="status">
        Opening {embed.site}'s player
      </p>
      <iframe
        key={embed.key}
        src={embed.src}
        title={`${embed.title} on ${embed.site}`}
        allow="autoplay; encrypted-media; clipboard-write; picture-in-picture; fullscreen"
        referrerPolicy="strict-origin-when-cross-origin"
        sandbox={embed.sandbox ? "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation" : undefined}
      />
      <div className="oa-docks">
        <button type="button" className="oa-tap" onClick={onClose} aria-label={`Stop ${embed.title} and close its player`}>
          <X className="h-6 w-6" aria-hidden />
        </button>
        {embed.songId && (
          <Link to={`/songs/${embed.songId}`} className="oa-tap" aria-label={`Song page: ${embed.title}`}>
            <Info className="h-6 w-6" aria-hidden />
          </Link>
        )}
      </div>
    </section>
  );
}
