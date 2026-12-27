-- City scenes count a founding artist like an artist with a song (Dec 27 2026), so a city can open with its founders.
-- Everyone still adds their own city. Safe to run twice. Undo: run section 3 of 20261227080000_onus_together.sql again
-- for city_artists and city_list, then drop function public.city_counts(uuid);
create or replace function public.city_counts(p_who uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.songs s where s.owner_id = p_who and s.hidden_at is null) or exists (select 1 from public.founding_artists f where f.profile_id = p_who);
$$;
create or replace function public.city_artists(p_key text) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(c.profile_id order by c.since), '{}') from public.artist_cities c where c.key = p_key and public.city_counts(c.profile_id);
$$;
create or replace function public.city_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('key', q.key, 'city', q.city, 'region', q.region, 'artists', q.n, 'top', public.together_chart(public.city_artists(q.key), 1)->0) order by q.n desc, q.city), '[]'::jsonb)
  from (select c.key, min(c.city) city, min(c.region) region, count(*) n from public.artist_cities c where public.city_counts(c.profile_id)
    group by c.key having count(*) >= 3 order by count(*) desc limit 100) q;
$$;
revoke all on function public.city_counts(uuid), public.city_artists(text) from public, anon, authenticated;
revoke all on function public.city_list() from public;
grant execute on function public.city_list() to anon, authenticated;
