/**
 * The tour for new members: a welcome, a handful of stops on the real screens, and one thing to do first.
 * The first stop is the radio's own play button, so the music is on while the rest goes by.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate, useNavigationType } from "react-router-dom";
import { ArrowRight, Handshake, Headphones, ImagePlus, MessageCircle, Music2, Plus, Search, UserPlus } from "lucide-react";
import { useAuth } from "../auth/AuthProvider";
import { LogoSideLockup } from "../components/Logo";
import { useOpenChallenge } from "../components/growth/ChallengeHome";
import { useTokenRules } from "../lib/features/tokens";
import { useRadioPlayer } from "../components/radio-player/RadioPlayerProvider";
import { inApp } from "../guides/where";
import { useShows } from "../lib/myOnus";
import { hasStarterHandle } from "../lib/socialAuthCore";
import { NARROW, cardAt, holePath, litBox, type Box, type Room } from "./light";
import { markTourSeen, setTourOpen } from "./state";
import { APP_STOPS, SITE_STOPS, type Stop, type Who } from "./stops";
import type { Path } from "./types";
import "./tour.css";

export default function Tour() {
  const { user, profile } = useAuth();
  const shows = useShows();
  const navigate = useNavigate();
  const app = inApp();
  const challenge = useOpenChallenge() !== null;
  const tokens = Boolean(useTokenRules().data?.length);
  const [stage, setStage] = useState<"welcome" | "walk" | "end">("welcome");
  const [who, setWho] = useState<Who>("listen");
  const stops = useMemo(() => (app ? APP_STOPS : SITE_STOPS).filter((s) => (!s.who || s.who === who) && (!s.needs || shows(s.needs)) && (!s.challenge || challenge) && (s.tokens ? tokens : !(s.gives && tokens))), [app, who, shows, challenge, tokens]);

  // Nothing else drops in while it is open (tour.css hides the slips; what they said stays in the list).
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-touring", "");
    return () => root.removeAttribute("data-touring");
  }, []);

  const close = useCallback(() => {
    markTourSeen(user);
    setTourOpen(false);
  }, [user]);
  const start = (w: Who) => {
    markTourSeen(user);
    setWho(w);
    setStage("walk");
  };
  const done = useCallback(() => setStage("end"), []);
  const go = (to: Path) => {
    close();
    navigate(to);
  };

  const named = user && profile && !hasStarterHandle(user.id, profile.handle) ? profile.handle : null;
  return createPortal(
    stage === "welcome" ? (
      <Welcome name={named} stops={stops} onStart={start} onSkip={close} />
    ) : stage === "walk" ? (
      <Walk stops={stops} onDone={done} onLeave={close} />
    ) : (
      <End who={who} app={app} shows={shows} onGo={go} onClose={() => (app ? go("/") : close())} />
    ),
    document.body,
  );
}

/** Keeps the keyboard inside, starts it there, and lets Escape out. */
function useHold(box: RefObject<HTMLElement>, onEscape: () => void, more?: () => HTMLElement | null) {
  const esc = useRef(onEscape);
  esc.current = onEscape;
  const extra = useRef(more);
  extra.current = more;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        return esc.current();
      }
      if (e.key !== "Tab" || !box.current) return;
      const inside = [...box.current.querySelectorAll<HTMLElement>("button")].filter((b) => b.offsetParent !== null);
      const other = extra.current?.();
      const ring = other ? [...inside, other] : inside;
      if (!ring.length) return;
      e.preventDefault();
      const at = ring.indexOf(document.activeElement as HTMLElement);
      const next = at < 0 ? (e.shiftKey ? ring.length - 1 : 0) : (at + (e.shiftKey ? -1 : 1) + ring.length) % ring.length;
      ring[next]!.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, [box]);
}

/* ------------------------------------------------------------------ the dial */

