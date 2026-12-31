/** /tokens: my ONUS tokens, what they came from, and the rate card of what earns what. */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { EmptyState, ErrorState, PageLoading } from "../components/States";
import { BigToken } from "../components/tokens/Token";
import { Button, ButtonLink, cx } from "../components/ui";
import { PARTS, TOKENS_NOTE, amountText, byDay, count, lastSeenTotal, limitText, nextUp, rememberTotal, standing, together, useMyTokens, useTokenRules, type MyTokens, type TokenRule } from "../lib/features/tokens";
import { useShows } from "../lib/myOnus";

const dayOf = (iso: string) => new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

export default function TokensPage() {
  const { user, loading } = useAuth();
  const rules = useTokenRules();
  const mine = useMyTokens(user?.id);
  if (loading || rules.isLoading || (user && mine.isLoading)) return <PageLoading />;
  if (rules.isError)
    return (
      <div className="container-onus py-16">
        <ErrorState error={rules.error} onRetry={() => rules.refetch()} />
      </div>
    );
  if (!rules.data?.length)
    return (
      <div className="container-onus py-16">
        <EmptyState title="Nothing here right now" body="ONUS tokens are switched off at the moment." action={<ButtonLink to="/">Go to Home</ButtonLink>} />
      </div>
    );
  return (
    <div className="container-onus py-12 sm:py-16">
      {user ? <Mine uid={user.id} mine={mine.data ?? null} failed={mine.isError} /> : <Stranger />}
      {user && <Next rules={rules.data} mine={mine.data ?? null} />}
      <Rates rules={rules.data} mine={mine.data ?? null} />
      <Small />
      {mine.data && <Earned mine={mine.data} />}
    </div>
  );
}

function Mine({ uid, mine, failed }: { uid: string; mine: MyTokens | null; failed: boolean }) {
  const [since, setSince] = useState(0);
  const total = mine?.total ?? null;
  useEffect(() => {
    if (total === null) return;
    const seen = lastSeenTotal(uid);
    if (seen !== null && total > seen) setSince(total - seen);
    rememberTotal(uid, total);
  }, [uid, total]);
  const big = total === null ? "" : count(total);
  return (
    <header className="tk-top" data-tour="tokens">
      <div className="tk-sum min-w-0">
        <h1 className="sr-only">Your ONUS tokens</h1>
        <p className="eyebrow" aria-hidden="true">Your ONUS tokens</p>
        {total !== null && (
          <p className="tk-total display" data-long={big.length > 3 || undefined} data-testid="tokens-total">
            {big}
          </p>
        )}
      </div>
      <BigToken spin className="tk-top-token" />
      <div className="tk-say min-w-0">
        <div aria-live="polite" className="flex flex-wrap items-center gap-3">
          {since > 0 && (
            <p className="mb-4 bg-flare px-3 py-1.5 font-display text-lg font-extrabold uppercase leading-none text-accent-fg stretch-75 bold:-rotate-2 moving:bold:animate-stamp simple:normal-case" data-testid="tokens-new">
              {count(since)} new
            </p>
          )}
        </div>
        <p className="max-w-md text-fg-soft">
          {total === null
            ? failed
              ? "Your total didn't load. Refresh the page to try again."
              : "Your total shows here."
            : total === 0
              ? "Do one thing below and your first ones land here. New ones can take five minutes."
              : `${mine!.today > 0 ? `${count(mine!.today)} of them today. ` : ""}Everyone can see your total. Only you can see what it came from.`}
        </p>
      </div>
    </header>
  );
}

function Stranger() {
  return (
    <header className="grid items-center gap-8 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-10" data-tour="tokens">
      <div className="min-w-0">
        <h1 className="display text-display-xl">Take part, get tokens</h1>
        <p className="mt-5 max-w-md text-fg-soft">Put up a song, review someone's track, win a guess. Every member's total shows on their page.</p>
        <ButtonLink to="/auth?mode=signup&next=%2Ftokens" className="mt-6">
          Make an account
        </ButtonLink>
      </div>
      <BigToken spin className="mx-auto w-[min(62vw,250px)] sm:mx-0 sm:w-[260px] lg:w-[330px]" />
    </header>
  );
}

