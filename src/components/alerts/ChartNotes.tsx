/** Settings: a note when a song of yours enters the Top 100 (push_prefs.chart_notes, migration 20261230120000). For the whole account. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../auth/AuthProvider";
import { friendlyError } from "../../lib/errors";
import { supabase } from "../../lib/supabase";
import { Toggle } from "../Field";
import { useToast } from "../Toast";

export function ChartNotes() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const key = ["chart-notes", user?.id];
  const q = useQuery({
    queryKey: key,
    enabled: Boolean(user),
    retry: false,
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await supabase.from("push_prefs").select("chart_notes").eq("user_id", user!.id).maybeSingle();
      if (error) throw error;
      return (data as { chart_notes: boolean } | null)?.chart_notes ?? true;
    },
  });
  if (q.data === undefined) return null;
  const change = async (on: boolean) => {
    qc.setQueryData(key, on);
    const { error } = await supabase.from("push_prefs").upsert({ user_id: user!.id, chart_notes: on });
    if (!error) return;
    qc.setQueryData(key, !on);
    toast.error(friendlyError(error));
  };
  return (
    <div className="mt-6 border-t border-ink-600 pt-6">
      <Toggle label="Tell me when my song enters the Top 100" description="A note in your list, at most one a day. This one is for your account, on every device." checked={q.data} onChange={(on) => void change(on)} />
    </div>
  );
}
