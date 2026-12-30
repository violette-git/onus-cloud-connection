/**
 * /admin/android-test: the invites to the Android test. Google has no way for ONUS to add an email to its tester list, so
 * the emails wait here with one button to copy them and one to send the link. The switch at the bottom changes to the
 * Google Group, where people let themselves in. Owner only (cap "emails"): it shows emails. Made for a phone first.
 */
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../../auth/AuthProvider";
import { Avatar } from "../../components/Avatar";
import { useToast } from "../../components/Toast";
import { Button } from "../../components/ui";
import { friendlyError } from "../../lib/errors";
import { emailLine } from "../../lib/features/new/testInvite";
import { adminKeys, fetchAndroidTest, useTestAsk, useTestSend, useTestSettings, useTestTakenOff, type AndroidTest, type TestPerson, type TestSettings } from "../../lib/features/testInviteAdmin";
import { AdminHeader, AnyLink, CapGate, EmptyLine, Loadable, Panel, ago, fmt } from "./kit";
import "./androidTest.css";

const GOOGLE_TAKES = 100;
const people = (n: number) => `${fmt(n)} ${n === 1 ? "person" : "people"}`;
const emails = (n: number) => `${fmt(n)} ${n === 1 ? "email" : "emails"}`;

export default function AdminAndroidTest() {
  return (
    <CapGate cap="emails">
      <Body />
    </CapGate>
  );
}

function Body() {
  const q = useQuery({ queryKey: adminKeys.androidTest, queryFn: fetchAndroidTest, staleTime: 15_000, refetchInterval: 60_000 });
  const { user } = useAuth();
  const ask = useTestAsk();
  const toast = useToast();
  const navigate = useNavigate();
  return (
    <>
      <AdminHeader
        kicker="Admin"
        title="Android test"
        line="Who you invited, who said yes, and who has the link. To invite someone, open their page and press Invite to the Android test."
        actions={
          user && (
            <Button variant="secondary" size="sm" loading={ask.isPending} onClick={() => ask.mutate(user.id, { onSuccess: () => navigate("/"), onError: (e) => toast.error(friendlyError(e)) })}>
              Try it on yourself
            </Button>
          )
        }
      />
      <Loadable q={q} rows={6}>
        {(d) => <Everything d={d} />}
      </Loadable>
    </>
  );
}

function Everything({ d }: { d: AndroidTest }) {
  const waiting = d.people.filter((p) => p.state === "waiting");
  const sent = d.people.filter((p) => p.state === "sent");
  const byHand = sent.filter((p) => p.way === "list").length;
  const iphone = d.people.filter((p) => p.state === "iphone").length;
  return (
    <div className="space-y-7">
      <dl className="at-counts">
        <div>
          <dt>Invited</dt>
          <dd>{fmt(d.people.length)}</dd>
        </div>
        <div data-on={waiting.length > 0 || undefined}>
          <dt>Waiting for you</dt>
          <dd>{fmt(waiting.length)}</dd>
        </div>
        <div>
          <dt>Have the link</dt>
          <dd>{fmt(sent.length)}</dd>
        </div>
        <div>
          <dt>On iPhone</dt>
          <dd>{fmt(iphone)}</dd>
        </div>
      </dl>
      {waiting.length > 0 && (d.settings.way === "group" ? <SendAll waiting={waiting} /> : <AddThem waiting={waiting} ready={Boolean(d.settings.list_link)} added={byHand} />)}
      {d.off.length > 0 && <TakeOff list={d.off} />}
      <Panel title="Everyone you asked" meta={fmt(d.people.length)} id="at-people" bodyClass="p-0">
        {d.people.length === 0 ? (
          <EmptyLine>Nobody yet. Open a member's page and press Invite to the Android test.</EmptyLine>
        ) : (
          <ul className="at-people">
            {d.people.map((p) => (
              <Person key={p.id} p={p} canSend={d.settings.way === "group" || Boolean(d.settings.list_link)} />
            ))}
          </ul>
        )}
      </Panel>
      <HowTheyGetIn key={JSON.stringify(d.settings)} settings={d.settings} />
    </div>
  );
}

