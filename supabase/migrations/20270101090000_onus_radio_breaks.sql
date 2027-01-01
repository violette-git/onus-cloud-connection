-- ONUS Radio: a break is as long as what the host says.
--
-- Breaks were planned from a word count that was far too long: 2 to 7 seconds of silence followed every line. The length
-- now comes from how fast each voice really talks (measured on the recordings, Jan 1 2027), less half a second, because
-- the next song comes in under the last words. And radio_channel_now() says what time it was halfway through its own
-- work, so a slow answer no longer puts a listener's clock off by half the time it took.

/** About how long a voice needs for a line, in milliseconds. */
create or replace function public.radio_say_ms(p_line text, p_voice text) returns integer
language sql immutable set search_path to '' as $$
  select (char_length(btrim(coalesce(p_line, ''))) * case p_voice
    when 'supertonic-f2' then 51
    when 'kokoro-aoede' then 57
    when 'kokoro-nicole' then 72
    else 58 end)::int;
$$;
revoke all on function public.radio_say_ms(text, text) from public, anon, authenticated;

do $do$
declare d text := pg_get_functiondef('public.radio_plays_host()'::regprocedure);
  a text := E'      v_ms := least(18000, greatest(4500, 1800 + 420 * coalesce(array_length(regexp_split_to_array(btrim(v_text), ''\\s+''), 1), 1)));\n      new.ends_at := new.starts_at + make_interval(secs => v_ms / 1000.0);\n    end if;\n';
  b text := E'    end if;\n    -- As long as the host talks, and the next song comes in under the last words. A listener''s own message keeps its length.\n    if new.shout_id is null or not exists (select 1 from public.radio_shouts x where x.id = new.shout_id and x.kind = ''call'' and x.audio_key is not null) then\n      v_ms := least(18000, greatest(2500, public.radio_say_ms(v_text, (select h.voice from public.radio_hosts h where h.id = new.host_id)) - 500));\n      new.ends_at := new.starts_at + make_interval(secs => v_ms / 1000.0);\n    end if;\n';
begin
  if position(a in d) = 0 then raise exception 'radio_plays_host is not the version expected'; end if;
  execute replace(d, a, b);
end $do$;

do $do$
declare d text := pg_get_functiondef('public.radio_channel_now(text)'::regprocedure);
  a text := E'  return jsonb_build_object(\n    ''server_now_ms'', floor(extract(epoch from clock_timestamp()) * 1000)::bigint,\n';
  b text := E'  return jsonb_build_object(\n    -- Halfway through the work: the listener takes it for the middle of the round trip.\n    ''server_now_ms'', floor(extract(epoch from v_now + (clock_timestamp() - v_now) / 2) * 1000)::bigint,\n';
begin
  if position(a in d) = 0 then raise exception 'radio_channel_now is not the version expected'; end if;
  execute replace(d, a, b);
end $do$;
