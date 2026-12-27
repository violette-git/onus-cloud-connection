-- The one box: many Suno downloads dropped at once, matched by what is written inside the files.
--
-- A Suno download carries the title, its link on suno.com, the maker's Suno name and a small cover. The Pages worker
-- reads that from the uploaded file itself (src/radio/tags.ts) and passes the name and the song id on in its signed
-- upload ticket, so a browser cannot make them up. A name in a file can still be edited before it is sent, so it is a
-- warning sign, not proof: a file that looks like someone else's waits for a person to look at it.
--
--   public.suno_names                 the Suno names each artist said are theirs. Only read through the functions below
--   my_suno_names()                   the caller's own names (the Suno handle on their profile counts as one)
--   confirm_suno_name(name)           'ok' saved or already theirs, 'taken' another account has it, 'other' they have a different one
--   radio_tracks.held_reason          why a file waits: other_name, name_taken or same_song. Null for every other file
--   public.song_file_checks           what the owners look at: held files, and files whose link is not the song's link
--   song_file_add_checked(...)        song_file_add with the file's own name and song id in the ticket
--   admin_song_checks()               the waiting list and the last decisions (ONUS admins only)
--   admin_song_check_decide(...)      clear it, or keep the file off
--   public.song_covers                uploaded cover files, like profile_pictures
--   song_cover_upload / song_cover_clear / admin_cover_remove / song_covers_purged
--
-- A held file has status 'hidden', which every player on ONUS already leaves out (they all ask for 'active'), and
-- radio_track_cleared() refuses it as well. Nothing here changes a song or a file that is on ONUS today.
-- Safe to run twice. Undo: supabase/tests/one_box_undo.sql

-- ================================================================ Suno names
-- For showing and storing: one line, no hidden characters, at most 80 characters. Null when nothing is left.
create or replace function public.suno_name_clean(p_name text) returns text
language sql immutable set search_path = '' as $$
  select nullif(btrim(left(btrim(regexp_replace(regexp_replace(normalize(coalesce(p_name, ''), nfc), '\s+', ' ', 'g'),
    '[[:cntrl:]\u200b-\u200f\u2028-\u202e\u2060\ufeff]', '', 'g')), 80)), '')
$$;
-- For comparing: capitals, spaces and a leading @ make no difference.
create or replace function public.suno_name_key(p_name text) returns text
language sql immutable set search_path = '' as $$
  select nullif(ltrim(lower(regexp_replace(normalize(coalesce(public.suno_name_clean(p_name), ''), nfkc), '\s+', '', 'g')), '@'), '')
$$;
-- "Is this one of my own names" also overlooks dots, dashes and underscores: a Suno handle has them where the name has none.
create or replace function public.suno_name_loose(p_key text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(nullif(regexp_replace(p_key, '[._-]+', '', 'g'), ''), p_key)
$$;
revoke all on function public.suno_name_clean(text), public.suno_name_key(text), public.suno_name_loose(text) from public, anon, authenticated;

-- Two accounts can have the same name only when an ONUS admin says so, so that rule is in the functions, not in an index.
create table if not exists public.suno_names (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name_key text not null check (char_length(name_key) between 1 and 200),
  name text not null check (char_length(name) between 1 and 80),
  said_by text not null default 'artist' check (said_by in ('artist', 'admin')),
  created_at timestamptz not null default now(),
  primary key (owner_id, name_key)
);
create index if not exists suno_names_key_idx on public.suno_names (name_key);
alter table public.suno_names enable row level security;
revoke all on public.suno_names from public, anon, authenticated;
comment on table public.suno_names is 'Suno names an artist confirmed as theirs. Private: read only through my_suno_names, confirm_suno_name and the owners'' check list.';

create or replace function public.my_suno_names() returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(q.name order by q.at, q.name), '{}') from (
    select n.name, n.created_at as at from public.suno_names n where n.owner_id = auth.uid()
    union all
    select p.suno_handle, 'infinity' from public.profiles p where p.id = auth.uid() and public.suno_name_key(p.suno_handle) is not null
      and not exists (select 1 from public.suno_names n where n.owner_id = p.id and n.name_key = public.suno_name_key(p.suno_handle))) q
$$;
revoke all on function public.my_suno_names() from public, anon;
grant execute on function public.my_suno_names() to authenticated;