function Step({ children, action }: { children: ReactNode; action: ReactNode }) {
  return (
    <li>
      <p>{children}</p>
      {action}
    </li>
  );
}

function useCopy() {
  const toast = useToast();
  const [done, setDone] = useState("");
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(text);
    } catch {
      toast.error("Copying didn't work here. Press and hold the emails to copy them.");
    }
  };
  return { done, copy };
}

function useSend() {
  const send = useTestSend();
  const toast = useToast();
  const go = (who: TestPerson[]) =>
    send.mutate(
      who.map((p) => p.id),
      {
        onSuccess: (n) => toast.success(n ? `Sent. ${people(n)} will see the link on onus.social.` : "They had the link already."),
        onError: (e) => toast.error(friendlyError(e)),
      },
    );
  return { go, busy: send.isPending };
}

function AddThem({ waiting, ready, added }: { waiting: TestPerson[]; ready: boolean; added: number }) {
  const line = emailLine(waiting.map((p) => p.email));
  const { done, copy } = useCopy();
  const { go, busy } = useSend();
  const n = line.split(", ").length;
  const room = GOOGLE_TAKES - added;
  return (
    <section className="at-job" aria-labelledby="at-job-h">
      <h2 id="at-job-h">{people(waiting.length)} to add</h2>
      <p className="at-emails">{line}</p>
      <ol>
        <Step
          action={
            <button type="button" className="at-b" data-main onClick={() => void copy(line)}>
              {done === line ? "Copied" : `Copy ${emails(n)}`}
            </button>
          }
        >
          Copy {n === 1 ? "their email" : "their emails"}.
        </Step>
        <Step
          action={
            <a href="https://play.google.com/console" target="_blank" rel="noopener noreferrer" className="at-b">
              Open Play Console
            </a>
          }
        >
          In Internal testing, open Testers and your list. Paste, press Enter, and save both the list and the page.
        </Step>
        <Step
          action={
            <button type="button" className="at-b" data-main disabled={busy || !ready} onClick={() => go(waiting)}>
              {busy ? "Sending..." : "Added, send the link"}
            </button>
          }
        >
          {ready ? (
            <>Send {n === 1 ? "the link" : "all of them the link"}. Only press it once Google has saved.</>
          ) : (
            <>
              First put the test link in, under{" "}
              <a href="#at-how" className="underline underline-offset-4">
                How people get in
              </a>
              .
            </>
          )}
        </Step>
      </ol>
      {added + waiting.length > GOOGLE_TAKES - 20 && (
        <p className="at-note">
          Google takes {GOOGLE_TAKES} people in the private test. You added {fmt(added)} from here, so about {fmt(Math.max(0, room))} places are left.
        </p>
      )}
    </section>
  );
}

function SendAll({ waiting }: { waiting: TestPerson[] }) {
  const { go, busy } = useSend();
  return (
    <section className="at-job" aria-labelledby="at-job-h">
      <h2 id="at-job-h">{people(waiting.length)} waited for the old list</h2>
      <ol>
        <Step
          action={
            <button type="button" className="at-b" data-main disabled={busy} onClick={() => go(waiting)}>
              {busy ? "Sending..." : "Send the group link"}
            </button>
          }
        >
          They join the Google Group by themselves now, so there is nothing to add. ONUS forgets their emails when you press it.
        </Step>
      </ol>
    </section>
  );
}

function TakeOff({ list }: { list: string[] }) {
  const off = useTestTakenOff();
  const toast = useToast();
  return (
    <section className="at-job" data-ink="flare" aria-labelledby="at-off-h">
      <h2 id="at-off-h">{emails(list.length)} to take off</h2>
      <p className="at-emails">{emailLine(list)}</p>
      <ol>
        <Step
          action={
            <button
              type="button"
              className="at-b"
              data-main
              disabled={off.isPending}
              onClick={() => off.mutate(list, { onSuccess: () => toast.success("Done. ONUS has deleted them."), onError: (e) => toast.error(friendlyError(e)) })}
            >
              They're off
            </button>
          }
        >
          {list.length === 1 ? "This member" : "These members"} left the test or changed the email. Take {list.length === 1 ? "it" : "them"} off your list in Play Console, then press the button.
        </Step>
      </ol>
    </section>
  );
}

