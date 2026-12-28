import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Smartphone } from "lucide-react";
import { friendlyError } from "../../lib/errors";
import type { InviteState } from "../../lib/features/new/testInvite";
import { fetchIsRadioAdmin, streamKeys } from "../../lib/features/radioStream";
import { adminKeys, fetchTestState, useTestAsk } from "../../lib/features/testInviteAdmin";
import { useToast } from "../Toast";
import "./inviteButton.css";

const SAID: Record<Exclude<InviteState, "off">, string> = {
  asked: "Asked to join the Android test",
  waiting: "Said yes. Add their email",
  sent: "Has the Android test link",
  no: "Said no thanks to the test",
  iphone: "On iPhone, waits for that app",
  app: "Has the Android app already",
};

const WEEK = 7 * 86_400_000;
const KEY = "onus.owner";
/** Kept on the device for a week, so a member's visit to a page asks almost never. The server checks every press by itself. */
function known(me: string): boolean | null {
  try {
    const [who, yes, at] = (localStorage.getItem(KEY) ?? "").split(" ");
    return who === me && Date.now() - Number(at) < WEEK ? yes === "1" : null;
  } catch {
    return null;
  }
}

/** On a member's page. Only an ONUS owner sees it. */
export function AdminInvite({ me, userId }: { me: string; userId: string }) {
  const owner = useQuery({
    queryKey: [...streamKeys.admin(me), "kept"],
    queryFn: async () => {
      const was = known(me);
      if (was !== null) return was;
      const yes = await fetchIsRadioAdmin();
      try {
        localStorage.setItem(KEY, `${me} ${yes ? 1 : 0} ${Date.now()}`);
      } catch {
        /* asks again next time */
      }
      return yes;
    },
    staleTime: Infinity,
  });
  if (!owner.data) return null;
  return (
    <div className="tib-row">
      <InviteButton userId={userId} />
      <small>Only admins see this</small>
    </div>
  );
}

export function InviteButton({ userId }: { userId: string }) {
  const toast = useToast();
  const q = useQuery({ queryKey: adminKeys.androidTestOf(userId), queryFn: () => fetchTestState(userId), staleTime: 30_000, retry: 0 });
  const ask = useTestAsk();
  if (q.isLoading || q.isError) return null;
  const state = q.data ?? null;
  if (state && state !== "off")
    return (
      <Link to="/admin/android-test" className="tib" data-said={state}>
        <Smartphone aria-hidden /> {SAID[state]}
      </Link>
    );
  return (
    <button
      type="button"
      className="tib"
      disabled={ask.isPending}
      onClick={() =>
        ask.mutate(userId, {
          onSuccess: () => toast.success("Asked. They'll see it on onus.social the next time they're there."),
          onError: (e) => toast.error(friendlyError(e)),
        })
      }
    >
      {ask.isPending ? <Loader2 className="moving:animate-spin" aria-hidden /> : <Smartphone aria-hidden />} Invite to the Android test
    </button>
  );
}
