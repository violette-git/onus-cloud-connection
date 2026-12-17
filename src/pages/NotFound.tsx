import { EmptyState } from "../components/States";

/** 404: a big printed numeral over a Dead Air flyer whose tear-off tabs are the ways out. */
export default function NotFound() {
  return (
    <div className="container-onus py-16 sm:py-20">
      <div className="mx-auto max-w-xl text-center">
        {/* Paper on press black is 16.8:1. Decorative: the flyer's heading says what happened. */}
        <p className="display misreg select-none text-[clamp(5rem,3rem+10vw,9rem)] leading-[0.85] text-fg" aria-hidden>
          404
        </p>
      </div>
      <EmptyState
        variant="flyer"
        headingLevel={1}
        className="mt-6 text-left"
        kicker="Error 404 / Off the air"
        title="This page took a wrong turn"
        body="The link may be broken, or the page was moved."
        tabs={[
          { label: "Go home", to: "/" },
          { label: "Browse requests", to: "/requests" },
        ]}
      />
    </div>
  );
}
