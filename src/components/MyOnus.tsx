/** Pieces for "What I use ONUS for" (lib/myOnus.ts). */
import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { SlidersHorizontal } from "lucide-react";
import { friendlyError } from "../lib/errors";
import { optionalAt, useMyOnus, useShows } from "../lib/myOnus";
import { useToast } from "./Toast";
import { ButtonLink } from "./ui";

/** Shows its children unless this person switched off the thing at `to`. */
export function IfUsed({ to, children }: { to: string; children: ReactNode }) {
  return useShows()(to) ? <>{children}</> : null;
}

/** On a page they switched off but opened from a link: says so, with the way to bring it back. */
export function HiddenNote() {
  const { pathname } = useLocation();
  const { off, change } = useMyOnus();
  const toast = useToast();
  const o = off.length ? optionalAt(pathname) : null;
  if (!o || !off.includes(o.key)) return null;
  return (
    <div className="border-b border-ink-600 bg-ink-850" role="note">
      <div className="container-onus flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-2 text-sm text-fg-soft">
        <p>You switched off {o.name}, so it isn't in your menus.</p>
        <button type="button" className="link inline-flex min-h-[44px] items-center font-semibold" onClick={() => void change([o.key], true).catch((e) => toast.error(friendlyError(e)))}>
          Show it again
        </button>
      </div>
    </div>
  );
}

/** Under the Make and Play pages, when something is missing there. */
export function SomeHidden() {
  const { off } = useMyOnus();
  if (!off.length) return null;
  return (
    <p className="mt-8 text-sm text-fg-muted">
      Some things are switched off for you.{" "}
      <Link to="/settings/my-onus" className="link">
        Choose what shows
      </Link>
    </p>
  );
}

export function MyOnusCard() {
  const { off } = useMyOnus();
  return (
    <section id="my-onus" className="card mt-8 scroll-mt-24 p-6 sm:p-8" aria-labelledby="my-onus-h">
      <h2 id="my-onus-h" className="text-lg font-[750]">
        What I use ONUS for
      </h2>
      <p className="mt-1 text-sm text-fg-muted">
        Never use collabs or the games? Switch them off and they leave your menus, on the website and in the app.
        {off.length > 0 && ` ${off.length} switched off now.`}
      </p>
      <ButtonLink to="/settings/my-onus" variant="secondary" className="mt-5">
        <SlidersHorizontal className="h-4 w-4" aria-hidden /> Choose what shows
      </ButtonLink>
    </section>
  );
}
