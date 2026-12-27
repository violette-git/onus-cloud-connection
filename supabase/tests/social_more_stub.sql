-- What the four social files (feed and reposts, shared playlists, group messages, phone alerts) lean on beyond
-- send_songs_and_tags_stub.sql, with the live rules. Run after 20261227210000. For scripts/new-social-more-db-test.sh.
create role service_role;
set check_function_bodies = off;
create function public.my_blocks() returns uuid[] language sql stable security definer set search_path = '' as $$ select coalesce(array_agg(b.blocked_id), '{}'::uuid[]) from public.blocks b where b.blocker_id = auth.uid() $$;
create function public.together_me() returns uuid language plpgsql stable security definer set search_path = '' as $$ begin if auth.uid() is null then raise exception 'Sign in first'; end if; return auth.uid(); end $$;
create function public.together_person(p_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'handle', p.handle::text, 'display_name', p.display_name, 'avatar_url', p.avatar_url) from public.profiles p where p.id = p_id; $$;
alter table public.songs add column created_at timestamptz not null default now(), add column hidden_by uuid, add column hidden_reason text, add column cover_url text;
alter table public.posts add column song_id uuid references public.songs(id) on delete set null, add column created_at timestamptz not null default now(), add column edited_at timestamptz, add column hidden_by uuid, add column hidden_reason text,
  add constraint posts_body_check check (char_length(body) >= 1 and char_length(body) <= 2000);
create policy "posts insert own" on public.posts for insert to authenticated with check (author_id = (select auth.uid()) and (song_id is null or exists (select 1 from public.songs s where s.id = posts.song_id)));
create policy "posts update own" on public.posts for update to authenticated using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
create policy "posts delete own" on public.posts for delete to authenticated using (author_id = (select auth.uid()));
create policy "blocked hidden" on public.posts as restrictive for select to authenticated using (author_id is null or author_id <> all ((select public.my_blocks())::uuid[]));
create table public.song_likes (song_id uuid not null references public.songs(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), primary key (song_id, user_id));
create table public.post_likes (post_id uuid not null references public.posts(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade, created_at timestamptz not null default now(), primary key (post_id, user_id));
create view public.song_stats with (security_invoker = true) as select id as song_id, (select count(*) from public.song_likes l where l.song_id = s.id)::int as like_count, (select count(*) from public.comments c where c.song_id = s.id)::int as comment_count from public.songs s;
create view public.post_stats with (security_invoker = true) as select id as post_id, (select count(*) from public.post_likes l where l.post_id = p.id)::int as like_count, (select count(*) from public.comments c where c.post_id = p.id)::int as comment_count from public.posts p;
create table public.playlists (id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.profiles(id) on delete cascade, title text not null, description text, created_at timestamptz not null default now(), kind text not null default 'playlist' check (kind in ('playlist', 'album')), released_on date, cover_song_id uuid references public.songs(id) on delete set null);
create table public.playlist_songs (playlist_id uuid not null references public.playlists(id) on delete cascade, song_id uuid not null references public.songs(id) on delete cascade, position integer not null default 0, added_at timestamptz not null default now(), primary key (playlist_id, song_id));
create table public.reports (id uuid primary key default gen_random_uuid(), reporter_id uuid not null references public.profiles(id) on delete cascade, target_type text not null, target_id uuid not null, reason text not null, created_at timestamptz not null default now(), status text not null default 'open', reviewed_by uuid, reviewed_at timestamptz, resolution text,
  constraint reports_target_type_check check (target_type = any ('{comment,crew,message,party,post,profile,song,swap_review}'::text[])));
create table public.feature_flags (key text primary key, enabled boolean not null, label text, description text, updated_at timestamptz not null default now(), updated_by uuid);
create table public.radio_tracks (id uuid primary key default gen_random_uuid(), song_id uuid, uploader_id uuid, status text);
create table public.chat_messages (id uuid primary key, author_id uuid, body text, hidden_by_mod boolean, deleted_at timestamptz);
create table public.chat_reports (message_id uuid, reason text, created_at timestamptz, status text, reviewed_by uuid, reviewed_at timestamptz, resolution text);
create table public.radio_reports (track_id uuid, reason text, created_at timestamptz, status text, reviewed_by uuid, reviewed_at timestamptz, resolution text);
create table public.swap_reviews (id uuid primary key, reviewer_id uuid, works text, change text, hidden_at timestamptz);
create function public.admin_need(p_cap text) returns void language plpgsql as $$ begin end $$;
create function public.admin_log(p_action text, p_target_type text, p_target_id text, p_detail jsonb) returns void language plpgsql as $$ begin end $$;
do $$ declare t text; begin foreach t in array array['song_likes', 'post_likes', 'playlists', 'playlist_songs', 'reports', 'feature_flags'] loop execute format('alter table public.%I enable row level security', t); end loop; end $$;
create policy "read" on public.song_likes for select using (true);
create policy "own" on public.song_likes for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "read" on public.post_likes for select using (true);
create policy "read" on public.playlists for select using (true);
create policy "own" on public.playlists for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "read" on public.playlist_songs for select using (true);
create policy "playlist_songs write own" on public.playlist_songs for insert to authenticated with check (exists (select 1 from public.playlists p where p.id = playlist_songs.playlist_id and p.owner_id = (select auth.uid())));
create policy "playlist_songs update own" on public.playlist_songs for update to authenticated using (exists (select 1 from public.playlists p where p.id = playlist_songs.playlist_id and p.owner_id = (select auth.uid())));
create policy "playlist_songs delete own" on public.playlist_songs for delete to authenticated using (exists (select 1 from public.playlists p where p.id = playlist_songs.playlist_id and p.owner_id = (select auth.uid())));
create policy "file report" on public.reports for insert to authenticated with check (reporter_id = (select auth.uid()));
create policy "read" on public.feature_flags for select using (true);
grant all on all tables in schema public to anon, authenticated;
-- As live since 20261227190000: strangers can't read who liked a song.
revoke select on public.song_likes from anon;
alter table public.notifications add constraint notifications_skip check (true);
create function public.notifications_skip_blocked() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.actor_id is not null and exists (select 1 from public.blocks b where b.blocker_id = new.user_id and b.blocked_id = new.actor_id) then return null; end if;
  return new;
end $$;
create trigger notifications_skip_blocked before insert on public.notifications for each row execute function public.notifications_skip_blocked();
-- Stands in for pg_net: keeps what would be sent.
create schema net;
create table net.sent (url text, body jsonb, headers jsonb);
create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds integer) returns bigint language sql security definer as $$ insert into net.sent values ($1, $2, $3); select 1::bigint $$;
create or replace function public.car_playlists() returns jsonb
language sql stable set search_path = '' as $function$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'playable_count', (
      select count(distinct ps.song_id) from public.playlist_songs ps
      join public.radio_tracks t on t.song_id = ps.song_id and t.status = 'active'
      where ps.playlist_id = p.id)) order by p.created_at desc), '[]'::jsonb)
  from public.playlists p
  where p.owner_id = (select auth.uid());
