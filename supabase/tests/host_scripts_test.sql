-- Run by scripts/host-scripts-db-test.sh on a throwaway database.
insert into public.radio_song_remarks (song_id, part, source, text) select song_id, 'line', 'title', 'Remark one about ' || left(song_id::text, 8) || '.' from public.radio_tracks where song_id::text < '8' on conflict do nothing;
do $$
declare v_ch text; n int; m int; d record; v_at timestamptz; i int;
begin
  -- Off: nothing changes.
  delete from public.radio_plays;
  perform public.radio_extend_channel('onus', now());
  assert not exists (select 1 from public.radio_plays where script_id is not null), 'own lines before the switch';
  update public.radio_host_settings set scripts = true;
  delete from public.radio_plays;
  for v_ch in select id from public.radio_channels where enabled loop
    if (select count(*) from public.radio_channel_pool(v_ch)) = 0 then continue; end if;
    for i in 0..(case when v_ch = 'onus' then 150 else 20 end) loop perform public.radio_extend_channel(v_ch, now() + make_interval(mins => i * 20)); end loop;
  end loop;
  select count(*), count(script_id) into n, m from public.radio_plays where kind = 'host';
  assert n > 300 and m = n, format('%s breaks, %s with a host''s own line', n, m);
  for d in select p.*, l.host_id as lh, l.kind as lk, l.from_hour, l.to_hour, s.title, lag(p.ends_at) over (partition by p.channel_id order by p.starts_at) as before
           from public.radio_plays p left join public.radio_host_scripts l on l.id = p.script_id join public.radio_tracks t on t.id = p.track_id join public.songs s on s.id = t.song_id loop
    assert d.before is null or d.before = d.starts_at or d.starts_at - d.before > interval '2 minutes', 'gap or overlap';
    continue when d.kind <> 'host';
    assert d.lh = d.host_id, 'the wrong host''s line';
    assert d.host_generated !~ '[{}]', d.host_generated;
    assert d.from_hour is null or extract(hour from d.starts_at at time zone public.radio_tz()) between d.from_hour and d.to_hour - 1, 'wrong time of day: ' || d.host_generated;
  end loop;
  select percentile_cont(0.1) within group (order by g) into n from (select extract(epoch from starts_at - lag(starts_at) over (partition by channel_id, script_id order by starts_at)) / 60 g from public.radio_plays where kind = 'host' and channel_id = 'onus') q where g is not null;
  raise notice '% breaks; 9 in 10 repeats on one channel are at least % minutes apart', m, n;
  assert n > 60, 'lines come back too soon';
  assert (select bool_and(jsonb_array_length(x -> 'tag') >= 4) from public.radio_tracks t, jsonb_array_elements(public.radio_remarks(t.song_id)) x), 'Pops has nothing to say';
end $$;
set role anon;
do $$ begin
  assert (select count(*) from public.radio_host_scripts) > 300;
  begin insert into public.radio_host_scripts values ('x', 'main', 'intro', 'Not allowed here.'); raise exception 'open'; exception when insufficient_privilege then null; end;
end $$;
reset role;
