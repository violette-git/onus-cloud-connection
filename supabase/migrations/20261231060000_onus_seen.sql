-- "Seen" on messages (Dec 30 2026).
--
-- Between two people the time was there already (messages.read_at), in a group too (group_people.seen_at). New here:
--   social_prefs.read_receipts   people may see when you read their messages. On unless you turn it off.
--   quiet_reads                  what you read while it is off, or while there is a block. Only you can read it. The message
--                                itself stays unread for its sender, so there is nothing to find by asking for it another way.
--   mark_read                    writes one or the other
--   group_look                   says for each person when they last looked, unless they or you have it off
-- What was read quietly stays quiet, also after it is turned on again.
-- Additive, safe to run twice. Needs 20261230230000. Undo: supabase/tests/seen_undo.sql

alter table public.social_prefs add column if not exists read_receipts boolean not null default true;

create table if not exists public.quiet_reads (
  user_id uuid not null references public.profiles(id) on delete cascade,
  other_id uuid not null references public.profiles(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (user_id, other_id)
);
create index if not exists quiet_reads_other on public.quiet_reads (other_id);
comment on table public.quiet_reads is 'Up to when someone read a conversation without its other person being told. Only its owner reads it.';
alter table public.quiet_reads enable row level security;
revoke all on public.quiet_reads from public, anon, authenticated;
grant select on public.quiet_reads to authenticated;
drop policy if exists "quiet reads own" on public.quiet_reads;
create policy "quiet reads own" on public.quiet_reads for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.shows_seen(p_who uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select s.read_receipts from public.social_prefs s where s.user_id = p_who), true);
$$;
revoke all on function public.shows_seen(uuid) from public, anon, authenticated;

create or replace function public.read_quietly(p_who uuid, p_other uuid, p_at timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.quiet_reads q where q.user_id = p_who and q.other_id = p_other and q.at >= p_at);
$$;
revoke all on function public.read_quietly(uuid, uuid, timestamptz) from public, anon, authenticated;

create or replace function public.mark_read(p_other uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from public.messages m where m.recipient_id = v_uid and m.sender_id = p_other and m.read_at is null) then return; end if;
  if public.shows_seen(v_uid) and not public.collab_blocked(v_uid, p_other) then
    update public.messages m set read_at = now() where m.recipient_id = v_uid and m.sender_id = p_other and m.read_at is null and not public.read_quietly(v_uid, p_other, m.created_at);
  else
    insert into public.quiet_reads (user_id, other_id, at) values (v_uid, p_other, clock_timestamp()) on conflict (user_id, other_id) do update set at = excluded.at;
  end if;
end $$;

-- Changed in place, at lines that must be there, so nothing else in them can go back to an older version.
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
    if position(r.new in v_def) > 0 then continue; end if;
    if position(r.old in v_def) = 0 then raise exception '% has changed, look at it first: %', r.f, r.old; end if;
    execute replace(v_def, r.old, r.new);
  end loop;
end $do$;