$function$;
create or replace function public.car_playlist_add(p_playlist uuid, p_song uuid) returns boolean
language plpgsql set search_path = '' as $function$
declare v_uid uuid := auth.uid(); v_pos int;
begin
  if v_uid is null then raise exception 'Sign in to add songs to a playlist'; end if;
  if p_playlist is null or not exists (select 1 from public.playlists where id = p_playlist and owner_id = v_uid) then
    raise exception 'That playlist is not yours';
  end if;
  if p_song is null or not exists (select 1 from public.songs where id = p_song) then
    raise exception 'That song is not on ONUS';
  end if;
  if exists (select 1 from public.playlist_songs where playlist_id = p_playlist and song_id = p_song) then
    return false;
  end if;
  select coalesce(max(position), -1) + 1 into v_pos from public.playlist_songs where playlist_id = p_playlist;
  insert into public.playlist_songs (playlist_id, song_id, position)
  values (p_playlist, p_song, v_pos)
  on conflict do nothing;
  return true;
end $function$;
create or replace function public.admin_mod_data(p_status text) returns json
language sql stable security definer set search_path = '' as $$
  with r as (
    select case when x.target_type in ('song','comment','post','profile') then x.target_type else 'other' end as kind,
           x.target_type, x.target_id, x.reason, x.created_at, x.status
    from public.reports x where p_status = 'all' or x.status = p_status
    union all
    select 'chat', 'chat', cr.message_id, cr.reason, cr.created_at, cr.status
    from public.chat_reports cr where p_status = 'all' or cr.status = p_status
    union all
    select 'radio_track', 'radio_track', rr.track_id, coalesce(rr.reason, ''), rr.created_at, rr.status
    from public.radio_reports rr where p_status = 'all' or rr.status = p_status
  ), g as (
    select r.kind, r.target_id, min(r.target_type) as target_type, count(*)::int as report_count,
      coalesce(array_agg(distinct r.reason) filter (where r.reason <> ''), array[]::text[]) as reasons,
      min(r.created_at) as first_at, max(r.created_at) as last_at,
      case when bool_or(r.status = 'open') then 'open' when bool_or(r.status = 'actioned') then 'actioned' else 'dismissed' end as status
    from r group by r.kind, r.target_id
  ), d as (
    select g.*,
      case g.kind
        when 'song' then (select s.title from public.songs s where s.id = g.target_id)
        when 'comment' then (select left(c.body, 140) from public.comments c where c.id = g.target_id)
        when 'post' then (select left(x.body, 140) from public.posts x where x.id = g.target_id)
        when 'profile' then (select coalesce(nullif(pr.display_name, ''), pr.handle::text) from public.profiles pr where pr.id = g.target_id)
        when 'chat' then (select left(m.body, 140) from public.chat_messages m where m.id = g.target_id)
        when 'radio_track' then (select s.title from public.radio_tracks t join public.songs s on s.id = t.song_id where t.id = g.target_id)
        else initcap(replace(g.target_type, '_', ' ')) end as preview,
      case g.kind
        when 'song' then (select s.owner_id from public.songs s where s.id = g.target_id)
        when 'comment' then (select c.author_id from public.comments c where c.id = g.target_id)
        when 'post' then (select x.author_id from public.posts x where x.id = g.target_id)
        when 'profile' then g.target_id
        when 'chat' then (select m.author_id from public.chat_messages m where m.id = g.target_id)
        when 'radio_track' then (select t.uploader_id from public.radio_tracks t where t.id = g.target_id)
        else null end as author_id,
      case g.kind
        when 'song' then coalesce((select s.hidden_at is not null from public.songs s where s.id = g.target_id), false)
        when 'comment' then coalesce((select c.hidden_at is not null from public.comments c where c.id = g.target_id), false)
        when 'post' then coalesce((select x.hidden_at is not null from public.posts x where x.id = g.target_id), false)
        when 'chat' then coalesce((select m.hidden_by_mod or m.deleted_at is not null from public.chat_messages m where m.id = g.target_id), false)
        when 'radio_track' then coalesce((select t.status <> 'active' from public.radio_tracks t where t.id = g.target_id), false)
        else false end as hidden
    from g
  )
  select coalesce(json_agg(json_build_object(
      'kind', d.kind, 'target_id', d.target_id, 'report_count', d.report_count, 'reasons', to_json(d.reasons),
      'first_at', d.first_at, 'last_at', d.last_at, 'preview', d.preview, 'author_id', d.author_id,
      'author_handle', (select pr.handle::text from public.profiles pr where pr.id = d.author_id),
      'hidden', d.hidden, 'status', d.status,
      'target_type', d.target_type) order by d.last_at desc), '[]'::json)
  from d;
