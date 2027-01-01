/** What is booked on the main station: first plays, artist hours and song battles, with a reminder for each. */
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellRing } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { friendlyError } from "../../lib/errors";
import { KIND_LABEL, fetchSpecials, hoursKeys, remind, whenText, type Booking } from "../../lib/features/radioHours";
import { displayName } from "../../lib/format";
import { useToast } from "../Toast";
import { ButtonLink, cx } from "../ui";
import { IfUsed } from "../MyOnus";

export const useSpecials = () => useQuery({ queryKey: hoursKeys.specials, queryFn: fetchSpecials, staleTime: 60_000, refetchInterval: 120_000, retry: false });

export function bookingTitle(b: Booking): string {
  if (b.kind === "countdown") return `The top ${b.count} countdown`;
  if (b.kind === "takeover") return `An hour with ${displayName(b.artist)}`;
  return b.songs.map((s) => s.title).join(" or ") || KIND_LABEL[b.kind];
}
const byLine = (b: Booking): string =>
  b.kind === "countdown" ? "The most loved songs right now, down to number 1" :
  b.kind === "takeover" ? `${b.count} songs, picked by @${b.artist?.handle ?? ""}` : b.kind === "battle" ? b.songs.map((s) => `@${s.handle}`).join(" against ") : `by @${b.songs[0]?.handle ?? ""}`;
const linkOf = (b: Booking): string => (b.kind === "countdown" ? "/explore?tab=trending" : b.kind === "takeover" ? `/u/${b.artist?.handle ?? ""}` : b.kind === "battle" ? "/battles" : `/songs/${b.songs[0]?.id ?? ""}`);

export function RemindButton({ id, on, title }: { id: string; on: boolean; title: string }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const here = useLocation().pathname;
  const press = async () => {
    if (!user) return navigate(`/auth?next=${encodeURIComponent(here)}`);
    try {
      const now = await remind(id, !on);
      if (!on && !now) toast.show("It starts any minute. Tune in.");
      await qc.invalidateQueries({ queryKey: hoursKeys.all });
    } catch (err) {
      toast.show(friendlyError(err));
    }
  };
  const Icon = on ? BellRing : Bell;
  return (
    <button
      type="button"
      onClick={() => void press()}
      aria-pressed={on}
      aria-label={`Remind me: ${title}`}
      className={cx(
        "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
        on ? "border-accent bg-accent text-accent-fg" : "border-line hover:border-fg",
      )}
    >
      <Icon className="h-5 w-5" aria-hidden />
    </button>
  );
}

export function Specials({ className }: { className?: string }) {
  const { data } = useSpecials();
  if (!data) return null;
  const now = Date.now();
  const list = [...(data.now ? [data.now] : []), ...data.next];
  return (
    <section aria-labelledby="booked-h" className={className} data-testid="specials">
      <h2 id="booked-h" className="text-2xl font-[750]">
        Booked on the radio
      </h2>
      <span className="tape-rule" aria-hidden />
      {list.length === 0 ? (
        <p className="mt-4 max-w-2xl text-fg-soft">Got a new song? Pick the hour it plays on the radio for the first time, or fill an hour with your own picks.</p>
      ) : (
        <ul className="mt-4 divide-y divide-ink-600 border-y border-ink-600">
          {list.map((b) => {
            const live = b.id === data.now?.id;
            return (
              <li key={b.id} className="flex items-center gap-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-xs font-semibold uppercase text-fg-muted">
                    {KIND_LABEL[b.kind]} · <span className={live ? "text-accent-text" : undefined}>{live ? "On now" : whenText(b.at, now)}</span>
                  </p>
                  <Link to={linkOf(b)} className="mt-0.5 line-clamp-2 font-semibold leading-snug [overflow-wrap:anywhere] hover:underline">
                    {bookingTitle(b)}
                  </Link>
                  <p className="truncate text-sm text-fg-muted">{byLine(b)}</p>
                </div>
                {!live && !b.planned && <RemindButton id={b.id} on={b.reminded} title={bookingTitle(b)} />}
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        <IfUsed to="/radio-hours">
          <ButtonLink to="/radio-hours" variant="secondary" size="sm">
            Book an hour
          </ButtonLink>
        </IfUsed>
        <IfUsed to="/mood">
          <ButtonLink to="/mood" variant="secondary" size="sm">
            Mood radio
          </ButtonLink>
        </IfUsed>
        <IfUsed to="/shoutouts">
          <ButtonLink to="/shoutouts" variant="secondary" size="sm">
            Dedicate a song
          </ButtonLink>
        </IfUsed>
        <IfUsed to="/battles">
          <ButtonLink to="/battles" variant="ghost" size="sm">
            Song battles
          </ButtonLink>
        </IfUsed>
      </div>
    </section>
  );
}
