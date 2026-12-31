/**
 * onus.social/aidiy: airtime offered to The AiDIY Podcast, for the people who open the link in that message.
 * An invitation only. It asks for nothing back and says what the message says, uses none of their artwork, and is kept out of search (public/_headers).
 */
import { ArrowRight, Radio as RadioIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { HeroPlayer } from "../components/radio-player/HeroPlayer";
import { ButtonLink } from "../components/ui";

const GIVE = [
  { title: "Airtime on ONUS Radio", body: "For content you choose, from a short segment to a full episode." },
  { title: "Your name and credit", body: "A spoken intro with the AiDIY name, your show played as you made it, and a link to your YouTube channel." },
  { title: "Room to grow", body: "If the trial goes well, a dedicated AiDIY channel." },
];

const WAYS = [
  { title: "Recorded", body: "A full episode or a short segment. It can repeat at set times, so more people catch it." },
  { title: "Live", body: "From your own streaming app, with a stream key. I'm finishing this now, so it isn't online yet." },
];

const TERMS = [
  "You keep all rights to your content.",
  "You can end it at any time.",
  "ONUS is free, with no ads and nothing monetized today. One clearly marked sponsor spot may come later.",
];

const STEPS = [
  { title: "You pick what airs", body: "An episode or a short segment you're happy to share. After January 5 is fine." },
  { title: "It goes on air", body: "ONUS introduces you, plays it at a set time and links to your channel." },
  { title: "We both decide", body: "If it works for you, we plan the next one. If it doesn't, that's the end of it." },
];

/** What a trial would sound like, set out like a station's printed running order. An example, and marked as one. */
const ORDER = [
  { part: "Intro", line: "“Up next, a segment from The AiDIY Podcast.”" },
  { part: "You", line: "What you picked, start to finish." },
  { part: "Link", line: "Your YouTube channel, one tap away." },
];

export default function Aidiy() {
  return (
    <>
      <section className="border-b border-ink-600">
        <div className="container-onus pb-14 pt-10 sm:pb-20 sm:pt-16">
          <p className="label mb-5 flex flex-wrap items-center gap-2 sm:mb-6">
            <span className="inline-block h-2 w-2 rounded-full bg-flare" aria-hidden />
            <span className="text-flare-text">An invitation</span>
            <span>/ For The AiDIY Podcast</span>
          </p>
          <h1 className="display misreg text-display-xl !leading-[1.02]">
            Put AiDIY
            <br />
            on <span className="highlighter">the radio</span>.
          </h1>
          <div className="mt-8 grid items-start gap-8 lg:mt-10 lg:grid-cols-2 lg:gap-x-12">
            <div>
              <p className="max-w-[52ch] text-lg leading-relaxed text-fg-soft">
                Hi Matt. ONUS is a free community and 24/7 online radio station for people who make music with AI. I'd like to give
                your show airtime here.
              </p>
              <p className="mt-4 text-fg-muted">Grant Glover, founder of ONUS</p>
              <div className="mt-8">
                <ButtonLink to="/radio" size="lg">
                  <RadioIcon className="h-4 w-4" aria-hidden /> Hear the station
                </ButtonLink>
              </div>
            </div>
            <HeroPlayer />
          </div>
        </div>
      </section>

      <section className="border-b border-ink-600 bg-ink-900">
        <div className="container-onus grid gap-12 py-16 sm:py-20 lg:grid-cols-[1.25fr_1fr] lg:gap-16">
          <div>
            <p className="eyebrow mb-3">The offer</p>
            <h2 className="text-3xl font-[750] sm:text-[2.75rem] sm:leading-[1]">What you'd get</h2>
            <span className="tape-rule" aria-hidden />
            <ul className="mt-8 divide-y divide-ink-600 border-y border-ink-600">
              {GIVE.map((g) => (
                <li key={g.title} className="py-5">
                  <h3 className="text-xl font-bold">{g.title}</h3>
                  <p className="mt-1 text-fg-soft">{g.body}</p>
                </li>
              ))}
            </ul>
            <h2 className="mt-10 text-2xl font-[750]">Two ways to take part</h2>
            <dl className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2">
              {WAYS.map((w) => (
                <div key={w.title}>
                  <dt className="text-lg font-bold">{w.title}</dt>
                  <dd className="mt-1 text-fg-soft">{w.body}</dd>
                </div>
              ))}
            </dl>
            <h2 className="mt-10 text-2xl font-[750]">What I'd ask in return</h2>
            <p className="mt-2 text-lg text-fg-soft">Nothing. A trial doesn't depend on a mention or a link.</p>
          </div>

          <div className="lg:pt-10">
            <div className="stock-card px-5 pb-6 pt-7 sm:px-7" data-tilt="right">
              <p className="font-mono text-label font-semibold uppercase text-ink-600">Running order / Example</p>
              <h2 className="stock-title mt-3">How it would sound</h2>
              <dl className="mt-5 divide-y divide-dashed divide-ink-500 border-y border-dashed border-ink-500">
                {ORDER.map((o) => (
                  <div key={o.part} className="grid grid-cols-[4rem_1fr] gap-3 py-4">
                    <dt className="pt-0.5 font-mono text-label font-semibold uppercase text-ink-600">{o.part}</dt>
                    <dd className="font-semibold leading-snug text-ink-950">{o.line}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-5 font-semibold leading-snug text-ink-950">
                It works like a radio station, not on demand. Everyone on a channel hears the same thing at the same time.
              </p>
              <ul className="mt-5 space-y-1.5 text-sm text-ink-700">
                {TERMS.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="container-onus py-16 sm:py-20">
        <p className="eyebrow mb-3">The trial</p>
        <h2 className="max-w-2xl text-3xl font-[750] sm:text-[2.75rem] sm:leading-[1]">Start small, whenever suits you.</h2>
        <span className="tape-rule" aria-hidden />
        <p className="mt-5 max-w-[60ch] text-fg-soft">ONUS is brand new and our audience is still small, so a trial is the fair way to find out if this suits you. There's no rush on timing.</p>
        <ol className="step-run mt-12 grid gap-x-5 gap-y-12 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="step-ticket relative">
              <span className="step-stamp" aria-hidden>
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="mt-4 text-xl font-bold">{s.title}</h3>
              <p className="mt-2 text-fg-muted">{s.body}</p>
            </li>
          ))}
        </ol>
        <div className="card mt-14 p-5 sm:p-7">
          <h2 className="text-2xl font-[750]">Sound good?</h2>
          <p className="mt-2 max-w-[60ch] text-fg-soft">
            Reply to my email with what you'd like to air, or write to{" "}
            <a href="mailto:hello@onus.social" className="link">
              hello@onus.social
            </a>
            . Questions are welcome too.
          </p>
          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-1">
            <Link to="/" className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-accent-text hover:underline">
              See the rest of ONUS <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link to="/u/funkfuture" className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-accent-text hover:underline">
              Hear my music, as funkfuture <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>
        <p className="mt-6 text-sm text-fg-muted">The AiDIY Podcast is its own show. This page is only an invitation, and nothing has been agreed.</p>
      </section>
    </>
  );
}
