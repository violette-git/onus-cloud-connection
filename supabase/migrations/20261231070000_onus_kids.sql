-- ONUS Kids (Dec 31 2026): the songs a child may hear at /kids, and who said yes to each one.
--
-- No song is in Kids until its artist offers it AND an ONUS owner says OK. An OK is for one title and one audio file: when either
-- changes, the song leaves Kids by itself and waits again. A child never signs in, and nothing about a child or a family is kept
-- here: the parent's choices (age group, topics, hidden songs, the code) stay on their own phone.
--
--   kids_songs                      one row per offered song. Read only through the functions below.
--   kids_list()                     for everyone: the songs that play in Kids now.
--   kids_report(song, reason)       for a parent: the song comes off for every family until an owner looks. Keeps no name.
--   my_kids_songs, kids_offer, kids_take_off, kids_second_look, kids_answer    for artists.
--   admin_kids, admin_kids_ok, admin_kids_pass, admin_kids_off                 for ONUS owners (cap "roles"), in the audit log.
--
-- Switches: 'kids' closes all of Kids. 'kids_door' shows the way in on ONUS, and follows the songs: on with the first one, off after
-- the last. It goes in with no songs, so nothing shows until an owner OKs one.
--
-- Additive only. Safe to run twice. Needs 20261221200000 and 20261227220000. Undo: supabase/tests/kids_undo.sql

create table if not exists public.kids_songs (
  song_id uuid primary key references public.songs(id) on delete cascade,
  status text not null default 'waiting' check (status in ('asking', 'waiting', 'on', 'passed', 'reported')),
  said_age smallint not null check (said_age between 0 and 2),
  said_topics text[] not null default '{}' check (said_topics <@ '{love,words,drink,fight,scary,faith}'::text[]),
  words text not null default '' check (char_length(words) <= 12000),
  made_from uuid references public.songs(id) on delete set null,
  from_owner uuid references public.profiles(id) on delete set null,
  from_title text,
  from_ok_at timestamptz,
  offered_at timestamptz not null default now(),
  second_look boolean not null default false,
  second_used boolean not null default false,
  age smallint check (age between 0 and 2),
  topics text[] not null default '{}' check (topics <@ '{love,words,drink,fight,scary,faith}'::text[]),
  sets text[] not null default '{}' check (sets <@ '{dance,sing,quiet,bed}'::text[]),
  art text not null default 'auto' check (art ~ '^[a-z]{2,20}$'),
  why text check (char_length(why) <= 200),
  decided_at timestamptz,
  decided_by uuid references public.profiles(id) on delete set null,
  ok_title text,
  ok_track uuid,
  ok_cover text,
  reported_at timestamptz,
  report_reason text,
  looked_at timestamptz -- an owner looked after a report and kept it: the next report waits in line instead of taking it off
);
create index if not exists kids_songs_status on public.kids_songs (status);
create index if not exists kids_songs_from on public.kids_songs (from_owner) where from_owner is not null;
alter table public.kids_songs enable row level security;
revoke all on public.kids_songs from public, anon, authenticated;
comment on table public.kids_songs is 'Songs offered for ONUS Kids and what an owner decided. Read only through the kids_* and admin_kids* functions.';

insert into public.feature_flags (key, enabled, label, description) values
  ('kids', true, 'ONUS Kids', 'Off closes ONUS Kids: no song plays there and nothing on ONUS links to it.'),
  ('kids_door', false, 'Way into Kids', 'Follows the songs by itself: on with the first song you OK for Kids, off when none are left.')
on conflict (key) do nothing;

select public.notification_kinds_add('{kids_ask,kids_yes,kids_on,kids_no}');

/** The youngest group a topic can be in: 0 is 5 and under, 1 is 6 to 8, 2 is 9 to 12. */
create or replace function public.kids_floor(p_topics text[]) returns int
language sql immutable set search_path = '' as $$
  select coalesce(max(case t when 'faith' then 0 when 'drink' then 2 else 1 end), 0) from unnest(p_topics) t;
$$;

/** The song's audio file when it may play here: up, confirmed by its artist, and not marked explicit. */
create or replace function public.kids_track(p_song uuid) returns public.radio_tracks
language sql stable security definer set search_path = '' as $$
  select t.* from public.radio_tracks t join public.songs s on s.id = t.song_id
  where t.song_id = p_song and t.status = 'active' and not t.explicit and public.radio_track_cleared(t) and s.hidden_at is null
    and not exists (select 1 from auth.users u where u.id = s.owner_id and u.banned_until > now())
  order by t.created_at desc limit 1;
