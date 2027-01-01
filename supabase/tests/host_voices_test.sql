-- Run by scripts/radio-hosts-db-test.sh on a throwaway database.
do $$
declare v jsonb; i jsonb; prev jsonb; n int := 0; m int := 0; v_t uuid; v_s uuid; v_ch text; r text; d record; w int;
begin
  -- Every channel with songs has a schedule, a host per break, and no gap or overlap.
  insert into public.radio_song_remarks (song_id, part, source, text) select distinct song_id, 'line', 'title', 'A remark made from the title alone.' from public.radio_tracks on conflict do nothing;
  insert into public.radio_song_remarks (song_id, part, source, text) select distinct song_id, 'line', 'lyrics', 'A remark made from the lyrics here.' from public.radio_tracks on conflict do nothing;
  insert into public.radio_song_remarks (song_id, part, source, text) select distinct song_id, 'tag', 'title', 'Quick word from the second.' from public.radio_tracks on conflict do nothing;
  delete from public.radio_plays;
  for v_ch in select id from public.radio_channels where enabled loop
    if (select count(*) from public.radio_channel_pool(v_ch)) = 0 then continue; end if;
    perform public.radio_extend_channel(v_ch, now());
    for d in select p.*, lag(p.ends_at) over (order by p.starts_at) as before, t.duration_ms, s.genres, h.name from public.radio_plays p join public.radio_tracks t on t.id = p.track_id
             join public.songs s on s.id = t.song_id left join public.radio_hosts h on h.id = p.host_id where p.channel_id = v_ch order by p.starts_at loop
      assert d.before is null or d.before = d.starts_at, format('%s: gap or overlap at %s', v_ch, d.id);
      if d.kind = 'song' then
        assert abs(extract(epoch from d.ends_at - d.starts_at) * 1000 - d.duration_ms) < 2, 'song length changed';
      else
        n := n + 1;
        r := coalesce(d.host_generated, d.host_line);
        assert d.host_id = (public.radio_host_pick(v_ch, d.genres)).host and r not like '%{%' and r not like '%Vesper%', r;
        assert r not like '%from the lyrics%', 'lyrics used without permission';
        -- As long as the host talks, and the next song comes in under the last words (20270101090000_onus_radio_breaks.sql).
        w := least(18000, greatest(2500, public.radio_say_ms(r, (select h.voice from public.radio_hosts h where h.id = d.host_id)) - 500));
        assert abs(extract(epoch from d.ends_at - d.starts_at) * 1000 - w) < 2, 'the break does not fit its line: ' || r;
        if r like '%the title alone.' then m := m + 1; end if;
      end if;
    end loop;
  end loop;
  assert n > 20 and m > n / 5, format('%s breaks, %s with a remark', n, m);
  raise notice '% breaks, % with a remark', n, m;
  -- With permission: only remarks about the lyrics.
  update public.songs set share_lyrics = true, hosts_may_use_lyrics = true;
  select t.song_id into v_s from public.radio_tracks t where t.status = 'active' limit 1;
  assert public.radio_remarks_for(v_s, 'line') = array['A remark made from the lyrics here.'];
  assert public.radio_remarks_for(v_s, 'tag') = array['Quick word from the second.'];
  update public.songs set hosts_may_use_lyrics = false;
  assert public.radio_remarks_for(v_s, 'line') = array['A remark made from the title alone.'];
  -- The cast.
  assert public.radio_host_pick('onus', '{Rock}') = row('main'::text, 'second'::text);
  assert public.radio_host_pick('beats', '{"Hip hop"}') = row('main'::text, 'second'::text);
  assert public.radio_host_pick('beats', '{"Hip hop"," r&b"}') = row('chill'::text, 'second'::text);
  assert public.radio_host_pick('drift', '{House}') = row('chill'::text, 'second'::text);
  assert public.radio_host_pick('rush', '{Hardstyle}') = row('loud'::text, null::text);
  -- What the site reads.
  v := public.radio_channel_now('onus');
  assert v -> 'host' ->> 'name' = 'Dez' and public.radio_lineup() -> 'host' ->> 'name' = 'Dez', v -> 'host';
  prev := null;
  for i in select * from jsonb_array_elements(v -> 'items') loop
    assert prev is null or prev ->> 'kind' <> 'host' or (i -> 'host' = prev -> 'host' and i ->> 'line' = prev ->> 'line' and prev ->> 'ends_ms' = i ->> 'starts_ms'), i;
    prev := i;
  end loop;
end $$;
-- Listeners read the cast and the remarks, and nothing else.
set role anon;
do $$ begin
  assert jsonb_array_length(public.radio_hosts_cast() -> 'hosts') = 4 and jsonb_array_length(public.radio_remarks()) > 0;
  begin perform 1 from public.radio_song_remarks; raise exception 'open'; exception when insufficient_privilege then null; end;
  begin perform public.admin_hosts_set('{}'); raise exception 'open'; exception when insufficient_privilege then null; end;
end $$;
reset role;
-- The panel (admin_need and admin_log are stand-ins here; the real ones are in the admin console migration).
create or replace function public.admin_need(p text) returns text language sql as $$ select p $$;
create or replace function public.admin_log(a text, b text, c text, d jsonb) returns void language sql as $$ select null::void $$;
do $$ declare v jsonb; begin
  v := public.admin_hosts_set('{"enabled":true,"second_host":false,"hosts":[{"id":"main","name":"Dezzy","voice":"kokoro-bella"}],"cast":[{"channel":"rush","host":"main","second":"second"},{"channel":"human","host":"chill","second":null}]}');
  assert v -> 'hosts' -> 0 ->> 'name' = 'Dezzy' and v -> 'hosts' -> 0 ->> 'prev_voice' = 'kokoro-aoede' and (v ->> 'second_host')::boolean = false;
  assert (public.radio_host_pick('rush', null)) = row('main'::text, null::text) and (public.radio_host_pick('human', null)).host = 'chill';
  begin perform public.admin_hosts_set('{"enabled":true,"second_host":true,"hosts":[{"id":"main","name":"<b>","voice":"kokoro-bella"}]}'); raise exception 'took it'; exception when raise_exception then assert sqlerrm like 'A host name%', sqlerrm; end;
  begin perform public.admin_hosts_set('{"enabled":true,"second_host":true,"cast":[{"channel":"rush","host":"main","second":"main"}]}'); raise exception 'took it'; exception when raise_exception then assert sqlerrm like 'The second%', sqlerrm; end;
end $$;
drop function public.admin_need(text); drop function public.admin_log(text, text, text, jsonb);
