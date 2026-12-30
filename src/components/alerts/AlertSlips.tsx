import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../auth/AuthProvider";
import { onArrivals, useInSight, useWaiting } from "../../hooks/useWaiting";
import { readAlertPrefs } from "../../lib/alertPrefs";
import { isInviteKind } from "../../lib/features/new/testInvite";
import { alertKind, foldArrivals, onScreen, waitingTo, type AlertKind } from "../../lib/features/new/waiting";
import { setTabCount } from "../../lib/tabTitle";
import type { ProfileMini } from "../../lib/types";
import { Slip, SlipPlace } from "./Slip";
import { slipWords } from "./words";

/** Long enough to read two lines without hurry. It waits while someone points at it, and the list keeps everything. */
const STAYS_MS = 7000;
/** More than this at once is one slip that leads to the list. */
const AT_ONCE = 3;

interface Showing {
  key: string;
  kind: AlertKind;
  people: ProfileMini[];
  title: string;
  text: string;
  to: string;
}

/** Hears what arrives while ONUS is open and drops it in, one at a time. It also keeps the number on the browser tab and the app icon. */
export function AlertSlips() {
  const { user, profile } = useAuth();
  const { pathname } = useLocation();
  const qc = useQueryClient();
  const waiting = useWaiting();
  const total = waiting.messages + waiting.notes;
  const inSight = useInSight();
  const [line, setLine] = useState<Showing[]>([]);
  const [held, setHeld] = useState(false);
  const now = useRef({ pathname, handle: profile?.handle, waiting });
  now.current = { pathname, handle: profile?.handle, waiting };

  useEffect(
    () =>
      onArrivals((news) => {
        const prefs = readAlertPrefs();
        const mail = news.some((n) => alertKind(n.kind) === "messages");
        if (mail) {
          void qc.invalidateQueries({ queryKey: ["inbox"] });
          void qc.invalidateQueries({ queryKey: ["groups"] });
        }
        if (news.some((n) => alertKind(n.kind) !== "messages")) void qc.invalidateQueries({ queryKey: ["notifications"] });
        const slips = foldArrivals(news)
          // The invite to the Android test opens its own pop-up (testInvite/TestInvite.tsx).
          .filter((f) => prefs[alertKind(f.n.kind)] && !isInviteKind(f.n.kind))
          .map((f): Showing => ({ key: `${f.key}:${f.n.id}`, kind: alertKind(f.n.kind), people: f.people, ...slipWords(f, now.current.handle, prefs.words) }))
          .filter((s) => !onScreen(now.current.pathname, s.kind, s.to));
        if (!slips.length) return;
        if (slips.length <= AT_ONCE) return setLine((was) => [...was, ...slips].slice(-AT_ONCE));
        const people = slips.flatMap((s) => s.people).filter((p, i, all) => all.findIndex((x) => x.handle === p.handle) === i);
        setLine([{ key: slips.at(-1)!.key, kind: mail ? "messages" : "rest", people, title: `${news.length} new things`, text: "While you were away. Tap to see them.", to: mail ? "/inbox" : waitingTo({ messages: 0, notes: 1 }) }]);
      }),
    [qc],
  );

  // What the page shows now needs no slip any more.
  useEffect(() => setLine((was) => (was.some((s) => onScreen(pathname, s.kind, s.to)) ? was.filter((s) => !onScreen(pathname, s.kind, s.to)) : was)), [pathname]);
  useEffect(() => {
    if (!user) setLine([]);
  }, [user]);

  const top = line[0];
  const close = () => {
    setHeld(false);
    setLine((was) => was.slice(1));
  };
  useEffect(() => {
    if (!top || held || !inSight) return;
    const t = window.setTimeout(() => setLine((was) => was.slice(1)), STAYS_MS);
    return () => window.clearTimeout(t);
  }, [top, held, inSight]);

  useEffect(() => {
    setTabCount(total);
    // The number on the icon of an installed ONUS, where the device can show one.
    const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    void (total ? nav.setAppBadge?.(total) : nav.clearAppBadge?.())?.catch(() => undefined);
  }, [total]);

  return (
    <SlipPlace>
      {top && (
        <div key={top.key} className="contents" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
          <Slip kind={top.kind} people={top.people} title={top.title} text={top.text} to={top.to} onOpen={close} onClose={close} />
        </div>
      )}
    </SlipPlace>
  );
}
