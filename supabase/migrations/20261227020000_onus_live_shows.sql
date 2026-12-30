-- Live shows for the online Tape Deck: who may go live, when, and who holds the main channel.
-- Additive. No table here is readable directly: everything goes through the functions below.
-- The sound itself never passes through the database. The live server asks live_pass() with the person's own
-- sign-in before it hands out a one-time key, so these rules hold whatever a page says.

create table if not exists public.live_shows (
  id text primary key check (id ~ '^[a-z0-9]{12}$'),
  guest_id uuid not null references auth.users(id) on delete cascade,
  guest_name text not null check (length(btrim(guest_name)) between 1 and 60),
  title text not null check (length(btrim(title)) between 1 and 80),
  kind text not null default 'talk' check (kind in ('talk', 'dj', 'concert', 'takeover')),
  music text not null default 'none' check (music in ('onus', 'own', 'none', 'written')),
  minutes int not null default 90 check (minutes between 5 and 720),
  start_at timestamptz not null,
  open_min int not null default 30 check (open_min between 5 and 120),
  auto_start boolean not null default true,
  replay boolean not null default false,
  note text check (length(note) <= 500),
  permission text check (length(permission) <= 200), -- for music 'written': who said yes, and to what
  status text not null default 'booked' check (status in ('booked', 'cancelled')),
  agreed_at timestamptz, agreed_name text, agreed_version text,
  created_by uuid not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists live_shows_start_idx on public.live_shows (start_at);
create index if not exists live_shows_guest_idx on public.live_shows (guest_id);
alter table public.live_shows enable row level security;
revoke all on public.live_shows from anon, authenticated;

-- Who listeners get when the live stream switch is on. 'windows' is how it works today.
alter table public.radio_settings add column if not exists air_source text not null default 'windows'
  check (air_source in ('songs', 'online', 'windows'));

create or replace function public.live_need_owner() returns void language plpgsql stable security definer set search_path to '' as $$
begin if not public.radio_is_admin() then raise exception 'Only the station owner can do that.' using errcode = '42501'; end if; end $$;

create or replace function public.live_show_json(s public.live_shows) returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('id', s.id, 'guest_id', s.guest_id, 'guest_name', s.guest_name, 'handle', (select p.handle from public.profiles p where p.id = s.guest_id),
    'title', s.title, 'kind', s.kind, 'music', s.music, 'minutes', s.minutes,
    'start_ms', floor(extract(epoch from s.start_at) * 1000)::bigint, 'end_ms', floor(extract(epoch from s.start_at) * 1000)::bigint + s.minutes * 60000::bigint,
    'open_min', s.open_min, 'auto_start', s.auto_start, 'replay', s.replay, 'note', s.note, 'permission', s.permission, 'status', s.status, 'agreed', s.agreed_at is not null, 'agreed_version', s.agreed_version);
$$;

-- Book or change a show. p: { id?, handle, guest_name, title, kind, music, minutes, start_ms, open_min?, auto_start?, replay?, note? }
create or replace function public.live_show_save(p jsonb) returns jsonb language plpgsql security definer set search_path to '' as $$
declare s public.live_shows; old public.live_shows; v_guest uuid;
begin
  perform public.live_need_owner(); perform pg_advisory_xact_lock(hashtextextended('onus:live_shows', 0));
  select id into v_guest from public.profiles where lower(handle::text) = lower(ltrim(btrim(p->>'handle'), '@'));
  if v_guest is null then raise exception 'No ONUS account has that name. Your guest needs one first.'; end if;
  if p ? 'id' then select * into old from public.live_shows where id = p->>'id' for update; if old.id is null then raise exception 'That show is gone.'; end if; end if;
  s.id := coalesce(old.id, substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)); s.guest_id := v_guest;
  s.guest_name := btrim(p->>'guest_name'); s.title := btrim(p->>'title'); s.kind := coalesce(p->>'kind', 'talk'); s.music := coalesce(p->>'music', 'none');
  s.minutes := coalesce((p->>'minutes')::int, 90); s.start_at := to_timestamp((p->>'start_ms')::bigint / 1000.0); s.open_min := coalesce((p->>'open_min')::int, 30);
  s.auto_start := coalesce((p->>'auto_start')::boolean, true); s.replay := coalesce((p->>'replay')::boolean, false); s.note := nullif(btrim(p->>'note'), ''); s.permission := nullif(btrim(p->>'permission'), '');
  if s.music = 'written' and s.permission is null then raise exception 'Write down who gave permission, and for what.'; end if;
  if s.start_at is null then raise exception 'Pick a day and a time.'; end if;
  if s.start_at + make_interval(mins => s.minutes) < now() then raise exception 'That time has passed.'; end if;
  if exists (select 1 from public.live_shows o where o.status = 'booked' and o.id <> s.id and s.start_at < o.start_at + make_interval(mins => o.minutes) and s.start_at + make_interval(mins => s.minutes) > o.start_at) then
    raise exception 'Another show is booked at that time.'; end if;
  if old.id is null then
    insert into public.live_shows (id, guest_id, guest_name, title, kind, music, minutes, start_at, open_min, auto_start, replay, note, permission, created_by)
    values (s.id, s.guest_id, s.guest_name, s.title, s.kind, s.music, s.minutes, s.start_at, s.open_min, s.auto_start, s.replay, s.note, s.permission, auth.uid()) returning * into s;
  else -- a new guest, new music rule or replay choice needs a new yes from the guest
    update public.live_shows t set guest_id = s.guest_id, guest_name = s.guest_name, title = s.title, kind = s.kind, music = s.music, minutes = s.minutes, start_at = s.start_at,
      open_min = s.open_min, auto_start = s.auto_start, replay = s.replay, note = s.note, permission = s.permission, status = 'booked', updated_at = now(),
      agreed_at = case when (t.guest_id, t.music, t.replay) = (s.guest_id, s.music, s.replay) then t.agreed_at end,
      agreed_name = case when (t.guest_id, t.music, t.replay) = (s.guest_id, s.music, s.replay) then t.agreed_name end,
      agreed_version = case when (t.guest_id, t.music, t.replay) = (s.guest_id, s.music, s.replay) then t.agreed_version end
    where t.id = s.id returning * into s;
  end if;
  perform public.admin_log('live_show_save', 'live_show', s.id, jsonb_build_object('title', s.title, 'start_at', s.start_at, 'minutes', s.minutes));
  return public.live_show_json(s);
