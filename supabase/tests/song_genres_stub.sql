-- Stand-ins for what the admin song genres migration touches (local test only), on top of radio_stub.sql.
alter table public.songs
  add column made_with text not null default 'suno', add column model_version text, add column ai_level text,
  add column genres text[] not null default '{}' constraint songs_genres_check check (cardinality(genres) <= 6),
  add column style text constraint songs_style_length check (style is null or char_length(style) <= 1000);
create table public.radio_tracks (id uuid primary key default gen_random_uuid(), song_id uuid not null references public.songs(id), status text not null);
create table public.test_admins (id uuid primary key);
create table public.admin_audit (id bigint generated always as identity primary key, actor uuid, action text, target_type text, target_id text, detail jsonb);
create function public.admin_need(p_cap text) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.test_admins a where a.id = (select auth.uid())) or p_cap <> 'songs' then
    raise exception 'Only ONUS admins can see this' using errcode = '42501'; end if;
end $$;
create function public.admin_log(p_action text, p_target_type text, p_target_id text, p_detail jsonb default '{}') returns void
language sql security definer set search_path = '' as $$
  insert into public.admin_audit (actor, action, target_type, target_id, detail) values ((select auth.uid()), p_action, p_target_type, p_target_id, p_detail);
$$;
revoke all on function public.admin_need(text), public.admin_log(text, text, text, jsonb) from public, anon, authenticated;
