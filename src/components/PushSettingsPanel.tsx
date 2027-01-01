/**
 * The push notifications switch, shown only inside an ONUS Android app that was built with Firebase.
 * Renders nothing on the website. The phone asks for permission only when the person turns this on.
 */
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { friendlyError } from "../lib/errors";
import { nativePush, type PushStatus } from "../native/onusPush";
import { turnPushOff, turnPushOn } from "../native/pushBridge";
import { supabase } from "../lib/supabase";
import { Toggle } from "./Field";
import { useToast } from "./Toast";

const KINDS = [
  ["messages", "Messages", "From people and from your groups. A quiet group stays quiet."],
  ["talk", "Comments, replies and tags", undefined],
  ["likes", "Likes and reposts", undefined],
  ["rest", "Everything else", "Follows, playlist invites, requests, collabs and the radio."],
] as const;
type Kind = (typeof KINDS)[number][0];
type Kinds = Record<Kind, boolean>;
const ALL: Kinds = { messages: true, talk: true, likes: true, rest: true };

/** Which alerts a person wants, for all their phones. No saved row means all of them. */
function PushKinds() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const key = ["push-kinds", user?.id];
  const q = useQuery({
    queryKey: key,
    enabled: Boolean(user),
    queryFn: async (): Promise<Kinds> => {
      const { data, error } = await supabase.from("push_prefs").select("messages, talk, likes, rest").eq("user_id", user!.id).maybeSingle();
      if (error) throw error;
      return (data as Kinds | null) ?? ALL;
    },
  });
  if (!q.data) return null;
  const kinds = q.data;
  const change = async (kind: Kind, on: boolean) => {
    const next = { ...kinds, [kind]: on };
    qc.setQueryData(key, next);
    const { error } = await supabase.from("push_prefs").upsert({ user_id: user!.id, ...next });
    if (!error) return;
    qc.setQueryData(key, kinds);
    toast.error(friendlyError(error));
  };
  return (
    <div className="mt-6 space-y-5 border-t border-ink-600 pt-6" role="group" aria-label="Which alerts">
      {KINDS.map(([kind, label, description]) => (
        <Toggle key={kind} label={label} description={description} checked={kinds[kind]} onChange={(on) => void change(kind, on)} />
      ))}
    </div>
  );
}

export function PushSettingsPanel() {
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  useEffect(() => {
    let live = true;
    const read = () =>
      void nativePush
        .status()
        .then((s) => live && setStatus(s))
        .catch(() => undefined);
    // Read again when the person comes back from the phone's own settings.
    const back = () => document.visibilityState === "visible" && read();
    read();
    document.addEventListener("visibilitychange", back);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", back);
    };
  }, []);

  if (!status?.available) return null;

  const change = async (on: boolean) => {
    setBusy(true);
    try {
      setStatus(on ? await turnPushOn() : await turnPushOff());
    } catch (e) {
      toast.error(friendlyError(e, "Push notifications did not change. Try again in a minute."));
      setStatus(await nativePush.status().catch(() => status));
    }
    setBusy(false);
  };

  return (
    <section className="card mt-8 p-6 sm:p-8" aria-labelledby="push-h">
      <h2 id="push-h" className="text-lg font-[750]">
        Push notifications
      </h2>
      <p className="mb-6 mt-1 text-sm text-fg-muted">This setting is for this phone. It turns off when you sign out.</p>
      <Toggle
        checked={status.on}
        disabled={busy}
        onChange={(on) => void change(on)}
        label="Send notifications to this phone"
        description="Messages, comments, follows and new music reach you while ONUS is closed. An alert never shows what a message says."
      />
      {status.on && <PushKinds />}
      {status.permission === "denied" && (
        <p className="mt-4 text-sm text-warn" role="status">
          Notifications are off for ONUS in your phone's settings. Turn them on there, then come back and use this switch.
        </p>
      )}
    </section>
  );
}