function Next({ rules, mine }: { rules: TokenRule[]; mine: MyTokens | null }) {
  const next = nextUp(rules, mine, useShows());
  if (!next.length) return null;
  return (
    <section aria-labelledby="next-h" className="mt-14">
      <h2 id="next-h" className="text-xl font-[750]">
        Good ones to do next
      </h2>
      <ul className="mt-4 grid gap-3 md:grid-cols-3">
        {next.map((r) => (
          <li key={r.kind} className="min-w-0">
            <Link to={r.link!} className="card card-hover group flex h-full min-h-[76px] items-center gap-4 p-4">
              <span className="tk-pay min-w-[2ch]">{amountText(r)}</span>
              <span className="min-w-0 flex-1 font-semibold leading-snug">{r.title}</span>
              <ArrowRight className="h-4 w-4 shrink-0 text-fg-muted group-hover:text-fg" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Rates({ rules, mine }: { rules: TokenRule[]; mine: MyTokens | null }) {
  const shows = useShows();
  return (
    <section aria-labelledby="rates-h" className="mt-16" data-testid="rates">
      <h2 id="rates-h" className="display text-display-l">
        What earns what
      </h2>
      <div className="tk-rates mt-8 gap-x-14 md:columns-2">
        {PARTS.map(([part, name]) => {
          const list = rules.filter((r) => r.part === part && (!r.link || shows(r.link) || mine?.done[r.kind]));
          if (!list.length) return null;
          return (
            <section key={part} aria-label={name} className="mb-10 md:break-inside-avoid">
              <h3 className="border-b-2 border-fg pb-2 text-lg font-[750]">{name}</h3>
              <ul>
                {list.map((r) => (
                  <Rate key={r.kind} r={r} mine={mine} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </section>
  );
}

function Rate({ r, mine }: { r: TokenRule; mine: MyTokens | null }) {
  const at = standing(r, mine);
  const finished = at === "done" || at === "today";
  const small = [r.how, limitText(r)].filter(Boolean).join(" ").replace(/([a-z\d])$/i, "$1.");
  return (
    <li className="tk-row" data-at={finished ? at : undefined}>
      <div className="min-w-0">
        <p className={cx("font-semibold leading-snug", finished ? "text-fg-muted" : "text-fg")}>{r.link ? <Link to={r.link}>{r.title}</Link> : r.title}</p>
        {(small || at) && (
          <p className="mt-0.5 text-sm text-fg-muted">
            {at && (
              <span className="tk-did mr-2 font-medium">
                {finished && <Check className="h-3.5 w-3.5" aria-hidden />}
                {at === "done" ? "Got it" : at === "today" ? "Done for today" : at}
              </span>
            )}
            {at !== "done" && small}
          </p>
        )}
      </div>
      <p className="tk-pay">
        {amountText(r)}
        <span className="sr-only"> tokens</span>
      </p>
    </li>
  );
}

function Small() {
  return (
    <section aria-label="Good to know" className="mt-4 max-w-2xl space-y-3 border-l-4 border-accent pl-5 text-fg-soft">
      <p>{TOKENS_NOTE} What they'll be good for isn't decided yet.</p>
      <p>Likes and plays earn nothing, and tokens never move a song up Trending. Take something down and its tokens go with it.</p>
      <p>
        <Link to="/help/onus-tokens" className="link">
          How ONUS tokens work
        </Link>
      </p>
    </section>
  );
}

function Earned({ mine }: { mine: MyTokens }) {
  const [all, setAll] = useState(false);
  const days = byDay(mine.lines, dayOf);
  if (!days.length) return null;
  const shown = all ? days : days.slice(0, 4);
  return (
    <section aria-labelledby="earned-h" className="mt-16 max-w-2xl" data-testid="tokens-lines">
      <h2 id="earned-h" className="text-xl font-[750]">
        What you earned
      </h2>
      <p className="mt-1 text-sm text-fg-muted">Only you can see this list.</p>
      <ol className="mt-4 space-y-6">
        {shown.map(([day, lines]) => (
          <li key={day}>
            <h3 className="font-mono text-sm text-fg-muted">{day}</h3>
            <ul className="mt-1 divide-y divide-ink-600 border-y border-ink-600">
              {together(lines).map((l) => (
                <li key={l.key} className="flex items-baseline justify-between gap-4 py-2.5">
                  <span className="min-w-0">
                    {l.title}
                    {l.n > 1 && <span className="text-fg-muted"> × {l.n}</span>}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">+{l.amount}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      {days.length > shown.length && (
        <Button variant="secondary" className="mt-6" onClick={() => setAll(true)}>
          Show older ones
        </Button>
      )}
    </section>
  );
}
