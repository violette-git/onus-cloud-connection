-- UNDO of 20270101090000_onus_radio_breaks.sql: breaks from the word count, and the server's time at the end of its work.
do $do$
declare d text := pg_get_functiondef('public.radio_plays_host()'::regprocedure);
  b text := E'      v_ms := least(18000, greatest(4500, 1800 + 420 * coalesce(array_length(regexp_split_to_array(btrim(v_text), ''\\s+''), 1), 1)));\n      new.ends_at := new.starts_at + make_interval(secs => v_ms / 1000.0);\n    end if;\n';
  a text := E'    end if;\n    -- As long as the host talks, and the next song comes in under the last words. A listener''s own message keeps its length.\n    if new.shout_id is null or not exists (select 1 from public.radio_shouts x where x.id = new.shout_id and x.kind = ''call'' and x.audio_key is not null) then\n      v_ms := least(18000, greatest(2500, public.radio_say_ms(v_text, (select h.voice from public.radio_hosts h where h.id = new.host_id)) - 500));\n      new.ends_at := new.starts_at + make_interval(secs => v_ms / 1000.0);\n    end if;\n';
begin
  if position(a in d) = 0 then raise exception 'radio_plays_host is not the version expected'; end if;
  execute replace(d, a, b);
end $do$;
do $do$
declare d text := pg_get_functiondef('public.radio_channel_now(text)'::regprocedure);
  b text := E'  return jsonb_build_object(\n    ''server_now_ms'', floor(extract(epoch from clock_timestamp()) * 1000)::bigint,\n';
  a text := E'  return jsonb_build_object(\n    -- Halfway through the work: the listener takes it for the middle of the round trip.\n    ''server_now_ms'', floor(extract(epoch from v_now + (clock_timestamp() - v_now) / 2) * 1000)::bigint,\n';
begin
  if position(a in d) = 0 then raise exception 'radio_channel_now is not the version expected'; end if;
  execute replace(d, a, b);
end $do$;
-- radio_say_ms() may stay: nothing uses it then.