$$;

/** Every song that plays in Kids now: OK'd, and still the same title, file and picture as when an owner said so. */
create or replace function public.kids_on() returns table (song_id uuid, audio text)
language sql stable security definer set search_path = '' as $$
  select k.song_id, coalesce(t.car_r2_key, t.r2_key)
  from public.kids_songs k join public.songs s on s.id = k.song_id cross join lateral public.kids_track(k.song_id) t
  where k.status = 'on' and t.id = k.ok_track and s.title = k.ok_title and (k.art <> 'cover' or s.cover_url = k.ok_cover)
    and (k.made_from is null or k.from_owner is null or k.from_owner = s.owner_id or k.from_ok_at is not null);
$$;

create or replace function public.kids_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when not exists (select 1 from public.feature_flags f where f.key = 'kids' and f.enabled) then jsonb_build_object('open', false, 'songs', '[]'::jsonb)
  else jsonb_build_object('open', true, 'songs', coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'artist', coalesce(nullif(p.display_name, ''), p.handle::text), 'artist_id', p.id,
        'level', s.ai_level, 'age', k.age, 'topics', k.topics, 'sets', k.sets, 'words', k.words, 'art', k.art,
        'cover', case when k.art = 'cover' then s.cover_url end, 'audio', o.audio, 'ms', (public.kids_track(s.id)).duration_ms) order by k.decided_at desc, s.id)
    from public.kids_on() o join public.kids_songs k on k.song_id = o.song_id join public.songs s on s.id = k.song_id join public.profiles p on p.id = s.owner_id), '[]'::jsonb)) end;
$$;

/** Keeps the way in matched to the songs. */
create or replace function public.kids_door() returns void
language sql security definer set search_path = '' as $$
  update public.feature_flags f set enabled = x.any_on, updated_at = now()
  from (select exists (select 1 from public.kids_on()) as any_on) x where f.key = 'kids_door' and f.enabled is distinct from x.any_on;
$$;

create or replace function public.kids_tell(p_user uuid, p_actor uuid, p_kind text, p_song uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null or p_user = p_actor then return; end if;
  if exists (select 1 from public.notifications n where n.user_id = p_user and n.kind = p_kind and n.song_id = p_song and n.read_at is null) then return; end if;
  insert into public.notifications (user_id, actor_id, kind, song_id) values (p_user, p_actor, p_kind, p_song);
end $$;

/* ------------------------------------------------------------------ a parent */

create or replace function public.kids_report(p_song uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_row public.kids_songs%rowtype;
begin
  if p_reason is null or p_reason not in ('grown_up', 'sexual', 'swearing', 'hate', 'self_harm', 'cover', 'words', 'other') then p_reason := 'other'; end if;
  select * into v_row from public.kids_songs where song_id = p_song for update;
  if not found or v_row.status <> 'on' then return; end if;
  update public.kids_songs set
    -- A song an owner looked at in the last 30 days, or the 13th in a day, waits in line but keeps playing, so nobody can empty Kids with reports.
    status = case when (looked_at is null or looked_at < now() - interval '30 days')
      and (select count(*) from public.kids_songs k where k.reported_at > now() - interval '1 day' and k.status = 'reported') < 12 then 'reported' else 'on' end,
    reported_at = now(), report_reason = p_reason
  where song_id = p_song;
  perform public.kids_door();
end $$;

/* ------------------------------------------------------------------ artists */

create or replace function public.my_kids_songs() returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as id)
  select jsonb_build_object(
    'songs', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'cover_url', s.cover_url, 'file', (t).id is not null,
        'explicit', exists (select 1 from public.radio_tracks x where x.song_id = s.id and x.status = 'active' and x.explicit),
        'lyrics', coalesce(k.words, (select l.lyrics from public.song_lyrics l where l.song_id = s.id), ''),
        'status', case when k.status = 'on' and o.song_id is null then 'changed' else k.status end,
        'said_age', k.said_age, 'said_topics', k.said_topics, 'age', k.age, 'why', k.why, 'second_used', k.second_used, 'second_look', k.second_look,
        'from_title', k.from_title, 'from_handle', (select p.handle::text from public.profiles p where p.id = k.from_owner and p.id <> s.owner_id)) order by (k.song_id is null), s.created_at desc), '[]')
      from me join public.songs s on s.owner_id = me.id left join public.kids_songs k on k.song_id = s.id left join public.kids_on() o on o.song_id = s.id
      left join lateral public.kids_track(s.id) t on true
      where k.song_id is not null or (t).id is not null or exists (select 1 from public.radio_tracks x where x.song_id = s.id and x.status = 'active')),
    'asks', (select coalesce(jsonb_agg(jsonb_build_object('id', k.song_id, 'title', s.title, 'from_title', k.from_title, 'handle', p.handle::text,
        'name', coalesce(nullif(p.display_name, ''), p.handle::text), 'yes', k.from_ok_at is not null) order by k.offered_at desc), '[]')
      from me join public.kids_songs k on k.from_owner = me.id join public.songs s on s.id = k.song_id join public.profiles p on p.id = s.owner_id
      where s.owner_id <> me.id and (k.status = 'asking' or k.from_ok_at is not null))
  ) from me where me.id is not null;
