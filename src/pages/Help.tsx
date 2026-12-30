import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Search, X } from "lucide-react";
import { DisplaySettings } from "../components/DisplaySettings";
import { buttonClass } from "../components/ui";
import { FIRST, GUIDES, OLD_SECTIONS, TOPICS, WORDS, blocksFor, findGuide, guidesIn, topicOf, wordId } from "../guides";
import { SMALL, buildIndex, searchGuides, type GuideHit, type WordHit } from "../guides/search";
import { GuideText } from "../guides/Text";
import { inApp, sharesIn } from "../guides/where";
import { TourAgain } from "../tour/TourAgain";

const TRY = ["my song won't play", "get on the radio", "find a singer", "can't sign in", "change my picture"];
const two = (n: number) => String(n).padStart(2, "0");

/** The typed words, marked where they stand in a line of a result. */
function Marked({ text, typed }: { text: string; typed: string }) {
  const parts = typed.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !SMALL.has(w.toLowerCase()));
  const clean = text.replace(/\*\*/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
  if (!parts.length) return <>{clean}</>;
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(${parts.join("|")})`, "giu");
  return (
    <>
      {clean.split(re).map((s, i) => (i % 2 ? <mark key={i} className="bg-accent/20 text-fg">{s}</mark> : s))}
    </>
  );
}

function Results({ typed, guides, words }: { typed: string; guides: GuideHit[]; words: WordHit[] }) {
  if (!guides.length && !words.length)
    return (
      <div className="mt-8 border-l-2 border-flare pl-5">
        <h2 className="text-2xl">No guide for that yet</h2>
        <p className="mt-2 max-w-xl text-fg-soft">Try fewer words, or the name of the button or page. You can also ask in the forum, where other artists and the ONUS team answer.</p>
        <Link to="/forum/new?category=help" className={buttonClass("secondary", "md", "mt-5")}>Ask in the forum</Link>
      </div>
    );
  return (
    <div className="mt-8">
      <h2 className="sr-only">Guides that fit</h2>
      <ol className="border-t border-ink-600">
        {guides.map((h) => (
          <li key={h.guide.slug} className="border-b border-ink-600">
            <Link to={`/help/${h.guide.slug}${h.anchor ? `#${h.anchor}` : ""}`} className="group flex items-start gap-4 py-4 hover:bg-ink-900 sm:px-3">
              <span className="min-w-0 flex-1">
                <span className="label">{topicOf(h.guide).title}</span>
                <span className="mt-1 block text-lg font-semibold leading-snug text-fg group-hover:text-accent-text"><Marked text={h.guide.title} typed={typed} /></span>
                {h.part && <span className="mt-1 block font-medium text-fg-soft"><Marked text={h.part} typed={typed} /></span>}
                <span className="mt-1 line-clamp-2 text-fg-muted"><Marked text={h.text} typed={typed} /></span>
              </span>
              <ArrowRight className="mt-6 h-5 w-5 shrink-0 text-fg-subtle group-hover:text-accent-text" aria-hidden />
            </Link>
          </li>
        ))}
      </ol>
      {words.length > 0 && (
        <section aria-labelledby="hit-words" className="mt-8">
          <h2 id="hit-words" className="label">Words we use</h2>
          <dl className="mt-3 space-y-4">
            {words.map(({ word }) => (
              <div key={word.term}>
                <dt className="font-semibold text-fg">{word.term}</dt>
                <dd className="mt-0.5 max-w-2xl text-fg-soft"><GuideText t={word.t} /></dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </div>
  );
}

export default function HelpPage() {
  const app = inApp();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [params, setParams] = useSearchParams();
  const [typed, setTyped] = useState(params.get("q") ?? "");
  const box = useRef<HTMLInputElement>(null);
  const index = useMemo(() => buildIndex(GUIDES, WORDS, (g) => blocksFor(g, app, sharesIn())), [app]);
  const hits = useMemo(() => searchGuides(index, typed), [index, typed]);
  const searching = typed.trim().length > 1;

  // Links to the older one-page Help (/help#requests) lead to the guide that answers them.
  useEffect(() => {
    const to = OLD_SECTIONS[hash.slice(1)];
    if (to) navigate(to, { replace: true });
  }, [hash, navigate]);
  // The words stay in the address, so going back from a guide shows the same results.
  useEffect(() => {
    const t = window.setTimeout(() => {
      const q = typed.trim();
      if ((params.get("q") ?? "") === q) return;
      const next = new URLSearchParams(params);
      if (q) next.set("q", q);
      else next.delete("q");
      setParams(next, { replace: true });
    }, 350);
    return () => window.clearTimeout(t);
  }, [typed, params, setParams]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || el?.closest("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      box.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const letters = useMemo(() => {
    const by = new Map<string, typeof WORDS>();
    for (const w of [...WORDS].sort((a, b) => a.term.localeCompare(b.term))) {
      const l = w.term[0]!.toUpperCase();
      by.set(l, [...(by.get(l) ?? []), w]);
    }
    return [...by];
  }, []);

  return (
    <div className="container-onus py-12 sm:py-16">
      <p className="eyebrow mb-3">Help</p>
      <h1 className="display text-display-l">What are you stuck on?</h1>
      <form role="search" className="relative mt-6 max-w-3xl" onSubmit={(e) => { e.preventDefault(); const h = hits.guides[0]; if (searching && h) navigate(`/help/${h.guide.slug}${h.anchor ? `#${h.anchor}` : ""}`); }}>
        <label htmlFor="help-search" className="sr-only">Search the guides</label>
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-fg-muted" aria-hidden />
        <input
          ref={box}
          id="help-search"
          type="search"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="Say it in your own words"
          autoComplete="off"
          enterKeyHint="search"
          maxLength={120}
          className={`input h-14 py-0 pl-12 text-lg ${typed ? "pr-12" : "pr-3"} [&::-webkit-search-cancel-button]:hidden`}
        />
        {typed && (
          <button type="button" onClick={() => { setTyped(""); box.current?.focus(); }} aria-label="Clear search" className="absolute right-2 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-sm text-fg-muted hover:bg-ink-800 hover:text-fg">
            <X className="h-5 w-5" aria-hidden />
          </button>
        )}
      </form>
      <p className="sr-only" role="status">{searching ? `${hits.guides.length} ${hits.guides.length === 1 ? "guide fits" : "guides fit"}` : ""}</p>

      {searching ? (
        <Results typed={typed} guides={hits.guides} words={hits.words} />
      ) : (
        <>
          <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-fg-muted">
            <span>Like:</span>
            {TRY.map((q) => (
              <button key={q} type="button" onClick={() => setTyped(q)} className="link inline-flex min-h-[32px] items-center text-left">{q}</button>
            ))}
          </p>

          <section aria-labelledby="new-h" className="mt-12">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <h2 id="new-h" className="text-2xl">New here? In this order</h2>
              <TourAgain />
            </div>
            <ol className="mt-4 grid gap-px overflow-hidden rounded-card border border-ink-600 bg-ink-600 sm:grid-cols-2 lg:grid-cols-4">
              {FIRST.map((slug, i) => {
                const g = findGuide(slug)!;
                return (
                  <li key={slug} className="bg-ink-900">
                    <Link to={`/help/${slug}`} className="group flex h-full flex-row items-center gap-4 p-4 hover:bg-ink-850 sm:flex-col sm:items-start sm:gap-6 sm:p-5">
                      <span className="boxnum" aria-hidden>{i + 1}</span>
                      <span className="font-display text-lg font-bold leading-tight text-fg stretch-87 group-hover:text-accent-text">{g.title}</span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>

          <div className="mt-14 gap-x-12 sm:columns-2 lg:columns-3">
            {TOPICS.map((t) => (
              <section key={t.id} aria-labelledby={`topic-${t.id}`} id={t.id} className="mb-12 break-inside-avoid">
                <h2 id={`topic-${t.id}`} className="text-2xl">{t.title}</h2>
                <p className="mt-2 text-sm text-fg-muted">{t.note}</p>
                <ol className="mt-3 border-t border-ink-600">
                  {guidesIn(t.id).map((g, i) => (
                    <li key={g.slug} className="border-b border-ink-600">
                      <Link to={`/help/${g.slug}`} className="group flex min-h-[44px] items-baseline gap-3 py-2.5 text-fg-soft hover:text-accent-text">
                        <span className="w-6 shrink-0 font-mono text-xs text-fg-subtle" aria-hidden>{two(i + 1)}</span>
                        <span className="leading-snug">{g.title}</span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>

          <section id="display" aria-labelledby="display-h" className="scroll-mt-24 border-t border-ink-600 pt-10">
            <div className="grid gap-6 lg:grid-cols-[1fr_1.6fr]">
              <div>
                <h2 id="display-h" className="text-2xl">Calmer, easier display</h2>
                <p className="mt-3 text-fg-soft">Turn these on if motion, busy backgrounds or small text make ONUS harder to use. They work signed out too.</p>
              </div>
              <div className="rounded-card border border-ink-600 bg-ink-900 p-5"><DisplaySettings /></div>
            </div>
          </section>

          <section id="words" aria-labelledby="words-h" className="mt-14 scroll-mt-24 border-t border-ink-600 pt-10">
            <h2 id="words-h" className="text-2xl">Words we use</h2>
            <nav aria-label="Jump to a letter" className="mt-4 flex flex-wrap gap-1">
              {letters.map(([l]) => (
                <a key={l} href={`#words-${l}`} className="inline-flex h-9 w-9 items-center justify-center border border-ink-600 font-mono text-sm font-semibold text-fg-soft hover:border-line hover:text-fg">{l}</a>
              ))}
            </nav>
            <div className="mt-8 space-y-8">
              {letters.map(([l, list]) => (
                <div key={l} id={`words-${l}`} className="grid scroll-mt-24 gap-3 sm:grid-cols-[3rem_1fr]">
                  <p className="boxnum self-start" aria-hidden>{l}</p>
                  <dl className="gap-x-12 lg:columns-2">
                    {list.map((w) => (
                      <div key={w.term} id={wordId(w.term)} className="mb-5 scroll-mt-24 break-inside-avoid target:border-l-2 target:border-accent target:pl-3">
                        <dt className="font-semibold text-fg">{w.term}</dt>
                        <dd className="mt-0.5 text-fg-soft"><GuideText t={w.t} /></dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </div>
          </section>

          <section id="more" aria-labelledby="more-h" className="mt-10 scroll-mt-24 border-t border-ink-600 pt-10">
            <h2 id="more-h" className="text-2xl">Still stuck?</h2>
            <p className="mt-3 max-w-xl text-fg-soft">Ask in the <Link to="/forum?category=help" className="link">Help part of the forum</Link>. Other members and the ONUS team read it. If something looks wrong or unsafe, use the Report button next to it.</p>
          </section>
        </>
      )}
    </div>
  );
}
