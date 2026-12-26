/** The owner's choice of radio host voices (radio_host_voice() and admin_host_voice_set() in the database). */
import { supabase } from "../supabase";
import { DEFAULT_VOICE_A, DEFAULT_VOICE_B, voiceById } from "../../radio/voices";

export interface HostChoice {
  enabled: boolean;
  second_host: boolean;
  voice_a: string;
  voice_b: string;
}

export function readHostChoice(raw: unknown): HostChoice {
  const r = (raw ?? {}) as Partial<HostChoice>;
  return {
    enabled: r.enabled === true,
    second_host: r.second_host === true,
    voice_a: voiceById(r.voice_a)?.id ?? DEFAULT_VOICE_A,
    voice_b: voiceById(r.voice_b)?.id ?? DEFAULT_VOICE_B,
  };
}

export async function fetchHostChoice(): Promise<HostChoice> {
  const res = await supabase.rpc("radio_host_voice");
  if (res.error) throw res.error;
  return readHostChoice(res.data);
}

export async function saveHostChoice(c: HostChoice): Promise<HostChoice> {
  const res = await supabase.rpc("admin_host_voice_set", { p_enabled: c.enabled, p_second_host: c.second_host, p_voice_a: c.voice_a, p_voice_b: c.voice_b });
  if (res.error) throw res.error;
  return readHostChoice(res.data);
}