$$;

create or replace function public.kids_offer(p_song uuid, p_age int, p_topics text[], p_words text, p_no_words boolean, p_mine boolean, p_from uuid default null) returns text
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_song public.songs%rowtype; v_from public.songs%rowtype; v_old public.kids_songs%rowtype;
  v_words text := btrim(coalesce(p_words, '')); v_ok timestamptz; v_status text := 'waiting';
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  select * into v_song from public.songs where id = p_song;
  if not found or v_song.owner_id <> v_uid then raise exception 'Only the artist can offer a song for Kids'; end if;
  if p_mine is not true then raise exception 'Say that this is your song first'; end if;
  if p_age is null or p_age not between 0 and 2 then raise exception 'Pick the youngest age it suits'; end if;
  if p_no_words is true then v_words := ''; elsif char_length(v_words) < 10 then raise exception 'Add all the words, or say there are none'; end if;
  if char_length(v_words) > 12000 then raise exception 'Those words are too long to save'; end if;
  if (public.kids_track(p_song)).id is null then
    if exists (select 1 from public.radio_tracks t where t.song_id = p_song and t.status = 'active' and t.explicit) then raise exception 'This song is marked explicit, so it can''t go in Kids'; end if;
    raise exception 'This song needs its own audio file on ONUS, confirmed by you, before it can go in Kids';
  end if;
  if (select count(*) from public.kids_songs k join public.songs s on s.id = k.song_id where s.owner_id = v_uid and k.offered_at > now() - interval '1 day') >= 60 then
    raise exception 'That''s a lot of songs for one day. Offer more tomorrow';
  end if;
  select * into v_old from public.kids_songs where song_id = p_song for update;
  if p_from is not null then
    if p_from = p_song then raise exception 'Pick the song it was made from, not the same one'; end if;
    select * into v_from from public.songs where id = p_from and hidden_at is null;
    if not found then raise exception 'That first song isn''t on ONUS'; end if;
    if v_from.owner_id <> v_uid then
      if v_uid = any (public.blocked_with(v_from.owner_id)) then raise exception 'ONUS can''t ask that artist'; end if;
      if v_old.made_from = p_from then v_ok := v_old.from_ok_at; end if;
      if v_ok is null then v_status := 'asking'; end if;
    end if;
  end if;
  insert into public.kids_songs as k (song_id, status, said_age, said_topics, words, made_from, from_owner, from_title, from_ok_at)
  values (p_song, v_status, p_age, coalesce(p_topics, '{}'), v_words, p_from, v_from.owner_id, v_from.title, v_ok)
  on conflict (song_id) do update set status = excluded.status, said_age = excluded.said_age, said_topics = excluded.said_topics, words = excluded.words,
    made_from = excluded.made_from, from_owner = excluded.from_owner, from_title = excluded.from_title, from_ok_at = excluded.from_ok_at,
    offered_at = now(), second_look = false, age = null, why = null, ok_track = null, ok_title = null, ok_cover = null;
  if v_status = 'asking' then perform public.kids_tell(v_from.owner_id, v_uid, 'kids_ask', p_song); end if;
  perform public.kids_door();
  return v_status;
end $$;

create or replace function public.kids_take_off(p_song uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.songs s where s.id = p_song and s.owner_id = auth.uid()) then raise exception 'Only the artist can take a song off'; end if;
  delete from public.kids_songs where song_id = p_song;
  perform public.kids_door();
end $$;

