import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";

/** Unread messages from people and from groups that are not quiet. Polls so the navbar dot stays fresh. */
export function useUnreadCount() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["unread", user?.id],
    enabled: Boolean(user),
    refetchInterval: 10000,
    retry: 0,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("messages_waiting");
      if (error) throw error;
      return (data as number | null) ?? 0;
    },
  });
}
