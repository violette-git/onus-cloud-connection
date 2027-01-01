-- Takes 20261228000000_onus_group_messages.sql out again. Put the older website and app back FIRST, and undo phone_alerts
-- before this one. All groups and what was said in them are deleted for good.
do $$
declare r record; v_def text;
begin
  perform set_config('check_function_bodies', 'off', true);
  for r in select * from (values
    ('admin_mod_data', $a$ when g.target_type = 'group_message' then (select left(coalesce(nullif(gm.body, ''), 'A song'), 1300) from public.group_messages gm where gm.id = g.target_id) when g.target_type = 'playlist' then (select 'Playlist: ' || pl.title from public.playlists pl where pl.id = g.target_id)$a$, ''),
    ('admin_mod_data', $a$ when g.target_type = 'group_message' then (select gm.sender_id from public.group_messages gm where gm.id = g.target_id) when g.target_type = 'playlist' then (select pl.owner_id from public.playlists pl where pl.id = g.target_id)$a$, ''),
    ('admin_mod_data', $a$else coalesce((select gm.hidden_at is not null from public.group_messages gm where gm.id = g.target_id), false) end as hidden$a$, 'else false end as hidden'),
    ('admin_mod_resolve', $a$ and not (p_kind = 'other' and exists (select 1 from public.group_messages gm where gm.id = p_target))$a$, ''),
    ('admin_mod_resolve', $a$    if p_kind = 'other' then
      update public.group_messages set hidden_at = case when p_action = 'hide' then now() end where id = p_target;
    elsif p_kind = 'song' then$a$, $a$    if p_kind = 'song' then$a$)) x(f, old, new)
  loop
    select pg_get_functiondef(p.oid) into v_def from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.f;
    if position(r.old in v_def) > 0 then execute replace(v_def, r.old, r.new); end if;
  end loop;
end $$;
drop trigger if exists reports_group_guard on public.reports;
drop function if exists public.reports_group_guard();
drop function if exists public.group_report(uuid, text);
drop function if exists public.group_friends(uuid);
drop function if exists public.messages_waiting();
drop function if exists public.group_list();
drop function if exists public.group_look(uuid, timestamptz);
drop function if exists public.group_say(uuid, text, uuid);
drop function if exists public.group_quiet(uuid, boolean);
drop function if exists public.group_rename(uuid, text);
drop function if exists public.group_leave(uuid, uuid);
drop function if exists public.group_add(uuid, uuid[]);
drop function if exists public.group_owner(uuid);
drop function if exists public.group_start(uuid[], text);
drop function if exists public.group_put_in(uuid, uuid, uuid[]);
drop function if exists public.blocked_with(uuid);
drop function if exists public.group_me(uuid);
delete from public.notifications where kind = 'group_in';
alter table public.notifications drop column if exists group_id;
drop table if exists public.group_messages;
drop table if exists public.group_people;
drop function if exists public.group_tidy();
drop table if exists public.message_groups;
delete from public.reports where target_type = 'group_message';
do $$
declare r record; v_vals text[];
begin
  for r in select * from (values ('notifications', 'notifications_kind_check', 'kind', '{group_in}'::text[]), ('reports', 'reports_target_type_check', 'target_type', '{group_message}')) x(t, c, col, gone) loop
    select string_to_array((regexp_match(pg_get_constraintdef(c.oid), '''\{([a-z_,]+)\}'''))[1], ',') into v_vals from pg_constraint c where c.conrelid = ('public.' || r.t)::regclass and c.conname = r.c;
    if v_vals is null or not v_vals && r.gone then continue; end if;
    execute format('alter table public.%I drop constraint %I', r.t, r.c);
    execute format('alter table public.%I add constraint %I check (%I = any (%L::text[]))', r.t, r.c, r.col, (select array_agg(w order by w) from unnest(v_vals) w where w <> all (r.gone)));
  end loop;
end $$;