/** Once per song: "not for kids", or an older age than the artist said, gets one more look. A song that plays keeps playing. */
create or replace function public.kids_second_look(p_song uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.kids_songs k set second_look = true, second_used = true, status = case when k.status = 'passed' then 'waiting' else k.status end
  where k.song_id = p_song and not k.second_used and exists (select 1 from public.songs s where s.id = p_song and s.owner_id = auth.uid())
    and (k.status = 'on' and k.age > k.said_age or k.status = 'passed' and k.decided_by is not null);
  if not found then raise exception 'This song already had its second look'; end if;
end $$;

/** The first artist answers, and may take a yes back at any time. */
create or replace function public.kids_answer(p_song uuid, p_yes boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_row public.kids_songs%rowtype;
begin
  select * into v_row from public.kids_songs where song_id = p_song for update;
  if v_uid is null or not found or v_row.from_owner is distinct from v_uid then raise exception 'That question isn''t here any more'; end if;
  if p_yes then
    if v_row.status <> 'asking' then return; end if;
    update public.kids_songs set from_ok_at = now(), status = 'waiting', offered_at = now() where song_id = p_song;
    perform public.kids_tell((select owner_id from public.songs where id = p_song), v_uid, 'kids_yes', p_song);
  else
    update public.kids_songs set from_ok_at = null, status = 'passed', why = 'The first artist said no', decided_by = null, decided_at = now(), second_look = false where song_id = p_song;
    perform public.kids_door();
  end if;
end $$;

/* ------------------------------------------------------------------ ONUS owners */

create or replace function public.admin_kids() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_need('roles');
  return (with every as (
    select k.*, s.title, s.cover_url, s.ai_level, p.handle::text as handle, coalesce(nullif(p.display_name, ''), p.handle::text) as artist, s.owner_id,
      (t).id as track, coalesce((t).car_r2_key, (t).r2_key) as audio, (t).duration_ms as ms, o.song_id is not null as plays,
      case when k.status = 'on' and o.song_id is null then 'changed' else k.status end as now_is, fp.handle::text as from_handle
    from public.kids_songs k join public.songs s on s.id = k.song_id join public.profiles p on p.id = s.owner_id
      left join lateral public.kids_track(k.song_id) t on true left join public.kids_on() o on o.song_id = k.song_id left join public.profiles fp on fp.id = k.from_owner),
  item as (select e.*, jsonb_build_object('id', e.song_id, 'title', e.title, 'artist', e.artist, 'handle', e.handle, 'level', e.ai_level, 'cover_url', e.cover_url, 'state', e.now_is,
      'track', e.track, 'audio', e.audio, 'ms', e.ms, 'said_age', e.said_age, 'said_topics', e.said_topics, 'words', e.words, 'age', e.age, 'topics', e.topics, 'sets', e.sets, 'art', e.art,
      'why', e.why, 'from_title', e.from_title, 'from_handle', case when e.from_owner is distinct from e.owner_id then e.from_handle end, 'second_look', e.second_look,
      'report_reason', case when e.status = 'reported' or e.reported_at > coalesce(e.looked_at, '-infinity') then e.report_reason end, 'was', e.ok_title, 'at', e.offered_at, 'decided_at', e.decided_at) as j from every e)
  select jsonb_build_object(
    'open', (select f.enabled from public.feature_flags f where f.key = 'kids'),
    'waiting', (select coalesce(jsonb_agg(i.j order by (i.now_is = 'reported') desc, (i.reported_at > coalesce(i.looked_at, '-infinity')) desc nulls last, i.offered_at), '[]') from item i
      where i.now_is in ('waiting', 'reported', 'changed') or (i.now_is = 'on' and (i.second_look or i.reported_at > coalesce(i.looked_at, '-infinity')))),
    'on', (select coalesce(jsonb_agg(i.j order by i.decided_at desc), '[]') from item i where i.plays),
    'passed', (select coalesce(jsonb_agg(i.j order by i.decided_at desc), '[]') from item i where i.now_is = 'passed'),
    'asking', (select count(*) from item i where i.now_is = 'asking')));
end $$;

create or replace function public.admin_kids_ok(p_song uuid, p_title text, p_track uuid, p_words text, p_age int, p_topics text[], p_sets text[], p_art text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_row public.kids_songs%rowtype; v_song public.songs%rowtype; v_track uuid; v_floor int; v_first boolean;
begin
  perform public.admin_need('roles');
  select * into v_row from public.kids_songs where song_id = p_song for update;
  if not found or v_row.status in ('asking', 'passed') then raise exception 'That song isn''t waiting any more'; end if;
  select * into v_song from public.songs where id = p_song;
  v_track := (public.kids_track(p_song)).id;
  if v_track is null then raise exception 'Its audio file can''t play on ONUS right now, so it can''t go in Kids'; end if;
  if v_song.title is distinct from p_title or v_track is distinct from p_track or v_row.words is distinct from p_words then raise exception 'This song changed while you were looking. Look once more'; end if;
  v_floor := greatest(v_row.said_age, public.kids_floor(p_topics));
  if p_age is null or p_age not between v_floor and 2 then raise exception 'That age is too young for what is in it'; end if;
  if coalesce(cardinality(p_sets), 0) = 0 then raise exception 'Pick at least one kind: dance, sing, quiet or bedtime'; end if;
  if p_art = 'cover' and coalesce(v_song.cover_url, '') !~ '^https://onus\.social/api/picture/[0-9a-f]{32}\.jpg' then raise exception 'Only a cover that was uploaded to ONUS can show in Kids'; end if;
  v_first := v_row.decided_at is null or v_row.status <> 'on';
  update public.kids_songs set status = 'on', age = p_age, topics = p_topics, sets = p_sets, art = p_art, ok_title = v_song.title, ok_track = v_track,
    ok_cover = case when p_art = 'cover' then v_song.cover_url end, why = null, second_look = false, decided_at = now(), decided_by = auth.uid(),
    looked_at = case when reported_at is not null then now() end
  where song_id = p_song;
  perform public.kids_door();
  if v_first then perform public.kids_tell(v_song.owner_id, auth.uid(), 'kids_on', p_song); end if;
  perform public.admin_log('kids.ok', 'song', p_song::text, jsonb_build_object('title', v_song.title, 'age', p_age, 'topics', p_topics));
end $$;

create or replace function public.admin_kids_pass(p_song uuid, p_why text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_title text; v_owner uuid;
begin
  perform public.admin_need('roles');
  update public.kids_songs k set status = 'passed', why = nullif(btrim(left(p_why, 200)), ''), second_look = false, decided_at = now(), decided_by = auth.uid(), looked_at = now()
    from public.songs s where k.song_id = p_song and s.id = p_song returning s.title, s.owner_id into v_title, v_owner;
  if not found then raise exception 'That song isn''t here any more'; end if;
  perform public.kids_door();
  perform public.kids_tell(v_owner, auth.uid(), 'kids_no', p_song);
  perform public.admin_log('kids.pass', 'song', p_song::text, jsonb_build_object('title', v_title, 'why', p_why));
end $$;

/** Back to the waiting list: off the kids' side, to be looked at again. Also how "undo" works. */
create or replace function public.admin_kids_off(p_song uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_need('roles');
  update public.kids_songs set status = 'waiting' where song_id = p_song and status in ('on', 'passed') and (from_owner is null or from_ok_at is not null or from_owner = (select owner_id from public.songs where id = p_song));
  if not found then raise exception 'That song can''t go back in line'; end if;
  perform public.kids_door();
  perform public.admin_log('kids.off', 'song', p_song::text, '{}'::jsonb);
end $$;

revoke all on function public.kids_floor(text[]), public.kids_track(uuid), public.kids_on(), public.kids_list(), public.kids_door(), public.kids_tell(uuid, uuid, text, uuid),
  public.kids_report(uuid, text), public.my_kids_songs(), public.kids_offer(uuid, int, text[], text, boolean, boolean, uuid), public.kids_take_off(uuid), public.kids_second_look(uuid),
  public.kids_answer(uuid, boolean), public.admin_kids(), public.admin_kids_ok(uuid, text, uuid, text, int, text[], text[], text), public.admin_kids_pass(uuid, text), public.admin_kids_off(uuid)
  from public, anon, authenticated;
grant execute on function public.kids_list(), public.kids_report(uuid, text) to anon, authenticated;
grant execute on function public.my_kids_songs(), public.kids_offer(uuid, int, text[], text, boolean, boolean, uuid), public.kids_take_off(uuid), public.kids_second_look(uuid),
  public.kids_answer(uuid, boolean), public.admin_kids(), public.admin_kids_ok(uuid, text, uuid, text, int, text[], text[], text), public.admin_kids_pass(uuid, text), public.admin_kids_off(uuid) to authenticated;
