/**
 * The one paid spot. In the app it may stand on the Community tab and nowhere else: never on Listen, the radio,
 * a player, a song, a profile, in messages, at sign-up or inside a chart. It leaves while anything plays, and when the
 * person hides it. With nothing booked it takes no room.
 */
import type { ReactNode } from "react";
import { X } from "lucide-react";
import { SPOT_LABEL, useAdsOn, useMusicOn, usePaidSpot, useSpotHidden, type PaidSpot as Spot } from "../lib/features/paidSpot";
import { useFlags } from "../lib/flags";
import { cx } from "./ui";
import "./paidSpot.css";

export function SpotCard({ spot, onHide, className }: { spot: Omit<Spot, "id">; onHide?: () => void; className?: string }) {
  const label = SPOT_LABEL[spot.kind];
  return (
    <aside className={cx("spot", className)} aria-label={label}>
      <p className="spot-label">{label}</p>
      {onHide && (
        <button type="button" className="spot-x" onClick={onHide} aria-label="Hide this for 30 days" title="Hide this for 30 days">
          <X className="h-4 w-4" aria-hidden />
        </button>
      )}
      <div className="spot-row">
        {spot.picture && <img src={spot.picture} alt="" width={56} height={56} />}
        <div>
          <p className="spot-name">{spot.name}</p>
          <p>{spot.line}</p>
          <a href={spot.url} target="_blank" rel="sponsored noopener noreferrer">
            {spot.link_text}
          </a>
        </div>
      </div>
    </aside>
  );
}

/** Put this where the card may stand. `wrap` holds what goes around it (a list item), and is left out with it. */
export function PaidSpot({ className, wrap }: { className?: string; wrap?: (card: ReactNode) => ReactNode }) {
  // The app has a switch of its own on top: Google Play has to be told before the app shows ads.
  const inApp = useFlags().flags.paid_spot_app === true;
  const on = useAdsOn().on && inApp;
  const music = useMusicOn();
  const [hidden, hide] = useSpotHidden();
  const q = usePaidSpot(on && !hidden);
  if (!on || hidden || music || !q.data) return null;
  const card = <SpotCard spot={q.data} onHide={hide} className={className} />;
  return wrap ? wrap(card) : card;
}
