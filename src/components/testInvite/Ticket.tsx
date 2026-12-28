import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Loader2, Smartphone } from "lucide-react";
import { useAuth } from "../../auth/AuthProvider";
import { cleanEmail, googleLink, mayPop, type InviteAnswer, type TestInvite } from "../../lib/features/new/testInvite";
import { Slip } from "../alerts/Slip";
import { useToast } from "../Toast";
import { useTestInvite } from "./invite";
import "./testInvite.css";

type Step = "ask" | "email" | "help" | null;
/** The ink of the stub says where you are: asked, in line, ready. */
const ink = (i: TestInvite): string => (i.state === "sent" ? "flare" : i.state === "asked" ? "acid" : "lilac");

/** The pop-up: the paper slip of the alerts, with the invite inside. It stays until it is answered or closed. */
export function PopTicket({ uid, onClose }: { uid: string; onClose: () => void }) {
  const { q, act, busy, error, clearError } = useTestInvite(uid);
  const invite = q.data ?? null;
  // Only a question that is open or a ready link may drop in. What comes after an answer stays on screen.
  const started = useRef(false);
  const fresh = q.isFetchedAfterMount;
  if (fresh && mayPop(invite)) started.current = true;
  const nothing = fresh && !started.current;
  useEffect(() => {
    if (nothing || q.isError) onClose();
  }, [nothing, q.isError, onClose]);
  if (!started.current || !invite) return null;

  const close = () => {
    if (invite.state === "asked") void act("later");
    else if (invite.state === "sent") void act("seen");
    onClose();
  };
  return (
    <div className="al-slips ti" data-ink={ink(invite)} role="region" aria-label="Invite to the Android test" data-testid="test-invite">
      <Slip kind="rest" people={[]} sign={Smartphone} title="Android test" onClose={close}>
        <div className="ti-body" onPointerDown={(e) => e.stopPropagation()}>
          <Ticket invite={invite} act={act} busy={busy} error={error} clearError={clearError} onDone={onClose} />
        </div>
      </Slip>
    </div>
  );
}

/** Settings: the same invite on the page, for whoever was ever asked. */
export function TestInviteSettings({ uid }: { uid: string }) {
  const { q, act, busy, error, clearError } = useTestInvite(uid);
  const box = useRef<HTMLElement>(null);
  const there = Boolean(q.data) && q.data?.state !== "app";
  // The link from Notifications lands here, but this box is drawn after the page has scrolled.
  useEffect(() => {
    if (there && window.location.hash === "#android-test") box.current?.scrollIntoView({ block: "start" });
  }, [there]);
  if (!q.data || !there) return null;
  return (
    <section ref={box} id="android-test" className="ti ti-page mt-8 scroll-mt-24" data-ink={ink(q.data)} aria-labelledby="android-test-h">
      <h2 id="android-test-h" className="ti-stub">
        <Smartphone aria-hidden /> Android test
      </h2>
      <div className="ti-body">
        <Ticket invite={q.data} act={act} busy={busy} error={error} clearError={clearError} />
      </div>
    </section>
  );
}

interface TicketProps {
  invite: TestInvite;
  act: (a: InviteAnswer, email?: string) => Promise<boolean>;
  busy: InviteAnswer | null;
  error: string | null;
  clearError: () => void;
  /** Closes the pop-up. Without it the invite is on a page and stays. */
  onDone?: () => void;
}

