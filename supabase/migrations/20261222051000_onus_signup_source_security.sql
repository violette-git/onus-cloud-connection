-- ONUS launch fixes, batch 2: "How did you find ONUS?" at sign-up, the admin breakdown,
-- and the cheap Supabase security advisor fixes.
--
-- 1. public.signup_sources: one optional answer per member. Kept OUT of public.profiles on purpose:
--    profiles is readable by anyone (policy "profiles readable" using true, and the app selects *),
--    so a column there would show every member's answer to the whole internet.
-- 2. handle_new_user (trigger on auth.users) copies the answer from the sign-up metadata
--    (options.data.found_via / found_via_other), so it survives email confirmation. Everything the
--    trigger did before is unchanged; a bad or missing answer never blocks a sign-up.
-- 3. admin_signup_sources(): counts per answer, last 30 days and all time, for admins with the
--    analytics capability (same check as admin_analytics).
-- 4. request_pot_progress runs as the reader (security_invoker) again. The two pledge tallies it
--    shows to everyone (will stream / will share) come from a tiny security definer function that
--    returns counts only, so each pledge row stays private to its parties as before.
-- 5. Trigger functions that anon/authenticated could "execute" lose EXECUTE. Postgres checks EXECUTE
--    on a trigger function only at CREATE TRIGGER time, never when the trigger fires, and a trigger
--    function cannot be called as an RPC anyway, so nothing changes for anyone.

-- ---------------------------------------------------------------------
-- 1. signup_sources
-- ---------------------------------------------------------------------
create table if not exists public.signup_sources (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  found_via text not null check (found_via in
    ('tiktok','instagram','x','reddit','discord','youtube','facebook','suno','friend','other')),
  found_via_other text check (
    found_via_other is null
    or (found_via = 'other' and char_length(found_via_other) between 1 and 60)
  ),
  created_at timestamptz not null default now()
);
comment on table public.signup_sources is
  'Optional answer to "How did you find ONUS?" given at sign-up. Private: a member can read their own row, admins see counts through admin_signup_sources().';
create index if not exists signup_sources_created_at_idx on public.signup_sources (created_at);

alter table public.signup_sources enable row level security;
revoke all on public.signup_sources from public, anon, authenticated;
grant select on public.signup_sources to authenticated;
drop policy if exists "signup source read own" on public.signup_sources;
create policy "signup source read own" on public.signup_sources for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- 2. handle_new_user: same profile insert as before, plus the optional answer.
--    search_path moves from public to '' (every name below is qualified).
--    Fix: the "handle taken?" check compared as plain text (citext lives in extensions, which was
--    never on the path), so a handle that differed only in case from an existing one (FunkFuture vs
--    funkfuture) hit the unique index and the whole sign-up failed with a database error. It now
--    compares lower-cased, so that sign-up gets the usual _xxxx suffix instead.
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare h text; v_src text; v_other text;
begin
  h := coalesce(nullif(regexp_replace(new.raw_user_meta_data->>'handle','[^a-zA-Z0-9_]','','g'),''),
                'user_' || substr(replace(new.id::text,'-',''),1,8));
  if char_length(h) < 3 then h := h || '_' || substr(replace(new.id::text,'-',''),1,4); end if;
  h := substr(h,1,24);
  if exists (select 1 from public.profiles where lower(handle::text) = lower(h)) then
    h := substr(h,1,19) || '_' || substr(replace(new.id::text,'-',''),1,4);
  end if;
  insert into public.profiles (id, handle, display_name)
  values (new.id, h, coalesce(left(new.raw_user_meta_data->>'display_name',60), h));

  -- "How did you find ONUS?" (optional). Never let it block a sign-up.
  begin
    v_src := lower(btrim(coalesce(new.raw_user_meta_data->>'found_via', '')));
    if v_src in ('tiktok','instagram','x','reddit','discord','youtube','facebook','suno','friend','other') then
      if v_src = 'other' then
        v_other := nullif(left(btrim(regexp_replace(coalesce(new.raw_user_meta_data->>'found_via_other', ''), '\s+', ' ', 'g')), 60), '');
      end if;
      insert into public.signup_sources (user_id, found_via, found_via_other)
      values (new.id, v_src, v_other)
      on conflict (user_id) do nothing;
    end if;
  exception when others then
    null;
  end;
  return new;
end $function$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Admin breakdown
-- ---------------------------------------------------------------------
create or replace function public.admin_signup_sources()
returns json
language plpgsql stable security definer set search_path = '' as $$
declare v_from timestamptz := now() - interval '30 days'; v_out json;
begin
  perform public.admin_need('analytics');
  select json_build_object(
    'members_all', (select count(*) from public.profiles)::int,
    'members_30d', (select count(*) from public.profiles p where p.created_at >= v_from)::int,
    'answered_all', (select count(*) from public.signup_sources)::int,
    'answered_30d', (select count(*) from public.signup_sources s where s.created_at >= v_from)::int,
    'counts', coalesce((
      select json_agg(json_build_object('found_via', c.found_via, 'all_time', c.all_time, 'last_30d', c.last_30d)
                      order by c.all_time desc, c.found_via)
      from (
        select s.found_via, count(*)::int as all_time, (count(*) filter (where s.created_at >= v_from))::int as last_30d
        from public.signup_sources s group by s.found_via
      ) c
    ), '[]'::json),
    'other_answers', coalesce((
      select json_agg(json_build_object('text', o.t, 'n', o.n) order by o.n desc, o.t)
      from (
        select lower(s.found_via_other) as t, count(*)::int as n
        from public.signup_sources s where s.found_via_other is not null
        group by lower(s.found_via_other) order by count(*) desc, lower(s.found_via_other) limit 10
      ) o
    ), '[]'::json)
  ) into v_out;
  return v_out;
end $$;
revoke all on function public.admin_signup_sources() from public, anon;
grant execute on function public.admin_signup_sources() to authenticated;

-- ---------------------------------------------------------------------
-- 4. request_pot_progress as security_invoker
-- ---------------------------------------------------------------------
-- Counts only, for one request. Meant to be public (the request board shows these numbers to
-- everyone, signed in or not), same as the old owner-rights view did.
create or replace function public.request_pledge_tallies(p_request uuid)
returns table (stream_count integer, share_count integer)
language sql stable security definer set search_path = '' as $$
  select (count(*) filter (where x.will_stream))::int, (count(*) filter (where x.will_share))::int
  from public.pledges x where x.request_id = p_request;
$$;
revoke all on function public.request_pledge_tallies(uuid) from public;
grant execute on function public.request_pledge_tallies(uuid) to anon, authenticated;

create or replace view public.request_pot_progress with (security_invoker = true) as
select p.request_id,
  p.goal_backers,
  p.deadline,
  p.pledge_count as backer_count,
  t.stream_count,
  t.share_count,
  case when p.goal_backers is null then null else round(100.0 * p.pledge_count / p.goal_backers, 1) end as percent_of_goal,
  (p.closed_at is null and (p.deadline is null or p.deadline > now()) and r.status in ('open','in_progress')) as is_open,
  p.closed_at,
  p.created_at
from public.request_pots p
join public.song_requests r on r.id = p.request_id
cross join lateral public.request_pledge_tallies(p.request_id) t;
grant select on public.request_pot_progress to anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. Trigger functions: nobody needs EXECUTE (triggers still fire).
-- ---------------------------------------------------------------------
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as fn
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prorettype = 'trigger'::regtype
      and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', r.fn);
  end loop;
end $$;
