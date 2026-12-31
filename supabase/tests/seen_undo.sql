-- Takes 20261231060000_onus_seen.sql back out. Put the website and the apps back first. Safe to run twice.
-- What someone read quietly counts as unread again.
do $do$
declare r record; v_def text;
begin
  perform set_config('check_function_bodies', 'off', true);
  for r in select * from (values
    ('messages_waiting', $a$m.recipient_id = auth.uid() and m.read_at is null)$a$, $a$m.recipient_id = auth.uid() and m.read_at is null and not public.read_quietly(m.recipient_id, m.sender_id, m.created_at))$a$),
    ('whats_waiting', $a$m.recipient_id = me.id and m.read_at is null$a$, $a$m.recipient_id = me.id and m.read_at is null and not public.read_quietly(m.recipient_id, m.sender_id, m.created_at)$a$),
    ('push_job', $a$from public.messages x where x.id = p_id and x.read_at is null;$a$, $a$from public.messages x where x.id = p_id and x.read_at is null and not public.read_quietly(x.recipient_id, x.sender_id, x.created_at);$a$),
    ('group_look', $a$jsonb_agg(public.together_person(g.user_id) order by$a$, $a$jsonb_agg(public.together_person(g.user_id) || jsonb_build_object('joined_at', g.joined_at, 'seen_at', case when g.user_id <> v_uid and g.user_id <> all (v_no) and public.shows_seen(v_uid) and public.shows_seen(g.user_id) then g.seen_at end) order by$a$)) x(f, old, new)
  loop
    select pg_get_functiondef(p.oid) into v_def from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.f;
    if position(r.new in v_def) = 0 then continue; end if;
    execute replace(v_def, r.new, r.old);
  end loop;
end $do$;
create or replace function public.mark_read(p_other uuid) returns void
language sql security definer set search_path = 'public' as $function$
  update messages set read_at = now() where recipient_id = auth.uid() and sender_id = p_other and read_at is null;
$function$;
drop function if exists public.read_quietly(uuid, uuid, timestamptz);
drop function if exists public.shows_seen(uuid);
drop table if exists public.quiet_reads;
alter table public.social_prefs drop column if exists read_receipts;
