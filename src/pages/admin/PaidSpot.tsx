/**
 * /admin/paid-spot: who is in the one paid spot and when, with the switch for all of it. Owner only (cap "flags").
 * The switch is the same one as on the Flags page. While it is off, nobody sees a card and the privacy page says "no ads".
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { TextField, Toggle } from "../../components/Field";
import { SpotCard } from "../../components/PaidSpot";
import { useToast } from "../../components/Toast";
import { Button } from "../../components/ui";
import { friendlyError } from "../../lib/errors";
import { adminKeys, fetchFlags, useFlagSet } from "../../lib/features/admin";
import { SPOT_LABEL } from "../../lib/features/paidSpot";
import { SPOT_MAX, fetchSpots, spotAdminKey, spotPicture, useSpotDelete, useSpotSave, type BookedSpot } from "../../lib/features/paidSpotAdmin";
import { AdminHeader, CapGate, EmptyLine, Loadable, Panel, Pill } from "./kit";

type Draft = Omit<BookedSpot, "id"> & { id: string | null };
const EMPTY: Draft = { id: null, kind: "ad", name: "", line: "", link_text: "", url: "https://", picture: null, starts_on: "", ends_on: "" };
const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export default function AdminPaidSpot() {
  return (
    <CapGate cap="flags">
      <Body />
    </CapGate>
  );
}

function Body() {
  const q = useQuery({ queryKey: spotAdminKey, queryFn: fetchSpots });
  const [draft, setDraft] = useState<Draft | null>(null);
  return (
    <>
      <AdminHeader kicker="Admin" title="Paid spot" line="One small card for one sponsor at a time. It shows on Home, under the Top 100 and in the forum on the website, and on the Community tab here. It leaves while music plays." />
      <div className="space-y-6">
        <Panel title="Ads on ONUS" id="spot-switch">
          <Switch />
        </Panel>
        <Panel title="Who has the spot" id="spot-list" bodyClass="p-0">
          <Loadable q={q}>
            {(d) =>
              d.spots.length === 0 ? (
                <EmptyLine>Nobody yet. Add the first one below.</EmptyLine>
              ) : (
                <ul className="spot-list">
                  {d.spots.map((s) => (
                    <Row key={s.id} s={s} today={d.today} onEdit={() => setDraft(s)} />
                  ))}
                </ul>
              )
            }
          </Loadable>
        </Panel>
        <Editor key={draft?.id ?? "new"} start={draft ?? EMPTY} onDone={() => setDraft(null)} />
      </div>
    </>
  );
}

function Switch() {
  const q = useQuery({ queryKey: adminKeys.flags, queryFn: fetchFlags });
  const set = useFlagSet();
  const toast = useToast();
  return (
    <Loadable q={q} rows={1}>
      {(flags) => {
        const f = flags.find((x) => x.key === "paid_spot");
        if (!f) return <EmptyLine>The switch appears once the database update is in.</EmptyLine>;
        const app = flags.find((x) => x.key === "paid_spot_app");
        const flip = (key: string) => (enabled: boolean) => set.mutate({ key, enabled }, { onError: (e) => toast.error(friendlyError(e)) });
        return (
          <div className="space-y-5">
          <Toggle
            checked={f.enabled}
            disabled={set.isPending}
            onChange={flip(f.key)}
            label="Show the paid spot"
            description={
              f.enabled
                ? "On. A booked sponsor shows on its days, and the privacy page, front page and footer say ONUS has one paid spot."
                : "Off. Nobody sees an ad, and ONUS says it runs no ads. Turning it on changes that wording too, so file the copyright contact form first."
            }
          />
          {app && (
            <Toggle
              checked={app.enabled}
              disabled={set.isPending}
              onChange={flip(app.key)}
              label="Show it in the phone app too"
              description={
                app.enabled && f.enabled
                  ? "On. The card also stands on the app's Community tab."
                  : 'It needs both switches. Before you turn it on, change "Contains ads" to Yes for ONUS in Google Play.'
              }
            />
          )}
          </div>
        );
      }}
    </Loadable>
  );
}

function Row({ s, today, onEdit }: { s: BookedSpot; today: string; onEdit: () => void }) {
  const del = useSpotDelete();
  const toast = useToast();
  const [sure, setSure] = useState(false);
  const state = s.ends_on < today ? "Over" : s.starts_on > today ? "Coming up" : "Its days are now";
  return (
    <li>
      <div>
        <b>{s.name}</b>
        <small>
          {SPOT_LABEL[s.kind]}, {day(s.starts_on)} to {day(s.ends_on)}
        </small>
      </div>
      <Pill tone={state === "Its days are now" ? "success" : "muted"}>{state}</Pill>
      <Button variant="secondary" size="sm" onClick={onEdit}>
        Change
      </Button>
      <Button variant="ghost" size="sm" loading={del.isPending} onClick={() => (sure ? del.mutate(s.id, { onError: (e) => toast.error(friendlyError(e)) }) : setSure(true))}>
        {sure ? "Yes, take it off" : "Take off"}
      </Button>
    </li>
  );
}

function Editor({ start, onDone }: { start: Draft; onDone: () => void }) {
  const [d, setD] = useState<Draft>(start);
  const [error, setError] = useState<string | null>(null);
  const save = useSpotSave();
  const toast = useToast();
  const top = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (start.id) top.current?.scrollIntoView({ block: "start" });
  }, [start.id]);
  const put = (more: Partial<Draft>) => setD((x) => ({ ...x, ...more }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    save.mutate(d, {
      onSuccess: () => {
        toast.success("Saved.");
        setD(EMPTY);
        onDone();
      },
      onError: (err) => setError(friendlyError(err)),
    });
  };
  return (
    <div ref={top} className="scroll-mt-20">
      <Panel title={d.id ? "Change this one" : "Add a sponsor"} id="spot-edit">
        <form onSubmit={submit} className="spot-form">
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2" role="group" aria-label="What it is">
              {(["ad", "link"] as const).map((k) => (
                <Button key={k} type="button" size="sm" variant={d.kind === k ? "primary" : "secondary"} aria-pressed={d.kind === k} onClick={() => put({ kind: k })}>
                  {k === "ad" ? "A sponsor pays" : "A partner link"}
                </Button>
              ))}
            </div>
            <TextField label="Name" required maxLength={SPOT_MAX.name} value={d.name} onChange={(e) => put({ name: e.target.value })} />
            <TextField label="One line about it" required maxLength={SPOT_MAX.line} value={d.line} onChange={(e) => put({ line: e.target.value })} />
            <TextField label="Words of the link" required maxLength={SPOT_MAX.link_text} hint="Like: See prices" value={d.link_text} onChange={(e) => put({ link_text: e.target.value })} />
            <TextField label="Where the link goes" required type="url" pattern="https://.+" value={d.url} onChange={(e) => put({ url: e.target.value })} />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="First day" required type="date" value={d.starts_on} onChange={(e) => put({ starts_on: e.target.value })} />
              <TextField label="Last day" required type="date" min={d.starts_on || undefined} value={d.ends_on} onChange={(e) => put({ ends_on: e.target.value })} />
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                ref={file}
                type="file"
                accept="image/*"
                className="hidden"
                tabIndex={-1}
                aria-hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) spotPicture(f).then((picture) => put({ picture }), (err) => setError(friendlyError(err)));
                }}
              />
              <Button type="button" variant="secondary" size="sm" onClick={() => file.current?.click()}>
                {d.picture ? "Change the picture" : "Add a picture"}
              </Button>
              {d.picture && (
                <Button type="button" variant="ghost" size="sm" onClick={() => put({ picture: null })}>
                  Remove it
                </Button>
              )}
            </div>
            <p className="text-sm text-fg-muted">Members can be 13. Keep out gambling, loans, alcohol, vapes, dating, and paid plays or followers. Chart spots are never for sale.</p>
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" loading={save.isPending}>
                Save
              </Button>
              {d.id && (
                <Button type="button" variant="ghost" onClick={onDone}>
                  Cancel
                </Button>
              )}
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm text-fg-muted">How it looks</p>
            <SpotCard spot={{ ...d, name: d.name || "The name", line: d.line || "One line about it.", link_text: d.link_text || "The link" }} />
          </div>
        </form>
      </Panel>
    </div>
  );
}
