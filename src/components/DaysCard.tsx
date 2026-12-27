/**
 * "Your days": how many days someone took part, the last seven as dots, and the way to the next mark. The number only
 * goes up, so there is nothing here to keep alive. A new mark is celebrated once, with a flyer to share.
 */
import { useEffect, useState } from "react";
import { useAuth } from "../auth/AuthProvider";
import { celebrate, daysWord, markOf, nextLine, readMark, saveMark, useMyDays, warmLine, weekday, type DaysMine } from "../lib/features/days";
import { displayName } from "../lib/format";
import { FlyerButton } from "./ShareButton";
import { cx } from "./ui";

/** The mark to celebrate, kept while this card is on screen. */
function useCelebration(uid: string | undefined, days: DaysMine | undefined): number | null {
  const [mark, setMark] = useState<number | null>(null);
  useEffect(() => {
    if (!uid || !days) return;
    const seen = readMark(uid);
    const now = celebrate(days, seen);
    if (now) setMark(now);
    if (seen === null || now) saveMark(uid, markOf(days.total));
  }, [uid, days]);
  return mark;
}

function Week({ week }: { week: DaysMine["week"] }) {
  return (
    <ol className="flex justify-between gap-1" aria-label="The last seven days">
      {week.map((d, i) => {
        const today = i === week.length - 1;
        return (
          <li key={d.day} className="flex flex-col items-center gap-1.5">
            <span className={cx("grid h-7 w-7 place-items-center rounded-full border-2", today ? "border-fg" : "border-transparent")} aria-hidden>
              <span className={cx("h-4 w-4 rounded-full", d.on ? "bg-accent" : "bg-ink-600")} />
            </span>
            <span className={cx("font-mono text-xs", today ? "font-semibold text-fg" : "text-fg-muted")} aria-hidden>
              {weekday(d.day, "narrow")}
            </span>
            <span className="sr-only">
              {today ? "Today" : weekday(d.day)}
              {d.on ? ", counted" : ""}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function DaysCard({ className }: { className?: string }) {
  const { user, profile } = useAuth();
  const q = useMyDays(user?.id);
  const mark = useCelebration(user?.id, q.data);
  if (!user) return null;
  if (q.isLoading) return <div className={cx("skeleton h-[248px] w-full", className)} aria-busy="true" aria-label="Loading your days" />;
  const d = q.data;
  if (!d) return null;
  const reached = markOf(d.total);
  const next = nextLine(d);
  return (
    <section aria-labelledby="days-h" data-testid="days-card" className={cx("card p-5", mark !== null && "border-accent", className)}>
      <h2 id="days-h" className="text-sm font-[750]">
        Your days
      </h2>
      <div className="mt-2 flex flex-wrap items-end gap-x-3 gap-y-2">
        <p className="flex items-baseline gap-2">
          <span className={cx("display text-6xl leading-[0.85] tabular-nums", mark !== null && "text-accent-text moving:animate-misregister")} data-testid="days-total">
            {d.total}
          </span>
          <span className="font-semibold text-fg-soft">{d.total === 1 ? "day" : "days"}</span>
        </p>
        {next && <p className="boxnum mb-0.5 px-2">{next}</p>}
      </div>
      <div aria-live="polite">
        {mark && (
          <p className="mt-3 inline-block bg-flare px-3 py-1.5 font-display text-lg font-extrabold uppercase leading-none text-accent-fg stretch-75 bold:-rotate-2 moving:bold:animate-stamp simple:normal-case" data-testid="days-mark">
            {daysWord(mark)}. That's you.
          </p>
        )}
      </div>
      <div className="mt-4 max-w-sm">
        <Week week={d.week} />
      </div>
      <p className="mt-4 text-sm text-fg-soft">
        {warmLine(d)}
        {d.total > 0 && <span className="text-fg-muted"> Guessing, liking, talking, reviewing and adding songs all count.</span>}
      </p>
      {reached > 0 && profile && (
        <FlyerButton
          path={`/u/${profile.handle}`}
          label={`Share ${daysWord(reached)}`}
          className="mt-4 !min-h-[44px]"
          flyer={{ kind: "Days", title: displayName(profile), seed: profile.id, plateTitle: displayName(profile), handle: profile.handle, stamp: daysWord(reached) }}
        />
      )}
    </section>
  );
}
