/** Notification sentences for Sealed Song and Chip-In (ideas 6 and 7). */
import { supabase } from "../lib/supabase";
import type { AppNotification } from "../lib/types";

export interface GiftTitles {
  seal: Map<string, string>;
}

/** Titles of your own sealed songs (best effort: a sentence still reads well without them). */
export async function loadGiftTitles(list: AppNotification[]): Promise<GiftTitles> {
  const wanted = [...new Set(list.filter((n) => n.kind === "seal_reaction" && n.seal_id).map((n) => n.seal_id as string))];
  if (!wanted.length) return { seal: new Map() };
  const { data, error } = await supabase.from("seals").select("id, title").in("id", wanted);
  if (error) return { seal: new Map() };
  return { seal: new Map(((data ?? []) as Array<{ id: string; title: string }>).map((r) => [r.id, r.title])) };
}

/** Sentence and link for the two kinds these features own, or null for any other kind. */
export function describeGift(
  n: AppNotification,
  titles: GiftTitles | undefined,
  requestTitle: string | null,
): { text: string; target: string | null; to: string } | null {
  switch (n.kind) {
    case "seal_reaction":
      // The recipient may not have an account, so there is no actor: the row reads "Someone reacted ...".
      return {
        text: "you sealed a song for sent a reaction to",
        target: (n.seal_id && titles?.seal.get(n.seal_id)) || "your sealed song",
        to: "/seals",
      };
    case "pledge_added":
      return {
        text: "pledged song tokens and a memory to your Chip-In request",
        target: requestTitle,
        to: n.request_id ? `/requests/${n.request_id}` : "/requests",
      };
    default:
      return null;
  }
}
