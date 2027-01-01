import { Link, useParams } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Breadcrumbs } from "../components/Breadcrumbs";
import { buttonClass } from "../components/ui";
import { blocksFor, findGuide, guidesIn, topicOf } from "../guides";
import { fixId } from "../guides/search";
import { GuideText } from "../guides/Text";
import type { GuideBlock } from "../guides/types";
import { inApp, sharesIn } from "../guides/where";
import { useTitle } from "../hooks/useDocumentTitle";
import NotFound from "./NotFound";

const HERE = "target:border-l-2 target:border-accent target:pl-4";

function Block({ b }: { b: GuideBlock }) {
  switch (b.k) {
    case "p":
      return <p><GuideText t={b.t} /></p>;
    case "h":
      return <h2 id={b.id} className="scroll-mt-24 pt-5 text-2xl">{b.t}</h2>;
    case "steps":
      return (
        <ol className="space-y-4">
          {b.items.map((s, i) => (
            <li key={s} className="flex gap-4">
              <span className="boxnum mt-0.5" aria-hidden>{i + 1}</span>
              <span className="min-w-0"><GuideText t={s} /></span>
            </li>
          ))}
        </ol>
      );
    case "list":
      return <ul className="list-disc space-y-2 pl-5 marker:text-fg-subtle">{b.items.map((s) => <li key={s}><GuideText t={s} /></li>)}</ul>;
    case "note":
      return <p className="border-l-2 border-flare pl-4 text-fg"><GuideText t={b.t} /></p>;
    case "go":
      return <p><Link to={b.to} className={buttonClass("primary", "md")}>{b.label}</Link></p>;
    case "fix":
      return (
        <div id={fixId(b.q)} className={`scroll-mt-24 border-t border-ink-600 pt-4 ${HERE}`}>
          <h3 className="text-lg leading-snug"><GuideText t={b.q} /></h3>
          <p className="mt-1.5"><GuideText t={b.a} /></p>
        </div>
      );
  }
}

/** One guide: /help/<slug>. */
export default function HelpGuidePage() {
  const { slug } = useParams();
  const g = findGuide(slug);
  useTitle(g ? `${g.title} · Help` : null);
  if (!g) return <NotFound />;
  const topic = topicOf(g);
  const blocks = blocksFor(g, inApp(), sharesIn());
  const parts = blocks.flatMap((b) => (b.k === "h" ? [{ id: b.id, t: b.t }] : []));
  const next = g.related.map((s) => findGuide(s)).filter((x) => x !== undefined);
  const others = guidesIn(g.topic);
  return (
    <div className="container-onus py-10 sm:py-14">
      <Breadcrumbs trail={[{ to: "/help", label: "Help" }, { to: `/help#${g.topic}`, label: topic.title }]} current={g.title} />
      <div className="mt-8 grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <article className="min-w-0 max-w-2xl">
          <h1 className="text-4xl sm:text-5xl">{g.title}</h1>
          <p className="mt-4 text-lg leading-relaxed text-fg">{g.summary}</p>
          {parts.length > 2 && (
            <nav aria-label="In this guide" className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {parts.map((p) => <a key={p.id} href={`#${p.id}`} className="link inline-flex min-h-[32px] items-center">{p.t}</a>)}
            </nav>
          )}
          <div className="mt-8 space-y-5 text-base leading-relaxed text-fg-soft">
            {blocks.map((b, i) => <Block key={i} b={b} />)}
          </div>
          <section aria-labelledby="next-h" className="mt-12 border-t-2 border-fg pt-5">
            <h2 id="next-h" className="text-xl">Read next</h2>
            <ul className="mt-2">
              {next.map((x) => (
                <li key={x.slug} className="border-b border-ink-600">
                  <Link to={`/help/${x.slug}`} className="group flex min-h-[48px] items-center justify-between gap-4 py-2 font-medium text-fg hover:text-accent-text">
                    {x.title}
                    <ArrowRight className="h-4 w-4 shrink-0 text-fg-subtle group-hover:text-accent-text" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-fg-muted">Didn't find it? <Link to="/help" className="link">Search all guides</Link> or <Link to="/forum/new?category=help" className="link">ask in the forum</Link>.</p>
          </section>
        </article>
        <nav aria-labelledby="same-h" className="hidden lg:block">
          <div className="sticky top-24">
            <p id="same-h" className="label">{topic.title}</p>
            <ul className="mt-3 border-l border-ink-600">
              {others.map((x) => (
                <li key={x.slug}>
                  <Link to={`/help/${x.slug}`} aria-current={x === g ? "page" : undefined} className="-ml-px block border-l-2 border-transparent py-1.5 pl-4 text-sm leading-snug text-fg-muted hover:text-fg aria-[current]:border-accent aria-[current]:font-semibold aria-[current]:text-fg">{x.title}</Link>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      </div>
    </div>
  );
}
