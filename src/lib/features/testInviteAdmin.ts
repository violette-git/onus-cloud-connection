/** The Android test for the owner: who was asked, whose email waits for Google's list, and the links (migration 20261228230000). */
import { adminKeys, rpc, useAdminWrite } from "./admin";
import type { InviteState } from "./new/testInvite";

export interface TestPerson {
  id: string;
  handle: string;
  display_name: string;
  avatar_url: string | null;
  state: InviteState;
  email: string | null;
  way: "list" | "group" | null;
  laters: number;
  invited_at: string;
  answered_at: string | null;
  sent_at: string | null;
  opened_at: string | null;
}
export interface TestSettings {
  way: "list" | "group";
  list_link: string | null;
  group_page: string | null;
  group_link: string | null;
}
export interface AndroidTest {
  settings: TestSettings;
  /** Emails that still have to come off Google's list by hand. */
  off: string[];
  people: TestPerson[];
}

export async function fetchAndroidTest(): Promise<AndroidTest> {
  const d = await rpc<Partial<AndroidTest> | null>("admin_test_list");
  return { settings: d?.settings ?? { way: "list", list_link: null, group_page: null, group_link: null }, off: d?.off ?? [], people: d?.people ?? [] };
}
export const fetchTestState = async (user: string): Promise<InviteState | null> => (await rpc<InviteState | null>("admin_test_state", { p_user: user })) ?? null;

export const useTestAsk = () => useAdminWrite((user: string) => rpc<InviteState>("admin_test_invite", { p_user: user }));
export const useTestSend = () => useAdminWrite((users: string[]) => rpc<number>("admin_test_send", { p_users: users }));
export const useTestTakenOff = () => useAdminWrite((emails: string[]) => rpc<null>("admin_test_taken_off", { p_emails: emails }));
export const useTestSettings = () =>
  useAdminWrite((s: TestSettings) => rpc<null>("admin_test_set", { p_way: s.way, p_list_link: s.list_link, p_group_page: s.group_page, p_group_link: s.group_link }));
export { adminKeys };
