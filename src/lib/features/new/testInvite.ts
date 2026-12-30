/**
 * The invite to the Android test (migration 20261228230000_onus_test_invites.sql). Only what can be tested alone lives here:
 * what a pop-up may show, when "Later" asks again, and the emails for Google's list.
 */
export type InviteState = "asked" | "waiting" | "sent" | "no" | "iphone" | "app" | "off";
export type InviteAnswer = "yes" | "later" | "no" | "iphone" | "off" | "opened" | "seen" | "app";

/** What the member sees of their own invite. */
export interface TestInvite {
  state: InviteState;
  email: string | null;
  laters: number;
  /** list: an owner adds emails by hand. group: people join a Google Group themselves, and no email is asked. */
  way: "list" | "group";
  link: string | null;
  group_page: string | null;
}

/** Notifications that open the pop-up instead of a slip of their own. */
export const INVITE_KINDS = ["test_invite", "test_link"];
export const isInviteKind = (kind: string): boolean => INVITE_KINDS.includes(kind);

/** "Later" asks one more time, at a visit most of a day later. After that the invite waits in Settings and Notifications. */
export const ASK_AGAIN_MS = 20 * 3600_000;
export const TIMES = 2;

/** A pop-up only for a question that is still open, or for a link that is ready. */
export const mayPop = (i: TestInvite | null): i is TestInvite => Boolean(i && ((i.state === "asked" && i.laters < TIMES) || i.state === "sent"));

/** The same rule as the server's, so a typo is caught before it is sent. */
export function cleanEmail(text: string): string | null {
  const t = text.trim().toLowerCase();
  return t.length <= 254 && /^[a-z0-9._%+'-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/.test(t) ? t : null;
}

/** Google Play and Google Groups only, whatever the settings say. */
export const googleLink = (url: string | null | undefined): string | null => (url && /^https:\/\/(play|groups)\.google\.com\//.test(url) ? url : null);

/** One line for Google's box, which takes commas, with nobody in it twice. */
export const emailLine = (emails: Array<string | null>): string => [...new Set(emails.filter((e): e is string => Boolean(e)))].join(", ");