/** How far along: the stops as stations on a dial, and the needle on the one that is lit. */
function Dial({ stops, at, onPick }: { stops: Stop[]; at: number; onPick?: (i: number) => void }) {
  return (
    <div className="tr-dial" data-many={stops.length > 5 || undefined} style={{ gridTemplateColumns: `repeat(${stops.length}, minmax(0, 1fr))` }} aria-hidden={onPick ? undefined : true}>
      {stops.map((s, i) =>
        onPick ? (
          <button key={s.key} type="button" aria-current={i === at ? "step" : undefined} onClick={() => onPick(i)}>
            {s.name}
          </button>
        ) : (
          <span key={s.key}>{s.name}</span>
        ),
      )}
      <i style={{ left: `${((at + 0.5) / stops.length) * 100}%` }} aria-hidden />
    </div>
  );
}

/* ------------------------------------------------------------------ the two full screens */

function Poster({ ink, big, band, label, onEscape, children }: { ink: "acid" | "flare"; big: ReactNode; band?: ReactNode; label: string; onEscape: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useHold(box, onEscape);
  return (
    <div className="tr-over">
      <div ref={box} className="tr-poster" data-ink={ink} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
        <div className="tr-field">
          <LogoSideLockup size="sm" sub="Social" />
          <h2>{big}</h2>
          {band}
        </div>
        <div className="tr-side">{children}</div>
      </div>
    </div>
  );
}

function Welcome({ name, stops, onStart, onSkip }: { name: string | null; stops: Stop[]; onStart: (w: Who) => void; onSkip: () => void }) {
  return (
    <Poster
      ink="acid"
      label={name ? `Welcome to ONUS, ${name}` : "Welcome to ONUS"}
      onEscape={onSkip}
      big={
        <>
          <span className={name && name.length > 12 ? "tr-long" : undefined}>Hi{name ? ` ${name}` : ""}.</span> Let's tune you in.
        </>
      }
      band={<Dial stops={stops} at={0} />}
    >
      <p>Want a quick look around? It's {stops.length} short stops, and you can leave at any of them.</p>
      <p className="tr-ask">I'm here to</p>
      <button type="button" className="tr-key" data-ink="flare" onClick={() => onStart("listen")}>
        <span>
          <b>Listen</b>
          <small>The radio, new songs, good people</small>
        </span>
        <Headphones aria-hidden />
      </button>
      <button type="button" className="tr-key" data-ink="paper" onClick={() => onStart("make")}>
        <span>
          <b>Share my songs</b>
          <small>Get them heard, make more with others</small>
        </span>
        <Music2 aria-hidden />
      </button>
      <button type="button" className="tr-quiet" onClick={onSkip}>
        Skip for now
      </button>
      <small className="tr-small">You can take the tour later from Help.</small>
    </Poster>
  );
}

interface Door {
  to: Path;
  icon: ReactNode;
  title: string;
  note: string;
}
function doorsFor(who: Who, app: boolean, shows: (to: string) => boolean): Door[] {
  const follow: Door = { to: "/explore?tab=musicians", icon: <UserPlus aria-hidden />, title: "Follow someone", note: app ? "Their songs show up in your feed" : "Their songs show up on your Home page" };
  const chat: Door = { to: "/chat", icon: <MessageCircle aria-hidden />, title: "Say hi in chat", note: "Tell people what you're into" };
  const list: Door[] =
    who === "make"
      ? [
          { to: "/songs/new", icon: <Plus aria-hidden />, title: "Add your first song", note: "A file, a link, or a whole folder" },
          { to: "/settings", icon: <ImagePlus aria-hidden />, title: "Put up your picture", note: "And a few words about you" },
          { to: "/collabs", icon: <Handshake aria-hidden />, title: "Find someone to make with", note: "Songs that need a hand right now" },
        ]
      : [{ to: "/explore", icon: <Search aria-hidden />, title: "Find a song you love", note: "Start with what's trending" }, follow, chat];
  const open = list.filter((d) => shows(d.to));
  return open.length < 3 && who === "make" ? [...open, follow] : open;
}

function End({ who, app, shows, onGo, onClose }: { who: Who; app: boolean; shows: (to: string) => boolean; onGo: (to: Path) => void; onClose: () => void }) {
  const { tunedIn } = useRadioPlayer();
  return (
    <Poster ink="flare" label="The end of the tour" onEscape={onClose} big={tunedIn ? "You're tuned in." : "That's the tour."}>
      <p className="tr-ask">What do you want to do first?</p>
      <ul className="tr-doors">
        {doorsFor(who, app, shows).map((d) => (
          <li key={d.to}>
            <button type="button" onClick={() => onGo(d.to)}>
              {d.icon}
              <span>
                <b>{d.title}</b>
                <small>{d.note}</small>
              </span>
              <ArrowRight aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="tr-quiet" onClick={onClose}>
        {tunedIn ? "Just listen for now" : "I'll look around myself"}
      </button>
      <small className="tr-small">You can take the tour again from Help.</small>
    </Poster>
  );
}

/* ------------------------------------------------------------------ the stops */

const seen = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
};
/** The first mark that can be seen. One that is not on the page yet may still be loading, so it is waited for a moment. */
const find = (at: string[], patient = false): HTMLElement | null => {
  for (const q of at) {
    const all = document.querySelectorAll<HTMLElement>(q);
    for (const el of all) if (seen(el)) return el;
    if (patient && !all.length) return null;
  }
  return null;
};
const stays = (el: HTMLElement) => {
  for (let p: HTMLElement | null = el; p; p = p.parentElement) if (/fixed|sticky/.test(getComputedStyle(p).position)) return true;
  return false;
};
const still = () => document.documentElement.dataset.motion === "reduce" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const boxOf = (el: Element): Box => {
  const r = el.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};
function roomNow(card: HTMLElement): Room {
  const css = getComputedStyle(card);
  const root = document.documentElement;
  const px = (v: string) => parseFloat(v) || 0;
  const rootCss = getComputedStyle(root);
  return {
    w: root.clientWidth,
    h: window.innerHeight,
    top: px(css.getPropertyValue("--tr-top")),
    bottom: px(css.getPropertyValue("--tr-bottom")),
    crease: root.dataset.crease === "vertical" ? { x: px(rootCss.getPropertyValue("--fold-x")), w: px(rootCss.getPropertyValue("--fold-w")) } : null,
  };
}

function Walk({ stops, onDone, onLeave }: { stops: Stop[]; onDone: () => void; onLeave: () => void }) {
  const [i, setI] = useState(0);
  const stop = stops[Math.min(i, stops.length - 1)]!;
  const last = i >= stops.length - 1;
  const { tunedIn } = useRadioPlayer();
  const navigate = useNavigate();
  const location = useLocation();
  const how = useNavigationType();

  // One step in the history for the whole tour, so the phone's back button closes it and leaves nothing behind.
  const expected = useRef(location.pathname);
  const from = useRef<string | null>(location.key);
  const pushed = useRef(false);
  useLayoutEffect(() => {
    const here = location.pathname + location.search;
    const to = stop.to ?? here;
    expected.current = to.replace(/\?.*$/, "");
    if (pushed.current && here === to) return;
    navigate(to, { replace: pushed.current });
    pushed.current = true;
  }, [stop]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // Until its own first step lands, the address is still the one it was opened on.
    if (location.key === from.current) return;
    from.current = null;
    if (how === "POP" || location.pathname.replace(/(.)\/+$/, "$1") !== expected.current) onLeave();
  }, [location.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const shade = useRef<HTMLDivElement>(null);
  const plate = useRef<HTMLButtonElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const lit = useRef<Box | null>(null);
  const leave = useRef(onLeave);
  leave.current = onLeave;
  const pressable = () => (stop.press ? find([stop.press]) : null);
  useHold(card, onLeave, pressable);

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  // Follows what it points at, frame by frame: pages load late, folds open, the radio's bar slides in.
  useEffect(() => {
    let frame = 0;
    let el: HTMLElement | null = null;
    let fixed = false;
    let brought = 0;
    let tries = 0;
    let written = "";
    const jump = still();
    const bring = (r: Room, now: number) => {
      if (!el || fixed || tries > 14) return;
      const b = boxOf(el);
      const c = card.current!.offsetHeight;
      const h = litBox(b, r, c).h;
      // A wide one goes to the top and the card under it. Anything else goes to the middle of the room the card leaves.
      const top = b.w > r.w * 0.45 && r.w >= NARROW ? 88 : Math.max(76, ((r.w < NARROW ? r.h - c : r.h) - h) / 2);
      window.scrollBy({ top: b.y - top, behavior: "instant" });
      brought = now;
      tries++;
    };
    const began = performance.now();
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (!card.current || !shade.current || !ring.current || !plate.current) return;
      const room = roomNow(card.current);
      const path = window.location.pathname.replace(/(.)\/+$/, "$1");
      if (path !== expected.current) {
        el = null;
        // Gone somewhere else before the tour noticed.
        if (now - began > 2500) return leave.current();
      } else if (!el?.isConnected || !seen(el)) {
        el = find(stop.at, now - began < 3000);
        if (el) {
          fixed = stays(el);
          bring(room, now);
        }
      } else if (now - brought > 250) {
        const b = boxOf(el);
        if (b.y < 56 || b.y + Math.min(b.h, 60) > room.h - 8) bring(room, now);
      }
      const want = el ? litBox(boxOf(el), room, card.current.offsetHeight) : null;
      const was = lit.current;
      const ease = (a: number, b: number) => (jump || Math.abs(a - b) < 0.6 ? b : a + (b - a) * 0.24);
      lit.current = want && was ? { x: ease(was.x, want.x), y: ease(was.y, want.y), w: ease(was.w, want.w), h: ease(was.h, want.h) } : want;
      const l = lit.current;
      const p = cardAt(want, { w: card.current.offsetWidth, h: card.current.offsetHeight }, room);
      const press = el && stop.press ? find([stop.press]) : null;
      const pb = press ? boxOf(press) : null;
      const key = JSON.stringify([l, p, pb, room.w, room.h]);
      if (key === written) return;
      written = key;
      shade.current.style.clipPath = holePath(room, l);
      card.current.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
      card.current.dataset.ready = "";
      for (const n of [ring.current, plate.current]) {
        n.hidden = !l;
        if (l) Object.assign(n.style, { left: `${l.x}px`, top: `${l.y}px`, width: `${l.w}px`, height: `${l.h}px` });
      }
      // The plate over the lit part turns a tap into Next, and leaves the one real button free.
      if (l) plate.current.style.clipPath = pb ? holePath({ w: l.w, h: l.h }, { x: pb.x - l.x - 2, y: pb.y - l.y - 2, w: pb.w + 4, h: pb.h + 4 }) : "none";
    };
    frame = requestAnimationFrame(tick);
    card.current?.focus({ preventScroll: true });
    return () => cancelAnimationFrame(frame);
  }, [stop]);

  const next = () => (last ? onDone() : setI(i + 1));
  const live = stop.key === "radio" && tunedIn;
  return (
    <div
      className="tr-walk"
      onKeyDown={(e) => {
        if (e.key === "ArrowRight" && !last) setI(i + 1);
        if (e.key === "ArrowLeft" && i > 0) setI(i - 1);
      }}
    >
      <div ref={shade} className="tr-shade" aria-hidden />
      <div ref={ring} className="tr-ring" aria-hidden hidden />
      <button ref={plate} type="button" className="tr-plate" tabIndex={-1} aria-hidden onClick={next} hidden />
      <div ref={card} className="tr-card" role="dialog" aria-modal={stop.press ? undefined : true} aria-labelledby="tour-h" aria-describedby="tour-p" tabIndex={-1}>
        <div className="tr-top">
          <h2 id="tour-h">{live ? "You're live" : stop.title}</h2>
          {!last && (
            <button type="button" className="tr-skip" onClick={onLeave}>
              Skip
            </button>
          )}
        </div>
        <p id="tour-p">
          <span className="sr-only">
            Stop {i + 1} of {stops.length}.{" "}
          </span>
          {live ? "It keeps playing while we look around." : stop.text}
        </p>
        <Dial stops={stops} at={i} onPick={setI} />
        <div className="tr-foot">
          <span className="tr-count" aria-hidden>
            {i + 1} of {stops.length}
          </span>
          {i > 0 && (
            <button type="button" className="tr-back" onClick={() => setI(i - 1)}>
              Back
            </button>
          )}
          <button type="button" className="tr-next" onClick={next}>
            {last ? "Done" : "Next"} <ArrowRight aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