end $$;

create or replace function public.live_show_cancel(p_id text) returns void language plpgsql security definer set search_path to '' as $$
begin perform public.live_need_owner(); update public.live_shows set status = 'cancelled', updated_at = now() where id = p_id; perform public.admin_log('live_show_cancel', 'live_show', p_id); end $$;

-- The owner's list: everything ahead, and the last 60 days.
create or replace function public.live_show_list() returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin perform public.live_need_owner();
  return coalesce((select jsonb_agg(public.live_show_json(s) order by s.start_at) from public.live_shows s where s.start_at > now() - interval '60 days'), '[]'::jsonb); end $$;

-- One show, for its guest or the owner. Anyone else gets the same answer as for a show that does not exist.
create or replace function public.live_show_get(p_id text) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare s public.live_shows;
begin
  select * into s from public.live_shows where id = p_id and (guest_id = auth.uid() or public.radio_is_admin());
  if s.id is null then raise exception 'This invite is for another ONUS account, or it does not exist.' using errcode = '42501'; end if;
  return public.live_show_json(s) || jsonb_build_object('server_now_ms', floor(extract(epoch from clock_timestamp()) * 1000)::bigint, 'mine', s.guest_id = auth.uid());
end $$;

create or replace function public.live_show_agree(p_id text, p_name text, p_version text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare s public.live_shows;
begin
  if length(btrim(coalesce(p_name, ''))) < 2 or length(p_name) > 100 or length(btrim(coalesce(p_version, ''))) not between 1 and 40 then raise exception 'Type your name to agree.'; end if;
  update public.live_shows set agreed_at = now(), agreed_name = btrim(p_name), agreed_version = btrim(p_version) where id = p_id and guest_id = auth.uid() and status = 'booked' returning * into s;
  if s.id is null then raise exception 'This invite is for another ONUS account, or it does not exist.' using errcode = '42501'; end if;
  return public.live_show_json(s);
end $$;

-- May the signed-in person connect right now, and as what? The live server calls this with their own sign-in.
create or replace function public.live_pass(p_role text, p_show text default null) returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare s public.live_shows;
begin
  if auth.uid() is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  if p_role = 'owner' then perform public.live_need_owner();
    return jsonb_build_object('role', 'owner', 'user', auth.uid(), 'shows', coalesce((select jsonb_agg(public.live_show_json(x) order by x.start_at) from public.live_shows x
      where x.status = 'booked' and x.start_at < now() + interval '1 day' and x.start_at + make_interval(mins => x.minutes) > now()), '[]'::jsonb)); end if;
  if p_role is distinct from 'guest' then raise exception 'Unknown role.'; end if;
  select * into s from public.live_shows where id = p_show and guest_id = auth.uid();
  if s.id is null then raise exception 'This invite is for another ONUS account, or it does not exist.' using errcode = '42501'; end if;
  if s.status <> 'booked' then raise exception 'This show was cancelled.'; end if;
  if s.agreed_at is null then raise exception 'Read and agree to the show rules first.'; end if;
  if now() < s.start_at - make_interval(mins => s.open_min) then raise exception 'The door opens % minutes before the show.', s.open_min; end if;
  if now() >= s.start_at + make_interval(mins => s.minutes) then raise exception 'This show is over.'; end if;
  return jsonb_build_object('role', 'guest', 'user', auth.uid(), 'show', public.live_show_json(s));
end $$;

-- What a guest with "ONUS songs only" may play from their page: the same songs the radio itself may play, no more.
create or replace function public.live_song_list(p_show text) returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  if not exists (select 1 from public.live_shows s where s.id = p_show and s.guest_id = auth.uid() and s.status = 'booked' and s.music = 'onus' and s.agreed_at is not null) then
    raise exception 'This invite is for another ONUS account, or it does not exist.' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', g.title, 'artist', p.handle, 'len', t.duration_ms, 'key', t.r2_key, 'explicit', t.explicit) order by lower(g.title))
    from public.radio_tracks t join public.songs g on g.id = t.song_id join public.profiles p on p.id = g.owner_id
    where t.status = 'active' and t.on_radio and public.radio_track_cleared(t) and g.radio_ok and g.hidden_at is null), '[]'::jsonb);
end $$;

create or replace function public.live_air_set(p_source text) returns text language plpgsql security definer set search_path to '' as $$
begin perform public.live_need_owner(); update public.radio_settings set air_source = p_source, updated_at = now(), updated_by = auth.uid() where id = 1;
  perform public.admin_log('live_air_set', 'radio', p_source); return p_source; end $$;

revoke all on function public.live_need_owner(), public.live_show_json(public.live_shows), public.live_show_save(jsonb), public.live_show_cancel(text), public.live_show_list(), public.live_show_get(text),
  public.live_show_agree(text, text, text), public.live_pass(text, text), public.live_song_list(text), public.live_air_set(text) from public, anon, authenticated;
grant execute on function public.live_show_save(jsonb), public.live_show_cancel(text), public.live_show_list(), public.live_show_get(text),
  public.live_show_agree(text, text, text), public.live_pass(text, text), public.live_song_list(text), public.live_air_set(text) to authenticated;
