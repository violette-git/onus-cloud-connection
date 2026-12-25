-- ONUS Rush: one radio channel for hardstyle, drum and bass and jungle (Dec 25 2026).
-- 1. the three genres join the site's spelling list (GENRE_PRESETS in src/lib/constants.ts)
-- 2. a channel that is not open yet can be shown with how many songs it has (radio_channels.show_closed);
--    radio_lineup() lists those under a new top-level key, 'opening'. Everything it said before stays the same,
--    so older pages, the app, the car and Discord carry on.
-- 3. the channel itself. It opens by itself at 5 songs that can play, like the other genre channels.
-- 4. the songs already on ONUS whose own style text names these genres.
-- Additive: creates, adds and replaces, removes nothing. Run once, in one transaction.
-- Undo: supabase/tests/onus_rush_undo.sql

-- ---------------------------------------------------------------- 0. what it replaces, kept for the undo
create table radio_private.backup_20261225_rush_functions as
select p.oid::regprocedure::text as signature, pg_get_functiondef(p.oid) as definition
from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('radio_lineup', 'admin_genres_clean');
create table radio_private.backup_20261225_rush_songs as
select id, title, genres from public.songs
where id in ('dacab3cd-a2ac-4ef7-ad35-bd70160f9971', '273e8c1d-a977-4e6d-8570-ec5b401acb87',
             '0965681e-d473-4d51-8a36-68d483b8455e', '91b4fc36-d798-446d-ac6f-b3069646ce7f');
revoke all on radio_private.backup_20261225_rush_functions, radio_private.backup_20261225_rush_songs from public, anon, authenticated;

-- Stop if live has a lineup this file does not know about.
do $$
declare v text;
begin
  select definition into v from radio_private.backup_20261225_rush_functions where signature like '%radio_lineup()';
  if v is null or position('where c.live or c.n >= c.min_songs' in v) = 0 or position('opening' in v) > 0 then
    raise exception 'radio_lineup() changed shape; update this migration';
  end if;
end $$;

-- ---------------------------------------------------------------- 1. genre spelling
create or replace function public.admin_genres_clean(p_list text[]) returns text[]
language sql immutable set search_path = ''
as $$
  with presets as (
    select g from unnest(array[
      'Pop', 'Hip hop', 'R&B', 'Rock', 'Indie', 'Country', 'Electronic', 'House', 'Drum and bass', 'Hardstyle', 'Jungle',
      'Lo-fi', 'Experimental', 'Jazz', 'Soul', 'Gospel', 'Folk', 'Metal', 'Punk', 'Latin', 'Afrobeats', 'K-pop',
      'Reggae', 'Ambient', 'Cinematic', 'Musical theatre', 'Children''s', 'Comedy'
    ]) g
  ), tidy as (
    select btrim(regexp_replace(e, '[[:space:][:cntrl:]]+', ' ', 'g')) as t, o
    from unnest(coalesce(p_list, '{}'::text[])) with ordinality x(e, o)
  ), spelled as (
    select coalesce(p.g, tidy.t) as g, tidy.o
    from tidy left join presets p on lower(p.g) = lower(tidy.t)
    where tidy.t <> ''
  ), firsts as (
    select distinct on (lower(g)) g, o from spelled order by lower(g), o
  )
  select coalesce(array_agg(g order by o), '{}'::text[]) from firsts;
$$;

-- ---------------------------------------------------------------- 2. stations about to open
alter table public.radio_channels add column show_closed boolean not null default false;
comment on column public.radio_channels.show_closed is 'While the channel has too few songs to open, list it under radio_lineup().opening with how many it has.';

create or replace function public.radio_lineup()
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare v_now timestamptz := now(); v_out jsonb; v_opening jsonb;
begin
  with counted as materialized (
    select ch.*, (select count(*) from public.radio_channel_pool(ch.id)) as n
    from public.radio_channels ch where ch.enabled
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'tagline', c.tagline, 'genres', to_jsonb(c.genres), 'live', c.live, 'sort', c.sort,
      'track_count', c.n,
      'blocks', coalesce((select jsonb_agg(jsonb_build_object(
          'id', b.id, 'name', b.name, 'tagline', b.tagline, 'start_min', b.start_min, 'end_min', b.end_min,
          'days', to_jsonb(b.days), 'genres', to_jsonb(b.genres), 'lean', b.lean) order by b.start_min, b.id)
        from public.radio_blocks b where b.channel_id = c.id), '[]'::jsonb),
      'block_now', (select public.radio_block_json(x.id, x.name, x.tagline, x.starts_at, x.ends_at)
                    from public.radio_block_at(c.id, v_now) x),
      'block_next', public.radio_next_block(c.id, v_now)
    ) order by c.sort, c.id) filter (where c.live or c.n >= c.min_songs), '[]'::jsonb),
    coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'name', c.name, 'tagline', c.tagline, 'genres', to_jsonb(c.genres), 'sort', c.sort,
      'have', c.n, 'need', c.min_songs
    ) order by c.sort, c.id) filter (where c.show_closed and not c.live and c.n < c.min_songs), '[]'::jsonb)
  into v_out, v_opening from counted c;
  return jsonb_build_object('version', 1, 'station', 'ONUS Radio', 'tz', public.radio_tz(),
    'host', jsonb_build_object('name', 'Vesper'),
    'server_now_ms', floor(extract(epoch from clock_timestamp()) * 1000)::bigint,
    'channels', v_out, 'opening', v_opening);
end $$;

-- ---------------------------------------------------------------- 3. the channel
insert into public.radio_channels (id, name, tagline, genres, live, enabled, sort, pool, min_songs, freeform, show_closed) values
  ('rush', 'ONUS Rush', 'Hardstyle, drum and bass and jungle. Fast, all day.', '{Drum and bass,Hardstyle,Jungle}', false, true, 15, 'genres', 5, false, true);

-- ---------------------------------------------------------------- 4. songs already here
-- Their own style text says dnb, drum and bass, hardstyle or jungle. The exact genre takes Electronic's place, which
-- also keeps them off ONUS Drift; Punk goes from the one whose "breakbeat hardcore" was read as punk.
-- Each row must still be as it was read, or it is left alone.
update public.songs s set genres = w.next
from (values
  ('273e8c1d-a977-4e6d-8570-ec5b401acb87'::uuid, '{Electronic,Experimental}'::text[],               '{Drum and bass,Hardstyle,Experimental}'::text[]), -- zoom zoom
  ('0965681e-d473-4d51-8a36-68d483b8455e',       '{Electronic}',                                    '{Jungle}'),                                       -- zoom zoom?
  ('91b4fc36-d798-446d-ac6f-b3069646ce7f',       '{Electronic,Punk}',                               '{Jungle}'),                                       -- general booty
  ('dacab3cd-a2ac-4ef7-ad35-bd70160f9971',       '{Electronic,Gospel,Lo-fi,Experimental}',          '{Drum and bass,Electronic,Gospel,Lo-fi,Experimental}') -- spaghett: mostly vaporwave, keeps the rest
) w(id, was, next)
where s.id = w.id and s.genres = w.was;
