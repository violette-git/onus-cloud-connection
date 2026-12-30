-- One paid spot (Dec 30 2026): a single small card, marked "Paid ad" or "Paid link", that a business can have for some days.
--
-- It goes in OFF. While the switch 'paid_spot' is off, paid_spot_now() answers nothing, so no page can show a card even if the
-- website had a mistake. The website reads a missing switch as OFF here, unlike the other switches.
--
--   paid_spots          what goes in the spot and on which days. One at a time: two that overlap are refused.
--   paid_spot_now()     the card for today (Central time), for everyone. Nothing is counted and nobody is followed.
--   admin_paid_spots, admin_paid_spot_save, admin_paid_spot_delete   for the owner (cap "flags"), noted in the audit log.
--
-- A second switch, 'paid_spot_app', also goes in OFF: the phone app needs both, because Google Play wants to be told first.
--
-- The picture is kept in the row itself (a small JPEG), so seeing the card asks no other website for anything.
-- Additive only. Safe to run twice. Needs 20261221200000. Undo: supabase/tests/paid_spot_undo.sql

create table if not exists public.paid_spots (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'ad' check (kind in ('ad', 'link')),
  name text not null check (char_length(btrim(name)) between 2 and 40),
  line text not null check (char_length(btrim(line)) between 2 and 90),
  link_text text not null check (char_length(btrim(link_text)) between 2 and 24),
  url text not null check (char_length(url) <= 500 and url ~ '^https://[A-Za-z0-9.-]+\.[A-Za-z]{2,24}(/[^\s"<>]*)?$'),
  picture text check (picture is null or (char_length(picture) <= 60000 and picture ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$')),
  starts_on date not null,
  ends_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on and ends_on - starts_on <= 366)
);
create index if not exists paid_spots_days on public.paid_spots (starts_on, ends_on);
alter table public.paid_spots enable row level security;
revoke all on public.paid_spots from public, anon, authenticated;
comment on table public.paid_spots is 'What goes in the one paid spot, and when. Read only through paid_spot_now() and the owner''s admin_paid_spot* functions.';

insert into public.feature_flags (key, enabled, label, description) values
  ('paid_spot', false, 'Paid spot', 'On, ONUS shows one small card marked Paid ad while a sponsor is booked, and the privacy page says so. Off, there are no ads.'),
  ('paid_spot_app', false, 'Paid spot in the app', 'On, the phone app shows the card too. First change "Contains ads" to Yes for ONUS in Google Play.')
on conflict (key) do nothing;

create or replace function public.paid_spot_now() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'kind', s.kind, 'name', s.name, 'line', s.line, 'link_text', s.link_text, 'url', s.url, 'picture', s.picture)
  from public.paid_spots s
  where exists (select 1 from public.feature_flags f where f.key = 'paid_spot' and f.enabled)
    and (now() at time zone 'America/Chicago')::date between s.starts_on and s.ends_on
  order by s.starts_on desc limit 1;
$$;

create or replace function public.admin_paid_spots() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.admin_need('flags');
  return jsonb_build_object('today', (now() at time zone 'America/Chicago')::date,
    'spots', (select coalesce(jsonb_agg(to_jsonb(s) order by s.starts_on desc), '[]') from public.paid_spots s));
end $$;

create or replace function public.admin_paid_spot_save(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := nullif(p->>'id', '')::uuid; v_from date := (p->>'starts_on')::date; v_to date := (p->>'ends_on')::date; v_other text;
begin
  perform public.admin_need('flags');
  if v_from is null or v_to is null or v_to < v_from then raise exception 'Pick a first day and a last day after it'; end if;
  lock table public.paid_spots in share row exclusive mode; -- two saves at once can't both take the same days
  select s.name into v_other from public.paid_spots s where s.id is distinct from v_id and s.starts_on <= v_to and s.ends_on >= v_from order by s.starts_on limit 1;
  if v_other is not null then raise exception '% already has some of those days. There is only one spot', v_other; end if;
  begin
    if v_id is null then
      insert into public.paid_spots (kind, name, line, link_text, url, picture, starts_on, ends_on)
      values (p->>'kind', btrim(p->>'name'), btrim(p->>'line'), btrim(p->>'link_text'), btrim(p->>'url'), nullif(p->>'picture', ''), v_from, v_to) returning id into v_id;
    else
      update public.paid_spots set kind = p->>'kind', name = btrim(p->>'name'), line = btrim(p->>'line'), link_text = btrim(p->>'link_text'), url = btrim(p->>'url'),
        picture = nullif(p->>'picture', ''), starts_on = v_from, ends_on = v_to, updated_at = now() where id = v_id;
      if not found then raise exception 'That one was not found'; end if;
    end if;
  exception when check_violation or not_null_violation then
    raise exception 'Something doesn''t fit. The name takes 40 letters, the line 90, the button 24, and the link starts with https://';
  end;
  perform public.admin_log('spot.save', 'spot', v_id::text, jsonb_build_object('name', btrim(p->>'name'), 'from', v_from, 'to', v_to));
  return v_id;
end $$;

create or replace function public.admin_paid_spot_delete(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  perform public.admin_need('flags');
  delete from public.paid_spots where id = p_id returning name into v_name;
  if v_name is not null then perform public.admin_log('spot.delete', 'spot', p_id::text, jsonb_build_object('name', v_name)); end if;
end $$;

revoke all on function public.paid_spot_now(), public.admin_paid_spots(), public.admin_paid_spot_save(jsonb), public.admin_paid_spot_delete(uuid) from public, anon;
grant execute on function public.paid_spot_now() to anon, authenticated;
grant execute on function public.admin_paid_spots(), public.admin_paid_spot_save(jsonb), public.admin_paid_spot_delete(uuid) to authenticated;
