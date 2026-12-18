-- Fix: tapping a notification (or "Mark all read") never cleared it.
-- notifications has RLS policies for select and delete only, no update policy,
-- and mark_notifications_read ran as the caller (security invoker), so its
-- update matched zero rows and read_at stayed null forever.
-- Same body, now security definer (like mark_read for messages). It still only
-- touches the caller's own rows (user_id = auth.uid()) and only the read_at column.
-- Additive: replaces one function, no table, column or row is dropped or changed.
create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns void
language sql
security definer
set search_path to ''
as $function$
  update public.notifications set read_at = now()
  where user_id = auth.uid() and read_at is null and (p_ids is null or id = any(p_ids));
$function$;

revoke all on function public.mark_notifications_read(uuid[]) from public, anon;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated, service_role;