create or replace function public.confirm_suno_name(p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_name text := public.suno_name_clean(p_name); v_key text := public.suno_name_key(p_name); v_has boolean; v_mine boolean;
begin
  if v_uid is null then raise exception 'Sign in first'; end if;
  if v_key is null then raise exception 'That does not look like a Suno name'; end if;
  if not exists (select 1 from public.profiles p where p.id = v_uid) then raise exception 'Your profile is still being set up. Try again in a moment'; end if;
  perform pg_advisory_xact_lock(hashtextextended('onus:suno-names', 0)); -- two people cannot take one name at the same moment
  if exists (select 1 from public.suno_names n where n.owner_id = v_uid and public.suno_name_loose(n.name_key) = public.suno_name_loose(v_key)) then return 'ok'; end if;
  if exists (select 1 from public.suno_names n where n.name_key = v_key and n.owner_id <> v_uid)
     or exists (select 1 from public.profiles p where p.suno_handle is not null and p.id <> v_uid and public.suno_name_key(p.suno_handle) = v_key) then return 'taken'; end if;
  select exists (select 1 from public.suno_names n where n.owner_id = v_uid) or public.suno_name_key(p.suno_handle) is not null,
         public.suno_name_loose(public.suno_name_key(p.suno_handle)) = public.suno_name_loose(v_key)
    into v_has, v_mine from public.profiles p where p.id = v_uid;
  if v_has and v_mine is not true then return 'other'; end if;
  insert into public.suno_names (owner_id, name_key, name) values (v_uid, v_key, v_name) on conflict do nothing;
  return 'ok';
end $$;
revoke all on function public.confirm_suno_name(text) from public, anon;
grant execute on function public.confirm_suno_name(text) to authenticated;

-- ================================================================ files that wait for a look
alter table public.radio_tracks add column if not exists held_reason text;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.radio_tracks'::regclass and conname = 'radio_tracks_held_reason_check') then
    alter table public.radio_tracks add constraint radio_tracks_held_reason_check check (held_reason is null or held_reason in ('other_name', 'name_taken', 'same_song'));
  end if;
end $$;
comment on column public.radio_tracks.held_reason is 'Why this file waits for an ONUS admin (it plays nowhere until then). Null: it does not wait.';
create index if not exists songs_suno_song_id_idx on public.songs (suno_song_id) where suno_song_id is not null;

create or replace function public.radio_track_cleared(p_track public.radio_tracks) returns boolean
language sql stable set search_path = '' as $$
  select p_track.held_reason is null
     and (p_track.paid_download_confirmed_at is not null
          or (p_track.radio_grace_until is not null and p_track.radio_grace_until > now()))
     and (p_track.stream_license_at is not null
          or (p_track.stream_license_grace_until is not null and p_track.stream_license_grace_until > now()));
$$;

-- A waiting file cannot be switched on by any other road (the report queue's "unhide", for one).
create or replace function public.radio_tracks_hold_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'active' and new.held_reason is not null then
    raise exception 'This file waits on the Song checks page. Clear it there first';
  end if;
  return new;
end $$;
revoke all on function public.radio_tracks_hold_guard() from public, anon, authenticated;
create or replace trigger radio_tracks_hold_guard before insert or update of status, held_reason on public.radio_tracks
  for each row execute function public.radio_tracks_hold_guard();

create table if not exists public.song_file_checks (
  id uuid primary key default gen_random_uuid(),
  song_id uuid not null references public.songs(id) on delete cascade,
  track_id uuid references public.radio_tracks(id) on delete cascade,
  reason text not null check (reason in ('other_name', 'name_taken', 'same_song', 'other_link')),
  file_name text,
  file_suno_id text,
  same_suno_id text, -- the Suno song id both have
  other_song_id uuid references public.songs(id) on delete set null,
  other_user_id uuid references public.profiles(id) on delete set null,
  status text not null default 'waiting' check (status in ('waiting', 'cleared', 'kept_off')),
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists song_file_checks_song_idx on public.song_file_checks (song_id);
create index if not exists song_file_checks_track_idx on public.song_file_checks (track_id);
create index if not exists song_file_checks_status_idx on public.song_file_checks (status, created_at);
create index if not exists song_file_checks_other_song_idx on public.song_file_checks (other_song_id);
create index if not exists song_file_checks_other_user_idx on public.song_file_checks (other_user_id);
create index if not exists song_file_checks_decided_by_idx on public.song_file_checks (decided_by);
alter table public.song_file_checks enable row level security;
revoke all on public.song_file_checks from public, anon, authenticated;
comment on table public.song_file_checks is 'Song files an ONUS admin should look at, and what was decided. No client role can read it.';

-- What speaks against a file, if anything. Never for an ONUS admin, and never again for what an admin cleared on this song.
create or replace function public.song_file_doubt(p_user uuid, p_song uuid, p_name text, p_suno_id text, out reason text, out other_song uuid, out other_user uuid, out same_id text)
language plpgsql stable security definer set search_path = '' as $$
declare v_s public.songs%rowtype; v_key text := public.suno_name_key(p_name); v_handle text;
begin
  if exists (select 1 from public.radio_admins a where a.user_id = p_user) then return; end if;
  select * into v_s from public.songs s where s.id = p_song;
  -- The same Suno song, added by someone else before this one. By the song's own link, or by the link inside the file.
  select s.id, s.owner_id, s.suno_song_id into other_song, other_user, same_id from public.songs s
  where (s.suno_song_id = v_s.suno_song_id or s.suno_song_id = p_suno_id) and s.owner_id <> p_user and s.hidden_at is null and s.created_at < v_s.created_at
    and not exists (select 1 from public.song_file_checks c where c.song_id = p_song and c.status = 'cleared' and c.reason = 'same_song' and c.same_suno_id = s.suno_song_id)
  order by s.created_at limit 1;
  if other_song is not null then reason := 'same_song'; return; end if;
  if v_key is null or exists (select 1 from public.song_file_checks c where c.song_id = p_song and c.status = 'cleared' and public.suno_name_key(c.file_name) = v_key) then return; end if;
  if exists (select 1 from public.suno_names n where n.owner_id = p_user and public.suno_name_loose(n.name_key) = public.suno_name_loose(v_key)) then return; end if;
  -- A handle is only typed in on a profile, so it never outweighs a name someone else confirmed.
  select n.owner_id into other_user from public.suno_names n where n.name_key = v_key and n.owner_id <> p_user order by n.created_at limit 1;
  if other_user is not null then reason := 'name_taken'; return; end if;
  select public.suno_name_key(p.suno_handle) into v_handle from public.profiles p where p.id = p_user;
  if public.suno_name_loose(v_handle) = public.suno_name_loose(v_key) then return; end if;
  select p.id into other_user from public.profiles p where p.suno_handle is not null and p.id <> p_user and public.suno_name_key(p.suno_handle) = v_key order by p.created_at limit 1;
  if other_user is not null then reason := 'name_taken'; return; end if;
  if v_handle is not null or exists (select 1 from public.suno_names n where n.owner_id = p_user) then reason := 'other_name'; end if;
end $$;
revoke all on function public.song_file_doubt(uuid, uuid, text, text) from public, anon, authenticated;

-- song_file_add (20261221061000), plus what the worker read inside the file. The name comes last in the ticket, so
-- nothing in it can pass for another part.
create or replace function public.song_file_add_checked(p_song uuid, p_key text, p_content_type text, p_bytes integer, p_duration_ms integer, p_car_key text, p_car_bytes integer,
  p_explicit boolean, p_on_radio boolean, p_rights boolean, p_suno_id text, p_suno_name text, p_expires bigint, p_ticket text) returns public.radio_tracks
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_secret text; v_expect text; v_used int; v_row public.radio_tracks%rowtype; v_doubt record; v_suno text;
begin
  if v_uid is null then raise exception 'Sign in to add a song file'; end if;
  if p_rights is not true then raise exception 'Confirm the song is yours to share before adding the file'; end if;
  if p_explicit is null or p_on_radio is null then raise exception 'Say whether the song has explicit lyrics and whether it plays on the radio'; end if;
  select s.suno_song_id into v_suno from public.songs s where s.id = p_song and s.owner_id = v_uid;
  if not found then raise exception 'You can only add files to your own ONUS songs'; end if;
  select value into v_secret from radio_private.settings where key = 'upload_secret';
  if v_secret is null or char_length(v_secret) < 32 then raise exception 'Song files are not switched on yet'; end if;
  if p_expires is null or p_expires < extract(epoch from now()) or p_expires > extract(epoch from now()) + 900 then
    raise exception 'The upload took too long. Try again';
  end if;
  v_expect := encode(extensions.hmac(
    format('v3|%s|%s|%s|%s|%s|%s|%s|%s|%s|%s|%s|%s|%s', v_uid, p_song, p_key, p_content_type, p_bytes, p_duration_ms,
      coalesce(p_car_key, ''), coalesce(p_car_bytes::text, ''),
      case when p_explicit then '1' else '0' end, case when p_on_radio then '1' else '0' end, p_expires,
      coalesce(p_suno_id, ''), coalesce(p_suno_name, '')),
    v_secret, 'sha256'), 'hex');
  if p_ticket is null or p_ticket <> v_expect then raise exception 'This upload could not be checked. Try again'; end if;

  perform pg_advisory_xact_lock(hashtextextended('radio_tracks:' || v_uid::text, 0));
  if not public.radio_is_admin() then
    select count(*) into v_used from public.radio_tracks where uploader_id = v_uid and created_at > now() - interval '24 hours';
    if v_used >= 20 then raise exception 'You can add 20 song files a day. Try again tomorrow'; end if;
  end if;
  if exists (select 1 from public.radio_tracks where song_id = p_song and status = 'hidden' and held_reason is not null) then
    raise exception 'This song already has a file, and it is waiting for a quick check. Remove it first to add another one';
  end if;
  if exists (select 1 from public.radio_tracks where song_id = p_song and status = 'hidden') then
    raise exception 'This song''s file is waiting for review after reports';
  end if;
  if exists (select 1 from public.radio_tracks where song_id = p_song and status = 'active') then
    raise exception 'This song already has a file. Remove it first to add a new one';
  end if;

  select * into v_doubt from public.song_file_doubt(v_uid, p_song, p_suno_name, p_suno_id);
  insert into public.radio_tracks (song_id, uploader_id, r2_key, content_type, byte_size, duration_ms,
    rights_confirmed_at, is_first_upload, on_radio, explicit, car_r2_key, car_byte_size, status, held_reason)
  values (p_song, v_uid, p_key, p_content_type, p_bytes, p_duration_ms, now(),
    p_on_radio and not exists (select 1 from public.radio_tracks where uploader_id = v_uid and on_radio),
    p_on_radio, p_explicit, p_car_key, p_car_bytes,
    case when v_doubt.reason is null then 'active' else 'hidden' end::public.radio_track_status, v_doubt.reason)
  returning * into v_row;
  if v_doubt.reason is not null then
    insert into public.song_file_checks (song_id, track_id, reason, file_name, file_suno_id, same_suno_id, other_song_id, other_user_id)
    values (p_song, v_row.id, v_doubt.reason, public.suno_name_clean(p_suno_name), p_suno_id, v_doubt.same_id, v_doubt.other_song, v_doubt.other_user);
  elsif p_suno_id is not null and v_suno is not null and p_suno_id <> v_suno and not public.radio_is_admin() then
    insert into public.song_file_checks (song_id, track_id, reason, file_name, file_suno_id)
    values (p_song, v_row.id, 'other_link', public.suno_name_clean(p_suno_name), p_suno_id);
  end if;
  return v_row;
end $$;
revoke all on function public.song_file_add_checked(uuid, text, text, integer, integer, text, integer, boolean, boolean, boolean, text, text, bigint, text) from public, anon;
grant execute on function public.song_file_add_checked(uuid, text, text, integer, integer, text, integer, boolean, boolean, boolean, text, text, bigint, text) to authenticated;

-- ================================================================ the owners' check list
-- Everything that waits: files (as long as the file is there), and songs whose Suno link someone else added first.
create or replace function public.song_checks_open() returns table (id uuid, kind text, reason text, song_id uuid, track_id uuid, file_name text, file_suno_id text, other_song_id uuid, other_user_id uuid, at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, case when c.reason = 'other_link' then 'note' else 'file' end, c.reason, c.song_id, c.track_id, c.file_name, c.file_suno_id, c.other_song_id, c.other_user_id, c.created_at
  from public.song_file_checks c join public.radio_tracks t on t.id = c.track_id and t.status <> 'removed' and (c.reason = 'other_link' or t.held_reason is not null)
  where c.status = 'waiting'
  union all
  select s.id, 'link', 'same_song', s.id, null, null, null, f.id, f.owner_id, s.created_at
  from public.songs s
  join lateral (select o.id, o.owner_id from public.songs o where o.suno_song_id = s.suno_song_id and o.owner_id <> s.owner_id and o.hidden_at is null and o.created_at < s.created_at
    order by o.created_at limit 1) f on true
  where s.suno_song_id is not null and s.hidden_at is null
    and not exists (select 1 from public.radio_admins a where a.user_id = s.owner_id)
    and not exists (select 1 from public.song_file_checks c where c.song_id = s.id and c.reason = 'same_song' and c.same_suno_id = s.suno_song_id
      and (c.status = 'cleared' or (c.status = 'waiting' and exists (select 1 from public.radio_tracks t where t.id = c.track_id and t.status = 'hidden'))
        or (c.status = 'kept_off' and not exists (select 1 from public.radio_tracks t where t.song_id = s.id and t.status <> 'removed'))))
$$;
revoke all on function public.song_checks_open() from public, anon, authenticated;

create or replace function public.admin_song_checks() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.radio_is_admin() then raise exception 'Only ONUS admins can see this' using errcode = '42501'; end if;
  return json_build_object(
    'waiting', coalesce((select json_agg(json_build_object(
        'id', w.id, 'kind', w.kind, 'reason', w.reason, 'at', w.at, 'song_id', s.id, 'title', s.title, 'suno_url', s.suno_url, 'suno_song_id', s.suno_song_id,
        'handle', p.handle::text, 'display_name', p.display_name, 'names', (select coalesce(json_agg(x.name), '[]'::json) from (
            select n.name from public.suno_names n where n.owner_id = s.owner_id union select p.suno_handle where p.suno_handle is not null) x),
        'file_name', w.file_name, 'file_suno_id', w.file_suno_id,
        'has_file', exists (select 1 from public.radio_tracks t where t.song_id = s.id and t.status <> 'removed'),
        'other_song', case when o.id is not null then json_build_object('id', o.id, 'title', o.title, 'at', o.created_at) end,
        'other_handle', op.handle::text) order by w.at desc)
      from public.song_checks_open() w join public.songs s on s.id = w.song_id join public.profiles p on p.id = s.owner_id
      left join public.songs o on o.id = w.other_song_id left join public.profiles op on op.id = w.other_user_id), '[]'::json),
    'decided', coalesce((select json_agg(json_build_object('id', d.id, 'reason', d.reason, 'status', d.status, 'at', d.decided_at, 'song_id', d.song_id, 'title', d.title,
        'handle', d.handle, 'by', d.who) order by d.decided_at desc) from (
      select c.id, c.reason, c.status, c.decided_at, c.song_id, s.title, p.handle::text as handle, b.handle::text as who
      from public.song_file_checks c join public.songs s on s.id = c.song_id join public.profiles p on p.id = s.owner_id left join public.profiles b on b.id = c.decided_by
      where c.status <> 'waiting' order by c.decided_at desc limit 20) d), '[]'::json));
end $$;
revoke all on function public.admin_song_checks() from public, anon;
grant execute on function public.admin_song_checks() to authenticated;

-- p_action 'clear': it may play. With p_name_theirs the name in the file is saved for this artist too, and their other
-- files that wait over that same name are cleared along with it. 'keep_off': the file is taken off and the artist is told.
create or replace function public.admin_song_check_decide(p_id uuid, p_action text, p_name_theirs boolean default false, p_note text default null) returns json
language plpgsql security definer set search_path = '' as $$
declare v_w record; v_s public.songs%rowtype; v_status text; v_held boolean := false; v_note text := nullif(btrim(left(coalesce(p_note, ''), 500)), ''); v_n int := 0; v_ids uuid[];
begin
  if not public.radio_is_admin() then raise exception 'Only ONUS admins can do this' using errcode = '42501'; end if;
  if p_action is null or p_action not in ('clear', 'keep_off') then raise exception 'Pick clear or keep off'; end if;
  perform pg_advisory_xact_lock(hashtextextended('onus:song-checks', 0));
  select * into v_w from public.song_checks_open() w where w.id = p_id;
  if not found then raise exception 'This one is not waiting any more. Reload the page'; end if;
  select * into v_s from public.songs s where s.id = v_w.song_id;
  if p_name_theirs and (p_action <> 'clear' or public.suno_name_key(v_w.file_name) is null) then raise exception 'There is no name in this file to save'; end if;
  v_status := case when p_action = 'clear' then 'cleared' else 'kept_off' end;

  if p_action = 'clear' then
    if v_w.track_id is not null then
      update public.radio_tracks set held_reason = null, status = 'active' where id = v_w.track_id and status = 'hidden' and held_reason is not null;
      v_held := found;
    end if;
  else
    -- held_reason stays on the row: it says why the file is gone.
    with off as (update public.radio_tracks t set status = 'removed' where t.status <> 'removed' and (t.id = v_w.track_id or (v_w.track_id is null and t.song_id = v_s.id)) returning t.id)
    select count(*) into v_n from off;
    if v_n = 0 then raise exception 'This song has no audio file on ONUS, so there is nothing to keep off. To hide the song, use the Songs page'; end if;
  end if;
  if v_w.kind = 'link' then
    insert into public.song_file_checks (song_id, reason, same_suno_id, other_song_id, other_user_id, status, decided_by, decided_at)
    values (v_s.id, 'same_song', v_s.suno_song_id, v_w.other_song_id, v_w.other_user_id, v_status, auth.uid(), now());
  else
    update public.song_file_checks set status = v_status, decided_by = auth.uid(), decided_at = now() where id = v_w.id;
  end if;

  v_n := 0;
  if p_name_theirs then
    insert into public.suno_names (owner_id, name_key, name, said_by) values (v_s.owner_id, public.suno_name_key(v_w.file_name), v_w.file_name, 'admin') on conflict do nothing;
    select array_agg(w.track_id) into v_ids from public.song_checks_open() w join public.songs s on s.id = w.song_id
      where s.owner_id = v_s.owner_id and w.reason in ('other_name', 'name_taken') and public.suno_name_key(w.file_name) = public.suno_name_key(v_w.file_name);
    update public.radio_tracks set held_reason = null, status = 'active' where id = any (v_ids) and status = 'hidden' and held_reason is not null;
    get diagnostics v_n = row_count;
    update public.song_file_checks set status = 'cleared', decided_by = auth.uid(), decided_at = now() where status = 'waiting' and track_id = any (v_ids);
  end if;
  -- One note for each decision. A file that never stopped playing needs none when it is cleared.
  if p_action = 'keep_off' or v_held then
    perform public.notify(v_s.owner_id, null, case when p_action = 'clear' then 'file_cleared' else 'file_kept_off' end, v_s.id);
  end if;
  perform public.admin_log('song_check.' || p_action, 'song', v_s.id::text, jsonb_strip_nulls(jsonb_build_object('note', v_note, 'reason', v_w.reason,
    'name_saved', case when p_name_theirs then v_w.file_name end, 'also_cleared', nullif(v_n, 0))));
  return json_build_object('status', v_status, 'also_cleared', v_n);
end $$;
revoke all on function public.admin_song_check_decide(uuid, text, boolean, text) from public, anon;
grant execute on function public.admin_song_check_decide(uuid, text, boolean, text) to authenticated;

do $$
declare v_def text; v_vals text[]; v_more text[] := array['file_cleared', 'file_kept_off'];
begin
  select pg_get_constraintdef(c.oid) into v_def from pg_constraint c where c.conrelid = 'public.notifications'::regclass and c.conname = 'notifications_kind_check';
  if v_def is null then raise exception 'notifications_kind_check is missing'; end if;
  select array_agg(distinct w) into v_vals from (
    select unnest(string_to_array((regexp_match(v_def, '''\{([a-z_,]+)\}'''))[1], ',')) w
    union all select m[1] from regexp_matches(v_def, '''([a-z_]+)''::text', 'g') m) q where w is not null;
  if coalesce(cardinality(v_vals), 0) < 3 then raise exception 'cannot read notifications_kind_check'; end if;
  if not v_more <@ v_vals then
    alter table public.notifications drop constraint notifications_kind_check;
    execute format('alter table public.notifications add constraint notifications_kind_check check (kind = any (%L::text[]))', (select array_agg(distinct w order by w) from unnest(v_vals || v_more) w));
  end if;
end $$;

-- ================================================================ covers from the file
create table if not exists public.song_covers (
  r2_key text primary key check (r2_key ~ '^pics/[0-9a-f]{32}\.jpg$'),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  song_id uuid references public.songs(id) on delete set null,
  byte_size integer not null check (byte_size between 1 and 1048576),
  in_use boolean not null default true,
  before_url text,
  created_at timestamptz not null default now(),
  purged_at timestamptz
);
create unique index if not exists song_covers_one_in_use on public.song_covers (song_id) where in_use;
create index if not exists song_covers_song_idx on public.song_covers (song_id);
create index if not exists song_covers_owner_idx on public.song_covers (owner_id, created_at desc);
alter table public.song_covers enable row level security;
revoke all on public.song_covers from public, anon, authenticated;
comment on table public.song_covers is
  'Files of uploaded song covers (R2 key pics/...). in_use false and purged_at null means the file still has to leave storage. before_url is the Suno cover it replaced. No client role can read it.';

alter table public.songs drop constraint if exists songs_cover_url_suno_image;
alter table public.songs add constraint songs_cover_url_suno_image check (
  cover_url is null or (char_length(cover_url) <= 400 and cover_url !~ '\.\.' and (
    cover_url ~ '^https://cdn[0-9]?\.suno\.ai/[A-Za-z0-9._~/-]{1,200}(\?[A-Za-z0-9._~=&%-]{0,180})?$'
    or cover_url ~ '^https://onus\.social/api/picture/[0-9a-f]{32}\.jpg$')));
comment on column public.songs.cover_url is 'Cover image: on Suno''s image host, or a picture uploaded to ONUS (song_cover_upload). Null: use the generated plate.';

-- People may write their own songs row, so an ONUS picture address is taken only from song_cover_upload.
create or replace function public.songs_cover_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and new.cover_url like 'https://onus.social/%' then
    if tg_op = 'INSERT' then raise exception 'Add the cover as a picture, not as a link'; end if;
    if new.cover_url is distinct from old.cover_url then raise exception 'Add the cover as a picture, not as a link'; end if;
  end if;
  return new;
end $$;
revoke all on function public.songs_cover_guard() from public, anon, authenticated;
create or replace trigger songs_cover_guard before insert or update of cover_url on public.songs for each row execute function public.songs_cover_guard();

-- However a cover goes (another one, a new Suno link, the song deleted), its file is marked to leave storage.
create or replace function public.songs_cover_file() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    -- When the whole account goes, its covers go with it: delete_my_account has listed the files already.
    update public.song_covers c set in_use = false where c.song_id = old.id and c.in_use and exists (select 1 from public.profiles p where p.id = c.owner_id);
    return old;
  end if;
  update public.song_covers c set in_use = false where c.song_id = new.id and c.in_use and public.profile_picture_url(c.r2_key) is distinct from new.cover_url;
  return null;
end $$;
revoke all on function public.songs_cover_file() from public, anon, authenticated;
create or replace trigger songs_cover_file after update on public.songs for each row
  when (old.cover_url is distinct from new.cover_url and old.cover_url like 'https://onus.social/%') execute function public.songs_cover_file();
create or replace trigger songs_cover_file_gone before delete on public.songs for each row
  when (old.cover_url like 'https://onus.social/%') execute function public.songs_cover_file();

create or replace function public.song_covers_old(p_user uuid) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(c.r2_key), '[]'::json) from (select r2_key from public.song_covers where owner_id = p_user and not in_use and purged_at is null order by created_at limit 40) c
$$;
revoke all on function public.song_covers_old(uuid) from public, anon, authenticated;

-- {url, kept, old}. kept true: the song has a cover already and p_replace was not asked for, so nothing changed.
create or replace function public.song_cover_upload(p_song uuid, p_key text, p_bytes integer, p_replace boolean, p_expires bigint, p_ticket text) returns json
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_secret text; v_s public.songs%rowtype; v_url text; v_before text;
begin
  if v_uid is null then raise exception 'Sign in to change your picture'; end if;
  select value into v_secret from radio_private.settings where key = 'upload_secret';
  if v_secret is null or char_length(v_secret) < 32 then raise exception 'Picture uploads are not switched on yet'; end if;
  if p_expires is null or p_expires < extract(epoch from now()) or p_expires > extract(epoch from now()) + 900 then
    raise exception 'The upload took too long. Try again';
  end if;
  if p_ticket is null or p_ticket <> encode(extensions.hmac(
      format('cover1|%s|%s|%s|%s|%s|%s', v_uid, p_song, p_key, p_bytes, case when p_replace then '1' else '0' end, p_expires), v_secret, 'sha256'), 'hex') then
    raise exception 'This upload could not be checked. Try again';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('song_covers:' || v_uid::text, 0));
  select * into v_s from public.songs s where s.id = p_song for update;
  if v_s.id is null or v_s.owner_id <> v_uid then raise exception 'You can only add a cover to your own songs'; end if;
  if v_s.cover_url is not null and p_replace is not true then
    return json_build_object('url', v_s.cover_url, 'kept', true, 'old', public.song_covers_old(v_uid));
  end if;
  if not public.radio_is_admin() and (select count(*) from public.song_covers c where c.owner_id = v_uid and c.created_at > now() - interval '1 day') >= 100 then
    raise exception 'You can add 100 covers a day. Try again tomorrow';
  end if;
  delete from public.song_covers c where c.owner_id = v_uid and c.purged_at < now() - interval '2 days' and c.created_at < now() - interval '2 days';
  v_before := case when v_s.cover_url like 'https://onus.social/%' then (select c.before_url from public.song_covers c where c.song_id = p_song and c.in_use) else v_s.cover_url end;
  v_url := public.profile_picture_url(p_key);
  update public.songs set cover_url = v_url, cover_checked_at = now(), cover_from_suno = false where id = p_song;
  insert into public.song_covers (r2_key, owner_id, song_id, byte_size, before_url) values (p_key, v_uid, p_song, p_bytes, v_before);
  return json_build_object('url', v_url, 'kept', false, 'old', public.song_covers_old(v_uid));
end $$;
revoke all on function public.song_cover_upload(uuid, text, integer, boolean, bigint, text) from public, anon;
grant execute on function public.song_cover_upload(uuid, text, integer, boolean, bigint, text) to authenticated;

create or replace function public.song_cover_clear(p_song uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Sign in to change your picture'; end if;
  update public.songs set cover_url = null, cover_from_suno = false where id = p_song and owner_id = v_uid;
  if not found then raise exception 'You can only change the cover of your own songs'; end if;
  return json_build_object('old', public.song_covers_old(v_uid));
end $$;
revoke all on function public.song_cover_clear(uuid) from public, anon;
grant execute on function public.song_cover_clear(uuid) to authenticated;

create or replace function public.admin_cover_remove(p_song uuid, p_note text default null) returns json
language plpgsql security definer set search_path = '' as $$
declare v_s public.songs%rowtype;
begin
  perform public.admin_need('moderate');
  select * into v_s from public.songs s where s.id = p_song for update;
  if v_s.id is null then raise exception 'That song was not found'; end if;
  if v_s.cover_url is null then raise exception 'That cover is already gone'; end if;
  update public.songs set cover_url = null, cover_from_suno = false where id = p_song;
  perform public.admin_log('cover.remove', 'song', p_song::text, jsonb_build_object('note', nullif(btrim(left(coalesce(p_note, ''), 500)), ''), 'was_link', v_s.cover_url not like 'https://onus.social/%'));
  return json_build_object('old', public.song_covers_old(v_s.owner_id));
end $$;
revoke all on function public.admin_cover_remove(uuid, text) from public, anon;
grant execute on function public.admin_cover_remove(uuid, text) to authenticated;

-- Only ever marks files that are out of use, so a wrong call can do no harm to a cover that shows.
create or replace function public.song_covers_purged(p_keys text[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  if auth.uid() is null then return 0; end if;
  update public.song_covers set purged_at = now()
  where r2_key = any (coalesce(p_keys, '{}')) and not in_use and purged_at is null and (owner_id = auth.uid() or public.admin_can('moderate'));
  get diagnostics v_n = row_count;
  return v_n;
end $$;
revoke all on function public.song_covers_purged(text[]) from public, anon;
grant execute on function public.song_covers_purged(text[]) to authenticated;

-- Deleting an account takes its covers along. The names, the checks and the rest go with the profile and its songs.
do $$
declare v text; a text := 'select pp.r2_key from public.profile_pictures pp where pp.owner_id = v_uid and pp.purged_at is null';
begin
  select pg_get_functiondef('public.delete_my_account(text)'::regprocedure) into v;
  if position('song_covers' in v) = 0 then
    if (length(v) - length(replace(v, a, ''))) <> length(a) then raise exception 'delete_my_account() changed shape; update this migration'; end if;
    execute replace(v, a, a || '
    union all
    select sc.r2_key from public.song_covers sc where sc.owner_id = v_uid and sc.purged_at is null');
  end if;
end $$;