function Ticket({ invite, act, busy, error, clearError, onDone }: TicketProps) {
  const toast = useToast();
  const [step, setStep] = useState<Step>(null);
  const group = invite.way === "group";
  const go = (s: Step) => {
    clearError();
    setStep(s);
  };
  const yes = () => {
    if (!group) return go("email");
    void act("yes").then((ok) => ok && setStep(null));
  };
  const problem = error && (
    <p role="alert" className="ti-bad">
      {error}
    </p>
  );

  if (step === "email") return <EmailStep invite={invite} busy={busy} problem={problem} onBack={() => go(null)} onSend={(email) => void act("yes", email).then((ok) => ok && setStep(null))} />;

  if (invite.state === "waiting")
    return (
      <>
        <h3>You're in line</h3>
        <p className="ti-say">We add people by hand, so give us a little time. Your link will show up right here on onus.social.</p>
        <p className="ti-say ti-mail">{invite.email}</p>
        {problem}
        {onDone && (
          <div className="ti-row">
            <button type="button" className="ti-go" onClick={onDone}>
              Got it
            </button>
          </div>
        )}
        <div className="ti-less">
          <button type="button" onClick={() => go("email")}>
            Change email
          </button>
          <button type="button" disabled={busy !== null} onClick={() => void act("off")}>
            Take my email off
          </button>
        </div>
      </>
    );

  if (invite.state === "sent") return <Ready invite={invite} act={act} problem={problem} help={step === "help"} onHelp={() => go(step === "help" ? null : "help")} onEmail={() => go("email")} />;

  if (invite.state === "iphone")
    return (
      <>
        <h3>iPhone is on the way</h3>
        <p className="ti-say">This test only works on Android. We'll remember you, and tell you right here when there's one for iPhone.</p>
        {problem}
        {onDone && (
          <div className="ti-row">
            <button type="button" className="ti-go" onClick={onDone}>
              Sounds good
            </button>
          </div>
        )}
        <div className="ti-less">
          <button type="button" disabled={busy !== null} onClick={yes}>
            I have an Android phone too
          </button>
        </div>
      </>
    );

  const left = invite.state === "no" || invite.state === "off";
  if (left)
    return (
      <>
        <h3>{invite.state === "no" ? "You said no thanks" : "You're off the list"}</h3>
        <p className="ti-say">{invite.state === "no" ? "We won't ask again. If you change your mind, the test is open to you." : "If your email was on Google's list, we take it off there too. You can come back any time."}</p>
        {problem}
        <div className="ti-row">
          {onDone && (
            <button type="button" className="ti-go" onClick={onDone}>
              Close
            </button>
          )}
          <button type="button" className="ti-no" disabled={busy !== null} onClick={yes}>
            Join the test
          </button>
        </div>
      </>
    );

  return (
    <>
      <h3>Want to try ONUS on your Android phone?</h3>
      <p className="ti-say">You're invited to the test. Get the app early and tell us what breaks. It's free.</p>
      {problem}
      <div className="ti-row">
        <button type="button" className="ti-go" disabled={busy !== null} onClick={yes}>
          {busy === "yes" && <Loader2 className="h-4 w-4 moving:animate-spin" aria-hidden />} Yes, I'm in
        </button>
        {onDone && (
          <button
            type="button"
            className="ti-no"
            onClick={() => {
              void act("later");
              onDone();
            }}
          >
            Later
          </button>
        )}
      </div>
      <div className="ti-less">
        <button type="button" disabled={busy !== null} onClick={() => void act("iphone")}>
          I have an iPhone
        </button>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() =>
            void act("no").then((ok) => {
              if (!ok || !onDone) return;
              toast.success("Okay. We won't ask again.");
              onDone();
            })
          }
        >
          No thanks
        </button>
      </div>
    </>
  );
}