const WHERE: Record<TestPerson["state"], string> = { asked: "Asked", waiting: "Waiting for you", sent: "Has the link", no: "No thanks", iphone: "On iPhone", app: "Has the app", off: "Left" };
function when(p: TestPerson): string {
  if (p.state === "sent") return `Link sent ${ago(p.sent_at)}${p.opened_at ? ", opened" : ", not opened yet"}`;
  if (p.state === "asked") return `Asked ${ago(p.invited_at)}${p.laters ? ", said later" : ", no answer yet"}`;
  return `Answered ${ago(p.answered_at)}`;
}

function Person({ p, canSend }: { p: TestPerson; canSend: boolean }) {
  const { go, busy } = useSend();
  const ask = useTestAsk();
  const toast = useToast();
  const old = p.state === "off" || (p.state === "asked" && Date.now() - Date.parse(p.invited_at) > 7 * 86_400_000);
  return (
    <li>
      <Avatar profile={p} size="md" />
      <div className="at-who">
        <AnyLink to={`/u/${p.handle}`} className="font-bold text-fg underline-offset-4 hover:underline">
          {p.display_name || p.handle}
        </AnyLink>
        <small>@{p.handle}</small>
        {p.email && <span className="at-mail">{p.email}</span>}
        <small>{when(p)}</small>
      </div>
      <div className="at-state">
        <em data-s={p.state}>{WHERE[p.state]}</em>
        {p.state === "waiting" && canSend && (
          <button type="button" disabled={busy} onClick={() => go([p])}>
            Send link
          </button>
        )}
        {old && (
          <button
            type="button"
            disabled={ask.isPending}
            onClick={() => ask.mutate(p.id, { onSuccess: () => toast.success("Asked again."), onError: (e) => toast.error(friendlyError(e)) })}
          >
            Ask again
          </button>
        )}
      </div>
    </li>
  );
}

function HowTheyGetIn({ settings }: { settings: TestSettings }) {
  const save = useTestSettings();
  const toast = useToast();
  const [s, setS] = useState(settings);
  const id = useId();
  const group = s.way === "group";
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate(s, { onSuccess: () => toast.success("Saved."), onError: (err) => toast.error(friendlyError(err)) });
  };
  const box = (key: "list_link" | "group_page" | "group_link", label: string, placeholder: string) => (
    <div>
      <label htmlFor={`${id}-${key}`} className="field-label">
        {label}
      </label>
      <input id={`${id}-${key}`} type="url" inputMode="url" className="input" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder={placeholder} value={s[key] ?? ""} onChange={(e) => setS({ ...s, [key]: e.target.value })} />
    </div>
  );
  return (
    <Panel title="How people get in" id="at-how">
      <form onSubmit={submit} className="space-y-5">
        <div className="at-seg" role="group" aria-label="How people get in">
          <button type="button" aria-pressed={!group} onClick={() => setS({ ...s, way: "list" })}>
            I add their emails
          </button>
          <button type="button" aria-pressed={group} onClick={() => setS({ ...s, way: "group" })}>
            They join the group
          </button>
        </div>
        <p className="max-w-2xl text-sm text-fg-muted">
          {group
            ? "Turn this on once Google has approved the group test. Everyone who says yes then gets both links right away, with no email and nothing for you to do. Someone who is in the private test has to leave it before the group test opens for them."
            : "This is how the private test works today: Google only takes emails that you type in, up to 100 people."}
        </p>
        {group ? (
          <>
            {box("group_page", "Google Group page", "https://groups.google.com/g/...")}
            {box("group_link", "Group test link on Google Play", "https://play.google.com/apps/testing/...")}
          </>
        ) : (
          box("list_link", "Private test link on Google Play", "https://play.google.com/apps/internaltest/...")
        )}
        <Button type="submit" loading={save.isPending} disabled={JSON.stringify(s) === JSON.stringify(settings)}>
          Save
        </Button>
      </form>
    </Panel>
  );
}
