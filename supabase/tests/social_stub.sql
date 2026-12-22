-- Minimal stand-ins for the Supabase and admin console pieces the social posts migration uses (local test only).
create role anon nologin;
create role authenticated nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
create table public.profiles (id uuid primary key, handle text not null unique);
create table public.radio_admins (user_id uuid primary key, added_at timestamptz not null default now());
insert into public.profiles values ('00000000-0000-4000-8000-000000000001', 'demo_owner'), ('00000000-0000-4000-8000-000000000002', 'demo_member');
insert into public.radio_admins (user_id) values ('00000000-0000-4000-8000-000000000001');
-- Owner = in radio_admins = every cap (as in onus_admin_console).
create function public.admin_can(p_cap text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.radio_admins where user_id = (select auth.uid())) $$;
create function public.admin_need(p_cap text) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not public.admin_can(p_cap) then
    raise exception 'Only ONUS admins can see this' using errcode = '42501';
  end if;
end $$;
create table public.admin_audit (id bigint generated always as identity primary key, at timestamptz not null default now(), actor uuid,
  actor_handle text, action text not null, target_type text, target_id text, detail jsonb not null default '{}'::jsonb);
revoke all on public.admin_audit from anon, authenticated;
create function public.admin_log(p_action text, p_target_type text, p_target_id text, p_detail jsonb default '{}'::jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.admin_audit (actor, action, target_type, target_id, detail) values ((select auth.uid()), p_action, p_target_type, p_target_id, coalesce(p_detail, '{}'::jsonb)) $$;
revoke all on function public.admin_log(text, text, text, jsonb) from public, anon, authenticated;
