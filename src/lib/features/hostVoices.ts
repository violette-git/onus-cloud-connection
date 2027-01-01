/** The owner's line-up of radio hosts (radio_hosts_cast() and admin_hosts_set() in the database). */
import { supabase } from "../supabase";
import { readCast, type HostCast } from "../../radio/cast";

export type { HostCast } from "../../radio/cast";

function usable(raw: unknown): HostCast {
  const cast = readCast(raw);
  if (!cast) throw new Error("The host settings are missing.");
  return cast;
}

export async function fetchHostCast(): Promise<HostCast> {
  const res = await supabase.rpc("radio_hosts_cast");
  if (res.error) throw res.error;
  return usable(res.data);
}

/** Saves names, voices, and the host of every channel given. */
export async function saveHostCast(c: HostCast): Promise<HostCast> {
  const p = {
    enabled: c.enabled,
    second_host: c.second_host,
    hosts: c.hosts.map(({ id, name, voice }) => ({ id, name, voice })),
    cast: c.cast.map(({ channel, host, second }) => ({ channel, host, second })),
  };
  const res = await supabase.rpc("admin_hosts_set", { p });
  if (res.error) throw res.error;
  return usable(res.data);
}
