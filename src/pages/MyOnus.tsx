import { Breadcrumbs } from "../components/Breadcrumbs";
import { PageHeader } from "../components/Cards";
import { Toggle } from "../components/Field";
import { ErrorState, PageLoading } from "../components/States";
import { useToast } from "../components/Toast";
import { Button } from "../components/ui";
import { friendlyError } from "../lib/errors";
import { GROUPS, useMyOnus } from "../lib/myOnus";

/** Settings: a switch for every part of ONUS that a person can do without. */
export default function MyOnusPage() {
  const { off, change, ready, error, retry } = useMyOnus();
  const toast = useToast();
  const set = (keys: string[], on: boolean) => void change(keys, on).catch((e) => toast.error(friendlyError(e, "That didn't save. Try again in a minute.")));
  return (
    <div className="container-onus max-w-3xl py-10 sm:py-14">
      <Breadcrumbs trail={[{ to: "/settings", label: "Settings" }]} current="What I use ONUS for" />
      <PageHeader
        eyebrow="Settings"
        title="What I use ONUS for"
        description="Switch off what you don't use and it leaves your menus, on the website and in the app. Nothing is deleted: your posts stay, links still open, and you can switch it back on any time."
        actions={
          off.length > 0 ? (
            <Button variant="secondary" onClick={() => set(off, true)}>
              Show everything
            </Button>
          ) : undefined
        }
      />
      {error && !ready ? (
        <ErrorState className="mt-8" error={error} onRetry={retry} />
      ) : !ready ? (
        <PageLoading />
      ) : (
        GROUPS.map((g) => {
          const keys = g.items.map((i) => i.key);
          const anyOn = keys.some((k) => !off.includes(k));
          return (
            <section key={g.title} className="card mt-8 p-6 sm:p-8" aria-label={g.title}>
              <div className="mb-5 flex items-center justify-between gap-4">
                <h2 className="text-lg font-[750]">{g.title}</h2>
                <Button variant="ghost" size="sm" onClick={() => set(keys, !anyOn)} aria-label={`${g.title}: switch all ${anyOn ? "off" : "on"}`}>
                  {anyOn ? "All off" : "All on"}
                </Button>
              </div>
              <div className="space-y-5">
                {g.items.map((i) => (
                  <Toggle key={i.key} label={i.name} description={i.about} checked={!off.includes(i.key)} onChange={(on) => set([i.key], on)} />
                ))}
              </div>
            </section>
          );
        })
      )}
      <p className="mt-8 text-sm text-fg-muted">
        Always there: the radio and its channels, Explore with the Top 100 and the charts, search, song pages, adding songs, profiles, messages, notifications, Settings and Help. You still hear about things you're already part of.
      </p>
    </div>
  );
}
