/**
 * /admin/menu: the front page of the console on a phone. What waits on you comes first, as tickets with a number;
 * then three numbers from right now; then every page this role may open.
 */
import { Link } from "react-router-dom";
import { cx } from "../../components/ui";
import { ROLE_LABEL } from "../../lib/features/admin";
import { useAdminNav } from "./adminNav";
import { fmt, useCan, useWhoami } from "./kit";

/** What a queue holds, for names that do not say it. */
const WORDS: Record<string, string> = {
  "/admin/moderation": "Reports from members",
  "/admin/provenance": "Songs to clear for radio",
  "/admin/song-checks": "Files that may not be theirs",
  "/admin/kids": "Songs to OK for children",
  "/admin/android-test": "Emails to add on Google",
  "/admin/errors": "Crashes and failures",
};

export default function AdminMenu() {
  const me = useWhoami();
  const { groups, kpis: k } = useAdminNav();
  const canLis = useCan("listeners");
  const canAn = useCan("analytics");
  const canUsers = useCan("users");
  const queues = groups.flatMap((g) => g.items).filter((i) => i.queue);
  const all = queues.reduce((a, i) => a + (i.n ?? 0), 0);
  const now: Array<[number, string, string | null]> = k
    ? [
        [k.listeners_now, "listening now", canLis ? "/admin/listeners" : null],
        [k.plays_24h, "plays in 24 h", canAn ? "/admin/analytics?days=7" : null],
        [k.members_7d, "new this week", canUsers ? "/admin/users?since=7d" : null],
      ]
    : [];
  return (
    <div className="desk-menu">
      <header>
        <h1 className="display">Admin</h1>
        <p>
          {me.handle ? `@${me.handle}` : "Signed in"}, {me.role ? ROLE_LABEL[me.role].toLowerCase() : "no role"}
        </p>
      </header>

      {queues.length > 0 && (
        <section aria-labelledby="desk-wait">
          <h2 id="desk-wait">{k ? (all ? "Waiting for you" : "Nothing is waiting") : "Waiting for you"}</h2>
          <ul className="desk-tickets">
            {queues.map((i) => (
              <li key={i.to}>
                <Link to={i.to} state={{ fromMenu: true }} className="desk-ticket" data-n={i.n ? "" : undefined}>
                  <b>{i.n === undefined ? "..." : i.n > 999 ? "999+" : i.n}</b>
                  <i.icon aria-hidden />
                  <span>
                    {i.label}
                    {WORDS[i.to] && <small>{WORDS[i.to]}</small>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {now.length > 0 && (
        <ul className="desk-now" aria-label="Right now">
          {now.map(([n, words, to], i) => {
            const inside = (
              <>
                <b className={cx(i === 0 && n > 0 && "desk-live")}>{fmt(n)}</b>
                <span>{words}</span>
              </>
            );
            return (
              <li key={words}>
                {to ? (
                  <Link to={to} state={{ fromMenu: true }}>
                    {inside}
                  </Link>
                ) : (
                  <span>{inside}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <nav aria-label="Admin pages" className="desk-pages">
        {groups.map((g) => {
          const items = g.items.filter((i) => !i.queue);
          if (!items.length) return null;
          return (
            <section key={g.group}>
              <h2>{g.group}</h2>
              <ul>
                {items.map((i) => (
                  <li key={i.to}>
                    <Link to={i.to} state={{ fromMenu: true }}>
                      <i.icon aria-hidden />
                      {i.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </nav>
    </div>
  );
}