function EmailStep({ invite, busy, problem, onBack, onSend }: { invite: TestInvite; busy: InviteAnswer | null; problem: ReactNode; onBack: () => void; onSend: (email: string) => void }) {
  const { user } = useAuth();
  const [text, setText] = useState(invite.email ?? "");
  const [wrong, setWrong] = useState(false);
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus({ preventScroll: true }), []);
  const mine = user?.email && /@(gmail|googlemail)\.com$/i.test(user.email) ? user.email.toLowerCase() : null;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const email = cleanEmail(text);
    setWrong(!email);
    if (email) onSend(email);
    else input.current?.focus();
  };
  return (
    <form onSubmit={submit} noValidate>
      <h3>Which Google account is on your phone?</h3>
      <label htmlFor={id}>Google email</label>
      <input
        ref={input}
        id={id}
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={254}
        placeholder="name@gmail.com"
        value={text}
        aria-invalid={wrong || undefined}
        aria-describedby={`${id}-h`}
        onChange={(e) => {
          setText(e.target.value);
          setWrong(false);
        }}
      />
      {wrong && (
        <p role="alert" className="ti-bad">
          That email doesn't look right. Check it and try again.
        </p>
      )}
      {mine && !text && (
        <button type="button" className="ti-use" onClick={() => setText(mine)}>
          <span className="truncate">Use {mine}</span>
        </button>
      )}
      <p className="ti-hint" id={`${id}-h`}>
        Use the one you see in the Play Store on that phone. The test won't open with any other.
      </p>
      {problem}
      <div className="ti-row">
        <button type="submit" className="ti-go" disabled={busy !== null}>
          {busy === "yes" && <Loader2 className="h-4 w-4 moving:animate-spin" aria-hidden />} Put me on the list
        </button>
        <button type="button" className="ti-no" onClick={onBack}>
          Back
        </button>
      </div>
      <p className="ti-hint">Only you and the ONUS admins can see it. You can take it off at any time.</p>
    </form>
  );
}

function Ready({ invite, act, problem, help, onHelp, onEmail }: { invite: TestInvite; act: TicketProps["act"]; problem: ReactNode; help: boolean; onHelp: () => void; onEmail: () => void }) {
  const toast = useToast();
  const link = googleLink(invite.link);
  const page = googleLink(invite.group_page);
  const group = invite.way === "group";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link ?? "");
      toast.success("Copied. Open it on your Android phone.");
    } catch {
      toast.error(`Copying didn't work here. The link is ${link}`);
    }
  };
  return (
    <>
      <div className="ti-top">
        <h3>{group ? "Two taps and it's yours." : "You're on the list. Come get it."}</h3>
        <span className="ti-stamp" aria-hidden>
          You're in
        </span>
      </div>
      <ol className="ti-steps">
        {group ? (
          <>
            <li>
              <span>
                On your Android phone,{" "}
                {page ? (
                  <a href={page} target="_blank" rel="noopener noreferrer" className="ti-link">
                    join the tester group
                  </a>
                ) : (
                  "join the tester group"
                )}{" "}
                with the Google account you use there
              </span>
            </li>
            <li>
              <span>Come back here and get the app from Google Play</span>
            </li>
          </>
        ) : (
          <>
            <li>
              <span>
                On your Android phone, use the Google account <b className="ti-mail">{invite.email}</b>
              </span>
            </li>
            <li>
              <span>Accept the invite on Google's page</span>
            </li>
            <li>
              <span>Download ONUS from Google Play</span>
            </li>
          </>
        )}
      </ol>
      {problem}
      <div className="ti-row">
        {link ? (
          <a href={link} target="_blank" rel="noopener noreferrer" className="ti-go" onClick={() => void act("opened")}>
            Get ONUS on Google Play
          </a>
        ) : (
          <p className="ti-say">The link isn't here right now. Look again a little later.</p>
        )}
      </div>
      <div className="ti-less">
        {link && (
          <button type="button" onClick={() => void copy()}>
            Copy the link
          </button>
        )}
        <button type="button" aria-expanded={help} onClick={onHelp}>
          It won't open
        </button>
      </div>
      {help && (
        <div className="ti-help">
          <p>
            Google only lets in the account you gave us, so check who is signed in: open the Play Store and look at the picture at the top right. Google can also need a
            little while after we add you.
          </p>
          <div className="ti-less">
            {!group && (
              <button type="button" onClick={onEmail}>
                Change email
              </button>
            )}
            <button type="button" onClick={() => void act("off")}>
              {group ? "Leave the test" : "Take my email off"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
