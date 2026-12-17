import { Compass } from "lucide-react";
import { EmptyState } from "../components/States";
import { ButtonLink } from "../components/ui";

export default function NotFound() {
  return (
    <div className="container-onus py-20">
      <div className="mx-auto max-w-lg text-center">
        <p className="font-display text-7xl font-semibold text-fg-subtle" aria-hidden>404</p>
        <EmptyState
          className="mt-6"
          icon={<Compass className="h-5 w-5" aria-hidden />}
          title="This page took a wrong turn"
          body="The link may be broken, or the page was moved."
          action={
            <div className="flex flex-col gap-2 sm:flex-row">
              <ButtonLink to="/">Go home</ButtonLink>
              <ButtonLink to="/requests" variant="secondary">
                Browse requests
              </ButtonLink>
            </div>
          }
        />
      </div>
    </div>
  );
}