$$;
create or replace function public.admin_mod_resolve(p_kind text, p_target uuid, p_action text, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_note text := nullif(btrim(left(coalesce(p_note, ''), 500)), '');
  v_status text; v_n int := 0; v_m int; v_t record;
begin
  perform public.admin_need('moderate');
  if p_kind is null or p_kind not in ('song','comment','post','profile','chat','radio_track','other') then
    raise exception 'That kind of report is not one ONUS knows';
  end if;
  if p_action is null or p_action not in ('dismiss','hide','unhide','remove_file') then
    raise exception 'Pick dismiss, hide, unhide or remove file';
  end if;
  if p_target is null then raise exception 'Pick what to review'; end if;
  if p_action in ('hide','unhide') and p_kind in ('profile','other') then
    raise exception 'This kind of report can only be dismissed. To stop a person, ban them on the Users page';
  end if;
  if p_action = 'remove_file' and p_kind not in ('radio_track','song') then
    raise exception 'Only song files can be removed';
  end if;

  if p_action in ('hide','unhide') then
    if p_kind = 'song' then
      update public.songs set hidden_at = case when p_action = 'hide' then now() end,
        hidden_by = case when p_action = 'hide' then v_uid end,
        hidden_reason = case when p_action = 'hide' then left(v_note, 300) end
      where id = p_target;
      if not found then raise exception 'That song was not found'; end if;
      if p_action = 'hide' then
        for v_t in select id from public.radio_tracks where song_id = p_target and status = 'active' loop
          perform public.radio_cut(v_t.id); -- take it out of the radio schedule now
        end loop;
      end if;
    elsif p_kind = 'comment' then
      update public.comments set hidden_at = case when p_action = 'hide' then now() end,
        hidden_by = case when p_action = 'hide' then v_uid end,
        hidden_reason = case when p_action = 'hide' then left(v_note, 300) end
      where id = p_target;
      if not found then raise exception 'That comment was not found'; end if;
    elsif p_kind = 'post' then
      update public.posts set hidden_at = case when p_action = 'hide' then now() end,
        hidden_by = case when p_action = 'hide' then v_uid end,
        hidden_reason = case when p_action = 'hide' then left(v_note, 300) end
      where id = p_target;
      if not found then raise exception 'That post was not found'; end if;
    elsif p_kind = 'chat' then
      update public.chat_messages set hidden_by_mod = (p_action = 'hide') where id = p_target;
      if not found then raise exception 'That message was not found'; end if;
    elsif p_kind = 'radio_track' then
      if p_action = 'hide' then
        update public.radio_tracks set status = 'hidden' where id = p_target and status = 'active';
      else
        update public.radio_tracks set status = 'active' where id = p_target and status = 'hidden';
      end if;
      if not exists (select 1 from public.radio_tracks where id = p_target) then raise exception 'That song file was not found'; end if;
    end if;
  elsif p_action = 'remove_file' then
    if p_kind = 'radio_track' then
      update public.radio_tracks set status = 'removed' where id = p_target and status <> 'removed';
      if not exists (select 1 from public.radio_tracks where id = p_target) then raise exception 'That song file was not found'; end if;
    else
      update public.radio_tracks set status = 'removed' where song_id = p_target and status <> 'removed';
    end if;
  end if;

  v_status := case when p_action in ('dismiss','unhide') then 'dismissed' else 'actioned' end;
  if p_kind = 'chat' then
    update public.chat_reports set status = v_status, reviewed_by = v_uid, reviewed_at = now(), resolution = coalesce(v_note, p_action)
    where message_id = p_target and status = 'open';
    get diagnostics v_n = row_count;
  elsif p_kind = 'radio_track' then
    update public.radio_reports set status = v_status, reviewed_by = v_uid, reviewed_at = now(), resolution = coalesce(v_note, p_action)
    where track_id = p_target and status = 'open';
    get diagnostics v_n = row_count;
  else
    update public.reports set status = v_status, reviewed_by = v_uid, reviewed_at = now(), resolution = coalesce(v_note, p_action)
    where target_id = p_target and status = 'open'
      and case when p_kind = 'other' then target_type not in ('song','comment','post','profile') else target_type = p_kind end;
    get diagnostics v_n = row_count;
    if p_kind = 'song' and p_action = 'remove_file' then
      -- reports on the removed files are settled too
      update public.radio_reports set status = 'actioned', reviewed_by = v_uid, reviewed_at = now(), resolution = coalesce(v_note, p_action)
      where status = 'open' and track_id in (select id from public.radio_tracks where song_id = p_target);
      get diagnostics v_m = row_count;
      v_n := v_n + v_m;
    end if;
  end if;
  perform public.admin_log('mod.' || p_action, p_kind, p_target::text, jsonb_build_object('note', v_note, 'reports', v_n));
end $$;
-- The moderation page shows what a reported review says and who wrote it.
do $$
declare v text; a text := 'else initcap(replace(g.target_type, ''_'', '' '')) end as preview'; b text := 'else null end as author_id';
begin
  select pg_get_functiondef('public.admin_mod_data(text)'::regprocedure) into v;
  if position('swap_review' in v) > 0 then return; end if;
  if (length(v) - length(replace(v, a, ''))) <> length(a) or (length(v) - length(replace(v, b, ''))) <> length(b) then
    raise exception 'admin_mod_data() changed shape; update this migration';
  end if;
  v := replace(v, a, 'else coalesce(case when g.target_type = ''swap_review'' then (select left(''Works: '' || sr.works || '' Change: '' || sr.change, 1300) from public.swap_reviews sr where sr.id = g.target_id) end, initcap(replace(g.target_type, ''_'', '' ''))) end as preview');
  v := replace(v, b, 'else case when g.target_type = ''swap_review'' then (select sr.reviewer_id from public.swap_reviews sr where sr.id = g.target_id) end end as author_id');
  execute v;
end $$;

-- And can agree with that report: 'hide' on a review keeps it hidden and takes its credit back.
do $$
declare v text; a text := 'and p_kind in (''profile'',''other'') then';
begin
  select pg_get_functiondef('public.admin_mod_resolve(text,uuid,text,text)'::regprocedure) into v;
  if position('swap_reviews' in v) > 0 then return; end if;
  if (length(v) - length(replace(v, a, ''))) <> length(a) then raise exception 'admin_mod_resolve() changed shape; update this migration'; end if;
  execute replace(v, a, 'and p_kind in (''profile'',''other'')
     and not (p_kind = ''other'' and p_action = ''hide'' and exists (select 1 from public.swap_reviews sr where sr.id = p_target and sr.hidden_at is not null)) then');
end $$;
delete from public.notifications; delete from public.comments; delete from public.messages; delete from public.posts;
